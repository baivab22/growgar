import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { authPath } from "../utils/authHelpers";

// Centralises "send this visitor to a real auth page" behaviour. Every gate
// keeps the current URL as a redirect so the original action can continue
// after sign-in.
export function useAuthNavigation() {
  const navigate = useNavigate();
  const location = useLocation();
  const currentPath = `${location.pathname}${location.search}${location.hash}`;

  const goToAuth = useCallback(
    (mode = "login", options = {}) => {
      navigate(
        authPath(mode, { redirect: currentPath, ...options }),
        { state: { from: location } }
      );
    },
    [currentPath, location, navigate]
  );

  const goToLogin = useCallback(
    (options) => goToAuth("login", options),
    [goToAuth]
  );
  const goToSignup = useCallback(
    (options) => goToAuth("signup", options),
    [goToAuth]
  );

  return { goToAuth, goToLogin, goToSignup };
}

export default useAuthNavigation;
