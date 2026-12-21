import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected display error.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught render error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto flex min-h-[55vh] max-w-lg flex-col items-center justify-center px-6 py-20 text-center">
          <div className="flex h-11 w-11 items-center justify-center border border-rose-500/40 bg-[#220D10] text-rose-200">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h2 className="mt-5 font-display text-3xl font-medium text-white">
            {this.props.fallbackTitle || 'Something went wrong loading this view'}
          </h2>
          <p className="mt-2 text-sm text-[#A3A3A3]">
            {this.state.message || 'Please reload this section or return to the homepage.'}
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="inline-flex items-center gap-2 border border-[#FACC15] bg-[#FACC15] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.1em] text-[#0A0A0A] transition hover:bg-[#FDE047] hover:border-[#FDE047] hover:text-[#0A0A0A]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Try again
            </button>
            <a
              href="/"
              className="border border-[#3A3A3A] bg-[#121212] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.1em] text-white transition hover:border-[#D4AF37]/60"
            >
              Return home
            </a>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
