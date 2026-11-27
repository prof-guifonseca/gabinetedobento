import { AlertTriangle, Coffee, Flame, Landmark, TrendingUp } from "lucide-react";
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
  const scenario = SCENARIOS[scenarioId] ?? SCENARIOS.livre;
  const hypAlert = meters.hipocrisia >= 65;
  const lowPatience = meters.paciencia <= 30;

  const deltaEng = formatDelta(lastDeltas?.engajamento, "%");
  const deltaRombo = formatDelta(lastDeltas?.romboBilhoes, "B");
  const deltaHip = formatDelta(lastDeltas?.hipocrisia, "%");
  const deltaPac = formatDelta(lastDeltas?.paciencia, "%");

  return (
    <section className="meters-strip" aria-label="Painel da Liderança da Minoria">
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
              Emissão / Rombo
            </span>
            <span className="meter-value is-danger">
              R$ {meters.romboBilhoes}B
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
    </section>
  );
}
