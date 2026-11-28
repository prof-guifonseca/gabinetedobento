import { useEffect, useRef, useState } from "react";
import { Copy, Download, ExternalLink, FileText, RotateCcw, X } from "lucide-react";
import {
  classifyVisitorArchetype,
  type CabinetDocument,
  type SessionLedger,
} from "../shared/gameState";
import { SCENARIOS } from "../shared/scenarios";
import {
  downloadBlob,
  generateDossierCard,
  shareImageNativeOrCopy,
} from "../utils/shareCardGenerator";

interface SessionSummaryModalProps {
  open: boolean;
  ledger: SessionLedger;
  onClose: () => void;
  onRestart: () => void;
  onInspectDocument: (doc: CabinetDocument) => void;
}

export function SessionSummaryModal({
  open,
  ledger,
  onClose,
  onRestart,
  onInspectDocument,
}: SessionSummaryModalProps) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const statusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) {
      setStatusMsg(null);
      setBusy(false);
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
        statusTimerRef.current = null;
      }
      return;
    }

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

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  if (!open) return null;

  const arch = classifyVisitorArchetype(ledger);
  const scenario = SCENARIOS[ledger.scenarioId] ?? SCENARIOS.livre;
  const modalHeadline =
    ledger.endedTitle && ledger.endedTitle !== arch.title
      ? ledger.endedTitle
      : "Resumo da Plenária";

  const scheduleStatusClear = () => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      statusTimerRef.current = null;
      setStatusMsg(null);
    }, 2600);
  };

  const handleShare = async (mode: "copy" | "download") => {
    setBusy(true);
    try {
      const blob = await generateDossierCard(ledger);
      const filename = `boletim-gabinete-bento-${ledger.scenarioId}.png`;
      if (mode === "download") {
        downloadBlob(blob, filename);
        setStatusMsg("Boletim PNG salvo!");
        scheduleStatusClear();
      } else {
        const res = await shareImageNativeOrCopy(
          blob,
          filename,
          `Boletim da Liderança da Minoria — ${arch.title}`,
          `Saí do Gabinete do Bento como "${arch.title}" (Rombo: R$ ${ledger.meters.romboBilhoes}B)! Testa lá: https://gabinetedobento.pages.dev`
        );
        if (res !== "cancelled") {
          setStatusMsg(
            res === "shared"
              ? "Boletim compartilhado!"
              : res === "copied"
              ? "Card copiado! Cole no WhatsApp."
              : "Boletim PNG salvo!"
          );
          scheduleStatusClear();
        }
      }
    } catch {
      setStatusMsg("Erro ao gerar PNG.");
      scheduleStatusClear();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Boletim da Plenária"
      onClick={onClose}
    >
      <div
        className="modal-card modal-wide summary-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header-row is-sticky">
          <div>
            <p className="modal-kicker">
              BOLETIM DA LIDERANÇA DA MINORIA · {scenario.title.toUpperCase()}
            </p>
            <h3>{modalHeadline}</h3>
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

        <div className="archetype-banner">
          <div>
            <span className="archetype-stamp">{arch.stamp}</span>
            <h4>{arch.title}</h4>
            <p>{ledger.endedSummary || arch.subtitle}</p>
          </div>
        </div>

        <div className="summary-stats-grid">
          <div className="summary-stat">
            <span>Cortes / Bolha</span>
            <strong>{ledger.meters.engajamento}%</strong>
          </div>
          <div className="summary-stat">
            <span>Emissão Soberana</span>
            <strong className="nowrap-val">
              R$&nbsp;{ledger.meters.romboBilhoes}B
            </strong>
          </div>
          <div className="summary-stat">
            <span>Hipocrisia Exposta</span>
            <strong>{ledger.meters.hipocrisia}%</strong>
          </div>
          <div className="summary-stat">
            <span>Atos da Minoria</span>
            <strong>{ledger.documents.length}</strong>
          </div>
        </div>

        {ledger.bestQuote && (
          <blockquote className="summary-quote">
            <span>Corte de Destaque da Plenária</span>
            <p>&ldquo;{ledger.bestQuote.text}&rdquo;</p>
          </blockquote>
        )}

        {ledger.documents.length > 0 && (
          <div className="summary-docs">
            <span className="summary-docs-label">
              Atos protocolados nesta audiência ({ledger.documents.length}):
            </span>
            <div className="summary-docs-row">
              {ledger.documents.map((doc) => (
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

        <div className="summary-actions">
          <button
            type="button"
            className="btn-voice"
            disabled={busy}
            onClick={() => void handleShare("copy")}
          >
            <Copy size={15} />
            {statusMsg || "Copiar PNG"}
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => void handleShare("download")}
          >
            <Download size={15} />
            Baixar PNG
          </button>
          <button
            type="button"
            className="btn-secondary is-full-mobile"
            onClick={() => {
              onClose();
              onRestart();
            }}
          >
            <RotateCcw size={15} />
            Nova Plenária
          </button>
        </div>

        <div className="trinca-bar">
          <span className="trinca-label">QUARTETO CAÓTICO DA CÂMARA</span>
          <div className="trinca-links">
            <a
              href="https://gabinetedovava.pages.dev"
              target="_blank"
              rel="noreferrer"
              className="trinca-pill"
            >
              Gab. 412 · Dr. Vavá <ExternalLink size={11} />
            </a>
            <a
              href="https://gabinetedaclarice.pages.dev"
              target="_blank"
              rel="noreferrer"
              className="trinca-pill"
            >
              Gab. 222 · Dep. Clarice <ExternalLink size={11} />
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
