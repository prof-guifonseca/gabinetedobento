import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_LIVE_VOICE,
  LIVE_OPENING_CUE,
  inferMoodFromText,
  type AvatarMood,
  type RecentTurn,
} from "../shared/persona";
import type { CabinetDocument, SessionLedger } from "../shared/gameState";

export type LiveConnectionState =
  | "idle"
  | "connecting"
  | "live"
  | "error";

export interface ChatEntry {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  source: "live" | "text";
  timestamp: string;
  mood?: AvatarMood;
  itemKey?: string;
  document?: CabinetDocument;
}

interface ConnectOptions {
  voice?: string;
  history?: RecentTurn[];
  ledger?: SessionLedger;
  openingCue?: string;
  accessCode?: string;
}

const SESSION_DURATION_SEC = 300;
const METER_INTERVAL_MS = 75;
const METER_DEADBAND = 0.03;

function formatNow(): string {
  return new Date().toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

async function waitForIceGathering(
  pc: RTCPeerConnection,
  timeoutMs = 2500,
  signal?: AbortSignal
): Promise<void> {
  if (pc.iceGatheringState === "complete" || signal?.aborted) return;

  await new Promise<void>((resolve) => {
    const finish = () => {
      window.clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", onStateChange);
      signal?.removeEventListener("abort", finish);
      resolve();
    };

    const timer = window.setTimeout(finish, timeoutMs);

    function onStateChange() {
      if (pc.iceGatheringState === "complete") {
        finish();
      }
    }

    pc.addEventListener("icegatheringstatechange", onStateChange);
    signal?.addEventListener("abort", finish, { once: true });
  });
}

export function useGptLiveSession(options: {
  onTranscriptDelta: (
    role: "user" | "assistant",
    delta: string,
    itemKey?: string,
    replaceFull?: boolean
  ) => void;
  onSystemEvent: (text: string) => void;
  onMoodHint: (mood: AvatarMood) => void;
  onLiveTurnComplete?: (userText: string, assistantText: string) => void;
  onUnauthorized?: () => void;
}) {
  const [status, setStatus] = useState<LiveConnectionState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isForceMuted, setIsForceMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isStandby, setIsStandby] = useState(false);
  const [outputLevel, setOutputLevel] = useState(0);
  const [inputLevel, setInputLevel] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(SESSION_DURATION_SEC);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const deadlineRef = useRef<number>(0);
  const forceMuteTimerRef = useRef<number | null>(null);
  const speakingHoldRef = useRef<number>(0);
  const userMutedPrefRef = useRef<boolean>(false);
  const openingCueRef = useRef<string>(LIVE_OPENING_CUE);

  const connectAttemptRef = useRef<number>(0);
  const connectAbortRef = useRef<AbortController | null>(null);

  const lastMeterEmitRef = useRef<number>(0);
  const lastEmittedInputRef = useRef<number>(0);
  const lastEmittedOutputRef = useRef<number>(0);
  const lastEmittedSpeakingRef = useRef<boolean>(false);

  const lastUserUtteranceRef = useRef<string>("");
  const activeUserKeyRef = useRef<string | null>(null);
  const currentAssistantUtteranceRef = useRef<string>("");
  const inputDeltaItemIdsRef = useRef<Set<string>>(new Set());
  const turnFlushTimerRef = useRef<number | null>(null);

  const callbacksRef = useRef(options);
  callbacksRef.current = options;

  const flushCompletedLiveTurn = useCallback(() => {
    if (turnFlushTimerRef.current !== null) {
      window.clearTimeout(turnFlushTimerRef.current);
      turnFlushTimerRef.current = null;
    }
    const assistantText = currentAssistantUtteranceRef.current.trim();
    if (assistantText.length < 8) return;
    const userText = lastUserUtteranceRef.current.trim();
    currentAssistantUtteranceRef.current = "";
    lastUserUtteranceRef.current = "";
    callbacksRef.current.onLiveTurnComplete?.(userText, assistantText);
  }, []);

  const cleanup = useCallback(() => {
    connectAttemptRef.current += 1;
    if (connectAbortRef.current) {
      connectAbortRef.current.abort();
      connectAbortRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    deadlineRef.current = 0;
    if (forceMuteTimerRef.current !== null) {
      window.clearTimeout(forceMuteTimerRef.current);
      forceMuteTimerRef.current = null;
    }
    if (turnFlushTimerRef.current !== null) {
      window.clearTimeout(turnFlushTimerRef.current);
      turnFlushTimerRef.current = null;
    }
    if (dcRef.current) {
      try {
        dcRef.current.onmessage = null;
        dcRef.current.close();
      } catch {
        // ignore
      }
      dcRef.current = null;
    }
    if (pcRef.current) {
      try {
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.ontrack = null;
        pcRef.current.close();
      } catch {
        // ignore
      }
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.srcObject = null;
      audioElRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    userMutedPrefRef.current = false;
    lastMeterEmitRef.current = 0;
    lastEmittedInputRef.current = 0;
    lastEmittedOutputRef.current = 0;
    lastEmittedSpeakingRef.current = false;
    lastUserUtteranceRef.current = "";
    activeUserKeyRef.current = null;
    currentAssistantUtteranceRef.current = "";
    inputDeltaItemIdsRef.current.clear();
    setIsMuted(false);
    setIsForceMuted(false);
    setIsSpeaking(false);
    setIsStandby(false);
    setOutputLevel(0);
    setInputLevel(0);
    setRemainingSeconds(SESSION_DURATION_SEC);
  }, []);

  const disconnect = useCallback(
    (reason?: string) => {
      cleanup();
      setStatus("idle");
      if (reason) {
        callbacksRef.current.onSystemEvent(reason);
      }
    },
    [cleanup]
  );

  const sendDataEvent = useCallback((payload: Record<string, unknown>): boolean => {
    const dc = dcRef.current;
    if (!dc || dc.readyState !== "open") return false;
    try {
      dc.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }, []);

  const connect = useCallback(
    async ({
      voice = DEFAULT_LIVE_VOICE,
      history = [],
      ledger,
      openingCue = LIVE_OPENING_CUE,
      accessCode,
    }: ConnectOptions = {}) => {
      cleanup();
      const attemptId = ++connectAttemptRef.current;
      const abortController = new AbortController();
      connectAbortRef.current = abortController;

      let localAudioCtx: AudioContext | null = null;
      let localStream: MediaStream | null = null;
      let localPc: RTCPeerConnection | null = null;
      let localAudioEl: HTMLAudioElement | null = null;

      const teardownLocal = () => {
        if (localPc) {
          try {
            localPc.onconnectionstatechange = null;
            localPc.ontrack = null;
            localPc.close();
          } catch {
            // ignore
          }
          localPc = null;
        }
        if (localStream) {
          for (const track of localStream.getTracks()) {
            track.stop();
          }
          localStream = null;
        }
        if (localAudioEl) {
          localAudioEl.pause();
          localAudioEl.srcObject = null;
          localAudioEl = null;
        }
        if (localAudioCtx) {
          localAudioCtx.close().catch(() => {});
          localAudioCtx = null;
        }
      };

      const isStale = () =>
        attemptId !== connectAttemptRef.current || abortController.signal.aborted;

      setError(null);
      setStatus("connecting");
      openingCueRef.current = openingCue;

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const audioCtx = new AudioCtx();
        localAudioCtx = audioCtx;
        await audioCtx.resume().catch(() => {});
        if (isStale()) {
          teardownLocal();
          return;
        }
        audioCtxRef.current = audioCtx;

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        localStream = stream;
        if (isStale()) {
          teardownLocal();
          return;
        }
        localStreamRef.current = stream;

        const inSource = audioCtx.createMediaStreamSource(stream);
        const inAnalyser = audioCtx.createAnalyser();
        inAnalyser.fftSize = 256;
        inSource.connect(inAnalyser);

        let outAnalyser: AnalyserNode | null = null;

        const pc = new RTCPeerConnection();
        localPc = pc;
        pcRef.current = pc;

        for (const track of stream.getTracks()) {
          pc.addTrack(track, stream);
        }

        const audioEl = document.createElement("audio");
        audioEl.autoplay = true;
        audioEl.setAttribute("playsinline", "true");
        localAudioEl = audioEl;
        audioElRef.current = audioEl;

        pc.ontrack = (event) => {
          if (pcRef.current !== pc) return;
          const remoteStream = event.streams[0];
          if (!remoteStream) return;
          audioEl.srcObject = remoteStream;
          audioEl.play().catch(() => {});
          try {
            const outSource = audioCtx.createMediaStreamSource(remoteStream);
            outAnalyser = audioCtx.createAnalyser();
            outAnalyser.fftSize = 256;
            outAnalyser.smoothingTimeConstant = 0.65;
            outSource.connect(outAnalyser);
          } catch {
            // fallback
          }
        };

        pc.onconnectionstatechange = () => {
          if (pcRef.current !== pc) return;
          if (
            pc.connectionState === "failed" ||
            pc.connectionState === "closed"
          ) {
            cleanup();
            setStatus("idle");
            setIsStandby(false);
          }
        };

        const inBuf = new Uint8Array(inAnalyser.frequencyBinCount);
        const outTimeBuf = new Uint8Array(128);
        const outFreqBuf = new Uint8Array(128);

        const meterLoop = () => {
          if (pcRef.current !== pc) return;

          const now = performance.now();
          if (now - lastMeterEmitRef.current >= METER_INTERVAL_MS) {
            lastMeterEmitRef.current = now;

            inAnalyser.getByteTimeDomainData(inBuf);
            let inSum = 0;
            for (let i = 0; i < inBuf.length; i++) {
              const v = (inBuf[i] - 128) / 128;
              inSum += v * v;
            }
            const nextIn = Math.min(1, Math.sqrt(inSum / inBuf.length) * 3.8);
            if (
              Math.abs(nextIn - lastEmittedInputRef.current) >= METER_DEADBAND ||
              (nextIn < 0.01 && lastEmittedInputRef.current !== 0)
            ) {
              const roundedIn = nextIn < 0.01 ? 0 : nextIn;
              lastEmittedInputRef.current = roundedIn;
              setInputLevel(roundedIn);
            }

            if (outAnalyser) {
              outAnalyser.getByteTimeDomainData(outTimeBuf);
              outAnalyser.getByteFrequencyData(outFreqBuf);

              let outSum = 0;
              for (let i = 0; i < outTimeBuf.length; i++) {
                const v = (outTimeBuf[i] - 128) / 128;
                outSum += v * v;
              }
              const rms = Math.sqrt(outSum / outTimeBuf.length) * 4.2;

              let voiceBandSum = 0;
              const startBin = 2;
              const endBin = Math.min(26, outFreqBuf.length);
              for (let i = startBin; i < endBin; i++) {
                voiceBandSum += outFreqBuf[i] / 255;
              }
              const voiceBand = voiceBandSum / Math.max(1, endBin - startBin);
              const blended = Math.min(1, rms * 0.65 + voiceBand * 0.55);

              if (
                Math.abs(blended - lastEmittedOutputRef.current) >= METER_DEADBAND ||
                (blended < 0.01 && lastEmittedOutputRef.current !== 0)
              ) {
                const roundedOut = blended < 0.01 ? 0 : blended;
                lastEmittedOutputRef.current = roundedOut;
                setOutputLevel(roundedOut);
              }

              let nextSpeaking = lastEmittedSpeakingRef.current;
              if (blended > 0.055) {
                speakingHoldRef.current = now + 280;
                nextSpeaking = true;
              } else if (now > speakingHoldRef.current) {
                nextSpeaking = false;
              }
              if (nextSpeaking !== lastEmittedSpeakingRef.current) {
                lastEmittedSpeakingRef.current = nextSpeaking;
                setIsSpeaking(nextSpeaking);
              }
            }
          }

          rafRef.current = requestAnimationFrame(meterLoop);
        };
        rafRef.current = requestAnimationFrame(meterLoop);

        const dc = pc.createDataChannel("oai-events");
        dcRef.current = dc;

        dc.onmessage = (event) => {
          if (dcRef.current !== dc) return;
          try {
            const msg = JSON.parse(event.data) as Record<string, unknown>;
            const type = String(msg.type ?? "");
            const itemKey =
              String(
                msg.item_id ?? msg.response_id ?? msg.utterance_id ?? ""
              ) || undefined;

            if (type === "session.started") {
              setStatus("live");
              setIsStandby(false);
              callbacksRef.current.onSystemEvent(
                "Microfone de estúdio aberto — fale à vontade ou interrompa o Prof. Bento."
              );
              sendDataEvent({
                type: "session.commentary.append",
                event_id: makeId("open"),
                delegation_id: null,
                content: openingCueRef.current,
              });
              return;
            }

            if (type === "session.paused") {
              setIsStandby(true);
              return;
            }

            if (type === "session.resumed") {
              setIsStandby(false);
              return;
            }

            if (
              type === "session.output_transcript.delta" ||
              type === "response.audio_transcript.delta" ||
              type === "response.output_audio_transcript.delta"
            ) {
              const delta = String(msg.delta ?? "");
              if (delta) {
                setIsStandby(false);
                currentAssistantUtteranceRef.current += delta;
                callbacksRef.current.onTranscriptDelta(
                  "assistant",
                  delta,
                  itemKey ? `ast-${itemKey}` : undefined,
                  false
                );

                const inferred = inferMoodFromText(
                  currentAssistantUtteranceRef.current,
                  "falando"
                );
                if (inferred !== "falando") {
                  callbacksRef.current.onMoodHint(inferred);
                }

                if (turnFlushTimerRef.current !== null) {
                  window.clearTimeout(turnFlushTimerRef.current);
                }
                turnFlushTimerRef.current = window.setTimeout(
                  flushCompletedLiveTurn,
                  1800
                );
              }
              return;
            }

            if (
              type === "session.output_transcript.done" ||
              type === "response.audio_transcript.done" ||
              type === "response.output_audio_transcript.done" ||
              type === "response.done"
            ) {
              if (
                typeof msg.transcript === "string" &&
                msg.transcript.trim() &&
                !currentAssistantUtteranceRef.current.trim()
              ) {
                currentAssistantUtteranceRef.current = msg.transcript.trim();
                callbacksRef.current.onTranscriptDelta(
                  "assistant",
                  msg.transcript.trim(),
                  itemKey ? `ast-${itemKey}` : undefined,
                  true
                );
              }
              flushCompletedLiveTurn();
              return;
            }

            if (
              type === "session.input_transcript.delta" ||
              type === "conversation.item.input_audio_transcription.delta"
            ) {
              const delta = String(msg.delta ?? "");
              if (delta) {
                setIsStandby(false);
                const resolvedKey = itemKey
                  ? `usr-${itemKey}`
                  : activeUserKeyRef.current || makeId("usr-live");
                if (activeUserKeyRef.current !== resolvedKey) {
                  activeUserKeyRef.current = resolvedKey;
                  lastUserUtteranceRef.current = "";
                }
                inputDeltaItemIdsRef.current.add(resolvedKey);
                lastUserUtteranceRef.current += delta;
                callbacksRef.current.onTranscriptDelta(
                  "user",
                  delta,
                  resolvedKey,
                  false
                );
              }
              return;
            }

            if (
              type === "session.input_transcript.done" ||
              type === "conversation.item.input_audio_transcription.completed"
            ) {
              const transcript = String(msg.transcript ?? "").trim();
              const resolvedKey = itemKey
                ? `usr-${itemKey}`
                : activeUserKeyRef.current || makeId("usr-live");
              activeUserKeyRef.current = null;
              if (transcript) {
                lastUserUtteranceRef.current = transcript;
                const hadDeltas = inputDeltaItemIdsRef.current.has(resolvedKey);
                inputDeltaItemIdsRef.current.delete(resolvedKey);
                callbacksRef.current.onTranscriptDelta(
                  "user",
                  transcript,
                  resolvedKey,
                  hadDeltas
                );
              }
              return;
            }

            if (type === "error" || type === "session.error") {
              setError(
                "Instabilidade na chamada de voz ao vivo. Tente reconectar."
              );
            }
          } catch {
            // ignore non-JSON frames
          }
        };

        const offer = await pc.createOffer();
        if (isStale()) {
          teardownLocal();
          return;
        }
        await pc.setLocalDescription(offer);
        if (isStale()) {
          teardownLocal();
          return;
        }
        await waitForIceGathering(pc, 2500, abortController.signal);
        if (isStale()) {
          teardownLocal();
          return;
        }

        const localSdp = pc.localDescription?.sdp || offer.sdp;
        if (!localSdp) {
          throw new Error("Não foi possível iniciar a conexão WebRTC.");
        }

        const res = await fetch("/api/live/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sdp: localSdp,
            voice,
            history,
            ledger,
            accessCode,
          }),
          signal: abortController.signal,
        });
        if (isStale()) {
          teardownLocal();
          return;
        }

        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
          transport?: { sdp?: string };
        };
        if (isStale()) {
          teardownLocal();
          return;
        }

        if (res.status === 401) {
          try {
            window.sessionStorage.removeItem("gabinete_bento_code");
          } catch {
            // ignore storage errors
          }
          cleanup();
          setStatus("idle");
          setError("Senha de gabinete inválida.");
          callbacksRef.current.onUnauthorized?.();
          return;
        }

        if (!res.ok || !data.transport?.sdp) {
          throw new Error(
            data.error || `Falha HTTP ${res.status} ao conectar voz.`
          );
        }

        await pc.setRemoteDescription({
          type: "answer",
          sdp: data.transport.sdp,
        });
        if (isStale()) {
          teardownLocal();
          return;
        }

        setStatus("live");
        deadlineRef.current = Date.now() + SESSION_DURATION_SEC * 1000;
        setRemainingSeconds(SESSION_DURATION_SEC);

        timerRef.current = window.setInterval(() => {
          if (pcRef.current !== pc) return;
          const left = Math.max(
            0,
            Math.ceil((deadlineRef.current - Date.now()) / 1000)
          );
          if (left <= 0) {
            disconnect(
              "Sessão de voz pausada após 5 minutos. Clique em 'Falar ao vivo com o Bento' para retomar."
            );
            return;
          }
          setRemainingSeconds(left);
        }, 1000);
      } catch (err) {
        if (
          isStale() ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          teardownLocal();
          return;
        }
        cleanup();
        const message =
          err instanceof DOMException && err.name === "NotAllowedError"
            ? "Permissão de microfone negada. Você pode liberar o microfone ou conversar digitando ao lado."
            : err instanceof Error
            ? err.message
            : "Erro desconhecido ao abrir chamada de voz.";
        setError(message);
        setStatus("error");
      }
    },
    [cleanup, disconnect, flushCompletedLiveTurn, sendDataEvent]
  );

  const toggleMute = useCallback(() => {
    if (isForceMuted) return;
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !userMutedPrefRef.current;
    userMutedPrefRef.current = next;
    for (const track of stream.getAudioTracks()) {
      track.enabled = !next;
    }
    setIsMuted(next);
  }, [isForceMuted]);

  /** Bloqueia o microfone do visitante durante Obstrução Regimental / Tempo de Liderança */
  const forceMuteFor = useCallback((seconds: number) => {
    const stream = localStreamRef.current;
    setIsForceMuted(true);
    setIsMuted(true);
    if (stream) {
      for (const track of stream.getAudioTracks()) {
        track.enabled = false;
      }
    }

    if (forceMuteTimerRef.current !== null) {
      window.clearTimeout(forceMuteTimerRef.current);
    }

    forceMuteTimerRef.current = window.setTimeout(() => {
      forceMuteTimerRef.current = null;
      setIsForceMuted(false);
      const restoreMuted = userMutedPrefRef.current;
      setIsMuted(restoreMuted);
      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getAudioTracks()) {
          track.enabled = !restoreMuted;
        }
      }
    }, Math.max(2000, seconds * 1000));
  }, []);

  const extendSession = useCallback(() => {
    const now = Date.now();
    const base = Math.max(now, deadlineRef.current);
    const nextDeadline = Math.min(now + 600_000, base + 180_000);
    deadlineRef.current = nextDeadline;
    setRemainingSeconds(Math.max(0, Math.ceil((nextDeadline - now) / 1000)));
  }, []);

  const sendLiveTextMessage = useCallback(
    (text: string): boolean => {
      const sent = sendDataEvent({
        type: "session.commentary.append",
        event_id: makeId("txt-comm"),
        delegation_id: null,
        content: `O visitante acabou de dizer na sua frente na Liderança da Minoria: "${text}". Responda agora em voz alta (1 a 2 frases curtas, ~180 caracteres), 100% no personagem Prof. Bento sem prudência fiscal.`,
      });
      if (sent) {
        lastUserUtteranceRef.current = text;
        setIsStandby(false);
      }
      return sent;
    },
    [sendDataEvent]
  );

  const injectLiveEvent = useCallback(
    (instruction: string, commentary?: string): boolean => {
      const ok1 = sendDataEvent({
        type: "session.instructions.append",
        event_id: makeId("dir-inst"),
        content: instruction.slice(0, 900),
      });
      const ok2 = commentary
        ? sendDataEvent({
            type: "session.commentary.append",
            event_id: makeId("dir-comm"),
            delegation_id: null,
            content: commentary.slice(0, 500),
          })
        : false;
      return ok1 || ok2;
    },
    [sendDataEvent]
  );

  useEffect(() => {
    return () => cleanup();
  }, [cleanup]);

  return {
    status,
    error,
    isMuted,
    isForceMuted,
    isSpeaking,
    isStandby,
    outputLevel,
    inputLevel,
    remainingSeconds,
    connect,
    disconnect,
    toggleMute,
    forceMuteFor,
    extendSession,
    sendLiveTextMessage,
    injectLiveEvent,
  };
}

export { formatNow, makeId };
