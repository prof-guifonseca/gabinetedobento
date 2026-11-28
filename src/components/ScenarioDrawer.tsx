import { useEffect } from "react";
import { Award, CheckCircle2, ExternalLink, X } from "lucide-react";
import type { ScenarioId } from "../shared/gameState";
import { SCENARIO_LIST } from "../shared/scenarios";
import type { SavedAchievement } from "../hooks/useCabinetGame";
import { bentoSfx } from "../audio/bentoSfx";

interface ScenarioDrawerProps {
  open: boolean;
  activeScenarioId: ScenarioId;
  achievements: SavedAchievement[];
  onSelectScenario: (id: ScenarioId) => void;
  onClose: () => void;
}

export function ScenarioDrawer({
  open,
  activeScenarioId,
  achievements,
  onSelectScenario,
  onClose,
}: ScenarioDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Crachás e Missões da Liderança da Minoria"
      onClick={onClose}
    >
      <div
        className="modal-card modal-wide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header-row is-sticky">
          <div>
            <p className="modal-kicker">
              LIDERANÇA DA MINORIA · ANEXO II · CRACHÁ DE ENTRADA
            </p>
            <h3>Escolha seu Papel na Plenária</h3>
          </div>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <p className="modal-desc">
          O Prof. Bento tem só 7 votos na bancada, mas compensa em obstrução,
          Nota de Repúdio, Grupos de Trabalho bilionários e cortes pro YouTube.
          Escolha sua missão:
        </p>

        <div className="scenario-grid">
          {SCENARIO_LIST.map((sc) => {
            const isActive = sc.id === activeScenarioId;
            return (
              <button
                key={sc.id}
                type="button"
                className={`scenario-card ${isActive ? "is-active" : ""}`}
                onClick={() => {
                  bentoSfx.playPaperTap();
                  onSelectScenario(sc.id);
                  onClose();
                }}
              >
                <div className="scenario-card-top">
                  <span className="scenario-badge">{sc.badge}</span>
                  {isActive && (
                    <span className="scenario-active-tag">
                      <CheckCircle2 size={13} /> Em curso
                    </span>
                  )}
                </div>
                <strong className="scenario-title">{sc.title}</strong>
                <p className="scenario-tagline">{sc.tagline}</p>
                <span className="scenario-goal">{sc.objective}</span>
              </button>
            );
          })}
        </div>

        {achievements.length > 0 && (
          <div className="achievements-shelf">
            <div className="achievements-title">
              <Award size={14} />
              <span>
                Selos Conquistados na Liderança ({achievements.length})
              </span>
            </div>
            <div className="achievements-chips">
              {achievements.slice(0, 6).map((ach) => (
                <span key={ach.id} className="achievement-chip">
                  {ach.stamp} · {ach.title}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="trinca-bar">
          <span className="trinca-label">QUARTETO CAÓTICO DA CÂMARA</span>
          <div className="trinca-links">
            <a
              href="https://gabinetedovava.pages.dev"
              target="_blank"
              rel="noreferrer"
              className="trinca-pill"
            >
              Gab. 412 · Dr. Vavá (Centrão) <ExternalLink size={11} />
            </a>
            <span className="trinca-pill is-current">
              Gab. 717 · Prof. Bento (Liderança da Minoria · Anexo II)
            </span>
            <a
              href="https://gabinetedaclarice.pages.dev"
              target="_blank"
              rel="noreferrer"
              className="trinca-pill"
            >
              Gab. 222 · Dep. Clarice (Costumes) <ExternalLink size={11} />
            </a>
            <a
              href="https://plenariocaotico.pages.dev"
              target="_blank"
              rel="noreferrer"
              className="trinca-pill"
              style={{ borderColor: "rgba(212, 164, 70, 0.7)", fontWeight: 700 }}
            >
              🏛️ Plenário Caótico · Debate dos 4 ao Vivo{" "}
              <ExternalLink size={11} />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
