import { Component } from "react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error("Uncaught UI error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="ui-page">
          <div className="rounded-card border border-danger/30 bg-danger/5 p-6 shadow-hard" role="alert">
            <div className="flex items-start gap-3">
              <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-danger/30 bg-danger/10 font-mono text-sm text-danger">
                !
              </span>
              <div>
                <h2 className="display text-xl font-semibold text-ink">
                  This page crashed
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Something unexpected happened while rendering. Reload the page
                  to try again.
                </p>
                {this.state.error?.message && (
                  <p className="mono mt-3 break-words text-xs text-slate-500">
                    {this.state.error.message}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="ui-btn ui-btn-primary"
              >
                Reload page
              </button>
              {/* Plain anchor: the boundary may render outside router context. */}
              <a href="/" className="ui-btn ui-btn-ghost">
                Go home
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
