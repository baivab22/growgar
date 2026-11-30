import { Link } from "react-router-dom";
import { ArrowRight } from "./Icons";

/**
 * Consistent, actionable error state. Use this instead of leaving pages
 * stuck on a loading spinner when a request fails.
 */
function ErrorState({
  title = "Something went wrong",
  message = "We could not load this page. Please try again.",
  onRetry,
  retryLabel = "Try again",
  backTo,
  backLabel = "Go back",
}) {
  return (
    <div className="border border-ink bg-ember-50 p-6" role="alert">
      <div className="flex items-start gap-3">
        <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center border border-accent bg-accent font-mono text-sm text-ink">
          !
        </span>
        <div>
          <h2 className="display text-xl font-semibold text-ink">{title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{message}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {onRetry && (
          <button type="button" onClick={onRetry} className="ui-btn ui-btn-primary">
            {retryLabel} <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
        {backTo && (
          <Link to={backTo} className="ui-btn ui-btn-ghost">
            {backLabel}
          </Link>
        )}
      </div>
    </div>
  );
}

export default ErrorState;
