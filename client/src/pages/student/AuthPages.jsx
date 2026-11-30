import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import Footer from "../../components/students/Footer";
import { ArrowRight, Check, Lock } from "../../components/common/Icons";

const shellClass =
  "ui-page flex flex-col items-center justify-start py-12 md:py-16";

function AuthShell({ eyebrow, title, description, children }) {
  return (
    <div className={shellClass}>
      <div className="w-full max-w-lg">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
          {title}
        </h1>
        <p className="ui-subtitle max-w-md">{description}</p>
        <div className="ui-card mt-8 p-6">{children}</div>
        <Link
          to="/"
          className="link-underline mt-6 font-mono text-xs uppercase tracking-[0.08em] text-slate-600 hover:text-accent"
        >
          Back to home <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const { forgotPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setToken(null);
    try {
      const data = await forgotPassword(email.trim());
      const nextToken = data?.data?.resetToken || null;
      setToken(nextToken);
      toast.success(
        nextToken
          ? "Reset token created. Use the link below to set a new password."
          : data?.message || "If that account exists, reset instructions have been sent."
      );
    } catch (error) {
      const message = error.message || "Could not create a reset token";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <AuthShell
        eyebrow="Account / Recovery"
        title="Forgot your password?"
        description="Enter your email and we'll send password reset instructions if an account exists."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="forgot-email" className="ui-label">
              Email address
            </label>
            <input
              id="forgot-email"
              type="email"
              required
              autoFocus
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="ui-input"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="ui-btn ui-btn-primary w-full py-3"
          >
            {loading ? "Creating token..." : "Create reset token"}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        {error && <p className="ui-error-card mt-5 p-3 text-sm">{error}</p>}

        {token && (
          <div className="mt-6 border-t border-line pt-5">
            <p className="ui-label flex items-center gap-2 text-lime">
              <Check className="h-4 w-4" /> Your reset token
            </p>
            <p className="mono break-all border border-ink/20 bg-canvas p-3 text-sm text-ink">
              {token}
            </p>
            <Link
              to={`/reset-password?token=${encodeURIComponent(token)}`}
              className="ui-btn ui-btn-soft mt-4 w-full"
            >
              Continue to reset password <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </AuthShell>
      <Footer />
    </>
  );
}

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { resetPassword } = useAuth();
  const [token, setToken] = useState(() => searchParams.get("token") || "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (password !== confirm) {
      const message = "Passwords do not match";
      setError(message);
      toast.error(message);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await resetPassword({ token: token.trim(), password });
      setSuccess(true);
      toast.success(data?.message || "Password updated. Sign in with your new password.");
      setTimeout(() => navigate("/"), 900);
    } catch (error) {
      const message = error.message || "Could not reset password";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <AuthShell
        eyebrow="Account / Recovery"
        title="Set a new password"
        description="Paste the token from the previous step and choose a new password of at least six characters."
      >
        {success ? (
          <div className="flex flex-col items-start gap-4">
            <p className="ui-label flex items-center gap-2 text-lime">
              <Check className="h-4 w-4" /> Password updated
            </p>
            <p className="text-sm text-slate-600">
              Taking you back to the home page to sign in.
            </p>
            <Link to="/" className="ui-btn ui-btn-primary">
              Go home now <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="reset-token" className="ui-label">
                Reset token
              </label>
              <input
                id="reset-token"
                type="text"
                required
                value={token}
                onChange={(event) => setToken(event.target.value)}
                placeholder="Paste your reset token"
                className="ui-input mono"
              />
            </div>
            <div>
              <label htmlFor="reset-password" className="ui-label">
                New password
              </label>
              <input
                id="reset-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 6 characters"
                className="ui-input"
              />
            </div>
            <div>
              <label htmlFor="reset-confirm" className="ui-label">
                Confirm new password
              </label>
              <input
                id="reset-confirm"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                placeholder="Repeat your new password"
                className="ui-input"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="ui-btn ui-btn-primary w-full py-3"
            >
              {loading ? "Updating password..." : "Reset password"}
              {!loading && <Lock className="h-4 w-4" />}
            </button>
          </form>
        )}

        {error && <p className="ui-error-card mt-5 p-3 text-sm">{error}</p>}

        <p className="mt-5 text-center text-sm text-slate-600">
          Need a new token?{" "}
          <Link to="/forgot-password" className="link-underline font-semibold text-accent">
            Request one
          </Link>
        </p>
      </AuthShell>
      <Footer />
    </>
  );
}
