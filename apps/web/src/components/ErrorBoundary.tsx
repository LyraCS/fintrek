import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button.js';

type Props = { children: ReactNode };
type State = { hasError: boolean };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    console.error('UI render error:', error.name);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-xl border border-danger bg-surface p-8 text-center"
        >
          <h2 className="text-lg font-semibold text-danger">Terjadi kesalahan tampilan</h2>
          <p className="max-w-prose text-sm text-muted">
            Halaman ini mengalami kendala saat ditampilkan. Muat ulang halaman untuk mencoba lagi.
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              this.setState({ hasError: false });
              window.location.assign('/');
            }}
          >
            Kembali ke ringkasan
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
