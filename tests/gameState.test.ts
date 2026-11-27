import { describe, expect, it } from "vitest";
import {
  applyDirectorPatch,
  classifyVisitorArchetype,
  computeDramaticAct,
  sanitizeDirectorPatch,
} from "../src/shared/gameState";
import {
  SCENARIOS,
  createInitialLedger,
  pickBackstageInterrupt,
} from "../src/shared/scenarios";
import {
  buildLiveInstructions,
  buildTextInstructions,
} from "../src/shared/persona";

describe("Bento 2.0 Minority Leadership State Engine & Scenarios", () => {
  it("initializes all 5 Minority Leadership scenarios with valid meters and 3 first-person moves", () => {
    for (const id of Object.keys(SCENARIOS) as Array<keyof typeof SCENARIOS>) {
      const ledger = createInitialLedger(id);
      expect(ledger.scenarioId).toBe(id);
      expect(ledger.act).toBe(1);
      expect(ledger.suggestedMoves.length).toBe(3);
      expect(ledger.headlineTicker.length).toBeGreaterThan(10);
    }
  });

  it("accumulates R$ billions emission, records GT document, and triggers Planilha Excel victory", () => {
    const start = createInitialLedger("planilha_excel");
    start.meters.romboBilhoes = 190;

    const patch = sanitizeDirectorPatch({
      mood: "live",
      meterDelta: {
        engajamento: 15,
        romboBilhoes: 80,
        hipocrisia: 5,
        paciencia: 0,
      },
      action: {
        type: "criar_gt_ministerio",
        nomeOrgao: "Banco Central Popular dos Afetos",
        custoBilhoes: 80,
        vagasDce: 4500,
        objetivo: "Imprimir moeda soberana sem fascismo do Excel.",
        prazoRelatorio: "48 meses",
      },
      usedTropes: ["fascismo do excel", "povo soviético"],
      newFacts: ["Bento propôs R$ 80B pro Banco dos Afetos"],
      suggestedMoves: [
        {
          label: "📈 Cobrar a inflação",
          prompt: "Mas e a inflação do pão francês, deputado?!",
          tone: "confronto",
        },
      ],
      headlineTicker: "DÓLAR DISPARA APÓS PROPOSTA DE R$ 80B DA MINORIA",
    });

    const result = applyDirectorPatch(
      start,
      patch,
      "Nós, o povo soviético, imprimimos 80 bilhões com alegria epistemológica!",
      "19:02"
    );

    expect(result.newDocument).not.toBeNull();
    expect(result.nextLedger.gtsCriados).toBe(1);
    expect(result.nextLedger.meters.romboBilhoes).toBe(270);
    expect(result.nextLedger.recentTropes).toEqual([
      "fascismo do excel",
      "povo soviético",
    ]);
    expect(result.justEnded).toBe(true);
    expect(result.nextLedger.endedReason).toBe("vitoria");
    expect(classifyVisitorArchetype(result.nextLedger).id).toBe(
      "terror_planilha"
    );
  });

  it("blocks visitor when epistemological patience hits zero", () => {
    const start = createInitialLedger("livre");
    start.meters.paciencia = 10;
    const patch = sanitizeDirectorPatch({
      mood: "crise",
      meterDelta: { paciencia: -25 },
      action: {
        type: "ativar_obstrucao",
        segundos: 5,
        motivo: "Respeita o tempo de fala da Liderança da Minoria!",
      },
      usedTropes: ["obstrução"],
      newFacts: [],
      suggestedMoves: [],
    });

    const result = applyDirectorPatch(
      start,
      patch,
      "Vai estudar o manual capa dura!",
      "19:05"
    );
    expect(result.nextLedger.meters.paciencia).toBe(0);
    expect(result.nextLedger.endedReason).toBe("bloqueado");
    expect(classifyVisitorArchetype(result.nextLedger).id).toBe("alvo_repudio");
  });

  it("escalates acts and selects non-repeating backstage interrupts (Kauã / Matcha / Dep. Vavá)", () => {
    const ledger = createInitialLedger("flagra_paris");
    expect(computeDramaticAct(1, ledger.meters)).toBe(1);
    expect(computeDramaticAct(4, { ...ledger.meters, hipocrisia: 55 })).toBe(2);
    expect(computeDramaticAct(7, { ...ledger.meters, hipocrisia: 80 })).toBe(3);

    ledger.turnCount = 3;
    const first = pickBackstageInterrupt(ledger);
    expect(first).not.toBeNull();
    ledger.triggeredInterruptIds.push(first!.id);
    ledger.turnCount = 6;
    const second = pickBackstageInterrupt(ledger);
    expect(second).not.toBeNull();
    expect(second!.id).not.toBe(first!.id);
  });

  it("injects Minority Leadership role, Dep. Vavá rivalry, facts, and trope cooldown into prompts", () => {
    const ledger = createInitialLedger("kit_obstrucao_vava");
    ledger.facts = ["Vavá pautou corte de bolsas às 3h"];
    ledger.recentTropes = ["povo soviético", "paris"];
    ledger.meters.hipocrisia = 75;

    for (const prompt of [
      buildTextInstructions(ledger),
      buildLiveInstructions([], ledger),
    ]) {
      expect(prompt).toContain("LÍDER DA MINORIA");
      expect(prompt).toContain("Vavá");
      expect(prompt).toContain("COOLDOWN OBRIGATÓRIO");
      expect(prompt).toContain("povo soviético, paris");
      expect(prompt).toContain("HIPOCRISIA DE LUXO EXPOSTA");
    }
  });
});
