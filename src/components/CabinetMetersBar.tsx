import { useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Coffee,
  Flame,
  Landmark,
  TrendingUp,
} from "lucide-react";
import type { CabinetMeters, DramaticAct, ScenarioId } from "../shared/gameState";
import { SCENARIOS } from "../shared/scenarios";

interface CabinetMetersBarProps {
  scenarioId: ScenarioId;
  act: DramaticAct;
  meters: CabinetMeters;
  lastDeltas: Partial<CabinetMeters> | null;
}

const ACT_LABELS: Record<DramaticAct, string> = {
  1: "ATO I · CAFÉ ORGÂNICO",
  2: "ATO II · KIT OBSTRUÇÃO",
  3: "ATO III · LIVE VIRAL",
};

const ACT_SHORT: Record<DramaticAct, string> = {
  1: "ATO I",
  2: "ATO II",
  3: "ATO III",
};

function formatDelta(value: number | undefined, suffix = ""): string | null {
  if (!value) return null;
  return `${value > 0 ? "+" : ""}${value}${suffix}`;
}

export function CabinetMetersBar({
  scenarioId,
  act,
  meters,
  lastDeltas,
}: CabinetMetersBarProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const scenario = SCENARIOS[scenarioId] ?? SCENARIOS.livre;
  const hypAlert = meters.hipocrisia >= 65;
  const lowPatience = meters.paciencia <= 30;

  const deltaEng = formatDelta(lastDeltas?.engajamento, "%");
  const deltaRombo = formatDelta(lastDeltas?.romboBilhoes, "B");
  const deltaHip = formatDelta(lastDeltas?.hipocrisia, "%");
  const deltaPac = formatDelta(lastDeltas?.paciencia, "%");

  return (
    <section
      className={`meters-strip ${mobileExpanded ? "is-mobile-expanded" : ""}`}
      aria-label="Painel da Liderança da Minoria"
    >
      {/* Mobile ultra-compact single-line summary bar */}
      <div className="mobile-meters-compact">
        <span className={`act-chip is-act-${act}`}>{ACT_SHORT[act]}</span>
        <div className="mobile-meters-inline">
          <span className="mini-stat is-terracotta" title="Cortes / Bolha">
            <TrendingUp size={11} /> {meters.engajamento}%
          </span>
          <span className="mini-stat is-danger" title="Emissão Soberana / Rombo">
            <Landmark size={11} /> R${meters.romboBilhoes}B
          </span>
          <span className="mini-stat is-amber" title="Hipocrisia Exposta">
            <Coffee size={11} /> {meters.hipocrisia}%
          </span>
          <span className={`mini-stat ${lowPatience ? "is-danger" : "is-warm"}`} title="Paciência">
            <Flame size={11} /> {meters.paciencia}%
          </span>
        </div>
        <button
          type="button"
          className="mobile-meters-toggle"
          onClick={() => setMobileExpanded((v) => !v)}
          aria-expanded={mobileExpanded}
          aria-label={mobileExpanded ? "Recolher medidores" : "Expandir medidores e meta"}
        >
          {mobileExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {/* Full desktop bar (and expandable drawer on mobile) */}
      <div className="meters-full-body">
        <div className="meters-top-row">
          <span className={`act-chip is-act-${act}`}>{ACT_LABELS[act]}</span>
          <span className="mission-objective-line">
            <strong>{scenario.badge}:</strong> {scenario.objective}
          </span>
        </div>

        <div className="meters-grid">
          <div className="meter-cell">
            <div className="meter-label-row">
              <span className="meter-label">
                <TrendingUp size={13} />
                Cortes / Bolha
              </span>
              <span className="meter-value is-terracotta">
                {meters.engajamento}%
                {deltaEng && (
                  <em className={`delta-badge ${(lastDeltas?.engajamento ?? 0) > 0 ? "is-pos" : "is-neg"}`}>
                    {deltaEng}
                  </em>
                )}
              </span>
            </div>
            <div className="meter-track">
              <div
                className="meter-fill is-terracotta"
                style={{ width: `${meters.engajamento}%` }}
              />
            </div>
          </div>

          <div className={`meter-cell ${meters.romboBilhoes >= 180 ? "is-alert" : ""}`}>
            <div className="meter-label-row">
              <span className="meter-label">
                <Landmark size={13} />
                Emissão
              </span>
              <span className="meter-value is-danger">
                R$&nbsp;{meters.romboBilhoes}B
                {deltaRombo && <em className="delta-badge is-neg">{deltaRombo}</em>}
              </span>
            </div>
            <div className="meter-track">
              <div
                className="meter-fill is-danger"
                style={{ width: `${Math.min(100, Math.round((meters.romboBilhoes / 300) * 100))}%` }}
              />
            </div>
          </div>

          <div className={`meter-cell ${hypAlert ? "is-alert" : ""}`}>
            <div className="meter-label-row">
              <span className="meter-label">
                <Coffee size={13} />
                Hipocrisia
              </span>
              <span className="meter-value is-amber">
                {meters.hipocrisia}%
                {deltaHip && <em className="delta-badge is-amber">{deltaHip}</em>}
              </span>
            </div>
            <div className="meter-track">
              <div
                className="meter-fill is-amber"
                style={{ width: `${meters.hipocrisia}%` }}
              />
            </div>
          </div>

          <div className={`meter-cell ${lowPatience ? "is-alert" : ""}`}>
            <div className="meter-label-row">
              <span className="meter-label">
                {lowPatience ? <AlertTriangle size={13} /> : <Flame size={13} />}
                Paciência
              </span>
              <span className={`meter-value ${lowPatience ? "is-danger" : "is-warm"}`}>
                {meters.paciencia}%
                {deltaPac && (
                  <em className={`delta-badge ${(lastDeltas?.paciencia ?? 0) > 0 ? "is-pos" : "is-neg"}`}>
                    {deltaPac}
                  </em>
                )}
              </span>
            </div>
            <div className="meter-track">
              <div
                className={`meter-fill ${lowPatience ? "is-danger" : "is-warm"}`}
                style={{ width: `${meters.paciencia}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
