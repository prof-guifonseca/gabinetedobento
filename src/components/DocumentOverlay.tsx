import { useEffect, useRef, useState } from "react";
import { Copy, Download, MessageSquareWarning, X } from "lucide-react";
import type { CabinetDocument } from "../shared/gameState";
import {
  downloadBlob,
  generateDocumentCard,
  shareImageNativeOrCopy,
} from "../utils/shareCardGenerator";

interface DocumentOverlayProps {
  document: CabinetDocument | null;
  onClose: () => void;
  onConfrontDocument?: (prompt: string) => void;
}

export function DocumentOverlay({
  document: doc,
  onClose,
  onConfrontDocument,
}: DocumentOverlayProps) {
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setShareFeedback(null);
    setBusy(false);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
  }, [doc?.id]);

  useEffect(() => {
    if (!doc) return;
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
  }, [doc, onClose]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  if (!doc) return null;

  const scheduleFeedbackClear = () => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      feedbackTimerRef.current = null;
      setShareFeedback(null);
    }, 2600);
  };

  const handleExport = async (mode: "copy" | "download") => {
    setBusy(true);
    try {
      const blob = await generateDocumentCard(doc);
      const filename = `gabinete-bento-${doc.action.type}-${doc.turn}.png`;
      if (mode === "download") {
        downloadBlob(blob, filename);
        setShareFeedback("PNG salvo!");
        scheduleFeedbackClear();
      } else {
        const result = await shareImageNativeOrCopy(
          blob,
          filename,
          "Ato da Liderança da Minoria — Gabinete do Bento",
          "Olha o que o Prof. Bento protocolou na Liderança da Minoria: https://gabinetedobento.pages.dev"
        );
        if (result !== "cancelled") {
          setShareFeedback(
            result === "shared"
              ? "Compartilhado!"
              : result === "copied"
              ? "Imagem copiada! Cole no WhatsApp."
              : "PNG salvo!"
          );
          scheduleFeedbackClear();
        }
      }
    } catch {
      setShareFeedback("Erro ao gerar PNG.");
      scheduleFeedbackClear();
    } finally {
      setBusy(false);
    }
  };

  if (doc.action.type === "postar_thread_x") {
    const thread = doc.action;
    return (
      <div
        className="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-label="Thread no X da Liderança da Minoria"
        onClick={onClose}
      >
        <div
          className="thread-card"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="icon-close-btn thread-close"
            onClick={onClose}
            aria-label="Fechar thread"
          >
            <X size={18} />
          </button>

          <span className="thread-kicker">
            🧵 FIO DE {thread.totalPosts} POSTS · PUBLICADO AGORA
          </span>

          <div className="thread-author">
            <strong>Prof. Bento Meirelles ✊🍵</strong>
            <span>
              {thread.handle} · Líder da Minoria · {doc.createdAt}
            </span>
          </div>

          <p className="thread-body">{thread.postInicial}</p>
          <p className="thread-tags">{thread.hashtags}</p>

          <div className="thread-metrics">
            <span>❤️ {thread.curtidas}</span>
            <span>🔁 4,1 mil</span>
            <span>💬 982 respostas</span>
          </div>

          {onConfrontDocument && (
            <button
              type="button"
              className="btn-confront-jabuti"
              onClick={() => {
                onConfrontDocument(
                  `Sério que você abriu uma thread de ${thread.totalPosts} posts no X sobre nossa conversa em vez de responder minha pergunta, deputado?!`
                );
                onClose();
              }}
            >
              <MessageSquareWarning size={14} />
              Confrontar o Bento sobre essa Thread!
            </button>
          )}

          <div className="paper-actions">
            <button
              type="button"
              className="btn-voice"
              disabled={busy}
              onClick={() => void handleExport("copy")}
            >
              <Copy size={15} />
              {shareFeedback || "Copiar p/ WhatsApp"}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => void handleExport("download")}
            >
              <Download size={15} />
              Baixar PNG
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Documento Oficial da Liderança da Minoria"
      onClick={onClose}
    >
      <div
        className="paper-document"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="paper-close-btn"
          onClick={onClose}
          aria-label="Fechar documento"
        >
          <X size={18} />
        </button>

        <div className="paper-masthead">
          <span>LIDERANÇA DA MINORIA · ANEXO II · BRASÍLIA - DF</span>
          <strong>
            {doc.action.type === "protocolar_nota_repudio"
              ? "NOTA DE REPÚDIO VEEMENTE"
              : "REQUERIMENTO DE GRUPO DE TRABALHO"}
          </strong>
          <small>
            Registro {doc.createdAt} · Turno {doc.turn} · Sátira 100% ficcional
          </small>
        </div>

        <div className="paper-body">
          {doc.action.type === "protocolar_nota_repudio" &&
            (() => {
              const nota = doc.action;
              return (
                <>
                  <div className="paper-stamp is-red">VEEMENTE!</div>
                  <p className="paper-mono">
                    PROTOCOLO: {nota.numero} · {nota.assinaturas} ASSINATURAS
                  </p>
                  <h4 className="paper-dossier-title">{nota.titulo}</h4>
                  <p className="paper-paragraph">
                    <strong>Alvo do repúdio:</strong> {nota.alvo}
                  </p>
                  <p className="paper-paragraph">{nota.texto}</p>

                  {onConfrontDocument && (
                    <button
                      type="button"
                      className="btn-confront-jabuti"
                      onClick={() => {
                        onConfrontDocument(
                          `Nota de repúdio com ${nota.assinaturas} assinaturas resolve algum problema real, professor, ou é só pro corte do YouTube?!`
                        );
                        onClose();
                      }}
                    >
                      <MessageSquareWarning size={14} />
                      Ironizar essa Nota de Repúdio!
                    </button>
                  )}
                </>
              );
            })()}

          {doc.action.type === "criar_gt_ministerio" &&
            (() => {
              const gt = doc.action;
              return (
                <>
                  <div className="paper-stamp is-red">EMISSÃO SOBERANA</div>
                  <p className="paper-mono">
                    PRAZO DO RELATÓRIO: {gt.prazoRelatorio.toUpperCase()}
                  </p>
                  <div className="paper-amount">
                    R$ {gt.custoBilhoes} BILHÕES
                  </div>
                  <p className="paper-paragraph">
                    <strong>Órgão proposto:</strong> {gt.nomeOrgao}
                  </p>

                  <div className="jabuti-box">
                    <span className="jabuti-label">
                      RESERVA DE VAGAS PARA EGRESSOS DE DCE:{" "}
                      {gt.vagasDce.toLocaleString("pt-BR")} CARGOS VITALÍCIOS
                    </span>
                    <p>{gt.objetivo}</p>
                    {onConfrontDocument && (
                      <button
                        type="button"
                        className="btn-confront-jabuti"
                        onClick={() => {
                          onConfrontDocument(
                            `Deputado, R$ ${gt.custoBilhoes} bilhões e ${gt.vagasDce} vagas vitalícias pra escrever relatório?! Quem paga esse rombo?!`
                          );
                          onClose();
                        }}
                      >
                        <MessageSquareWarning size={14} />
                        Cobrar a conta desse Rombo!
                      </button>
                    )}
                  </div>
                </>
              );
            })()}
        </div>

        <div className="paper-signature">
          <span>Dep. Prof. Bento Meirelles (PSA/RJ)</span>
          <small>Liderança da Minoria · Doutorando Perpétuo</small>
        </div>

        <div className="paper-actions">
          <button
            type="button"
            className="btn-paper-primary"
            disabled={busy}
            onClick={() => void handleExport("copy")}
          >
            <Copy size={15} />
            {shareFeedback || "Copiar p/ WhatsApp"}
          </button>
          <button
            type="button"
            className="btn-paper-secondary"
            disabled={busy}
            onClick={() => void handleExport("download")}
          >
            <Download size={15} />
            Baixar PNG
          </button>
        </div>
      </div>
    </div>
  );
}
