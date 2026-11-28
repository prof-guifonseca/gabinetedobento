import {
  classifyVisitorArchetype,
  type AvatarMood,
  type CabinetDocument,
  type SessionLedger,
} from "../shared/gameState";
import { SCENARIOS } from "../shared/scenarios";

const AVATAR_PATHS: Record<AvatarMood, string> = {
  neutro: "/avatars/bento-neutro.jpg",
  falando: "/avatars/bento-falando.jpg",
  palestra: "/avatars/bento-palestra.jpg",
  crise: "/avatars/bento-crise.jpg",
  live: "/avatars/bento-live.jpg",
  matcha: "/avatars/bento-matcha.jpg",
};

async function ensureFontsReady(): Promise<void> {
  try {
    if (typeof document !== "undefined" && document.fonts?.ready) {
      await document.fonts.ready;
    }
  } catch {
    // proceed with fallback fonts
  }
}

function loadImage(
  src: string,
  timeoutMs = 6000
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";

    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = src;
  });
}

function splitLongToken(
  ctx: CanvasRenderingContext2D,
  token: string,
  maxWidth: number
): string[] {
  if (ctx.measureText(token).width <= maxWidth) return [token];
  const parts: string[] = [];
  let chunk = "";
  for (const ch of token) {
    const candidate = chunk + ch;
    if (chunk && ctx.measureText(candidate).width > maxWidth) {
      parts.push(chunk);
      chunk = ch;
    } else {
      chunk = candidate;
    }
  }
  if (chunk) parts.push(chunk);
  return parts;
}

function fitWithEllipsis(
  ctx: CanvasRenderingContext2D,
  line: string,
  maxWidth: number
): string {
  let base = line.replace(/[.,;!?…\s]*$/, "");
  while (base.length > 1 && ctx.measureText(`${base}…`).width > maxWidth) {
    base = base.slice(0, -1).trimEnd();
  }
  return `${base}…`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const rawWords = text.trim().split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return [];

  const tokens: string[] = [];
  for (const w of rawWords) {
    tokens.push(...splitLongToken(ctx, w, maxWidth));
  }

  const lines: string[] = [];
  let current = "";
  let truncated = false;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const test = current ? `${current} ${token}` : token;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) {
        lines.push(current);
      }
      if (lines.length >= maxLines) {
        truncated = true;
        current = "";
        break;
      }
      current = token;
    }
  }

  if (current) {
    if (lines.length < maxLines) {
      lines.push(current);
    } else {
      truncated = true;
    }
  }

  if (truncated && lines.length > 0) {
    lines[lines.length - 1] = fitWithEllipsis(
      ctx,
      lines[lines.length - 1],
      maxWidth
    );
  }
  return lines;
}

function drawStamp(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color = "#9e1c32",
  angleRad = -0.13,
  maxWidth = 360
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);

  let fontSize = 30;
  ctx.font = `700 ${fontSize}px "IBM Plex Mono", monospace`;
  while (fontSize > 18 && ctx.measureText(text).width + 40 > maxWidth) {
    fontSize -= 2;
    ctx.font = `700 ${fontSize}px "IBM Plex Mono", monospace`;
  }

  const textW = Math.min(ctx.measureText(text).width, maxWidth - 32);
  const width = textW + 36;
  const height = Math.round(fontSize * 1.9);

  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.strokeRect(-width / 2, -height / 2, width, height);
  ctx.lineWidth = 2;
  ctx.strokeRect(-width / 2 + 6, -height / 2 + 6, width - 12, height - 12);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 0, 2, maxWidth - 32);
  ctx.restore();
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Falha ao renderizar PNG."));
    }, "image/png");
  });
}

export async function generateQuoteCard(params: {
  quote: string;
  mood: AvatarMood;
  badge?: string;
}): Promise<Blob> {
  await ensureFontsReady();
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext("2d")!;

  const bg = ctx.createLinearGradient(0, 0, 0, 1080);
  bg.addColorStop(0, "#1c1013");
  bg.addColorStop(1, "#0d0809");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1080);

  const img = await loadImage(AVATAR_PATHS[params.mood] || AVATAR_PATHS.neutro);
  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(56, 56, 968, 520);
    ctx.clip();
    const scale = Math.max(968 / img.width, 520 / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    ctx.drawImage(
      img,
      56 + (968 - drawW) / 2,
      56 + (520 - drawH) * 0.2,
      drawW,
      drawH
    );
    const fade = ctx.createLinearGradient(0, 340, 0, 580);
    fade.addColorStop(0, "rgba(18, 10, 12, 0)");
    fade.addColorStop(1, "rgba(18, 10, 12, 0.96)");
    ctx.fillStyle = fade;
    ctx.fillRect(56, 340, 968, 240);
    ctx.restore();
  }

  ctx.strokeStyle = "#e07a5f";
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, 1008, 1008);

  // YouTube / Liderança da Minoria badge
  ctx.fillStyle = "#b8243d";
  ctx.fillRect(82, 82, 410, 44);
  ctx.fillStyle = "#ffffff";
  ctx.font = '700 19px "IBM Plex Mono", monospace';
  ctx.fillText("● CORTE DO MANDATO · MINORIA", 102, 111, 380);

  if (params.badge) {
    ctx.fillStyle = "rgba(32, 18, 22, 0.92)";
    ctx.fillRect(720, 82, 278, 44);
    ctx.strokeStyle = "#e2b06b";
    ctx.lineWidth = 2;
    ctx.strokeRect(720, 82, 278, 44);
    ctx.fillStyle = "#f7e5c5";
    ctx.font = '600 18px "IBM Plex Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(params.badge.toUpperCase().slice(0, 22), 859, 111, 256);
    ctx.textAlign = "left";
  }

  ctx.fillStyle = "#e2b06b";
  ctx.font = '700 84px "Fraunces", Georgia, serif';
  ctx.fillText("“", 76, 638);

  ctx.fillStyle = "#f9f1e8";
  ctx.font = '600 39px "Fraunces", Georgia, serif';
  const lines = wrapText(ctx, params.quote, 880, 6);
  lines.forEach((line, idx) => {
    ctx.fillText(line, 112, 636 + idx * 54);
  });

  ctx.fillStyle = "#3a1520";
  ctx.fillRect(56, 916, 968, 96);
  ctx.strokeStyle = "#e2b06b";
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 916, 968, 96);

  ctx.fillStyle = "#fbf2e9";
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText("Dep. Prof. Bento Meirelles (PSA/RJ)", 84, 956);

  ctx.fillStyle = "#e2b06b";
  ctx.font = '500 20px "IBM Plex Mono", monospace';
  ctx.fillText("LIDERANÇA DA MINORIA · ANEXO II", 84, 990);

  ctx.fillStyle = "#f0d7d0";
  ctx.textAlign = "right";
  ctx.fillText("gabinetedobento.pages.dev", 996, 976);
  ctx.textAlign = "left";

  return canvasToBlob(canvas);
}

export async function generateDocumentCard(doc: CabinetDocument): Promise<Blob> {
  await ensureFontsReady();
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext("2d")!;

  if (doc.action.type === "postar_thread_x") {
    ctx.fillStyle = "#110b0e";
    ctx.fillRect(0, 0, 1080, 1080);
    ctx.strokeStyle = "#e07a5f";
    ctx.lineWidth = 4;
    ctx.strokeRect(42, 42, 996, 996);

    ctx.fillStyle = "#b8243d";
    ctx.fillRect(86, 86, 440, 44);
    ctx.fillStyle = "#ffffff";
    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.fillText(`🧵 FIO DE ${doc.action.totalPosts} POSTS · AO VIVO`, 104, 115, 410);

    ctx.fillStyle = "#f9f1e8";
    ctx.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText("Prof. Bento Meirelles ✊🍵", 86, 198);
    ctx.fillStyle = "#c9b5ad";
    ctx.font = '500 22px "IBM Plex Mono", monospace';
    ctx.fillText(
      `${doc.action.handle} · Líder da Minoria · ${doc.createdAt}`,
      86,
      234,
      900
    );

    ctx.fillStyle = "#fff6ee";
    ctx.font = '500 40px "Fraunces", Georgia, serif';
    const postLines = wrapText(ctx, doc.action.postInicial, 900, 7);
    postLines.forEach((l, i) => ctx.fillText(l, 86, 332 + i * 58));

    ctx.fillStyle = "#e2b06b";
    ctx.font = '600 23px "IBM Plex Mono", monospace';
    const tagLines = wrapText(ctx, doc.action.hashtags, 900, 2);
    const tagStartY = tagLines.length > 1 ? 820 : 842;
    tagLines.forEach((l, i) => ctx.fillText(l, 86, tagStartY + i * 32, 900));

    ctx.strokeStyle = "rgba(224, 122, 95, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(86, 892);
    ctx.lineTo(994, 892);
    ctx.stroke();

    ctx.fillStyle = "#e07a5f";
    ctx.font = '700 24px "IBM Plex Mono", monospace';
    ctx.fillText(`❤️ ${doc.action.curtidas}   🔁 4,1 mil   💬 982`, 86, 952, 540);

    ctx.fillStyle = "#c9b5ad";
    ctx.textAlign = "right";
    ctx.fillText("gabinetedobento.pages.dev", 994, 952);
    ctx.textAlign = "left";
    return canvasToBlob(canvas);
  }

  // Official editorial manifesto / GT paper
  ctx.fillStyle = "#f6efe3";
  ctx.fillRect(0, 0, 1080, 1080);

  ctx.strokeStyle = "#3a1520";
  ctx.lineWidth = 6;
  ctx.strokeRect(42, 42, 996, 996);
  ctx.strokeStyle = "#b85c47";
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 56, 968, 968);

  ctx.fillStyle = "#3a1520";
  ctx.textAlign = "center";
  ctx.font = '700 21px "IBM Plex Mono", monospace';
  ctx.fillText(
    "LIDERANÇA DA MINORIA · CÂMARA DOS DEPUTADOS · ANEXO II",
    540,
    114,
    900
  );

  const isNota = doc.action.type === "protocolar_nota_repudio";

  ctx.font = '700 42px "Fraunces", Georgia, serif';
  ctx.fillText(
    isNota
      ? "NOTA DE REPÚDIO VEEMENTE"
      : "REQUERIMENTO DE GRUPO DE TRABALHO",
    540,
    174,
    900
  );

  ctx.fillStyle = "#6c4b4e";
  ctx.font = '500 20px "IBM Plex Mono", monospace';
  ctx.fillText(
    `BANCADA DO PSA/RJ · REGISTRO ${doc.createdAt} · SÁTIRA FICCIONAL`,
    540,
    214,
    900
  );

  ctx.strokeStyle = "#3a1520";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(90, 238);
  ctx.lineTo(990, 238);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#221216";

  if (doc.action.type === "protocolar_nota_repudio") {
    ctx.font = '700 24px "IBM Plex Mono", monospace';
    ctx.fillText(
      `PROTOCOLO: ${doc.action.numero} · ${doc.action.assinaturas} ASSINATURAS`,
      96,
      298,
      880
    );

    ctx.fillStyle = "#9e1c32";
    ctx.font = '700 34px "Fraunces", Georgia, serif';
    const titleLines = wrapText(ctx, `ALVO: ${doc.action.alvo}`, 600, 2);
    titleLines.forEach((l, i) => ctx.fillText(l, 96, 368 + i * 46));

    ctx.fillStyle = "#221216";
    ctx.font = '500 33px "Fraunces", Georgia, serif';
    const txtLines = wrapText(ctx, doc.action.texto, 880, 7);
    txtLines.forEach((l, i) => ctx.fillText(l, 96, 504 + i * 48));

    drawStamp(ctx, "VEEMENTE!", 810, 358, "#9e1c32", -0.14, 280);
  } else if (doc.action.type === "criar_gt_ministerio") {
    ctx.font = '700 23px "IBM Plex Mono", monospace';
    ctx.fillText(
      `CUSTO EM EMISSÃO SOBERANA · PRAZO: ${doc.action.prazoRelatorio.toUpperCase()}`,
      96,
      296,
      880
    );

    ctx.fillStyle = "#9e1c32";
    ctx.font = '700 66px "Fraunces", Georgia, serif';
    ctx.fillText(`R$ ${doc.action.custoBilhoes} BILHÕES`, 96, 384, 580);

    ctx.fillStyle = "#221216";
    ctx.font = '700 32px "Fraunces", Georgia, serif';
    const orgLines = wrapText(ctx, doc.action.nomeOrgao, 880, 3);
    orgLines.forEach((l, i) => ctx.fillText(l, 96, 462 + i * 44));

    ctx.fillStyle = "#ede0cc";
    ctx.fillRect(96, 628, 888, 210);
    ctx.strokeStyle = "#9e1c32";
    ctx.lineWidth = 2;
    ctx.strokeRect(96, 628, 888, 210);

    ctx.fillStyle = "#9e1c32";
    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.fillText(
      `COTAS DE EGRESSOS DE DCE: ${doc.action.vagasDce.toLocaleString("pt-BR")} VAGAS VITALÍCIAS`,
      118,
      670,
      844
    );

    ctx.fillStyle = "#2b191d";
    ctx.font = '500 24px "IBM Plex Mono", monospace';
    const objLines = wrapText(ctx, doc.action.objetivo, 844, 4);
    objLines.forEach((l, i) => ctx.fillText(l, 118, 714 + i * 32));

    drawStamp(ctx, "EMISSÃO SOBERANA", 790, 385, "#9e1c32", -0.12, 340);
  }

  ctx.strokeStyle = "#3a1520";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(96, 932);
  ctx.lineTo(540, 932);
  ctx.stroke();

  ctx.fillStyle = "#221216";
  ctx.font = '700 22px "Fraunces", Georgia, serif';
  ctx.fillText("Dep. Prof. Bento Meirelles — Líder da Minoria", 96, 966);

  ctx.fillStyle = "#6c4b4e";
  ctx.font = '600 20px "IBM Plex Mono", monospace';
  ctx.textAlign = "right";
  ctx.fillText("gabinetedobento.pages.dev", 984, 966);
  ctx.textAlign = "left";

  return canvasToBlob(canvas);
}

export async function generateDossierCard(ledger: SessionLedger): Promise<Blob> {
  await ensureFontsReady();
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext("2d")!;

  const arch = classifyVisitorArchetype(ledger);
  const scenario = SCENARIOS[ledger.scenarioId] ?? SCENARIOS.livre;

  const bg = ctx.createLinearGradient(0, 0, 1080, 1080);
  bg.addColorStop(0, "#1d0f13");
  bg.addColorStop(1, "#0f090b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1080);

  ctx.strokeStyle = "#e07a5f";
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, 1008, 1008);

  ctx.fillStyle = "#e2b06b";
  ctx.font = '700 20px "IBM Plex Mono", monospace';
  ctx.fillText(
    `BOLETIM DA PLENÁRIA • ${scenario.title.toUpperCase()}`,
    76,
    102,
    650
  );

  const mood = ledger.bestQuote?.mood || "palestra";
  const img = await loadImage(AVATAR_PATHS[mood] || AVATAR_PATHS.neutro);
  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(756, 76, 248, 248, 16);
    ctx.clip();
    ctx.drawImage(img, 756, 76, 248, 248);
    ctx.restore();
    ctx.strokeStyle = "#e2b06b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(756, 76, 248, 248, 16);
    ctx.stroke();
  }

  ctx.fillStyle = "#f9f1e8";
  ctx.font = '700 52px "Fraunces", Georgia, serif';
  const titleLines = wrapText(ctx, arch.title, 640, 2);
  titleLines.forEach((l, i) => ctx.fillText(l, 76, 178 + i * 62));

  ctx.fillStyle = "#d1bdb6";
  ctx.font = '500 25px "Plus Jakarta Sans", system-ui, sans-serif';
  const subLines = wrapText(ctx, arch.subtitle, 640, 3);
  subLines.forEach((l, i) => ctx.fillText(l, 76, 304 + i * 36));

  const stats = [
    {
      label: "ENGAJAMENTO / CORTES",
      value: `${ledger.meters.engajamento}%`,
      color: "#e07a5f",
    },
    {
      label: "EMISSÃO SOBERANA",
      value: `R$ ${ledger.meters.romboBilhoes}B`,
      color: "#ff7280",
    },
    {
      label: "HIPOCRISIA EXPOSTA",
      value: `${ledger.meters.hipocrisia}%`,
      color: "#e2b06b",
    },
    {
      label: "ATOS DA MINORIA",
      value: `${ledger.documents.length}`,
      color: "#f3c78d",
    },
  ];

  stats.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 76 + col * 474;
    const y = 420 + row * 124;
    ctx.fillStyle = "rgba(255, 244, 236, 0.05)";
    ctx.fillRect(x, y, 454, 102);
    ctx.strokeStyle = "rgba(224, 122, 95, 0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, 454, 102);

    ctx.fillStyle = "#bfa69e";
    ctx.font = '600 18px "IBM Plex Mono", monospace';
    ctx.fillText(st.label, x + 22, y + 36);

    ctx.fillStyle = st.color;
    ctx.font = '700 42px "IBM Plex Mono", monospace';
    ctx.fillText(st.value, x + 22, y + 84);
  });

  const quoteText =
    ledger.bestQuote?.text ||
    "Teto de gastos é fascismo do Excel, camarada! Vamos abrir um Grupo de Trabalho Interministerial já!";
  ctx.fillStyle = "rgba(82, 24, 38, 0.45)";
  ctx.fillRect(76, 686, 928, 210);
  ctx.strokeStyle = "rgba(226, 176, 107, 0.45)";
  ctx.strokeRect(76, 686, 928, 210);

  ctx.fillStyle = "#e2b06b";
  ctx.font = '700 18px "IBM Plex Mono", monospace';
  ctx.fillText("CORTE DE DESTAQUE DA PLENÁRIA:", 104, 724);

  ctx.fillStyle = "#f9f1e8";
  ctx.font = 'italic 30px "Fraunces", Georgia, serif';
  const qLines = wrapText(ctx, `“${quoteText}”`, 872, 4);
  qLines.forEach((l, i) => ctx.fillText(l, 104, 770 + i * 38));

  drawStamp(ctx, arch.stamp, 775, 964, "#e2b06b", -0.06, 390);

  ctx.fillStyle = "#d1bdb6";
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillText("gabinetedobento.pages.dev", 76, 976);

  return canvasToBlob(canvas);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function copyImageOrDownload(
  blob: Blob,
  filename: string
): Promise<"copied" | "downloaded"> {
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      "write" in navigator.clipboard &&
      typeof ClipboardItem !== "undefined"
    ) {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      return "copied";
    }
  } catch {
    // fall back to download
  }
  downloadBlob(blob, filename);
  return "downloaded";
}

export async function shareImageNativeOrCopy(
  blob: Blob,
  filename: string,
  title = "Gabinete do Bento",
  text = "Olha o que o Prof. Bento aprontou na Liderança da Minoria: https://gabinetedobento.pages.dev"
): Promise<"shared" | "copied" | "downloaded" | "cancelled"> {
  try {
    if (
      typeof navigator !== "undefined" &&
      typeof File !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      const file = new File([blob], filename, { type: "image/png" });
      if (
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({ files: [file], title, text });
        return "shared";
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return "cancelled";
    }
  }
  return copyImageOrDownload(blob, filename);
}
