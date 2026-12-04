import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected display error',
    };
  }

  componentDidCatch(error: unknown) {
    console.error('CKC UI ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-black px-4 text-white">
        <div className="w-full max-w-md rounded-2xl border border-white/15 bg-zinc-950 p-6 text-center shadow-2xl">
          <p className="font-mono-id text-[11px] uppercase tracking-[0.2em] text-amber-300">
            Chess Knight Club
          </p>
          <h2 className="mt-2 font-display text-xl font-bold text-white">
            Something went wrong displaying this view
          </h2>
          <p className="mt-2 text-xs text-zinc-400">
            {this.state.message || 'An unexpected error occurred.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full bg-white px-5 py-2 text-xs font-bold text-black hover:bg-zinc-200"
            >
              Reload Page
            </button>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/';
              }}
              className="rounded-full border border-white/20 px-5 py-2 text-xs font-semibold text-white hover:bg-white/10"
            >
              Go Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
