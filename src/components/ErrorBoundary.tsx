import React from 'react';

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
      const parsed = JSON.parse(error.message);
      if (parsed?.error) {
        readable = `${parsed.error}${parsed.path ? ` (${parsed.operationType} on ${parsed.path})` : ''}`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('MEMORYLANE ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF8F4] dark:bg-[#0D0D11] text-[#111114] dark:text-[#F5F3EE] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white dark:bg-[#16161C] border border-[#E5E0D5] dark:border-[#272732] rounded-2xl p-8 space-y-5">
            <p className="text-xs font-mono tracking-wider text-[#6B5B8E] dark:text-[#C5B8E6]">MEMORYLANE · Recovery</p>
            <h1 className="text-2xl font-serif font-medium text-[#111114] dark:text-[#F5F3EE]">
              Something interrupted your scrapbook
            </h1>
            <p className="text-sm text-[#57534E] dark:text-[#A9A4B3] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-medium bg-[#111114] dark:bg-[#F5F3EE] text-white dark:text-[#111114] rounded-xl hover:bg-[#27272A] dark:hover:bg-[#E6E2D8] transition-colors cursor-pointer"
            >
              Reload MEMORYLANE
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
