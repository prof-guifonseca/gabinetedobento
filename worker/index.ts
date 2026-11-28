import { Hono, type Context } from "hono";
import {
  DEFAULT_LIVE_VOICE,
  DIRECTOR_RESPONSE_SCHEMA,
  FALLBACK_LIVE_VOICE,
  buildDirectorInstructions,
  buildLiveInstructions,
  buildTextInstructions,
  inferMoodFromText,
  type RecentTurn,
} from "../src/shared/persona";
import {
  clamp,
  isDocumentAction,
  sanitizeDirectorPatch,
  type CabinetDocument,
  type DirectorPatch,
  type ScenarioId,
  type SessionLedger,
} from "../src/shared/gameState";
import { SCENARIOS, createInitialLedger } from "../src/shared/scenarios";

type AppEnv = {
  Bindings: Env;
  Variables: {
    rawBody?: string;
  };
};

const app = new Hono<AppEnv>();

const PRESET_LIVE_VOICES = new Set(["tempo", "bossa", "stone", "ripple"]);
const CUSTOM_VOICE_ID_RE = /^voice_[a-zA-Z0-9_-]{8,80}$/;
const MAX_API_BODY_BYTES = 32 * 1024;
const MAX_SDP_LENGTH = 24_000;
const RATE_LIMIT_MAX_ENTRIES = 2000;
const UPSTREAM_TIMEOUT_MS = 20_000;
const CHAT_STREAM_TIMEOUT_MS = 45_000;

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=(self)",
};

const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

export function resetRateLimitStore(): void {
  rateLimitStore.clear();
}

async function readBodyWithLimit(
  request: Request,
  maxBytes: number
): Promise<{ ok: true; text: string } | { ok: false }> {
  if (!request.body) {
    return { ok: true, text: "" };
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(merged) };
}

function parseJsonBody<T>(c: Context<AppEnv>): T | null {
  const raw = c.get("rawBody");
  if (typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    return parsed as T;
  } catch {
    return null;
  }
}

app.use("*", async (c, next) => {
  await next();
  const headers = new Headers(c.res.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) {
      headers.set(key, value);
    }
  }
  if (c.req.path.startsWith("/api/")) {
    headers.set("Cache-Control", "no-store");
  }
  c.res = new Response(c.res.body, {
    status: c.res.status,
    statusText: c.res.statusText,
    headers,
  });
});

app.use("/api/*", async (c, next) => {
  if (c.req.method === "POST") {
    const origin = c.req.header("Origin");
    if (origin) {
      const reqOrigin = new URL(c.req.url).origin;
      if (origin !== reqOrigin) {
        return c.json({ error: "Origem não autorizada." }, 403);
      }
    }

    const contentType = (c.req.header("Content-Type") || "").toLowerCase();
    if (!contentType.startsWith("application/json")) {
      return c.json(
        { error: "Content-Type deve ser application/json." },
        415
      );
    }

    const contentLengthHeader = c.req.header("Content-Length");
    if (contentLengthHeader) {
      const declared = Number(contentLengthHeader);
      if (Number.isFinite(declared) && declared > MAX_API_BODY_BYTES) {
        return c.json(
          { error: "Payload excede o limite máximo permitido (32KB)." },
          413
        );
      }
    }

    const bodyRead = await readBodyWithLimit(c.req.raw, MAX_API_BODY_BYTES);
    if (!bodyRead.ok) {
      return c.json(
        { error: "Payload excede o limite máximo permitido (32KB)." },
        413
      );
    }
    c.set("rawBody", bodyRead.text);
  }
  await next();
});

function getClientKey(request: Request, bucket: string): string {
  const ip = request.headers.get("CF-Connecting-IP")?.trim() || "local";
  return `${bucket}:${ip}`;
}

function checkRateLimit(
  request: Request,
  bucket: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const key = getClientKey(request, bucket);
  const existing = rateLimitStore.get(key);

  if (!existing || now >= existing.resetAt) {
    if (existing) rateLimitStore.delete(key);
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    if (rateLimitStore.size > RATE_LIMIT_MAX_ENTRIES) {
      for (const [k, v] of rateLimitStore.entries()) {
        if (now >= v.resetAt) rateLimitStore.delete(k);
      }
      while (rateLimitStore.size > RATE_LIMIT_MAX_ENTRIES) {
        const oldestKey = rateLimitStore.keys().next().value;
        if (oldestKey === undefined) break;
        rateLimitStore.delete(oldestKey);
      }
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function isValidLiveVoice(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (PRESET_LIVE_VOICES.has(value) || CUSTOM_VOICE_ID_RE.test(value))
  );
}

export function parseLiveVoice(value: unknown, fallback: string): string {
  if (isValidLiveVoice(value)) {
    return value;
  }
  return isValidLiveVoice(fallback) ? fallback : DEFAULT_LIVE_VOICE;
}

export function formatLiveVoiceParam(voice: string): string | { id: string } {
  return CUSTOM_VOICE_ID_RE.test(voice) ? { id: voice } : voice;
}

async function sha256Bytes(input: string): Promise<Uint8Array> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return new Uint8Array(digest);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function verifyAccessCode(
  provided: unknown,
  expected: string | undefined
): Promise<boolean> {
  const expectedTrimmed = expected?.trim() ?? "";
  if (expectedTrimmed.length === 0) {
    return true;
  }
  if (typeof provided !== "string") {
    return false;
  }
  const providedTrimmed = provided.trim();
  if (providedTrimmed.length === 0) {
    return false;
  }
  const [a, b] = await Promise.all([
    sha256Bytes(providedTrimmed),
    sha256Bytes(expectedTrimmed),
  ]);
  return constantTimeEqual(a, b);
}

function sanitizeInlineText(value: string, maxLen: number): string {
  return value
    .replace(/[\r\n\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function sanitizeHistory(input: unknown, limit = 16): RecentTurn[] {
  if (!Array.isArray(input)) return [];
  const bounded = input.slice(-Math.max(limit * 2, 32));
  return bounded
    .filter(
      (item): item is RecentTurn =>
        typeof item === "object" &&
        item !== null &&
        ((item as RecentTurn).role === "user" ||
          (item as RecentTurn).role === "assistant") &&
        typeof (item as RecentTurn).content === "string" &&
        (item as RecentTurn).content.trim().length > 0
    )
    .slice(-limit)
    .map((item) => ({
      role: item.role,
      content: item.content
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]+/g, " ")
        .slice(0, 1500),
    }));
}

function sanitizeDocuments(input: unknown): CabinetDocument[] {
  if (!Array.isArray(input)) return [];
  const bounded = input.slice(-12);
  const result: CabinetDocument[] = [];
  for (let i = 0; i < bounded.length; i++) {
    const raw = bounded[i];
    if (typeof raw !== "object" || raw === null) continue;
    const obj = raw as Record<string, unknown>;
    const sanitized = sanitizeDirectorPatch({ action: obj.action });
    if (!isDocumentAction(sanitized.action)) continue;
    result.push({
      id:
        typeof obj.id === "string" && obj.id.trim()
          ? sanitizeInlineText(obj.id, 40)
          : `doc-${i + 1}`,
      createdAt:
        typeof obj.createdAt === "string"
          ? sanitizeInlineText(obj.createdAt, 16)
          : "",
      turn: clamp(Math.round(Number(obj.turn) || i + 1), 1, 200),
      action: sanitized.action,
    });
  }
  return result;
}

function sanitizeLedgerInput(input: unknown): SessionLedger | undefined {
  if (typeof input !== "object" || input === null) return undefined;
  const raw = input as Record<string, unknown>;
  const scenarioIdRaw = String(raw.scenarioId || "livre") as ScenarioId;
  const scenarioId: ScenarioId =
    scenarioIdRaw in SCENARIOS ? scenarioIdRaw : "livre";
  const base = createInitialLedger(scenarioId);

  const rawMeters =
    typeof raw.meters === "object" && raw.meters !== null
      ? (raw.meters as Record<string, unknown>)
      : {};

  const actRaw = Number(raw.act);
  const act = actRaw === 2 || actRaw === 3 ? actRaw : 1;

  return {
    ...base,
    turnCount: clamp(Math.round(Number(raw.turnCount) || 0), 0, 200),
    act,
    meters: {
      engajamento: clamp(
        Math.round(
          typeof rawMeters.engajamento === "number"
            ? rawMeters.engajamento
            : base.meters.engajamento
        ),
        0,
        100
      ),
      romboBilhoes: clamp(
        Math.round(
          typeof rawMeters.romboBilhoes === "number"
            ? rawMeters.romboBilhoes
            : base.meters.romboBilhoes
        ),
        0,
        999
      ),
      hipocrisia: clamp(
        Math.round(
          typeof rawMeters.hipocrisia === "number"
            ? rawMeters.hipocrisia
            : base.meters.hipocrisia
        ),
        0,
        100
      ),
      paciencia: clamp(
        Math.round(
          typeof rawMeters.paciencia === "number"
            ? rawMeters.paciencia
            : base.meters.paciencia
        ),
        0,
        100
      ),
    },
    facts: Array.isArray(raw.facts)
      ? raw.facts
          .slice(-24)
          .filter((f): f is string => typeof f === "string" && f.trim().length > 0)
          .slice(-10)
          .map((f) => sanitizeInlineText(f, 140))
          .filter(Boolean)
      : [],
    recentTropes: Array.isArray(raw.recentTropes)
      ? raw.recentTropes
          .slice(-24)
          .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
          .slice(-8)
          .map((t) => sanitizeInlineText(t, 48))
          .filter(Boolean)
      : [],
    documents: sanitizeDocuments(raw.documents),
  };
}

function extractResponseText(payload: Record<string, unknown>): string {
  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim();
  }
  const output = payload.output;
  if (Array.isArray(output)) {
    const chunks: string[] = [];
    for (const item of output) {
      if (
        typeof item === "object" &&
        item !== null &&
        Array.isArray((item as { content?: unknown[] }).content)
      ) {
        for (const part of (item as { content: unknown[] }).content) {
          if (
            typeof part === "object" &&
            part !== null &&
            typeof (part as { text?: unknown }).text === "string"
          ) {
            chunks.push((part as { text: string }).text);
          }
        }
      }
    }
    if (chunks.length > 0) {
      return chunks.join("\n").trim();
    }
  }
  return "";
}

export function buildFallbackDirectorPatch(
  userMessage: string,
  assistantReply: string,
  _ledger: SessionLedger
): DirectorPatch {
  const combined = `${userMessage} ${assistantReply}`.toLowerCase();
  const replyLower = assistantReply.toLowerCase();
  const mood = inferMoodFromText(assistantReply, "falando");

  const meterDelta = {
    engajamento: 0,
    romboBilhoes: 0,
    hipocrisia: 0,
    paciencia: 0,
  };

  let action: DirectorPatch["action"] = { type: "none" };

  if (/(obstru|tempo de fala|plenária)/.test(replyLower)) {
    meterDelta.paciencia = -14;
    meterDelta.engajamento = 8;
    action = {
      type: "ativar_obstrucao",
      segundos: 4,
      motivo:
        "Tempo de Liderança da Minoria! Respeite meu espaço de fala, camarada!",
    };
  } else if (
    /(vai estudar|manual clássico|lê o manual|ler o manual)/.test(replyLower)
  ) {
    meterDelta.paciencia = -10;
    meterDelta.engajamento = 10;
    action = {
      type: "bater_manual_mesa",
      tituloLivro: "Manual Clássico Capa Dura (Ed. Anotada DCE)",
      motivo: "Falta leitura de manual antes de citar planilha do Excel!",
    };
  } else if (
    /(nota de repúdio|repúdio veemente|repudiamos)/.test(replyLower)
  ) {
    meterDelta.engajamento = 12;
    action = {
      type: "protocolar_nota_repudio",
      numero: `NR-${Math.floor(100 + Math.random() * 899)}/MINORIA`,
      alvo: "Fascismo do Excel e Fisiologismo do Anexo IV",
      titulo: "NOTA DE REPÚDIO VEEMENTE DA LIDERANÇA DA MINORIA",
      texto:
        "Repudiamos veementemente toda tentativa de impor austericídio e metas fiscais sobre os afetos soberanos do povo.",
      assinaturas: 7,
    };
  } else if (
    /(grupo de trabalho|ministério|subcomissão|bolsa-|imprimir moeda|emissão soberana|observatório)/.test(
      replyLower
    )
  ) {
    meterDelta.romboBilhoes = 65;
    meterDelta.engajamento = 10;
    action = {
      type: "criar_gt_ministerio",
      nomeOrgao:
        "Grupo de Trabalho Interministerial de Emissão Soberana & Afetos",
      custoBilhoes: 65,
      vagasDce: 2400,
      objetivo:
        "Ressignificar o conceito burguês de planilha mediante relatório de 800 páginas.",
      prazoRelatorio: "36 meses renováveis",
    };
  } else if (
    /(\bthread\b|\bfio\b|youtube|\bcorte\b|tiktok|\bredes\b)/.test(replyLower)
  ) {
    meterDelta.engajamento = 14;
    action = {
      type: "postar_thread_x",
      handle: "@ProfBentoPSA",
      totalPosts: 47,
      postInicial:
        "1/47 — Hoje precisei dar uma aula pública de economia soberana contra um liberalóide de planilha aqui na Liderança da Minoria. SEGUE O FIO 🧵",
      hashtags: "#LiderancaDaMinoria #ForaExcel #PovoSovietico",
      curtidas: "18,4 mil",
    };
  }

  if (/(matcha|paris|executiva|cobertura|uber black)/.test(combined)) {
    meterDelta.hipocrisia = Math.max(meterDelta.hipocrisia, 18);
    meterDelta.paciencia -= 8;
  }

  // Mood-based baseline deltas so fallback turns never feel frozen at all-zero
  if (mood === "crise") {
    if (meterDelta.paciencia === 0) meterDelta.paciencia = -7;
    if (meterDelta.engajamento === 0) meterDelta.engajamento = 6;
  } else if (mood === "palestra") {
    if (meterDelta.engajamento === 0) meterDelta.engajamento = 5;
    if (meterDelta.paciencia === 0) meterDelta.paciencia = 3;
  } else if (mood === "live") {
    if (meterDelta.engajamento === 0) meterDelta.engajamento = 8;
  } else if (mood === "matcha") {
    meterDelta.hipocrisia = Math.max(meterDelta.hipocrisia, 14);
    if (meterDelta.paciencia === 0) meterDelta.paciencia = -5;
  }

  const usedTropes: string[] = [];
  if (/povo soviético/.test(combined)) usedTropes.push("povo soviético");
  if (/fascismo do excel/.test(combined)) usedTropes.push("fascismo do excel");
  if (/paris|executiva/.test(combined)) usedTropes.push("executiva paris");
  if (/matcha/.test(combined)) usedTropes.push("matcha 48 reais");
  if (/padaria/.test(combined)) usedTropes.push("padaria da esquina");
  if (/nota de repúdio/.test(combined)) usedTropes.push("nota de repúdio");
  if (/camomila|sarau/.test(combined)) usedTropes.push("chá de camomila");

  return {
    mood,
    meterDelta,
    action,
    usedTropes: usedTropes.slice(0, 3),
    newFacts: [],
    suggestedMoves: [],
  };
}

app.get("/api/health", (c) => {
  return c.json({
    ok: true,
    service: "gabinetedobento",
    version: "2.0",
    liveModel: c.env.GPT_LIVE_MODEL || "gpt-live-1.1",
    textModel: c.env.OPENAI_TEXT_MODEL || "gpt-6-luna",
    defaultVoice: parseLiveVoice(c.env.DEFAULT_VOICE, DEFAULT_LIVE_VOICE),
    requiresAccessCode: Boolean(
      c.env.ACCESS_CODE && c.env.ACCESS_CODE.trim() !== ""
    ),
    hasOpenAIKey: Boolean(
      c.env.OPENAI_API_KEY && c.env.OPENAI_API_KEY.trim() !== ""
    ),
  });
});

app.post("/api/auth/verify", async (c) => {
  const rl = checkRateLimit(c.req.raw, "auth", 15, 5 * 60_000);
  if (!rl.allowed) {
    c.header("Retry-After", String(rl.retryAfterSec));
    return c.json(
      {
        error:
          "Muitas tentativas na portaria da Liderança. Aguarde um instante.",
      },
      429
    );
  }

  const body = parseJsonBody<{ accessCode?: unknown }>(c);
  if (!body) {
    return c.json({ error: "Payload JSON inválido." }, 400);
  }

  const authorized = await verifyAccessCode(body.accessCode, c.env.ACCESS_CODE);
  if (!authorized) {
    return c.json({ ok: false, error: "Senha de gabinete inválida." }, 401);
  }
  return c.json({ ok: true });
});

app.post("/api/live/session", async (c) => {
  const rl = checkRateLimit(c.req.raw, "live", 10, 5 * 60_000);
  if (!rl.allowed) {
    c.header("Retry-After", String(rl.retryAfterSec));
    return c.json(
      {
        error:
          "Calma, camarada! Muitas aberturas de microfone seguidas — aguarde uns segundos pra respeitar a fila da plenária.",
      },
      429
    );
  }

  const body = parseJsonBody<{
    sdp?: unknown;
    voice?: unknown;
    history?: unknown;
    ledger?: unknown;
    accessCode?: unknown;
  }>(c);
  if (!body) {
    return c.json({ error: "Payload JSON inválido." }, 400);
  }

  const authorized = await verifyAccessCode(body.accessCode, c.env.ACCESS_CODE);
  if (!authorized) {
    console.warn(
      JSON.stringify({
        event: "live_session_unauthorized",
        path: "/api/live/session",
      })
    );
    return c.json({ error: "Senha de gabinete inválida." }, 401);
  }

  if (
    typeof body.sdp !== "string" ||
    body.sdp.length > MAX_SDP_LENGTH ||
    !body.sdp.includes("v=0")
  ) {
    return c.json(
      { error: "SDP offer WebRTC ausente ou inválido." },
      400
    );
  }

  if (!c.env.OPENAI_API_KEY) {
    console.error(
      JSON.stringify({ event: "missing_openai_key", path: "/api/live/session" })
    );
    return c.json(
      { error: "Configuração de voz indisponível no servidor." },
      500
    );
  }

  const requestedVoice = parseLiveVoice(
    body.voice,
    c.env.DEFAULT_VOICE || DEFAULT_LIVE_VOICE
  );
  const model = c.env.GPT_LIVE_MODEL || "gpt-live-1.1";
  const recentHistory = sanitizeHistory(body.history, 8);
  const ledger = sanitizeLedgerInput(body.ledger);
  const instructions = buildLiveInstructions(recentHistory, ledger);

  console.log(
    JSON.stringify({
      event: "live_session_create_start",
      model,
      voice: requestedVoice,
      recentTurns: recentHistory.length,
      scenarioId: ledger?.scenarioId ?? "livre",
    })
  );

  const createUpstreamSession = async (
    withStandby: boolean,
    selectedVoice: string
  ) => {
    const sessionConfig: Record<string, unknown> = {
      model,
      instructions,
      audio: {
        output: {
          voice: formatLiveVoiceParam(selectedVoice),
        },
      },
    };
    if (withStandby) {
      sessionConfig.wake_policy = { type: "speech" };
      sessionConfig.idle_timeout_s = 20;
    }

    return fetch("https://api.openai.com/v1/live/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${c.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        session: sessionConfig,
        transport: {
          type: "webrtc",
          sdp: body.sdp,
        },
      }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  };

  try {
    let activeVoice = requestedVoice;
    let standbyEnabled = true;
    let upstream = await createUpstreamSession(true, activeVoice);
    let rawText = await upstream.text();

    if (!upstream.ok && (upstream.status === 400 || upstream.status === 422)) {
      console.warn(
        JSON.stringify({
          event: "live_session_standby_fallback",
          status: upstream.status,
          detail: rawText.slice(0, 260),
        })
      );
      standbyEnabled = false;
      upstream = await createUpstreamSession(false, activeVoice);
      rawText = await upstream.text();
    }

    if (
      !upstream.ok &&
      (upstream.status === 400 || upstream.status === 422) &&
      CUSTOM_VOICE_ID_RE.test(activeVoice)
    ) {
      console.warn(
        JSON.stringify({
          event: "live_session_voice_fallback",
          status: upstream.status,
          failedVoice: activeVoice,
          fallbackVoice: FALLBACK_LIVE_VOICE,
          detail: rawText.slice(0, 260),
        })
      );
      activeVoice = FALLBACK_LIVE_VOICE;
      upstream = await createUpstreamSession(false, activeVoice);
      rawText = await upstream.text();
    }

    if (!upstream.ok) {
      console.error(
        JSON.stringify({
          event: "live_session_upstream_error",
          status: upstream.status,
          model,
          voice: activeVoice,
          detail: rawText.slice(0, 500),
        })
      );
      if (upstream.status === 429) {
        return c.json(
          {
            error:
              "O estúdio de voz está congestionado no momento. Aguarde alguns segundos e tente novamente.",
          },
          429
        );
      }
      return c.json(
        {
          error:
            "Falha ao inicializar conversa por voz com a Liderança. Tente novamente em instantes.",
        },
        502
      );
    }

    const data = JSON.parse(rawText) as {
      session?: { id?: string };
      transport?: { type?: string; sdp?: string };
    };

    console.log(
      JSON.stringify({
        event: "live_session_created",
        sessionId: data.session?.id ?? "unknown",
        model,
        voice: activeVoice,
        standbyEnabled,
      })
    );

    return c.json(
      {
        session: data.session,
        transport: data.transport,
        model,
        voice: activeVoice,
        standbyEnabled,
      },
      201
    );
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "live_session_exception",
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return c.json(
      { error: "Erro interno ao negociar conexão de voz. Tente novamente." },
      502
    );
  }
});

app.post("/api/chat", async (c) => {
  const rl = checkRateLimit(c.req.raw, "chat", 30, 60_000);
  if (!rl.allowed) {
    c.header("Retry-After", String(rl.retryAfterSec));
    return c.json(
      {
        error:
          "Calma, camarada! Respeita o tempo de fala da plenária — aguarde uns segundos pra enviar outra colocação.",
      },
      429
    );
  }

  const body = parseJsonBody<{
    message?: unknown;
    history?: unknown;
    ledger?: unknown;
    stream?: unknown;
    accessCode?: unknown;
  }>(c);
  if (!body) {
    return c.json({ error: "Payload JSON inválido." }, 400);
  }

  const authorized = await verifyAccessCode(body.accessCode, c.env.ACCESS_CODE);
  if (!authorized) {
    return c.json({ error: "Senha de gabinete inválida." }, 401);
  }

  if (typeof body.message !== "string" || body.message.trim().length === 0) {
    return c.json({ error: "Mensagem vazia." }, 400);
  }

  if (!c.env.OPENAI_API_KEY) {
    console.error(
      JSON.stringify({ event: "missing_openai_key", path: "/api/chat" })
    );
    return c.json(
      { error: "Configuração do gabinete indisponível no servidor." },
      500
    );
  }

  const model = c.env.OPENAI_TEXT_MODEL || "gpt-6-luna";
  const history = sanitizeHistory(body.history, 16);
  const ledger = sanitizeLedgerInput(body.ledger);
  const userMessage = body.message.trim().slice(0, 1500);
  const wantStream = body.stream === true;

  const inputMessages = [
    ...history.map((turn) => ({
      role: turn.role,
      content: turn.content,
    })),
    {
      role: "user" as const,
      content: userMessage,
    },
  ];

  console.log(
    JSON.stringify({
      event: "text_chat_start",
      model,
      historyLength: history.length,
      stream: wantStream,
      scenarioId: ledger?.scenarioId ?? "livre",
    })
  );

  const upstreamController = new AbortController();
  const reqSignal = c.req.raw.signal;
  const onReqAbort = () => upstreamController.abort();
  if (reqSignal) {
    if (reqSignal.aborted) {
      upstreamController.abort();
    } else {
      reqSignal.addEventListener("abort", onReqAbort, { once: true });
    }
  }
  const timeoutId = setTimeout(
    () => upstreamController.abort(),
    wantStream ? CHAT_STREAM_TIMEOUT_MS : UPSTREAM_TIMEOUT_MS
  );
  const clearAbortWiring = () => {
    clearTimeout(timeoutId);
    reqSignal?.removeEventListener("abort", onReqAbort);
  };

  try {
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${c.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        instructions: buildTextInstructions(ledger),
        input: inputMessages,
        max_output_tokens: 700,
        ...(wantStream ? { stream: true } : {}),
      }),
      signal: upstreamController.signal,
    });

    if (!upstream.ok) {
      clearAbortWiring();
      const rawText = await upstream.text();
      console.error(
        JSON.stringify({
          event: "text_chat_upstream_error",
          status: upstream.status,
          detail: rawText.slice(0, 400),
        })
      );
      if (upstream.status === 429) {
        return c.json(
          {
            error:
              "A Liderança está com muita demanda agora. Aguarde alguns segundos e tente novamente.",
          },
          429
        );
      }
      return c.json(
        {
          error: "Falha ao conversar com o Bento agora. Tente novamente.",
        },
        502
      );
    }

    if (wantStream && upstream.body) {
      const encoder = new TextEncoder();
      const decoder = new TextDecoder();
      const reader = upstream.body.getReader();
      let closed = false;

      const sseStream = new ReadableStream({
        async start(controller) {
          let buffer = "";
          let fullReply = "";
          let hadError = false;

          const emit = (event: string, data: Record<string, unknown>) => {
            if (closed) return;
            try {
              controller.enqueue(
                encoder.encode(
                  `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
                )
              );
            } catch {
              closed = true;
            }
          };

          const processLine = (rawLine: string) => {
            if (closed || hadError) return;
            const line = rawLine.trim();
            if (!line.startsWith("data:")) return;
            const payloadStr = line.slice(5).trim();
            if (!payloadStr || payloadStr === "[DONE]") return;

            try {
              const evt = JSON.parse(payloadStr) as Record<string, unknown>;
              const evtType = String(evt.type ?? "");
              if (evtType === "response.failed" || evtType === "error") {
                hadError = true;
                console.error(
                  JSON.stringify({
                    event: "text_chat_stream_error_event",
                    evtType,
                  })
                );
                emit("error", {
                  error:
                    "Instabilidade na resposta da Liderança. Tente enviar novamente.",
                });
                return;
              }
              if (
                evtType === "response.output_text.delta" &&
                typeof evt.delta === "string"
              ) {
                fullReply += evt.delta;
                emit("delta", { delta: evt.delta });
              } else if (
                evtType === "response.output_text.done" &&
                typeof evt.text === "string" &&
                !fullReply
              ) {
                fullReply = evt.text;
                emit("delta", { delta: evt.text });
              }
            } catch {
              // ignore non-JSON SSE chunks
            }
          };

          try {
            while (!closed && !hadError) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer = (buffer + decoder.decode(value, { stream: true }))
                .replace(/\r\n/g, "\n")
                .replace(/\r/g, "\n");

              const lines = buffer.split("\n");
              buffer = lines.pop() ?? "";
              for (const rawLine of lines) {
                processLine(rawLine);
                if (hadError || closed) break;
              }
            }

            if (!closed && !hadError) {
              const tail = decoder.decode();
              if (tail) {
                buffer = (buffer + tail)
                  .replace(/\r\n/g, "\n")
                  .replace(/\r/g, "\n");
              }
              if (buffer.trim()) {
                for (const rawLine of buffer.split("\n")) {
                  processLine(rawLine);
                  if (hadError || closed) break;
                }
              }
            }
          } catch (err) {
            if (!closed && !hadError) {
              hadError = true;
              console.error(
                JSON.stringify({
                  event: "text_chat_stream_exception",
                  error: err instanceof Error ? err.message : String(err),
                })
              );
              emit("error", {
                error:
                  "A conexão com a Liderança foi interrompida. Tente novamente.",
              });
            }
          } finally {
            clearAbortWiring();
            try {
              await reader.cancel();
            } catch {
              // ignore cancel error
            }
            if (!hadError && !closed) {
              const finalReply =
                fullReply.trim() ||
                "Olha, deu uma instabilidade aqui no sinal do gabinete — coisa de infraestrutura privatizada. Pode repetir sua colocação?";
              emit("done", { reply: finalReply, model });
            }
            if (!closed) {
              closed = true;
              try {
                controller.close();
              } catch {
                // already closed
              }
            }
          }
        },
        async cancel() {
          closed = true;
          clearAbortWiring();
          upstreamController.abort();
          try {
            await reader.cancel();
          } catch {
            // ignore
          }
        },
      });

      return new Response(sseStream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-store",
          Connection: "keep-alive",
        },
      });
    }

    const rawText = await upstream.text();
    clearAbortWiring();
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const reply =
      extractResponseText(parsed) ||
      "Olha, deu uma instabilidade aqui no sinal do gabinete — coisa de infraestrutura privatizada. Pode repetir sua colocação?";

    return c.json({
      reply,
      model,
    });
  } catch (err) {
    clearAbortWiring();
    console.error(
      JSON.stringify({
        event: "text_chat_exception",
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return c.json(
      { error: "Erro interno ao conversar com o Bento." },
      502
    );
  }
});

app.post("/api/director", async (c) => {
  const rl = checkRateLimit(c.req.raw, "director", 40, 60_000);
  if (!rl.allowed) {
    c.header("Retry-After", String(rl.retryAfterSec));
    return c.json({ error: "Diretor ocupado, aguarde alguns segundos." }, 429);
  }

  const body = parseJsonBody<{
    userMessage?: unknown;
    assistantReply?: unknown;
    ledger?: unknown;
    accessCode?: unknown;
  }>(c);
  if (!body) {
    return c.json({ error: "Payload JSON inválido." }, 400);
  }

  const authorized = await verifyAccessCode(body.accessCode, c.env.ACCESS_CODE);
  if (!authorized) {
    return c.json({ error: "Senha de gabinete inválida." }, 401);
  }

  const userMessage =
    typeof body.userMessage === "string"
      ? body.userMessage.trim().slice(0, 800)
      : "";
  const assistantReply =
    typeof body.assistantReply === "string"
      ? body.assistantReply.trim().slice(0, 1200)
      : "";

  if (!assistantReply) {
    return c.json({ error: "assistantReply obrigatório." }, 400);
  }

  const ledger = sanitizeLedgerInput(body.ledger) ?? createInitialLedger("livre");

  if (!c.env.OPENAI_API_KEY) {
    return c.json({
      patch: buildFallbackDirectorPatch(userMessage, assistantReply, ledger),
      source: "fallback",
    });
  }

  const model =
    c.env.OPENAI_DIRECTOR_MODEL || c.env.OPENAI_TEXT_MODEL || "gpt-6-luna";

  const callDirector = async (reasoningEffort?: "minimal" | "low") => {
    const payload: Record<string, unknown> = {
      model,
      instructions: buildDirectorInstructions(ledger),
      input: [
        {
          role: "user",
          content: `Visitante disse: "${userMessage || "(início / fala por voz)"}"\nBento respondeu: "${assistantReply}"`,
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "bento_director_patch",
          strict: true,
          schema: DIRECTOR_RESPONSE_SCHEMA,
        },
      },
      max_output_tokens: 1400,
    };
    if (reasoningEffort) {
      payload.reasoning = { effort: reasoningEffort };
    }
    return fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${c.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  };

  try {
    let upstream = await callDirector("minimal");
    if (!upstream.ok && (upstream.status === 400 || upstream.status === 422)) {
      await upstream.body?.cancel();
      upstream = await callDirector("low");
    }
    if (!upstream.ok && (upstream.status === 400 || upstream.status === 422)) {
      await upstream.body?.cancel();
      upstream = await callDirector(undefined);
    }

    if (!upstream.ok) {
      const errDetail = await upstream.text();
      console.warn(
        JSON.stringify({
          event: "director_upstream_fallback",
          status: upstream.status,
          detail: errDetail.slice(0, 260),
        })
      );
      return c.json({
        patch: buildFallbackDirectorPatch(userMessage, assistantReply, ledger),
        source: "fallback",
      });
    }

    const parsed = (await upstream.json()) as Record<string, unknown>;
    const jsonText = extractResponseText(parsed);
    const patch = sanitizeDirectorPatch(JSON.parse(jsonText));

    return c.json({
      patch,
      source: "model",
    });
  } catch (err) {
    console.warn(
      JSON.stringify({
        event: "director_exception_fallback",
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return c.json({
      patch: buildFallbackDirectorPatch(userMessage, assistantReply, ledger),
      source: "fallback",
    });
  }
});

app.all("*", (c) => {
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.text("Not Found", 404);
});

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    return app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
