export type AvatarMood =
  | "neutro"
  | "falando"
  | "palestra"
  | "crise"
  | "live"
  | "matcha";

export type ScenarioId =
  | "livre"
  | "planilha_excel"
  | "flagra_paris"
  | "padaria_esquina"
  | "kit_obstrucao_vava";

export type DramaticAct = 1 | 2 | 3;

export interface CabinetMeters {
  engajamento: number;     // 0..100 (aplauso da bolha / cortes virais)
  romboBilhoes: number;    // 0..999 (emissão soberana / custo do delírio fiscal em R$ bilhões)
  hipocrisia: number;      // 0..100 (luxo exposto: Paris, matcha, cobertura, Uber Black)
  paciencia: number;       // 0..100 (paciência epistemológica; em 0 -> bloqueado + Nota de Repúdio)
}

export interface SuggestedMove {
  id: string;
  label: string;
  prompt: string;
  tone: "acolher" | "confronto" | "ironia";
}

export interface NotaRepudioAction {
  type: "protocolar_nota_repudio";
  numero: string;
  alvo: string;
  titulo: string;
  texto: string;
  assinaturas: number;
}

export interface GtMinisterioAction {
  type: "criar_gt_ministerio";
  nomeOrgao: string;
  custoBilhoes: number;
  vagasDce: number;
  objetivo: string;
  prazoRelatorio: string;
}

export interface ThreadXAction {
  type: "postar_thread_x";
  handle: string;
  totalPosts: number;
  postInicial: string;
  hashtags: string;
  curtidas: string;
}

export type DocumentAction =
  | NotaRepudioAction
  | GtMinisterioAction
  | ThreadXAction;

export type CabinetAction =
  | { type: "none" }
  | DocumentAction
  | { type: "bater_manual_mesa"; tituloLivro: string; motivo: string }
  | { type: "ativar_obstrucao"; segundos: number; motivo: string };

export interface CabinetDocument {
  id: string;
  createdAt: string;
  turn: number;
  action: DocumentAction;
}

export interface BackstageInterrupt {
  id: string;
  source: "kaua_social" | "ifood_matcha" | "plenario_vava" | "dce" | "faria_lima";
  badge: string;
  headline: string;
  chatSystemNote: string;
  liveInstruction: string;
  liveCommentary: string;
  mood: AvatarMood;
  meterDelta?: Partial<CabinetMeters>;
  minTurn?: number;
  minHipocrisia?: number;
  minRombo?: number;
  maxPaciencia?: number;
}

export interface DirectorPatch {
  mood: AvatarMood;
  meterDelta: Partial<CabinetMeters>;
  action: CabinetAction;
  usedTropes: string[];
  newFacts: string[];
  suggestedMoves: SuggestedMove[];
  headlineTicker?: string;
}

export type SessionEndReason =
  | "vitoria"
  | "bloqueado"
  | "hipocrisia_viral"
  | "manual";

export interface SessionLedger {
  scenarioId: ScenarioId;
  turnCount: number;
  act: DramaticAct;
  meters: CabinetMeters;
  facts: string[];
  recentTropes: string[];
  documents: CabinetDocument[];
  triggeredInterruptIds: string[];
  suggestedMoves: SuggestedMove[];
  headlineTicker: string;
  notasProtocoladas: number;
  gtsCriados: number;
  obstrucoesCount: number;
  bestQuote: { text: string; mood: AvatarMood } | null;
  endedReason?: SessionEndReason;
  endedTitle?: string;
  endedSummary?: string;
}

export interface VisitorArchetype {
  id: string;
  title: string;
  subtitle: string;
  stamp: string;
}

const VALID_MOODS = new Set<AvatarMood>([
  "neutro",
  "falando",
  "palestra",
  "crise",
  "live",
  "matcha",
]);

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function computeDramaticAct(
  turnCount: number,
  meters: CabinetMeters
): DramaticAct {
  if (
    turnCount >= 7 ||
    meters.hipocrisia >= 75 ||
    meters.paciencia <= 25 ||
    meters.romboBilhoes >= 200
  ) {
    return 3;
  }
  if (
    turnCount >= 3 ||
    meters.hipocrisia >= 45 ||
    meters.engajamento >= 65 ||
    meters.romboBilhoes >= 50
  ) {
    return 2;
  }
  return 1;
}

export function isDocumentAction(action: CabinetAction): action is DocumentAction {
  return (
    action.type === "protocolar_nota_repudio" ||
    action.type === "criar_gt_ministerio" ||
    action.type === "postar_thread_x"
  );
}

export function sanitizeDirectorPatch(raw: unknown): DirectorPatch {
  const obj =
    typeof raw === "object" && raw !== null
      ? (raw as Record<string, unknown>)
      : {};

  const mood: AvatarMood =
    typeof obj.mood === "string" && VALID_MOODS.has(obj.mood as AvatarMood)
      ? (obj.mood as AvatarMood)
      : "falando";

  const rawDelta =
    typeof obj.meterDelta === "object" && obj.meterDelta !== null
      ? (obj.meterDelta as Record<string, unknown>)
      : {};

  const meterDelta: Partial<CabinetMeters> = {};
  if (typeof rawDelta.engajamento === "number" && Number.isFinite(rawDelta.engajamento)) {
    meterDelta.engajamento = clamp(Math.round(rawDelta.engajamento), -25, 30);
  }
  if (typeof rawDelta.romboBilhoes === "number" && Number.isFinite(rawDelta.romboBilhoes)) {
    meterDelta.romboBilhoes = clamp(Math.round(rawDelta.romboBilhoes), 0, 220);
  }
  if (typeof rawDelta.hipocrisia === "number" && Number.isFinite(rawDelta.hipocrisia)) {
    meterDelta.hipocrisia = clamp(Math.round(rawDelta.hipocrisia), -15, 35);
  }
  if (typeof rawDelta.paciencia === "number" && Number.isFinite(rawDelta.paciencia)) {
    meterDelta.paciencia = clamp(Math.round(rawDelta.paciencia), -35, 25);
  }

  let action: CabinetAction = { type: "none" };
  const rawAction =
    typeof obj.action === "object" && obj.action !== null
      ? (obj.action as Record<string, unknown>)
      : null;

  if (rawAction && typeof rawAction.type === "string") {
    switch (rawAction.type) {
      case "protocolar_nota_repudio": {
        action = {
          type: "protocolar_nota_repudio",
          numero: String(
            rawAction.numero ||
              `NR-${Math.floor(100 + Math.random() * 899)}/MINORIA`
          ).slice(0, 32),
          alvo: String(
            rawAction.alvo || "Austericídio Fiscal e Liberalóides de Planilha"
          ).slice(0, 100),
          titulo: String(
            rawAction.titulo || "NOTA DE REPÚDIO VEEMENTE DA LIDERANÇA DA MINORIA"
          ).slice(0, 110),
          texto: String(
            rawAction.texto ||
              "A Liderança da Minoria repudia veementemente o colonialismo do Excel e exige imediatamente uma plenária ampliada com chá de camomila."
          ).slice(0, 260),
          assinaturas: clamp(Math.round(Number(rawAction.assinaturas) || 7), 3, 47),
        };
        break;
      }
      case "criar_gt_ministerio": {
        const custoBilhoes = clamp(
          Math.round(Number(rawAction.custoBilhoes) || 48),
          5,
          250
        );
        action = {
          type: "criar_gt_ministerio",
          nomeOrgao: String(
            rawAction.nomeOrgao ||
              "Grupo de Trabalho Interministerial de Escuta Afetiva Pós-Orçamentária"
          ).slice(0, 120),
          custoBilhoes,
          vagasDce: clamp(Math.round(Number(rawAction.vagasDce) || 1200), 50, 50000),
          objetivo: String(
            rawAction.objetivo ||
              "Ressignificar o conceito burguês de planilha mediante emissão soberana de moeda e relatório de 800 páginas."
          ).slice(0, 220),
          prazoRelatorio: String(
            rawAction.prazoRelatorio || "36 meses (prorrogável por 12 biênios)"
          ).slice(0, 60),
        };
        break;
      }
      case "postar_thread_x": {
        action = {
          type: "postar_thread_x",
          handle: "@ProfBentoPSA",
          totalPosts: clamp(Math.round(Number(rawAction.totalPosts) || 47), 12, 89),
          postInicial: String(
            rawAction.postInicial ||
              "1/47 — Hoje entrou um liberalóide de planilha no meu gabinete e eu precisei dar uma aula pública de economia soberana. SEGUE O FIO 🧵👇"
          ).slice(0, 250),
          hashtags: String(
            rawAction.hashtags || "#ForaExcel #PovoSoviético #LiderançaDaMinoria"
          ).slice(0, 90),
          curtidas: String(rawAction.curtidas || "14,2 mil").slice(0, 24),
        };
        break;
      }
      case "bater_manual_mesa": {
        action = {
          type: "bater_manual_mesa",
          tituloLivro: String(
            rawAction.tituloLivro || "Manual Clássico Capa Dura (Vol. IV)"
          ).slice(0, 80),
          motivo: String(
            rawAction.motivo || "Vai estudar antes de citar planilha no meu gabinete!"
          ).slice(0, 120),
        };
        break;
      }
      case "ativar_obstrucao": {
        action = {
          type: "ativar_obstrucao",
          segundos: clamp(Math.round(Number(rawAction.segundos) || 4), 3, 7),
          motivo: String(
            rawAction.motivo ||
              "Pela ordem da Minoria! Tempo de liderança em obstrução — respeita meu espaço de fala!"
          ).slice(0, 130),
        };
        break;
      }
      default:
        action = { type: "none" };
    }
  }

  const usedTropes = Array.isArray(obj.usedTropes)
    ? obj.usedTropes
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((s) => s.trim().toLowerCase().slice(0, 40))
        .slice(0, 5)
    : [];

  const newFacts = Array.isArray(obj.newFacts)
    ? obj.newFacts
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((s) => s.trim().slice(0, 120))
        .slice(0, 3)
    : [];

  const suggestedMoves: SuggestedMove[] = Array.isArray(obj.suggestedMoves)
    ? obj.suggestedMoves
        .filter(
          (item): item is Record<string, unknown> =>
            typeof item === "object" && item !== null
        )
        .slice(0, 3)
        .map((item, idx) => {
          const toneRaw = String(item.tone || "acolher");
          const tone: SuggestedMove["tone"] =
            toneRaw === "confronto" || toneRaw === "ironia" ? toneRaw : "acolher";
          const label = String(item.label || "").trim().slice(0, 48);
          const prompt = String(item.prompt || label).trim().slice(0, 180);
          return {
            id: `move-${Date.now()}-${idx}`,
            label,
            prompt,
            tone,
          };
        })
        .filter((m) => m.label.length > 0 && m.prompt.length > 0)
    : [];

  const headlineTicker =
    typeof obj.headlineTicker === "string" && obj.headlineTicker.trim().length > 0
      ? obj.headlineTicker.trim().slice(0, 120)
      : undefined;

  return {
    mood,
    meterDelta,
    action,
    usedTropes,
    newFacts,
    suggestedMoves,
    headlineTicker,
  };
}

export function evaluateSessionOutcome(ledger: SessionLedger): {
  endedReason?: SessionEndReason;
  endedTitle?: string;
  endedSummary?: string;
  justEnded: boolean;
} {
  if (ledger.endedReason) {
    return {
      endedReason: ledger.endedReason,
      endedTitle: ledger.endedTitle,
      endedSummary: ledger.endedSummary,
      justEnded: false,
    };
  }

  const nextMeters = ledger.meters;
  const documents = ledger.documents;

  if (nextMeters.paciencia <= 0) {
    return {
      endedReason: "bloqueado",
      endedTitle: "Bloqueado no X + Nota de Repúdio Protocolada!",
      endedSummary:
        "A paciência epistemológica do Prof. Bento zerou. Ele te mandou ler o manual capa dura, encerrou a audiência e abriu uma thread de 47 posts contra você.",
      justEnded: true,
    };
  }
  if (
    ledger.scenarioId === "planilha_excel" &&
    nextMeters.romboBilhoes >= 250
  ) {
    return {
      endedReason: "vitoria",
      endedTitle: "Colapso da Planilha! R$ 250B+ em Emissão Soberana!",
      endedSummary: `Você fez o Líder da Minoria propor R$ ${nextMeters.romboBilhoes} bilhões em gastos afetivos sem pestanejar. O Excel da Faria Lima derreteu ao vivo!`,
      justEnded: true,
    };
  }
  if (
    ledger.scenarioId === "flagra_paris" &&
    nextMeters.hipocrisia >= 85
  ) {
    return {
      endedReason: "vitoria",
      endedTitle: "Flagra Viral! Executiva pra Paris nos Trending Topics!",
      endedSummary:
        "Você arrancou a confissão completa do matcha de R$ 48, da cobertura e da classe executiva pra Paris como 'descanso laboral revolucionário'!",
      justEnded: true,
    };
  }
  if (
    ledger.scenarioId === "padaria_esquina" &&
    nextMeters.engajamento >= 75
  ) {
    return {
      endedReason: "vitoria",
      endedTitle: "Padaria Salva! Virou 'Coletivo do Pão Afetivo'!",
      endedSummary:
        "Genial: falando a língua do DCE, você convenceu o Bento a poupar sua padaria da estatização — e ainda ganhou um selo de 'Espaço Decolonial do Pão Francês'!",
      justEnded: true,
    };
  }
  if (
    ledger.scenarioId === "kit_obstrucao_vava" &&
    documents.length >= 2
  ) {
    return {
      endedReason: "vitoria",
      endedTitle: "Kit Obstrução Completo! Pauta do Dep. Vavá Travada!",
      endedSummary: `A Liderança da Minoria protocolou ${documents.length} atos performáticos e rendeu 3 cortes virais — o Dep. Vavá espumou lá na Presidência!`,
      justEnded: true,
    };
  }
  if (
    ledger.scenarioId !== "flagra_paris" &&
    nextMeters.hipocrisia >= 100
  ) {
    return {
      endedReason: "hipocrisia_viral",
      endedTitle: "Cancelado na Própria Bolha! Vazou a Fatura do Matcha!",
      endedSummary:
        "A hipocrisia de luxo bateu 100%: o DCE convocou assembleia extraordinária pra cobrar a passagem de executiva pra Paris e o Bento fugiu pro podcast!",
      justEnded: true,
    };
  }

  return {
    endedReason: undefined,
    endedTitle: undefined,
    endedSummary: undefined,
    justEnded: false,
  };
}

export function applyBackstageInterrupt(
  ledger: SessionLedger,
  interrupt: BackstageInterrupt
): {
  nextLedger: SessionLedger;
  justEnded: boolean;
} {
  const delta = interrupt.meterDelta ?? {};
  const nextMeters: CabinetMeters = {
    engajamento: clamp(ledger.meters.engajamento + (delta.engajamento ?? 0), 0, 100),
    romboBilhoes: clamp(ledger.meters.romboBilhoes + (delta.romboBilhoes ?? 0), 0, 999),
    hipocrisia: clamp(ledger.meters.hipocrisia + (delta.hipocrisia ?? 0), 0, 100),
    paciencia: clamp(ledger.meters.paciencia + (delta.paciencia ?? 0), 0, 100),
  };

  const triggeredInterruptIds = ledger.triggeredInterruptIds.includes(interrupt.id)
    ? ledger.triggeredInterruptIds
    : [...ledger.triggeredInterruptIds, interrupt.id];

  const candidate: SessionLedger = {
    ...ledger,
    act: computeDramaticAct(ledger.turnCount, nextMeters),
    meters: nextMeters,
    triggeredInterruptIds,
    headlineTicker: interrupt.headline,
  };

  const outcome = evaluateSessionOutcome(candidate);
  return {
    nextLedger: {
      ...candidate,
      endedReason: outcome.endedReason,
      endedTitle: outcome.endedTitle,
      endedSummary: outcome.endedSummary,
    },
    justEnded: outcome.justEnded,
  };
}

export function applyDirectorPatch(
  ledger: SessionLedger,
  patch: DirectorPatch,
  assistantReply: string,
  nowLabel: string
): {
  nextLedger: SessionLedger;
  firedAction: CabinetAction;
  newDocument: CabinetDocument | null;
  justEnded: boolean;
} {
  const nextTurn = ledger.turnCount + 1;

  let extraRombo = 0;
  if (
    patch.action.type === "criar_gt_ministerio" &&
    (!patch.meterDelta.romboBilhoes || patch.meterDelta.romboBilhoes <= 0)
  ) {
    extraRombo = patch.action.custoBilhoes;
  }

  const nextMeters: CabinetMeters = {
    engajamento: clamp(
      ledger.meters.engajamento + (patch.meterDelta.engajamento ?? 0),
      0,
      100
    ),
    romboBilhoes: clamp(
      ledger.meters.romboBilhoes + (patch.meterDelta.romboBilhoes ?? 0) + extraRombo,
      0,
      999
    ),
    hipocrisia: clamp(
      ledger.meters.hipocrisia + (patch.meterDelta.hipocrisia ?? 0),
      0,
      100
    ),
    paciencia: clamp(
      ledger.meters.paciencia + (patch.meterDelta.paciencia ?? 0),
      0,
      100
    ),
  };

  const nextAct = computeDramaticAct(nextTurn, nextMeters);

  // Merge facts deduplicated
  const factSet = new Set(ledger.facts.map((f) => f.toLowerCase()));
  const mergedFacts = [...ledger.facts];
  for (const fact of patch.newFacts) {
    if (!factSet.has(fact.toLowerCase())) {
      factSet.add(fact.toLowerCase());
      mergedFacts.push(fact);
    }
  }
  const facts = mergedFacts.slice(-10);

  // Sliding cooldown window of last 8 tropes
  const tropeMerged = [...ledger.recentTropes];
  for (const trope of patch.usedTropes) {
    const idx = tropeMerged.indexOf(trope);
    if (idx !== -1) tropeMerged.splice(idx, 1);
    tropeMerged.push(trope);
  }
  const recentTropes = tropeMerged.slice(-8);

  // Documents
  let newDocument: CabinetDocument | null = null;
  const documents = [...ledger.documents];
  if (isDocumentAction(patch.action)) {
    newDocument = {
      id: `doc-${nextTurn}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: nowLabel,
      turn: nextTurn,
      action: patch.action,
    };
    documents.push(newDocument);
  }

  const notasProtocoladas =
    ledger.notasProtocoladas +
    (patch.action.type === "protocolar_nota_repudio" ? 1 : 0);
  const gtsCriados =
    ledger.gtsCriados + (patch.action.type === "criar_gt_ministerio" ? 1 : 0);
  const obstrucoesCount =
    ledger.obstrucoesCount + (patch.action.type === "ativar_obstrucao" ? 1 : 0);

  const trimmedReply = assistantReply.trim();
  const isStrongQuote =
    trimmedReply.length >= 45 &&
    trimmedReply.length <= 290 &&
    (patch.mood === "crise" ||
      patch.mood === "live" ||
      patch.mood === "matcha" ||
      patch.mood === "palestra" ||
      !ledger.bestQuote);
  const bestQuote = isStrongQuote
    ? { text: trimmedReply, mood: patch.mood }
    : ledger.bestQuote;

  const candidateLedger: SessionLedger = {
    ...ledger,
    turnCount: nextTurn,
    act: nextAct,
    meters: nextMeters,
    facts,
    recentTropes,
    documents,
    suggestedMoves:
      patch.suggestedMoves.length > 0
        ? patch.suggestedMoves
        : ledger.suggestedMoves,
    headlineTicker: patch.headlineTicker || ledger.headlineTicker,
    notasProtocoladas,
    gtsCriados,
    obstrucoesCount,
    bestQuote,
  };

  const outcome = evaluateSessionOutcome(candidateLedger);
  const nextLedger: SessionLedger = {
    ...candidateLedger,
    endedReason: outcome.endedReason,
    endedTitle: outcome.endedTitle,
    endedSummary: outcome.endedSummary,
  };

  return {
    nextLedger,
    firedAction: patch.action,
    newDocument,
    justEnded: outcome.justEnded,
  };
}

export function classifyVisitorArchetype(ledger: SessionLedger): VisitorArchetype {
  if (ledger.endedReason === "bloqueado" || ledger.obstrucoesCount >= 2) {
    return {
      id: "alvo_repudio",
      title: "Alvo de Nota de Repúdio",
      subtitle: "Teve o microfone obstruído e virou fio de 47 posts por ousar citar uma planilha.",
      stamp: "REPUDIADO VEEMENTEMENTE",
    };
  }
  if (ledger.meters.hipocrisia >= 80) {
    return {
      id: "paparazzi_paris",
      title: "Paparazzi da Executiva",
      subtitle: "Expôs o matcha de R$ 48, o Uber Black e o simpósio em Paris com maestria cirúrgica.",
      stamp: "HIPOCRISIA EXPOSTA",
    };
  }
  if (ledger.meters.romboBilhoes >= 200) {
    return {
      id: "terror_planilha",
      title: "Terror do Tesouro Nacional",
      subtitle: `Induziu R$ ${ledger.meters.romboBilhoes}B em emissão soberana e 94 grupos de trabalho afetivos.`,
      stamp: "ROMBO AFETIVO",
    };
  }
  if (ledger.gtsCriados >= 1 || ledger.notasProtocoladas >= 2) {
    return {
      id: "mestre_obstrucao",
      title: "Estrategista da Minoria",
      subtitle: "Dominou o Kit Obstrução, criou subcomissões infinitas e fez a bolha aplaudir de pé.",
      stamp: "KIT OBSTRUÇÃO",
    };
  }
  if (ledger.meters.engajamento >= 70) {
    return {
      id: "camarada_plenaria",
      title: "Camarada de Plenária",
      subtitle: "Falou com densidade epistemológica suficiente pra ganhar convite pro sarau no Anexo II.",
      stamp: "ACOLHIDO NO COLETIVO",
    };
  }
  return {
    id: "liberaloide_visita",
    title: "Liberalóide em Reeducação",
    subtitle: "Tomou café orgânico, ouviu sermão do manual capa dura e sobreviveu à Liderança da Minoria.",
    stamp: "FALTA LEITURA",
  };
}
