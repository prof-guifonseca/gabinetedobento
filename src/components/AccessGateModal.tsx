import { useState, type FormEvent } from "react";
import { Lock } from "lucide-react";

interface AccessGateModalProps {
  open: boolean;
  onSubmit: (code: string) => void;
}

export function AccessGateModal({ open, onSubmit }: AccessGateModalProps) {
  const [code, setCode] = useState("");

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    onSubmit(code.trim());
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <form className="modal-card" onSubmit={handleSubmit}>
        <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Lock size={18} color="var(--amber)" />
          Acesso ao Gabinete
        </h3>
        <p>
          Esta sessão do Gabinete do Bento exige a senha de acesso
          para abrir chamada de voz ou enviar mensagens.
        </p>
        <input
          type="password"
          className="chat-input"
          placeholder="Digite a senha do gabinete..."
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
        />
        <button type="submit" className="btn-voice" disabled={!code.trim()}>
          Entrar no Gabinete
        </button>
      </form>
    </div>
  );
}
