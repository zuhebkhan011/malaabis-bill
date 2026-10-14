import React from "react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Malaabis Studio - Uncaught Error Boundary exception:", error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    window.location.href = "/";
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0d0d0f] text-white flex flex-col items-center justify-center p-6 text-center select-none">
          <div className="w-20 h-20 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mb-6 text-amber-400">
            <span className="material-symbols-outlined text-4xl">warning</span>
          </div>

          <p className="text-[11px] uppercase tracking-[0.25em] text-amber-400 font-semibold mb-2">
            Malaabis Studio
          </p>
          <h1 className="text-2xl font-serif tracking-wide text-white mb-3">
            Something unexpected occurred
          </h1>
          <p className="text-gray-400 text-sm max-w-md mb-8 leading-relaxed">
            The application encountered a display issue, but your saved data and invoices are safe.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs">
            <button
              onClick={this.handleReload}
              className="flex-1 py-3 px-5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-black font-semibold text-sm hover:from-amber-300 hover:to-amber-400 transition-all shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-lg">refresh</span>
              Reload App
            </button>
            <button
              onClick={this.handleGoHome}
              className="flex-1 py-3 px-5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-medium text-sm transition-all border border-white/10 flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined text-lg">home</span>
              Home
            </button>
          </div>

          {process.env.NODE_ENV !== "production" && this.state.error && (
            <div className="mt-8 p-4 rounded-xl bg-black/60 border border-white/10 text-left max-w-lg w-full overflow-auto text-xs text-red-400 font-mono">
              <p className="font-bold mb-1">{String(this.state.error.toString())}</p>
              <pre className="text-[10px] text-gray-500 whitespace-pre-wrap">
                {this.state.errorInfo?.componentStack}
              </pre>
            </div>
          )}
        </div>
      );
    }

    return this.props.children;
  }
}
