import type { CSSProperties } from "react";
import { FileText, Megaphone, Mic, MicOff, PhoneOff } from "lucide-react";
import type { AvatarMood, CabinetDocument } from "../shared/gameState";
import type { LiveConnectionState } from "../hooks/useGptLiveSession";

interface AvatarStageProps {
  mood: AvatarMood;
  status: LiveConnectionState;
  isSpeaking: boolean;
  isStandby: boolean;
  isMuted: boolean;
  isForceMuted: boolean;
  isBookShaking: boolean;
  obstructSecondsLeft: number;
  voiceLevel: number;
  inputLevel: number;
  remainingSeconds: number;
  error: string | null;
  documents: CabinetDocument[];
  onInspectDocument: (doc: CabinetDocument) => void;
  onStartLive: () => void;
  onStopLive: () => void;
  onToggleMute: () => void;
  onExtendSession: () => void;
}

const AVATAR_SOURCES: Record<AvatarMood, string> = {
  neutro: "/avatars/bento-neutro.jpg",
  falando: "/avatars/bento-falando.jpg",
  palestra: "/avatars/bento-palestra.jpg",
  crise: "/avatars/bento-crise.jpg",
  live: "/avatars/bento-live.jpg",
  matcha: "/avatars/bento-matcha.jpg",
};

const MOOD_LABELS: Record<AvatarMood, string> = {
  neutro: "Na Liderança",
  falando: "Problematizando",
  palestra: "Modo Palestra",
  crise: "Repúdio Veemente!",
  live: "Gravando Corte",
  matcha: "Descanso Laboral",
};

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function AvatarStage({
  mood,
  status,
  isSpeaking,
  isStandby,
  isMuted,
  isForceMuted,
  isBookShaking,
  obstructSecondsLeft,
  voiceLevel,
  inputLevel,
  remainingSeconds,
  error,
  documents,
  onInspectDocument,
  onStartLive,
  onStopLive,
  onToggleMute,
  onExtendSession,
}: AvatarStageProps) {
  const activeMood: AvatarMood =
    isSpeaking && mood === "neutro" ? "falando" : mood;

  const eqHeights = [0.45, 0.85, 1, 0.72, 0.92, 0.55].map((weight, i) => {
    const base = isSpeaking ? 5 : 3;
    const dynamic = isSpeaking
      ? Math.round(voiceLevel * 24 * weight + (i % 2) * 3)
      : 0;
    return Math.min(26, base + dynamic);
  });

  const viewportStyle = {
    "--voice-level": isSpeaking ? voiceLevel.toFixed(3) : "0",
  } as CSSProperties;

  return (
    <aside
      className={`panel-card avatar-stage ${isBookShaking ? "is-book-shaking" : ""}`}
      aria-label="Dep. Prof. Bento Meirelles"
    >
      <div className="stage-shell">
        <div
          className={`avatar-viewport ${isSpeaking ? "is-speaking" : ""}`}
          data-mood={activeMood}
          style={viewportStyle}
        >
          {(Object.keys(AVATAR_SOURCES) as AvatarMood[]).map((key) => {
            const isActive = activeMood === key;
            return (
              <img
                key={key}
                src={AVATAR_SOURCES[key]}
                alt={isActive ? "Dep. Prof. Bento Meirelles" : ""}
                aria-hidden={!isActive}
                fetchPriority={isActive ? "high" : "low"}
                decoding="async"
                className={`avatar-img ${isActive ? "is-active" : ""}`}
              />
            );
          })}

          <div className="avatar-vignette" />
          <div className="avatar-halo" />

          {/* Overlay de Estúdio / Liderança da Minoria */}
          <div className="stream-bug">
            <span
              className={`stream-dot ${
                status === "live" || activeMood === "live" ? "is-live" : ""
              }`}
            />
            <span>
              {status === "live"
                ? isStandby
                  ? "EM ESPERA · ANEXO II"
                  : "AO VIVO · CANAL DO MANDATO"
                : "LIDERANÇA DA MINORIA · ANEXO II"}
            </span>
            <span className="stream-mood-pill">{MOOD_LABELS[activeMood]}</span>
          </div>

          {/* Selo de Obstrução Regimental */}
          {obstructSecondsLeft > 0 && (
            <div className="obstruct-overlay" role="alert">
              <Megaphone size={22} />
              <strong>OBSTRUÇÃO REGIMENTAL · TEMPO DE LIDERANÇA</strong>
              <span>
                Prof. Bento palestrou por cima ({obstructSecondsLeft}s)...
              </span>
            </div>
          )}

          <div className="avatar-caption">
            <div>
              <p className="avatar-name">Prof. Bento Meirelles</p>
              <p className="avatar-role">Líder da Minoria · PSA/RJ</p>
            </div>
            <div className="eq-bars" aria-hidden="true">
              {eqHeights.map((h, idx) => (
                <span
                  key={idx}
                  className="eq-bar"
                  style={{
                    height: `${h}px`,
                    background:
                      activeMood === "crise"
                        ? "var(--danger)"
                        : activeMood === "matcha"
                        ? "var(--matcha)"
                        : activeMood === "palestra" || activeMood === "live"
                        ? "var(--amber)"
                        : "var(--terracotta)",
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="stage-controls">
          <div className="mobile-stage-meta">
            <div className="mobile-stage-id">
              <strong>Prof. Bento Meirelles</strong>
              <span>{MOOD_LABELS[activeMood]}</span>
            </div>
          </div>

          <div className="primary-cta-row">
            {status !== "live" ? (
              <button
                type="button"
                className="btn-voice"
                disabled={status === "connecting"}
                onClick={onStartLive}
              >
                <Mic size={16} />
                <span className="cta-desktop-label">
                  {status === "connecting"
                    ? "Entrando na Liderança..."
                    : "Falar ao vivo com o Bento"}
                </span>
                <span className="cta-mobile-label">
                  {status === "connecting" ? "Conectando..." : "Voz ao vivo"}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className={`btn-secondary ${isMuted ? "is-muted" : ""}`}
                  disabled={isForceMuted}
                  onClick={onToggleMute}
                  aria-pressed={isMuted}
                  aria-label={
                    isMuted ? "Ativar microfone" : "Silenciar microfone"
                  }
                >
                  {isMuted ? <MicOff size={16} /> : <Mic size={16} />}
                  {isForceMuted ? "Obstruído" : isMuted ? "Mutado" : "Mic"}
                </button>
                <button
                  type="button"
                  className="btn-voice is-danger"
                  onClick={onStopLive}
                >
                  <PhoneOff size={16} />
                  Encerrar
                </button>
              </>
            )}
          </div>

          {status === "live" && (
            <div className="live-footer-meta">
              <div className="mic-meter-row">
                <span>
                  {isForceMuted ? "OBSTR." : isMuted ? "MUDO" : "MIC"}
                </span>
                <div className="mic-meter-track">
                  <div
                    className="mic-meter-fill"
                    style={{
                      width: `${
                        isMuted
                          ? 0
                          : Math.min(100, Math.round(inputLevel * 100))
                      }%`,
                    }}
                  />
                </div>
                <span className="timer-inline">
                  {formatTimer(remainingSeconds)}
                </span>
                <button
                  type="button"
                  className="timer-extend"
                  onClick={onExtendSession}
                  aria-label="Estender chamada por 3 minutos"
                >
                  +3m
                </button>
              </div>
            </div>
          )}

          {/* Pasta de Atos da Liderança da Minoria */}
          {documents.length > 0 && (
            <div className="desk-folder">
              <span className="desk-folder-label">
                Atos da Minoria ({documents.length})
              </span>
              <div className="desk-folder-list">
                {documents.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    className="doc-pill-btn"
                    onClick={() => onInspectDocument(doc)}
                  >
                    <FileText size={13} />
                    {doc.action.type === "protocolar_nota_repudio"
                      ? "Nota de Repúdio"
                      : doc.action.type === "criar_gt_ministerio"
                      ? `GT · R$ ${doc.action.custoBilhoes}B`
                      : `Thread 1/${doc.action.totalPosts}`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && <div className="error-banner">{error}</div>}
        </div>
      </div>
    </aside>
  );
}
