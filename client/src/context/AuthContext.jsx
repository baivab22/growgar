/* eslint-disable react-refresh/only-export-components */
import axios from "axios";
import { useAppConfig } from "./AppContext";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  canManageCourses,
  isAdmin as hasAdminRole,
  isStudent as hasStudentRole,
  normalizeRole,
} from "../utils/permissions";

const STORAGE_KEY = "mindure.session";
// Keep in sync with the server's signed-session size limit. An oversized cached
// token would trigger HTTP 431 before Express can return a clear auth error.
const MAX_SESSION_TOKEN_LENGTH = 4096;
const AuthContext = createContext();

const readSession = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.token && parsed.token.length > MAX_SESSION_TOKEN_LENGTH) {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

// Normalise both success shapes used by the API (`success` and `status`).
const request = async (url, config) => {
  try {
    const { data } = await axios({ url, ...config });
    if (data?.success === false || (data?.status && data.status !== "success")) {
      throw new Error(data?.message || "Request failed. Please try again.");
    }
    return data;
  } catch (error) {
    if (error.response?.data?.message) {
      throw new Error(error.response.data.message);
    }
    throw error;
  }
};

export const AuthProvider = ({ children }) => {
  const { backendUrl } = useAppConfig();
  const [session, setSession] = useState(readSession);
  const [userData, setUserData] = useState(() => readSession()?.user ?? null);
  // Block role-based routes until a cached session has been verified with the
  // server. Without this, a stale role can briefly unlock protected pages.
  const [loading, setLoading] = useState(() => Boolean(readSession()?.token));
  const lastCheckedTokenRef = useRef(session?.token || null);

  const user = session?.user ?? userData ?? null;
  const role = normalizeRole(userData?.role || user?.role);
  // `isEducator` keeps its historic meaning: anyone allowed to manage courses.
  const isEducator = canManageCourses(role);
  const isInstructor = isEducator;
  const isAdmin = hasAdminRole(role);
  const isStudent = hasStudentRole(role);

  const persist = useCallback((next) => {
    setSession(next);
    setUserData(next?.user ?? null);
    if (next) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  // Single source of truth for authenticated headers. An oversized cached
  // token is discarded instead of being sent (which would cause HTTP 431).
  const safeToken = useCallback(() => {
    const token = session?.token;
    if (token && token.length > MAX_SESSION_TOKEN_LENGTH) {
      persist(null);
      return null;
    }
    return token ?? null;
  }, [session, persist]);

  const getToken = useCallback(async () => safeToken(), [safeToken]);

  const authHeaders = useCallback(() => {
    const token = safeToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, [safeToken]);

  // Shared authenticated request helper for Phase 2 APIs (progress, quizzes,
  // reviews, wishlist, Q&A, notifications and resources).
  const apiRequest = useCallback(
    (path, config = {}) =>
      request(`${backendUrl}${path}`, {
        ...config,
        headers: { ...authHeaders(), ...(config.headers || {}) },
      }),
    [backendUrl, authHeaders]
  );

  // Sign up creates the account only. The learner is sent to the login page
  // afterwards, so no session is stored here.
  const signup = useCallback(
    async ({ name, email, password, role }) => {
      const { data } = await axios.post(`${backendUrl}/api/auth/signup`, {
        name,
        email,
        password,
        role,
      });
      if (!data?.success) {
        throw new Error(data?.message || "Could not create account");
      }
      return data.data.user;
    },
    [backendUrl]
  );

  // Log in with email + password; existing profile/role are restored.
  const signIn = useCallback(
    async ({ email, password }) => {
      const { data } = await axios.post(`${backendUrl}/api/auth/signin`, {
        email,
        password,
      });
      if (!data?.success) {
        throw new Error(data?.message || "Could not sign in");
      }
      persist(data.data);
      return data.data.user;
    },
    [backendUrl, persist]
  );

  // Exchange a Google ID token for a local session. The optional role is used
  // only when Google creates a brand-new account; existing roles are preserved.
  const signInWithGoogle = useCallback(
    async (credential, { role, persistSession = true } = {}) => {
      const { data } = await axios.post(`${backendUrl}/api/auth/google`, {
        credential,
        role,
      });
      if (!data?.success) {
        throw new Error(data?.message || "Could not sign in with Google");
      }
      // Google sign-up creates the account but defers the local session until
      // the learner logs in from the login page.
      if (persistSession) persist(data.data);
      return data.data.user;
    },
    [backendUrl, persist]
  );

  // The API call is best-effort: the local session must always be cleared.
  const logout = useCallback(async () => {
    let data = null;
    try {
      const response = await axios.post(
        `${backendUrl}/api/auth/logout`,
        {},
        { headers: authHeaders() }
      );
      data = response.data;
    } catch (error) {
      console.warn("Logout request failed:", error.message);
    }
    persist(null);
    return data;
  }, [backendUrl, authHeaders, persist]);

  const forgotPassword = useCallback(
    (email) =>
      request(`${backendUrl}/api/auth/forgot-password`, {
        method: "post",
        data: { email },
      }),
    [backendUrl]
  );

  const resetPassword = useCallback(
    ({ token, password }) =>
      request(`${backendUrl}/api/auth/reset-password`, {
        method: "post",
        data: { token, password },
      }),
    [backendUrl]
  );

  const updateProfile = useCallback(
    async ({ name, imageUrl, bio, image } = {}) => {
      let payload = { name, imageUrl, bio };
      if (image) {
        payload = new FormData();
        payload.append("image", image);
        if (name) payload.append("name", name);
        if (imageUrl) payload.append("imageUrl", imageUrl);
        if (bio !== undefined) payload.append("bio", bio);
      }

      const data = await request(`${backendUrl}/api/user/profile`, {
        method: "put",
        data: payload,
        headers: authHeaders(),
      });

      const updated = data?.data?.user;
      if (updated) {
        if (session) {
          persist({ ...session, user: { ...session.user, ...updated } });
        } else {
          setUserData(updated);
        }
      }
      return data;
    },
    [backendUrl, authHeaders, session, persist]
  );

  const changePassword = useCallback(
    ({ currentPassword, newPassword }) =>
      request(`${backendUrl}/api/user/change-password`, {
        method: "post",
        data: { currentPassword, newPassword },
        headers: authHeaders(),
      }),
    [backendUrl, authHeaders]
  );

  // Signature photograph shown on certificates for the educator's courses.
  const uploadSignature = useCallback(
    async (image) => {
      const payload = new FormData();
      payload.append("signature", image);

      const data = await request(`${backendUrl}/api/educator/signature`, {
        method: "put",
        data: payload,
        headers: authHeaders(),
      });

      const updated = data?.data?.user;
      if (updated) {
        if (session) {
          persist({ ...session, user: { ...session.user, ...updated } });
        } else {
          setUserData(updated);
        }
      }
      return data;
    },
    [backendUrl, authHeaders, session, persist]
  );

  const fetchUserData = useCallback(async () => {
    const token = safeToken();
    if (!token) {
      lastCheckedTokenRef.current = null;
      setLoading(false);
      return;
    }

    // Only the first check for a token shows a loader. Role updates from the
    // server do not re-run the guard flicker.
    if (lastCheckedTokenRef.current !== token) {
      lastCheckedTokenRef.current = token;
      setLoading(true);
    }

    try {
      const { data } = await axios.get(`${backendUrl}/api/user/profile`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (data?.status === "success") {
        const serverUser = data.data.user;
        setUserData(serverUser);

        // The database is the source of truth for roles. Keep the cached
        // session in sync so menus and route guards cannot use stale access.
        const nextUser = { ...session.user };
        let changed = false;
        ["name", "imageUrl", "bio", "role", "signatureUrl"].forEach((key) => {
          if (serverUser?.[key] !== undefined && serverUser[key] !== nextUser[key]) {
            nextUser[key] = serverUser[key];
            changed = true;
          }
        });

        if (changed) {
          const next = { ...session, user: nextUser };
          setSession(next);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
      }
    } catch (error) {
      // An invalid/deactivated session must not keep unlock UI access.
      if (error.response?.status === 401 || error.response?.status === 403) {
        persist(null);
      } else {
        console.warn("Profile unavailable:", error.message);
      }
    } finally {
      setLoading(false);
    }
  }, [session, backendUrl, persist, safeToken]);

  useEffect(() => {
    fetchUserData();
  }, [fetchUserData]);

  const value = {
    user,
    userData,
    role,
    setUserData,
    isEducator,
    isInstructor,
    isAdmin,
    isStudent,
    getToken,
    apiRequest,
    signup,
    signIn,
    signInWithGoogle,
    logout,
    forgotPassword,
    resetPassword,
    updateProfile,
    uploadSignature,
    changePassword,
    loading,
    refetchUserData: fetchUserData,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
};
