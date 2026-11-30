import { useCallback, useEffect, useRef } from "react";
import { GoogleLogin, useGoogleOAuth } from "@react-oauth/google";
import { toast } from "react-toastify";
import { useAppConfig } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";

const GoogleIcon = ({ className = "h-4 w-4" }) => (
  <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
    <path
      fill="#EA4335"
      d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.4 13.5 17.7 9.5 24 9.5Z"
    />
    <path
      fill="#4285F4"
      d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.4-4.8 7l7.7 6c4.5-4.2 6.8-10.3 6.8-17.5Z"
    />
    <path
      fill="#FBBC05"
      d="M10.4 28.7a14.6 14.6 0 0 1 0-9.4l-7.8-6.1a24 24 0 0 0 0 21.6l7.8-6.1Z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.2 0 11.4-2 15.2-5.5l-7.7-6c-2.1 1.4-4.7 2.3-7.5 2.3-6.3 0-11.6-4-13.6-9.5l-7.8 6.1C6.5 42.6 14.6 48 24 48Z"
    />
  </svg>
);

const Divider = () => (
  <div className="my-5 flex items-center gap-3" aria-hidden="true">
    <span className="h-px flex-1 bg-line" />
    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate-500">
      or
    </span>
    <span className="h-px flex-1 bg-line" />
  </div>
);

/**
 * Google's official button (via @react-oauth/google). The returned ID token is
 * exchanged for a Growgar session, so the same flow works for login and signup.
 */
export default function GoogleAuthButton({
  mode = "login",
  role = "student",
  disabled = false,
  onSuccess,
}) {
  const { googleClientId } = useAppConfig();
  const { scriptLoadedSuccessfully } = useGoogleOAuth();
  const { signInWithGoogle } = useAuth();
  const flowRef = useRef({ mode, role });
  const onSuccessRef = useRef(onSuccess);

  useEffect(() => {
    flowRef.current = { mode, role };
  }, [mode, role]);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  const handleSuccess = useCallback(
    async (response) => {
      const credential = response?.credential;
      if (!credential) return;

      const { mode: currentMode, role: currentRole } = flowRef.current;
      const isSignUp = currentMode === "signup";
      try {
        const user = await signInWithGoogle(credential, {
          role: isSignUp ? currentRole : undefined,
          persistSession: !isSignUp,
        });
        toast.success(
          isSignUp
            ? "Account created with Google. Please log in to continue."
            : `Welcome, ${user?.firstName || user?.name || "learner"}!`
        );
        onSuccessRef.current?.(user, { requireLogin: isSignUp });
      } catch (error) {
        toast.error(
          error.response?.data?.message ||
            error.message ||
            "Google sign-in failed. Please try again."
        );
      }
    },
    [signInWithGoogle]
  );

  const handleError = useCallback(() => {
    toast.error("Google sign-in failed. Please try again.");
  }, []);

  if (!googleClientId) {
    return (
      <div className="mt-5">
        <Divider />
        <button type="button" disabled className="ui-btn w-full py-3 opacity-60">
          <GoogleIcon /> Continue with Google
        </button>
        <p className="mt-2 text-center text-xs text-slate-500">
          Google sign-in will appear once VITE_GOOGLE_CLIENT_ID is configured.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-5">
      <Divider />
      <div
        className={`flex w-full justify-center ${
          disabled ? "pointer-events-none opacity-60" : ""
        }`}
      >
        {scriptLoadedSuccessfully ? (
          <GoogleLogin
            onSuccess={handleSuccess}
            onError={handleError}
            theme="outline"
            size="large"
            shape="pill"
            text={mode === "signup" ? "signup_with" : "signin_with"}
            width={280}
            ux_mode="popup"
          />
        ) : (
          <button type="button" disabled className="ui-btn w-full py-3 opacity-60">
            <GoogleIcon />
            {mode === "signup" ? "Preparing Google sign-up..." : "Preparing Google sign-in..."}
          </button>
        )}
      </div>
    </div>
  );
}
