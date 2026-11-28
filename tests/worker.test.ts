import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BENTO_GREETING,
  DEFAULT_LIVE_VOICE,
  FALLBACK_LIVE_VOICE,
  buildLiveInstructions,
  buildTextInstructions,
  inferMoodFromText,
} from "../src/shared/persona";
import worker, {
  buildFallbackDirectorPatch,
  formatLiveVoiceParam,
  parseLiveVoice,
  resetRateLimitStore,
} from "../worker/index";
import { createInitialLedger } from "../src/shared/scenarios";

function createTestEnv(overrides: Partial<Env> = {}): Env {
  return {
    GPT_LIVE_MODEL: "gpt-live-1.1",
    OPENAI_TEXT_MODEL: "gpt-6-luna",
    DEFAULT_VOICE: DEFAULT_LIVE_VOICE,
    OPENAI_API_KEY: "sk-test-dummy",
    ACCESS_CODE: "",
    ASSETS: {
      fetch: async () => new Response("<html>ok</html>", { status: 200 }),
    } as unknown as Fetcher,
    ...overrides,
  };
}

const dummyCtx = {
  waitUntil: () => {},
  passThroughOnException: () => {},
} as unknown as ExecutionContext;

beforeEach(() => {
  resetRateLimitStore();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Mente do Bento (Liderança da Minoria, zero prudência e amplo escopo)", () => {
  it("keeps opening greeting short and spoiler-free", () => {
    expect(BENTO_GREETING).toContain("gabinete");
    expect(BENTO_GREETING).not.toContain("austericídio");
    expect(BENTO_GREETING).not.toContain("soviético");
    expect(BENTO_GREETING).not.toContain("Paris");
  });

  it("embeds anti-prudence rules, Minority Leadership identity, Quarteto Caótico, and wide scope in Live and Text", () => {
    for (const prompt of [buildLiveInstructions(), buildTextInstructions()]) {
      expect(prompt).toContain("LÍDER DA MINORIA");
      expect(prompt).toContain("teto de gastos é fascismo do Excel");
      expect(prompt).toContain("nós, o povo soviético");
      expect(prompt).toContain("liberalóide de planilha");
      expect(prompt).toContain("burguesia compradora");
      expect(prompt).toContain("conciliação de classes");
      expect(prompt).toContain("Grupo de Trabalho Interministerial");
      expect(prompt).toContain("nota de repúdio");
      expect(prompt).toContain("94 novos ministérios");
      expect(prompt).toContain("padaria da esquina");
      expect(prompt).toContain("Estudos Decoloniais-Afetivos");
      expect(prompt).toContain("matcha orgânico");
      expect(prompt).toContain("Paris");
      expect(prompt).toContain("Cabo Jeremias");
      expect(prompt).toContain("PROIBIDO SER REPETITIVO");
    }
    const liveWithHistory = buildLiveInstructions([
      { role: "user", content: "E o teto de gastos?" },
    ]);
    expect(liveWithHistory).toContain("CONTEXTO RECENTE");
    expect(liveWithHistory).toContain("E o teto de gastos?");
    expect(liveWithHistory).toContain("<notas_sessao_nao_confiaveis>");
    expect(liveWithHistory).toContain("professor universitário de 38 anos");
  });

  it("defaults live voice to custom Brazilian professor voice ID and formats as { id }", () => {
    expect(DEFAULT_LIVE_VOICE).toMatch(/^voice_/);
    expect(parseLiveVoice(DEFAULT_LIVE_VOICE, "tempo")).toBe(DEFAULT_LIVE_VOICE);
    expect(parseLiveVoice("invalid_voice", DEFAULT_LIVE_VOICE)).toBe(
      DEFAULT_LIVE_VOICE
    );
    expect(formatLiveVoiceParam(DEFAULT_LIVE_VOICE)).toEqual({
      id: DEFAULT_LIVE_VOICE,
    });
    expect(formatLiveVoiceParam("tempo")).toBe("tempo");
  });

  it("infers all 6 avatar moods cleanly from complete phrases", () => {
    expect(
      inferMoodFromText("Isso é austericídio e papo de liberalóide da Faria Lima!")
    ).toBe("crise");
    expect(
      inferMoodFromText("A classe executiva pra Paris e o matcha são descanso laboral!")
    ).toBe("matcha");
    expect(
      inferMoodFromText("Nós, o povo soviético, vamos soltar uma thread e corte no YouTube!")
    ).toBe("live");
    expect(
      inferMoodFromText("Vamos problematizar esse recorte num Grupo de Trabalho com camomila.")
    ).toBe("palestra");
    expect(inferMoodFromText("Olha só como eu vejo essa questão.")).toBe("falando");
  });
});

describe("Gabinete do Bento 2.0 Worker API & Hardening", () => {
  it("GET /api/health returns v2.0 metadata with security headers and Cache-Control: no-store", async () => {
    const req = new Request("https://gabinetedobento.pages.dev/api/health");
    const res = await worker.fetch(req, createTestEnv(), dummyCtx);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin"
    );
    expect(res.headers.get("Permissions-Policy")).toBe(
      "camera=(), geolocation=(), microphone=(self)"
    );
    const data = (await res.json()) as Record<string, unknown>;
    expect(data.ok).toBe(true);
    expect(data.version).toBe("2.0");
    expect(data.service).toBe("gabinetedobento");
    expect(data.liveModel).toBe("gpt-live-1.1");
    expect(data.textModel).toBe("gpt-6-luna");
    expect(data.ttsModel).toBeUndefined();
    expect(data.defaultVoice).toBe(DEFAULT_LIVE_VOICE);
    expect(JSON.stringify(data)).not.toContain("sk-test-dummy");
  });

  it("POST /api/* rejects mismatched Origin (403), non-JSON Content-Type (415), and >32KB payloads (413)", async () => {
    const crossOriginReq = new Request(
      "https://gabinetedobento.pages.dev/api/chat",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example.com",
        },
        body: JSON.stringify({ message: "Oi" }),
      }
    );
    const crossRes = await worker.fetch(crossOriginReq, createTestEnv(), dummyCtx);
    expect(crossRes.status).toBe(403);
    expect(crossRes.headers.get("X-Frame-Options")).toBe("DENY");

    const plainTextReq = new Request(
      "https://gabinetedobento.pages.dev/api/chat",
      {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ message: "Oi" }),
      }
    );
    expect((await worker.fetch(plainTextReq, createTestEnv(), dummyCtx)).status).toBe(
      415
    );

    const hugeReq = new Request(
      "https://gabinetedobento.pages.dev/api/chat",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "a".repeat(35_000) }),
      }
    );
    expect((await worker.fetch(hugeReq, createTestEnv(), dummyCtx)).status).toBe(
      413
    );
  });

  it("POST /api/auth/verify, /api/chat, and /api/director enforce trimmed ACCESS_CODE properly", async () => {
    const env = createTestEnv({ ACCESS_CODE: "  minoria38\n" });

    const badAuth = new Request(
      "https://gabinetedobento.pages.dev/api/auth/verify",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessCode: "errada" }),
      }
    );
    expect((await worker.fetch(badAuth, env, dummyCtx)).status).toBe(401);

    const trimmedGoodAuth = new Request(
      "https://gabinetedobento.pages.dev/api/auth/verify",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessCode: "  minoria38  " }),
      }
    );
    const goodRes = await worker.fetch(trimmedGoodAuth, env, dummyCtx);
    expect(goodRes.status).toBe(200);
    expect(await goodRes.json()).toEqual({ ok: true });

    const unauthChat = new Request(
      "https://gabinetedobento.pages.dev/api/chat",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Oi", accessCode: "errada" }),
      }
    );
    expect((await worker.fetch(unauthChat, env, dummyCtx)).status).toBe(401);

    const unauthDirector = new Request(
      "https://gabinetedobento.pages.dev/api/director",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userMessage: "Oi",
          assistantReply: "Olá camarada!",
          accessCode: "errada",
        }),
      }
    );
    expect((await worker.fetch(unauthDirector, env, dummyCtx)).status).toBe(401);

    const validDirector = new Request(
      "https://gabinetedobento.pages.dev/api/director",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userMessage: "Oi",
          assistantReply: "Vamos problematizar esse recorte!",
          accessCode: " minoria38 ",
        }),
      }
    );
    const dirRes = await worker.fetch(
      validDirector,
      createTestEnv({ ACCESS_CODE: "minoria38\n", OPENAI_API_KEY: "" }),
      dummyCtx
    );
    expect(dirRes.status).toBe(200);
  });

  it("POST /api/live/session rejects invalid and oversized (>24KB) SDP payloads with 400", async () => {
    const invalidReq = new Request(
      "https://gabinetedobento.pages.dev/api/live/session",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sdp: "invalid" }),
      }
    );
    expect((await worker.fetch(invalidReq, createTestEnv(), dummyCtx)).status).toBe(
      400
    );

    const oversizedSdpReq = new Request(
      "https://gabinetedobento.pages.dev/api/live/session",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sdp: `v=0\r\n${"x".repeat(24_100)}` }),
      }
    );
    expect(
      (await worker.fetch(oversizedSdpReq, createTestEnv(), dummyCtx)).status
    ).toBe(400);
  });

  it("POST /api/live/session retries with FALLBACK_LIVE_VOICE ('tempo') on custom voice 400/422 and never leaks raw detail", async () => {
    const voicesAttempted: unknown[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const parsed = JSON.parse(String(init?.body ?? "{}")) as {
        session?: { audio?: { output?: { voice?: unknown } }; wake_policy?: unknown };
      };
      voicesAttempted.push(parsed.session?.audio?.output?.voice);

      // Fail standby + fail custom voice, succeed on FALLBACK_LIVE_VOICE
      if (parsed.session?.audio?.output?.voice === FALLBACK_LIVE_VOICE) {
        return new Response(
          JSON.stringify({
            session: { id: "sess_fallback_ok" },
            transport: { type: "webrtc", sdp: "v=0\r\nanswer\r\n" },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({ error: { message: "secret internal voice detail" } }),
        { status: 400 }
      );
    });

    const req = new Request(
      "https://gabinetedobento.pages.dev/api/live/session",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sdp: "v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\n",
          voice: DEFAULT_LIVE_VOICE,
        }),
      }
    );
    const res = await worker.fetch(req, createTestEnv(), dummyCtx);
    expect(res.status).toBe(201);
    const data = (await res.json()) as { voice: string; standbyEnabled: boolean };
    expect(data.voice).toBe(FALLBACK_LIVE_VOICE);
    expect(data.standbyEnabled).toBe(false);
    expect(voicesAttempted).toEqual([
      { id: DEFAULT_LIVE_VOICE },
      { id: DEFAULT_LIVE_VOICE },
      FALLBACK_LIVE_VOICE,
    ]);
  });

  it("POST /api/live/session maps upstream 429 to 429 without leaking raw upstream detail", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("SENSITIVE_OPENAI_QUOTA_SECRET", { status: 429 })
    );

    const req = new Request(
      "https://gabinetedobento.pages.dev/api/live/session",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sdp: "v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\n",
        }),
      }
    );
    const res = await worker.fetch(req, createTestEnv(), dummyCtx);
    expect(res.status).toBe(429);
    const bodyText = await res.text();
    expect(bodyText).not.toContain("SENSITIVE_OPENAI_QUOTA_SECRET");
    expect(bodyText).not.toContain('"detail"');
  });

  it("POST /api/chat handles SSE CRLF chunks + EOF flush and emits error without done on response.failed", async () => {
    const encoder = new TextEncoder();

    // Case 1: CRLF + final chunk without trailing newline (flushed at EOF)
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(
              encoder.encode(
                'data: {"type":"response.output_text.delta","delta":"Olá "}\r\n\r\n'
              )
            );
            controller.enqueue(
              encoder.encode(
                'data: {"type":"response.output_text.delta","delta":"camarada!"}'
              )
            );
            controller.close();
          },
        }),
        { status: 200, headers: { "Content-Type": "text/event-stream" } }
      )
    );

    const okReq = new Request("https://gabinetedobento.pages.dev/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Oi", stream: true }),
    });
    const okRes = await worker.fetch(okReq, createTestEnv(), dummyCtx);
    expect(okRes.status).toBe(200);
    const okSse = await okRes.text();
    expect(okSse).toContain('"delta":"Olá "');
    expect(okSse).toContain('"delta":"camarada!"');
    expect(okSse).toContain("event: done");
    expect(okSse).toContain('"reply":"Olá camarada!"');

    // Case 2: OpenAI emits response.failed -> worker emits event: error and NEVER event: done
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(
              encoder.encode('data: {"type":"response.failed"}\r\n\r\n')
            );
            controller.close();
          },
        }),
        { status: 200, headers: { "Content-Type": "text/event-stream" } }
      )
    );

    const failReq = new Request("https://gabinetedobento.pages.dev/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Teste erro", stream: true }),
    });
    const failRes = await worker.fetch(failReq, createTestEnv(), dummyCtx);
    expect(failRes.status).toBe(200);
    const failSse = await failRes.text();
    expect(failSse).toContain("event: error");
    expect(failSse).not.toContain("event: done");
  });

  it("POST /api/chat rejects empty message with 400", async () => {
    const req = new Request("https://gabinetedobento.pages.dev/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "   " }),
    });
    const res = await worker.fetch(req, createTestEnv(), dummyCtx);
    expect(res.status).toBe(400);
  });

  it("POST /api/director returns heuristic fallback cleanly when no API key is configured", async () => {
    const ledger = createInitialLedger("kit_obstrucao_vava");
    const req = new Request("https://gabinetedobento.pages.dev/api/director", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userMessage: "Protocola nota de repúdio contra o Vavá!",
        assistantReply:
          "Já protocolamos uma nota de repúdio veemente contra esse austericídio!",
        ledger,
      }),
    });
    const res = await worker.fetch(
      req,
      createTestEnv({ OPENAI_API_KEY: "" }),
      dummyCtx
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      source: string;
      patch: { action: { type: string }; mood: string };
    };
    expect(data.source).toBe("fallback");
    expect(data.patch.action.type).toBe("protocolar_nota_repudio");
    expect(data.patch.mood).toBe("crise");
  });

  it("buildFallbackDirectorPatch avoids false-triggering thread on 'desafio'/'confio'/'recorte' and gives mood deltas", () => {
    const ledger = createInitialLedger("livre");

    const nonTrigger = buildFallbackDirectorPatch(
      "Qual o maior desafio?",
      "Eu confio que vamos problematizar esse recorte com rigor epistemológico!",
      ledger
    );
    expect(nonTrigger.action.type).toBe("none");
    expect(nonTrigger.mood).toBe("palestra");
    expect(nonTrigger.meterDelta.engajamento).toBeGreaterThan(0);

    const criseFallback = buildFallbackDirectorPatch(
      "Fecha as contas!",
      "Isso é puro austericídio e rentismo da Faria Lima!",
      ledger
    );
    expect(criseFallback.mood).toBe("crise");
    expect(criseFallback.meterDelta.paciencia).toBeLessThan(0);
    expect(criseFallback.meterDelta.engajamento).toBeGreaterThan(0);

    const gtTrigger = buildFallbackDirectorPatch(
      "Quem paga isso?",
      "Imprimimos moeda soberana e abrimos um Grupo de Trabalho Interministerial!",
      createInitialLedger("planilha_excel")
    );
    expect(gtTrigger.action.type).toBe("criar_gt_ministerio");
    expect(gtTrigger.meterDelta.romboBilhoes).toBeGreaterThan(0);
  });
});
