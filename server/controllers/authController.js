import crypto from "node:crypto";
import User from "../models/User.js";
import { ensureDb, isDbConnected } from "../configs/mongodb.js";
import { AUTH_SECRET } from "../configs/secrets.js";
import { normalizeRole, ROLES } from "../utils/roles.js";

// Admin accounts are assigned by `npm run bootstrap:admin` or an existing
// admin. Public sign-in/sign-up must never promote an email to admin.
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";

const base64url = (value) =>
  Buffer.from(value).toString("base64url").replace(/=+$/, "");

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const MIN_PASSWORD_LENGTH = 6;
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;
// Only an explicitly enabled local/dev flow may return a reset token in the
// API response. Production deployments must deliver it out of band instead.
const EXPOSE_DEV_RESET_TOKEN =
  process.env.NODE_ENV !== "production" &&
  process.env.ALLOW_RESET_TOKEN_RESPONSE === "true";

// Tokens travel in the Authorization header, so only the identity fields the
// API actually reads belong in the signed payload. Spreading a whole user
// document can produce an oversized header (HTTP 431) when profile fields grow.
const SESSION_TOKEN_FIELDS = ["_id", "userId", "role", "email", "name"];
const MAX_SESSION_TOKEN_LENGTH = 4096;

export const signToken = (payload = {}) => {
  const session = {};
  SESSION_TOKEN_FIELDS.forEach((field) => {
    if (payload[field] !== undefined && payload[field] !== null) {
      session[field] = payload[field];
    }
  });
  // Controllers read `userId`; the browser-facing user object uses `_id`.
  session.userId = session.userId || session._id;

  const body = base64url(
    JSON.stringify({
      ...session,
      iat: Date.now(),
      exp: Date.now() + TOKEN_TTL_MS,
    })
  );
  const signature = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(body)
    .digest("base64url");
  return `${body}.${signature}`;
};

export const verifyToken = (token) => {
  if (!token || typeof token !== "string") return null;
  if (token.length > MAX_SESSION_TOKEN_LENGTH) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;

  const expected = crypto
    .createHmac("sha256", AUTH_SECRET)
    .update(body)
    .digest("base64url");

  // constant-time comparison
  if (
    signature.length !== expected.length ||
    !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (payload?.exp && Number(payload.exp) < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
};

export const hashPassword = (
  password,
  salt = crypto.randomBytes(16).toString("hex")
) => ({
  salt,
  passwordHash: crypto.scryptSync(password, salt, 64).toString("hex"),
});

export const verifyPassword = (password, salt, expectedHash) => {
  if (!salt || !expectedHash) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, "hex");
  return (
    actual.length === expected.length &&
    crypto.timingSafeEqual(actual, expected)
  );
};

const nameFromEmail = (email) => {
  const local = email.split("@")[0] || "Learner";
  const name = local
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
  return name || "Learner";
};

const makeUser = (name, email, role = "student", provider = "local", picture) => {
  const safeName = (name || nameFromEmail(email)).trim();
  const safeEmail = email.trim().toLowerCase();
  const id = `user_${crypto
    .createHash("sha256")
    .update(safeEmail)
    .digest("hex")
    .slice(0, 24)}`;
  const initials = encodeURIComponent(
    safeName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] || "")
      .join("")
  );

  return {
    _id: id,
    name: safeName,
    firstName: safeName.split(/\s+/)[0],
    fullName: safeName,
    email: safeEmail,
    role: normalizeRole(role),
    authProvider: provider,
    imageUrl:
      picture ||
      `https://ui-avatars.com/api/?name=${initials}&background=0C1A17&color=C8EC85`,
    bio: "",
  };
};

const findStoredUser = (user, withSecrets = false) => {
  const query = User.findOne({ $or: [{ _id: user._id }, { email: user.email }] });
  return withSecrets
    ? query
        .select(
          "+passwordHash +salt +googleId +passwordResetTokenHash +passwordResetExpiresAt"
        )
        .lean()
    : query.lean();
};

// Persist the user when MongoDB is available. Returns false only when the DB
// is offline; unexpected errors are thrown so callers can send a 500.
const persistUser = async (user, options = {}) => {
  if (!isDbConnected()) return false;

  const { password, googleId, preferExistingName, preferExistingImage } = options;

  try {
    const existing = await findStoredUser(user, true);

    if (existing) {
      user._id = existing._id;
      user.role = existing.role || user.role;
      if (preferExistingName) user.name = existing.name || user.name;
      if (preferExistingImage) user.imageUrl = existing.imageUrl || user.imageUrl;
      user.firstName = user.name.split(/\s+/)[0];
      user.fullName = user.name;
    }

    const $set = {
      name: user.name,
      email: user.email,
      imageUrl: user.imageUrl,
      role: user.role,
      authProvider: user.authProvider,
    };

    if (password) {
      const { salt, passwordHash } = hashPassword(password);
      $set.passwordHash = passwordHash;
      $set.salt = salt;
      $set.authProvider = "local";
      user.authProvider = "local";
    } else if (existing?.passwordHash) {
      // A Google login must not disable an existing password login.
      $set.authProvider = "local";
      user.authProvider = "local";
    } else if (googleId) {
      $set.authProvider = "google";
      user.authProvider = "google";
    }

    if (googleId) $set.googleId = googleId;

    await User.findByIdAndUpdate(user._id, { $set }, {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    });

    return true;
  } catch (error) {
    console.warn("Could not persist local user:", error.message);
    throw error;
  }
};

const sendSession = (res, user) =>
  res.status(200).json({
    success: true,
    data: { token: signToken(user), user },
  });

// Sign up: name + email + password.
export const createSession = async (req, res) => {
  try {
    const { name, email, password, role } = req.body || {};
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !EMAIL_RE.test(email.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid name and email address.",
      });
    }
    if (
      typeof password !== "string" ||
      password.length < MIN_PASSWORD_LENGTH
    ) {
      return res.status(400).json({
        success: false,
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      });
    }

    // Public signup can create students or instructors. `mentor`/`instructor`
    // are accepted aliases for the stored `educator` role. Admin is
    // assignment-only so nobody can self-promote with a crafted request.
    const requestedRole = normalizeRole(role);
    if (![ROLES.STUDENT, ROLES.EDUCATOR].includes(requestedRole)) {
      return res.status(400).json({
        success: false,
        message: "Choose signup as a student or an instructor.",
      });
    }

    if (!ensureDb(res)) return;

    const user = makeUser(name, email, requestedRole);
    // Never let a second signup overwrite an existing account's password or
    // role. Returning users must sign in instead.
    const existing = await findStoredUser(user, true);
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists. Please sign in.",
      });
    }
    await persistUser(user, { password });
    return sendSession(res, user);
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Log in: email + password.
export const signIn = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== "string" || !EMAIL_RE.test(email.trim())) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address.",
      });
    }
    if (typeof password !== "string" || !password) {
      return res.status(400).json({ success: false, message: "Enter your password." });
    }
    if (!ensureDb(res)) return;

    const user = makeUser(nameFromEmail(email), email);
    const existing = await findStoredUser(user, true);

    if (
      !existing ||
      !verifyPassword(password, existing.salt, existing.passwordHash)
    ) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid email or password." });
    }

    if (existing.isActive === false) {
      return res.status(403).json({
        success: false,
        message: "This account has been deactivated. Contact an administrator.",
      });
    }

    user._id = existing._id;
    user.name = existing.name || user.name;
    user.role = normalizeRole(existing.role || user.role);
    user.imageUrl = existing.imageUrl || user.imageUrl;
    user.bio = existing.bio || "";
    user.authProvider = existing.authProvider || "local";
    user.firstName = user.name.split(/\s+/)[0];
    user.fullName = user.name;

    return sendSession(res, user);
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Google sign-in: exchange the client's ID token for a local session.
export const googleAuth = async (req, res) => {
  try {
    if (!GOOGLE_CLIENT_ID) {
      return res.status(503).json({
        success: false,
        message:
          "Google sign-in is not configured. Set GOOGLE_CLIENT_ID in server/.env and VITE_GOOGLE_CLIENT_ID in client/.env.",
      });
    }

    const credential = req.body?.credential;
    if (typeof credential !== "string" || !credential) {
      return res.status(400).json({
        success: false,
        message: "Missing Google credential.",
      });
    }

    const tokenResponse = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    if (!tokenResponse.ok) {
      return res
        .status(401)
        .json({ success: false, message: "Google sign-in failed. Please try again." });
    }

    const info = await tokenResponse.json();
    const emailIsVerified =
      info.email_verified === true || info.email_verified === "true";
    if (
      info.aud !== GOOGLE_CLIENT_ID ||
      !emailIsVerified ||
      !info.email ||
      Number(info.exp) <= Date.now() / 1000
    ) {
      return res.status(401).json({
        success: false,
        message: "Google account could not be verified.",
      });
    }

    if (!ensureDb(res)) return;

    // A new Google account can be a student or an instructor. Admin stays
    // assignment-only, and persistUser keeps an existing account's role.
    const requestedRole = normalizeRole(req.body?.role);
    const role =
      requestedRole === ROLES.EDUCATOR ? ROLES.EDUCATOR : ROLES.STUDENT;

    const user = makeUser(
      info.name || nameFromEmail(info.email),
      info.email,
      role,
      "google",
      info.picture
    );

    const existing = await findStoredUser(user, true);
    if (existing?.isActive === false) {
      return res.status(403).json({
        success: false,
        message: "This account has been deactivated. Contact an administrator.",
      });
    }

    await persistUser(user, {
      googleId: info.sub,
      preferExistingName: true,
      preferExistingImage: true,
    });
    user.bio = existing?.bio || "";

    return sendSession(res, user);
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Logout is client-side because sessions are stateless signed tokens. The
// endpoint exists so clients can clear server-set cookies if they are added
// later, and gives the UI a deterministic success response to await.
export const logout = (_req, res) =>
  res.status(200).json({ success: true, message: "Signed out." });

// Password reset: a short-lived token is hashed in the database and delivered
// out of band. A local-only flag may expose the token for UI development, but
// it is disabled in production to prevent account takeover.
export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body || {};
    if (typeof email !== "string" || !EMAIL_RE.test(email.trim())) {
      return res
        .status(400)
        .json({ success: false, message: "Enter a valid email address." });
    }
    if (!ensureDb(res)) return;

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user) {
      return res.status(200).json({
        success: true,
        message: "If that account exists, password reset instructions have been sent.",
      });
    }

    const resetToken = crypto.randomBytes(24).toString("hex");
    user.passwordResetTokenHash = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");
    user.passwordResetExpiresAt = new Date(Date.now() + RESET_TTL_MS);
    await user.save();

    // Never leak a usable reset token to an unauthenticated caller by default.
    if (!EXPOSE_DEV_RESET_TOKEN) {
      return res.status(200).json({
        success: true,
        message: "If that account exists, password reset instructions have been sent.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Password reset token created for local development.",
      data: {
        resetToken,
        expiresAt: user.passwordResetExpiresAt,
        note: "Enabled only with ALLOW_RESET_TOKEN_RESPONSE=true outside production.",
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body || {};
    if (typeof token !== "string" || !token) {
      return res
        .status(400)
        .json({ success: false, message: "Enter the reset token." });
    }
    if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      });
    }
    if (!ensureDb(res)) return;

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
    }).select("+passwordResetTokenHash +passwordResetExpiresAt");

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "This reset token is invalid or has expired.",
      });
    }

    const { salt, passwordHash } = hashPassword(password);
    await User.findByIdAndUpdate(user._id, {
      $set: { passwordHash, salt, authProvider: "local" },
      $unset: {
        passwordResetTokenHash: "",
        passwordResetExpiresAt: "",
      },
    });

    return res.status(200).json({
      success: true,
      message: "Password updated. You can sign in now.",
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
