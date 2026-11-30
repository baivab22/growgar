import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import GoogleAuthButton from "./GoogleAuthButton";
import { ArrowRight, Eye, EyeOff } from "./Icons";

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const MIN_PASSWORD_LENGTH = 6;

const roleOptions = [
  { value: "student", label: "Student" },
  { value: "instructor", label: "Instructor" },
];

const validateField = (field, value, isSignUp) => {
  if (field === "name") return value.trim() ? "" : "Enter your name.";
  if (field === "email") {
    return EMAIL_RE.test(value.trim()) ? "" : "Enter a valid email address.";
  }
  if (field === "password") {
    if (!value) return "Enter your password.";
    if (isSignUp && value.length < MIN_PASSWORD_LENGTH) {
      return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
  }
  return "";
};

/**
 * Shared email/password + Google auth form. Used by the auth pages and the
 * in-app login modal so both entry points behave identically.
 */
export default function AuthForm({
  mode = "signup",
  onModeChange,
  role = "student",
  onRoleChange,
  onSuccess,
  onForgot,
  idPrefix = "auth",
  showTabs = true,
}) {
  const { signup, signIn } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [showSummary, setShowSummary] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const summaryRef = useRef(null);

  const isSignUp = mode === "signup";
  const currentRole =
    role === "instructor" || role === "educator" ? "instructor" : "student";

  useEffect(() => {
    setName("");
    setPassword("");
    setErrors({});
    setTouched({});
    setSubmitError("");
    setShowSummary(false);
    setShowPassword(false);
  }, [mode]);

  // After a failed submit, keyboard and screen-reader users land on the summary.
  useEffect(() => {
    if (showSummary) summaryRef.current?.focus();
  }, [showSummary]);

  // Signup always hands off to the login page. Only a completed login is
  // allowed to continue into the site.
  const handleAuthSuccess = (user, meta = {}) => {
    if (isSignUp || meta.requireLogin) {
      onModeChange?.("login");
      return;
    }
    onSuccess?.(user);
  };

  const updateField = (field, setter, value) => {
    setter(value);
    if (touched[field]) {
      setErrors((current) => ({
        ...current,
        [field]: validateField(field, value, isSignUp),
      }));
    }
  };

  const handleBlur = (field, value) => {
    setTouched((current) => ({ ...current, [field]: true }));
    setErrors((current) => ({
      ...current,
      [field]: validateField(field, value, isSignUp),
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitError("");

    const fields = isSignUp ? ["name", "email", "password"] : ["email", "password"];
    const nextErrors = {};
    fields.forEach((field) => {
      const value = field === "name" ? name : field === "email" ? email : password;
      const message = validateField(field, value, isSignUp);
      if (message) nextErrors[field] = message;
    });

    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      setTouched(fields.reduce((acc, field) => ({ ...acc, [field]: true }), {}));
      setShowSummary(true);
      return;
    }

    setShowSummary(false);
    setSubmitting(true);
    try {
      const user = isSignUp
        ? await signup({
            name: name.trim(),
            email: email.trim(),
            password,
            role: currentRole,
          })
        : await signIn({ email: email.trim(), password });

      toast.success(
        isSignUp
          ? `Account created as ${currentRole === "instructor" ? "an instructor" : "a student"}. Please log in to continue.`
          : `Welcome back, ${user?.firstName || user?.name || "learner"}!`
      );
      handleAuthSuccess(user);
    } catch (error) {
      const message =
        error.response?.data?.message ||
        error.message ||
        "Something went wrong. Please try again.";
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const fieldClass = (field) => `ui-input ${errors[field] ? "border-danger" : ""}`;
  const errorText = (field) =>
    errors[field] ? (
      <p id={`${idPrefix}-${field}-error`} className="mt-1.5 text-xs text-danger">
        {errors[field]}
      </p>
    ) : null;

  const errorSummary =
    showSummary && Object.values(errors).some(Boolean) ? (
      <div
        ref={summaryRef}
        role="alert"
        tabIndex={-1}
        className="ui-error-card mb-5 p-3.5 text-sm outline-none"
      >
        <p className="font-semibold">There is a problem</p>
        <ul className="mt-2 list-inside list-disc space-y-1">
          {Object.entries(errors)
            .filter(([, message]) => message)
            .map(([field, message]) => (
              <li key={field}>
                <a href={`#${idPrefix}-${field}`} className="link-underline">
                  {message}
                </a>
              </li>
            ))}
        </ul>
      </div>
    ) : null;

  return (
    <div>
      {showTabs && (
        <div className="flex rounded-full border border-line bg-canvas p-1 shadow-hard-sm" role="group" aria-label="Account mode">
          {[
            { id: "login", label: "Log in" },
            { id: "signup", label: "Sign up" },
          ].map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => onModeChange?.(option.id)}
              aria-pressed={mode === option.id}
              className={`flex-1 rounded-full px-3 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.08em] transition-colors ${
                mode === option.id
                  ? "bg-cobalt text-white shadow-hard-sm"
                  : "text-slate-600 hover:bg-paper hover:text-cobalt"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}

      <div className={showTabs ? "mt-6" : ""}>
        {errorSummary}
        {submitError && (
          <div role="alert" className="ui-error-card mb-5 p-3.5 text-sm">
            {submitError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {isSignUp && (
            <>
              <div>
                <label htmlFor={`${idPrefix}-name`} className="ui-label">
                  Your name
                </label>
                <input
                  id={`${idPrefix}-name`}
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => updateField("name", setName, event.target.value)}
                  onBlur={(event) => handleBlur("name", event.target.value)}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? `${idPrefix}-name-error` : undefined}
                  placeholder="Ada Lovelace"
                  className={fieldClass("name")}
                />
                {errorText("name")}
              </div>

              <div>
                <label htmlFor={`${idPrefix}-role`} className="ui-label">
                  Sign up as
                </label>
                <select
                  id={`${idPrefix}-role`}
                  value={currentRole}
                  onChange={(event) => onRoleChange?.(event.target.value)}
                  className="ui-input"
                >
                  {roleOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-slate-500">
                  Admins are assigned by the platform - you cannot sign up as one here.
                </p>
              </div>
            </>
          )}

          <div>
            <label htmlFor={`${idPrefix}-email`} className="ui-label">
              Email address
            </label>
            <input
              id={`${idPrefix}-email`}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => updateField("email", setEmail, event.target.value)}
              onBlur={(event) => handleBlur("email", event.target.value)}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? `${idPrefix}-email-error` : undefined}
              placeholder="you@example.com"
              className={fieldClass("email")}
            />
            {errorText("email")}
          </div>

          <div>
            <label htmlFor={`${idPrefix}-password`} className="ui-label">
              Password
            </label>
            <div className="relative">
              <input
                id={`${idPrefix}-password`}
                type={showPassword ? "text" : "password"}
                autoComplete={isSignUp ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => updateField("password", setPassword, event.target.value)}
                onBlur={(event) => handleBlur("password", event.target.value)}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? `${idPrefix}-password-error` : undefined
                }
                placeholder={isSignUp ? "At least 6 characters" : "Your password"}
                className={`${fieldClass("password")} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-paper hover:text-cobalt"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {errorText("password")}
            {!isSignUp && (
              <Link
                to="/forgot-password"
                onClick={onForgot}
                className="link-underline mt-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-cobalt"
              >
                Forgot password?
              </Link>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="ui-btn ui-btn-primary w-full py-3"
          >
            {submitting && (
              <span
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none"
                aria-hidden="true"
              />
            )}
            {submitting
              ? isSignUp
                ? "Creating account..."
                : "Signing in..."
              : isSignUp
              ? "Create account"
              : "Log in"}
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <GoogleAuthButton
          mode={mode}
          role={currentRole}
          disabled={submitting}
          onSuccess={handleAuthSuccess}
        />

        <p className="mt-4 text-center text-xs leading-relaxed text-slate-500">
          By continuing, you agree to Growgar's Terms of Service and Privacy Policy.
        </p>
      </div>
    </div>
  );
}
