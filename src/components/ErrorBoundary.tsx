import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(readable);
      if (parsed?.error) readable = parsed.error;
    } catch {
      // keep plain message
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="min-h-screen qm-canvas flex items-center justify-center p-6">
        <div className="qm-card max-w-md w-full p-7 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FB7185] text-[#1C040A] border-2 border-[var(--qm-border)] flex items-center justify-center">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[var(--qm-heading)]">Something tripped up</h1>
          <p className="text-sm text-[var(--qm-secondary)] break-words">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="qm-btn-tactile inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[var(--qm-primary)] text-[var(--qm-primary-ink)] font-bold text-sm"
          >
            <RotateCcw className="w-4 h-4" />
            Reload QuizMaster
          </button>
        </div>
      </div>
    );
  }
}
