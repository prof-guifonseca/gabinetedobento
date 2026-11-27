import { describe, expect, it } from "vitest";
import {
  BENTO_GREETING,
  DEFAULT_LIVE_VOICE,
  buildLiveInstructions,
  buildTextInstructions,
  inferMoodFromText,
} from "../src/shared/persona";
import worker, { formatLiveVoiceParam, parseLiveVoice } from "../worker/index";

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

describe("Mente do Bento (zero prudência, amplo escopo e bordões em Live + Texto)", () => {
  it("keeps opening greeting short and spoiler-free", () => {
    expect(BENTO_GREETING).toContain("gabinete");
    expect(BENTO_GREETING).not.toContain("austericídio");
    expect(BENTO_GREETING).not.toContain("soviético");
    expect(BENTO_GREETING).not.toContain("Paris");
  });

  it("embeds anti-prudence rules, Marxist-YouTuber + DCE catchphrases, and wide scope in Live and Text", () => {
    for (const prompt of [buildLiveInstructions(), buildTextInstructions()]) {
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
      expect(prompt).toContain("PROIBIDO SER REPETITIVO");
    }
    const liveWithHistory = buildLiveInstructions([
      { role: "user", content: "E o teto de gastos?" },
    ]);
    expect(liveWithHistory).toContain("CONTEXTO RECENTE");
    expect(liveWithHistory).toContain("E o teto de gastos?");
    expect(liveWithHistory).toContain("professor universitário de 38 anos");
  });

  it("defaults live voice to custom Brazilian professor voice ID and formats as { id }", () => {
    expect(DEFAULT_LIVE_VOICE).toMatch(/^voice_/);
    expect(parseLiveVoice(DEFAULT_LIVE_VOICE, "tempo")).toBe(DEFAULT_LIVE_VOICE);
    expect(parseLiveVoice("invalid_voice", DEFAULT_LIVE_VOICE)).toBe(DEFAULT_LIVE_VOICE);
    expect(formatLiveVoiceParam(DEFAULT_LIVE_VOICE)).toEqual({ id: DEFAULT_LIVE_VOICE });
    expect(formatLiveVoiceParam("tempo")).toBe("tempo");
  });

  it("infers avatar mood cleanly from reply content", () => {
    expect(inferMoodFromText("Isso é austericídio e papo de liberalóide da Faria Lima!")).toBe("crise");
    expect(inferMoodFromText("Vamos problematizar esse recorte num Grupo de Trabalho com matcha.")).toBe("palestra");
    expect(inferMoodFromText("Aceita um café orgânico aí?")).toBe("palestra");
    expect(inferMoodFromText("Olha só como eu vejo essa questão.")).toBe("falando");
  });
});

describe("Gabinete do Bento Worker API", () => {
  it("GET /api/health returns live/text models and custom voice without TTS or secrets", async () => {
    const req = new Request("https://gabinetedobento.pages.dev/api/health");
    const res = await worker.fetch(req, createTestEnv(), dummyCtx);
    expect(res.status).toBe(200);
    const data = (await res.json()) as Record<string, unknown>;
    expect(data.ok).toBe(true);
    expect(data.service).toBe("gabinetedobento");
    expect(data.liveModel).toBe("gpt-live-1.1");
    expect(data.textModel).toBe("gpt-6-luna");
    expect(data.ttsModel).toBeUndefined();
    expect(data.defaultVoice).toBe(DEFAULT_LIVE_VOICE);
    expect(JSON.stringify(data)).not.toContain("sk-test-dummy");
  });

  it("POST /api/live/session rejects invalid SDP payload with 400", async () => {
    const req = new Request("https://gabinetedobento.pages.dev/api/live/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sdp: "invalid" }),
    });
    const res = await worker.fetch(req, createTestEnv(), dummyCtx);
    expect(res.status).toBe(400);
  });

  it("POST /api/live/session enforces ACCESS_CODE when configured", async () => {
    const req = new Request("https://gabinetedobento.pages.dev/api/live/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sdp: "v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\n",
        accessCode: "errada",
      }),
    });
    const res = await worker.fetch(
      req,
      createTestEnv({ ACCESS_CODE: "gabinetedobento" }),
      dummyCtx
    );
    expect(res.status).toBe(401);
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
});
