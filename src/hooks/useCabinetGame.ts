import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyDirectorPatch,
  classifyVisitorArchetype,
  clamp,
  sanitizeDirectorPatch,
  type AvatarMood,
  type BackstageInterrupt,
  type CabinetDocument,
  type CabinetMeters,
  type ScenarioId,
  type SessionLedger,
} from "../shared/gameState";
import {
  SCENARIOS,
  createInitialLedger,
  pickBackstageInterrupt,
} from "../shared/scenarios";
import { bentoSfx } from "../audio/bentoSfx";

export interface SavedAchievement {
  id: string;
  title: string;
  stamp: string;
  scenarioId: ScenarioId;
  achievedAt: string;
}

const ACHIEVEMENTS_KEY = "gabinete_bento_achievements_v2";

function loadAchievements(): SavedAchievement[] {
  try {
    const raw = window.localStorage.getItem(ACHIEVEMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function saveAchievement(entry: SavedAchievement): SavedAchievement[] {
  const current = loadAchievements();
  const filtered = current.filter((a) => a.id !== entry.id);
  const next = [entry, ...filtered].slice(0, 20);
  try {
    window.localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function useCabinetGame() {
  const [ledger, setLedger] = useState<SessionLedger>(() =>
    createInitialLedger("livre")
  );
  const [mood, setMood] = useState<AvatarMood>("neutro");
  const [lastDeltas, setLastDeltas] = useState<Partial<CabinetMeters> | null>(
    null
  );
  const [activeDocument, setActiveDocument] = useState<CabinetDocument | null>(
    null
  );
  const [isBookShaking, setIsBookShaking] = useState(false);
  const [obstructSecondsLeft, setObstructSecondsLeft] = useState(0);
  const [activeInterrupt, setActiveInterrupt] =
    useState<BackstageInterrupt | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => bentoSfx.isMuted());
  const [achievements, setAchievements] = useState<SavedAchievement[]>(
    loadAchievements
  );

  const ledgerRef = useRef(ledger);
  ledgerRef.current = ledger;

  const moodDecayRef = useRef<number | null>(null);
  const deltaClearRef = useRef<number | null>(null);
  const interruptClearRef = useRef<number | null>(null);
  const obstructIntervalRef = useRef<number | null>(null);

  const scheduleMoodDecay = useCallback((nextMood: AvatarMood) => {
    if (moodDecayRef.current !== null) {
      window.clearTimeout(moodDecayRef.current);
      moodDecayRef.current = null;
    }
    if (nextMood === "neutro") return;
    moodDecayRef.current = window.setTimeout(() => {
      setMood((curr) => (curr === nextMood ? "neutro" : curr));
    }, 9500);
  }, []);

  const setTransientMood = useCallback(
    (nextMood: AvatarMood) => {
      setMood(nextMood);
      scheduleMoodDecay(nextMood);
    },
    [scheduleMoodDecay]
  );

  const triggerBookShake = useCallback(() => {
    setIsBookShaking(true);
    bentoSfx.playBookSlam();
    window.setTimeout(() => setIsBookShaking(false), 680);
  }, []);

  const triggerObstruction = useCallback((seconds: number) => {
    bentoSfx.playMicObstruct();
    setObstructSecondsLeft(seconds);
    if (obstructIntervalRef.current !== null) {
      window.clearInterval(obstructIntervalRef.current);
    }
    obstructIntervalRef.current = window.setInterval(() => {
      setObstructSecondsLeft((prev) => {
        if (prev <= 1) {
          if (obstructIntervalRef.current !== null) {
            window.clearInterval(obstructIntervalRef.current);
            obstructIntervalRef.current = null;
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  const toggleSfxMute = useCallback(() => {
    setSfxMuted((prev) => {
      const next = !prev;
      bentoSfx.setMuted(next);
      return next;
    });
  }, []);

  const resetForScenario = useCallback((scenarioId: ScenarioId) => {
    if (moodDecayRef.current !== null) window.clearTimeout(moodDecayRef.current);
    if (deltaClearRef.current !== null) window.clearTimeout(deltaClearRef.current);
    if (interruptClearRef.current !== null)
      window.clearTimeout(interruptClearRef.current);
    if (obstructIntervalRef.current !== null)
      window.clearInterval(obstructIntervalRef.current);

    const fresh = createInitialLedger(scenarioId);
    ledgerRef.current = fresh;
    setLedger(fresh);
    setMood("neutro");
    setLastDeltas(null);
    setActiveDocument(null);
    setIsBookShaking(false);
    setObstructSecondsLeft(0);
    setActiveInterrupt(null);
    setShowSummary(false);
    return SCENARIOS[scenarioId];
  }, []);

  const evaluateTurnWithDirector = useCallback(
    async (params: {
      userMessage: string;
      assistantReply: string;
      accessCode: string;
      nowLabel: string;
      isLive: boolean;
      onSystemEvent: (text: string) => void;
      onLiveInject?: (instruction: string, commentary?: string) => void;
      onForceMicCut?: (seconds: number) => void;
    }) => {
      const currentLedger = ledgerRef.current;

      try {
        const res = await fetch("/api/director", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userMessage: params.userMessage,
            assistantReply: params.assistantReply,
            ledger: currentLedger,
            accessCode: params.accessCode,
          }),
        });

        if (!res.ok) return null;
        const data = (await res.json().catch(() => ({}))) as {
          patch?: unknown;
        };
        if (!data.patch) return null;

        const patch = sanitizeDirectorPatch(data.patch);
        const { nextLedger, firedAction, newDocument, justEnded } =
          applyDirectorPatch(
            ledgerRef.current,
            patch,
            params.assistantReply,
            params.nowLabel
          );

        setTransientMood(patch.mood);
        if (
          Object.values(patch.meterDelta).some(
            (v) => typeof v === "number" && v !== 0
          )
        ) {
          setLastDeltas(patch.meterDelta);
          if (deltaClearRef.current !== null) {
            window.clearTimeout(deltaClearRef.current);
          }
          deltaClearRef.current = window.setTimeout(() => {
            setLastDeltas(null);
          }, 3400);
        }

        // Tactile Minority Leadership Actions
        if (firedAction.type === "bater_manual_mesa") {
          triggerBookShake();
          params.onSystemEvent(
            `📘 Prof. Bento bateu "${firedAction.tituloLivro}" na mesa: ${firedAction.motivo}`
          );
        } else if (firedAction.type === "ativar_obstrucao") {
          triggerObstruction(firedAction.segundos);
          params.onForceMicCut?.(firedAction.segundos);
          params.onSystemEvent(
            `📢 Obstrução Regimental da Minoria (${firedAction.segundos}s): "${firedAction.motivo}"`
          );
        } else if (firedAction.type === "protocolar_nota_repudio" && newDocument) {
          bentoSfx.playStampNote();
          setActiveDocument(newDocument);
          params.onSystemEvent(
            `📝 Nota de Repúdio ${firedAction.numero} protocolada (${firedAction.assinaturas} assinaturas) contra ${firedAction.alvo}!`
          );
        } else if (firedAction.type === "criar_gt_ministerio" && newDocument) {
          bentoSfx.playStampNote();
          setActiveDocument(newDocument);
          params.onSystemEvent(
            `🏛️ Requerimento protocolado: "${firedAction.nomeOrgao}" (R$ ${firedAction.custoBilhoes}B em emissão soberana)!`
          );
        } else if (firedAction.type === "postar_thread_x" && newDocument) {
          bentoSfx.playSocialPing();
          setActiveDocument(newDocument);
          params.onSystemEvent(
            `🧵 @ProfBentoPSA abriu thread de ${firedAction.totalPosts} posts no X sobre esta audiência!`
          );
        }

        // Organic Backstage Interrupts
        let finalLedger = nextLedger;
        if (!justEnded) {
          const interrupt = pickBackstageInterrupt(nextLedger);
          if (interrupt) {
            const delta = interrupt.meterDelta ?? {};
            finalLedger = {
              ...nextLedger,
              triggeredInterruptIds: [
                ...nextLedger.triggeredInterruptIds,
                interrupt.id,
              ],
              headlineTicker: interrupt.headline,
              meters: {
                engajamento: clamp(
                  nextLedger.meters.engajamento + (delta.engajamento ?? 0),
                  0,
                  100
                ),
                romboBilhoes: clamp(
                  nextLedger.meters.romboBilhoes + (delta.romboBilhoes ?? 0),
                  0,
                  999
                ),
                hipocrisia: clamp(
                  nextLedger.meters.hipocrisia + (delta.hipocrisia ?? 0),
                  0,
                  100
                ),
                paciencia: clamp(
                  nextLedger.meters.paciencia + (delta.paciencia ?? 0),
                  0,
                  100
                ),
              },
            };

            window.setTimeout(() => {
              if (
                interrupt.source === "kaua_social" ||
                interrupt.source === "ifood_matcha" ||
                interrupt.source === "dce"
              ) {
                bentoSfx.playSocialPing();
              } else {
                bentoSfx.playBreakingAlert();
              }
              setTransientMood(interrupt.mood);
              setActiveInterrupt(interrupt);
              params.onSystemEvent(interrupt.chatSystemNote);
              if (params.isLive && params.onLiveInject) {
                params.onLiveInject(
                  interrupt.liveInstruction,
                  interrupt.liveCommentary
                );
              }
              if (interruptClearRef.current !== null) {
                window.clearTimeout(interruptClearRef.current);
              }
              interruptClearRef.current = window.setTimeout(() => {
                setActiveInterrupt(null);
              }, 9000);
            }, 900);
          }
        }

        ledgerRef.current = finalLedger;
        setLedger(finalLedger);

        if (justEnded) {
          const arch = classifyVisitorArchetype(finalLedger);
          setAchievements(
            saveAchievement({
              id: arch.id,
              title: arch.title,
              stamp: arch.stamp,
              scenarioId: finalLedger.scenarioId,
              achievedAt: params.nowLabel,
            })
          );
          if (finalLedger.endedReason === "bloqueado") {
            triggerBookShake();
          } else {
            bentoSfx.playBreakingAlert();
          }
          window.setTimeout(() => setShowSummary(true), 1200);
        }

        return { patch, ledger: finalLedger };
      } catch {
        return null;
      }
    },
    [setTransientMood, triggerBookShake, triggerObstruction]
  );

  const openManualSummary = useCallback(() => {
    const current = ledgerRef.current;
    const arch = classifyVisitorArchetype(current);
    setAchievements(
      saveAchievement({
        id: arch.id,
        title: arch.title,
        stamp: arch.stamp,
        scenarioId: current.scenarioId,
        achievedAt: new Date().toLocaleDateString("pt-BR"),
      })
    );
    setShowSummary(true);
  }, []);

  useEffect(() => {
    return () => {
      if (moodDecayRef.current !== null) window.clearTimeout(moodDecayRef.current);
      if (deltaClearRef.current !== null) window.clearTimeout(deltaClearRef.current);
      if (interruptClearRef.current !== null)
        window.clearTimeout(interruptClearRef.current);
      if (obstructIntervalRef.current !== null)
        window.clearInterval(obstructIntervalRef.current);
    };
  }, []);

  return {
    ledger,
    mood,
    lastDeltas,
    activeDocument,
    setActiveDocument,
    isBookShaking,
    obstructSecondsLeft,
    activeInterrupt,
    showSummary,
    setShowSummary,
    sfxMuted,
    achievements,
    setTransientMood,
    toggleSfxMute,
    resetForScenario,
    evaluateTurnWithDirector,
    openManualSummary,
  };
}
