import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Gabinete do Bento UI error:", error, info.componentStack);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="error-boundary-shell" role="alert">
          <div className="modal-card">
            <p className="modal-kicker">LIDERANÇA DA MINORIA · ANEXO II</p>
            <h3>Obstrução Técnica no Sinal do Gabinete</h3>
            <p className="modal-desc">
              Ocorreu uma falha inesperada na interface da plenária — coisa da
              infraestrutura privatizada, diria o Prof. Bento. Recarregue a
              página para retomar a sessão.
            </p>
            <button
              type="button"
              className="btn-voice"
              onClick={() => window.location.reload()}
            >
              Recarregar Gabinete
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
