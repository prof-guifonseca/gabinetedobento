import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyBackstageInterrupt,
  applyDirectorPatch,
  classifyVisitorArchetype,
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

function isValidAchievement(item: unknown): item is SavedAchievement {
  if (typeof item !== "object" || item === null) return false;
  const obj = item as Record<string, unknown>;
  return (
    typeof obj.id === "string" &&
    obj.id.trim().length > 0 &&
    typeof obj.title === "string" &&
    obj.title.trim().length > 0 &&
    typeof obj.stamp === "string" &&
    obj.stamp.trim().length > 0 &&
    typeof obj.achievedAt === "string" &&
    typeof obj.scenarioId === "string" &&
    obj.scenarioId in SCENARIOS
  );
}

function loadAchievements(): SavedAchievement[] {
  try {
    const raw = window.localStorage.getItem(ACHIEVEMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 30).filter(isValidAchievement).slice(0, 20);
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

  const sessionEpochRef = useRef<number>(0);
  const directorAbortRef = useRef<AbortController | null>(null);

  const moodDecayRef = useRef<number | null>(null);
  const deltaClearRef = useRef<number | null>(null);
  const bookShakeRef = useRef<number | null>(null);
  const interruptDelayRef = useRef<number | null>(null);
  const interruptClearRef = useRef<number | null>(null);
  const summaryTimerRef = useRef<number | null>(null);
  const obstructIntervalRef = useRef<number | null>(null);

  const clearAllTimers = useCallback(() => {
    if (moodDecayRef.current !== null) {
      window.clearTimeout(moodDecayRef.current);
      moodDecayRef.current = null;
    }
    if (deltaClearRef.current !== null) {
      window.clearTimeout(deltaClearRef.current);
      deltaClearRef.current = null;
    }
    if (bookShakeRef.current !== null) {
      window.clearTimeout(bookShakeRef.current);
      bookShakeRef.current = null;
    }
    if (interruptDelayRef.current !== null) {
      window.clearTimeout(interruptDelayRef.current);
      interruptDelayRef.current = null;
    }
    if (interruptClearRef.current !== null) {
      window.clearTimeout(interruptClearRef.current);
      interruptClearRef.current = null;
    }
    if (summaryTimerRef.current !== null) {
      window.clearTimeout(summaryTimerRef.current);
      summaryTimerRef.current = null;
    }
    if (obstructIntervalRef.current !== null) {
      window.clearInterval(obstructIntervalRef.current);
      obstructIntervalRef.current = null;
    }
  }, []);

  const scheduleMoodDecay = useCallback((nextMood: AvatarMood) => {
    if (moodDecayRef.current !== null) {
      window.clearTimeout(moodDecayRef.current);
      moodDecayRef.current = null;
    }
    if (nextMood === "neutro") return;
    moodDecayRef.current = window.setTimeout(() => {
      moodDecayRef.current = null;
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
    if (bookShakeRef.current !== null) {
      window.clearTimeout(bookShakeRef.current);
    }
    bookShakeRef.current = window.setTimeout(() => {
      bookShakeRef.current = null;
      setIsBookShaking(false);
    }, 680);
  }, []);

  const triggerObstruction = useCallback((seconds: number) => {
    bentoSfx.playMicObstruct();
    if (obstructIntervalRef.current !== null) {
      window.clearInterval(obstructIntervalRef.current);
      obstructIntervalRef.current = null;
    }
    const deadline = Date.now() + seconds * 1000;
    setObstructSecondsLeft(seconds);
    obstructIntervalRef.current = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setObstructSecondsLeft(left);
      if (left <= 0 && obstructIntervalRef.current !== null) {
        window.clearInterval(obstructIntervalRef.current);
        obstructIntervalRef.current = null;
      }
    }, 250);
  }, []);

  const showDeltasBriefly = useCallback((delta: Partial<CabinetMeters>) => {
    if (
      !Object.values(delta).some((v) => typeof v === "number" && v !== 0)
    ) {
      return;
    }
    setLastDeltas(delta);
    if (deltaClearRef.current !== null) {
      window.clearTimeout(deltaClearRef.current);
    }
    deltaClearRef.current = window.setTimeout(() => {
      deltaClearRef.current = null;
      setLastDeltas(null);
    }, 3400);
  }, []);

  const handleSessionEnded = useCallback(
    (endedLedger: SessionLedger, nowLabel: string, epoch: number) => {
      const arch = classifyVisitorArchetype(endedLedger);
      setAchievements(
        saveAchievement({
          id: arch.id,
          title: arch.title,
          stamp: arch.stamp,
          scenarioId: endedLedger.scenarioId,
          achievedAt: nowLabel,
        })
      );
      if (endedLedger.endedReason === "bloqueado") {
        triggerBookShake();
      } else {
        bentoSfx.playBreakingAlert();
      }
      if (summaryTimerRef.current !== null) {
        window.clearTimeout(summaryTimerRef.current);
      }
      summaryTimerRef.current = window.setTimeout(() => {
        summaryTimerRef.current = null;
        if (epoch !== sessionEpochRef.current) return;
        setShowSummary(true);
      }, 1200);
    },
    [triggerBookShake]
  );

  const toggleSfxMute = useCallback(() => {
    const next = !bentoSfx.isMuted();
    bentoSfx.setMuted(next);
    setSfxMuted(next);
  }, []);

  const resetForScenario = useCallback(
    (scenarioId: ScenarioId) => {
      sessionEpochRef.current += 1;
      if (directorAbortRef.current) {
        directorAbortRef.current.abort();
        directorAbortRef.current = null;
      }
      clearAllTimers();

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
    },
    [clearAllTimers]
  );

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
      const epoch = sessionEpochRef.current;
      const currentLedger = ledgerRef.current;

      const controller = new AbortController();
      directorAbortRef.current = controller;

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
          signal: controller.signal,
        });

        if (epoch !== sessionEpochRef.current) return null;
        if (!res.ok) return null;

        const data = (await res.json().catch(() => ({}))) as {
          patch?: unknown;
        };
        if (epoch !== sessionEpochRef.current || !data.patch) return null;

        const patch = sanitizeDirectorPatch(data.patch);
        const { nextLedger, firedAction, newDocument, justEnded } =
          applyDirectorPatch(
            ledgerRef.current,
            patch,
            params.assistantReply,
            params.nowLabel
          );

        ledgerRef.current = nextLedger;
        setLedger(nextLedger);
        setTransientMood(patch.mood);
        showDeltasBriefly(patch.meterDelta);

        // Tactile Minority Leadership Actions (Documents appear as inline clickable cards)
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
        } else if (firedAction.type === "criar_gt_ministerio" && newDocument) {
          bentoSfx.playStampNote();
        } else if (firedAction.type === "postar_thread_x" && newDocument) {
          bentoSfx.playSocialPing();
        }

        if (justEnded) {
          handleSessionEnded(nextLedger, params.nowLabel, epoch);
        } else {
          // Organic Backstage Interrupts — synchronized meters, act & outcome inside the 900ms epoch-guarded callback
          const interrupt = pickBackstageInterrupt(nextLedger);
          if (interrupt) {
            if (interruptDelayRef.current !== null) {
              window.clearTimeout(interruptDelayRef.current);
            }
            interruptDelayRef.current = window.setTimeout(() => {
              interruptDelayRef.current = null;
              if (epoch !== sessionEpochRef.current) return;
              const latest = ledgerRef.current;
              if (
                latest.endedReason ||
                latest.triggeredInterruptIds.includes(interrupt.id)
              ) {
                return;
              }

              const { nextLedger: afterInterrupt, justEnded: interruptEnded } =
                applyBackstageInterrupt(latest, interrupt);
              ledgerRef.current = afterInterrupt;
              setLedger(afterInterrupt);

              if (interrupt.meterDelta) {
                showDeltasBriefly(interrupt.meterDelta);
              }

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
                interruptClearRef.current = null;
                if (epoch !== sessionEpochRef.current) return;
                setActiveInterrupt(null);
              }, 9000);

              if (interruptEnded) {
                handleSessionEnded(afterInterrupt, params.nowLabel, epoch);
              }
            }, 900);
          }
        }

        return { patch, ledger: nextLedger, newDocument };
      } catch {
        return null;
      } finally {
        if (directorAbortRef.current === controller) {
          directorAbortRef.current = null;
        }
      }
    },
    [
      handleSessionEnded,
      setTransientMood,
      showDeltasBriefly,
      triggerBookShake,
      triggerObstruction,
    ]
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
      sessionEpochRef.current += 1;
      if (directorAbortRef.current) {
        directorAbortRef.current.abort();
        directorAbortRef.current = null;
      }
      clearAllTimers();
    };
  }, [clearAllTimers]);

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
