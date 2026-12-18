import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

import { Button } from '@/components/ui/Button';

type ErrorBoundaryProps = {
  children: ReactNode;
};

type ErrorBoundaryState = {
  hasError: boolean;
};

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (import.meta.env.DEV) {
      console.error('[ErrorBoundary]', error, info.componentStack);
    }
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false });
    window.location.assign('/');
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-app-bg px-4 py-10 text-app-text">
        <div className="w-full max-w-md rounded-2xl border border-app-border bg-app-surface p-6 text-center shadow-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-400">
            <AlertTriangle aria-hidden="true" className="h-6 w-6" />
          </div>

          <h1 className="mt-4 text-lg font-semibold text-app-text">
            Algo deu errado por aqui
          </h1>

          <p className="mt-2 text-sm text-app-muted">
            Ocorreu um erro inesperado ao exibir esta tela. Seus dados continuam
            seguros — tente recarregar ou voltar para o início.
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Button
              type="button"
              onClick={this.handleReload}
              leftIcon={<RotateCcw aria-hidden="true" className="h-4 w-4" />}
            >
              Recarregar página
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={this.handleGoHome}
              leftIcon={<Home aria-hidden="true" className="h-4 w-4" />}
            >
              Voltar ao início
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
