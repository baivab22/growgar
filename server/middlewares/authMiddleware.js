import { verifyToken } from "../controllers/authController.js";
import User from "../models/User.js";
import { isDbConnected } from "../configs/mongodb.js";
import { canManageCourses, normalizeRole } from "../utils/roles.js";

// Populates req.auth() with the signed local-session payload.
export const requireAuth = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const payload = verifyToken(token);

  if (!payload) {
    return res.status(401).json({
      success: false,
      message: "Please sign in to continue.",
    });
  }

  // Roles and activation can change, so use the current database values
  // instead of the ones frozen into the signed token.
  if (isDbConnected() && payload.userId) {
    const user = await User.findById(payload.userId).select("role isActive").lean();
    if (user?.isActive === false) {
      return res.status(401).json({
        success: false,
        message: "This account has been deactivated. Contact an administrator.",
      });
    }
    if (user?.role) payload.role = normalizeRole(user.role);
  }
  payload.role = normalizeRole(payload.role);

  req.auth = async () => payload;
  next();
};

// Reads a signed session when present but never blocks anonymous requests.
// Used by public course detail so enrolled learners can see Zoom join links.
export const optionalAuth = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const payload = verifyToken(token);

  if (!payload) {
    req.auth = async () => null;
    return next();
  }

  if (isDbConnected() && payload.userId) {
    const user = await User.findById(payload.userId).select("role isActive").lean();
    if (user?.isActive === false) {
      req.auth = async () => null;
      return next();
    }
    if (user?.role) payload.role = normalizeRole(user.role);
  }
  payload.role = normalizeRole(payload.role);

  req.auth = async () => payload;
  return next();
};

export const protectAdmin = async (req, res, next) => {
  try {
    const user = await req.auth();

    if (normalizeRole(user?.role) !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin access required.",
      });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Learner-only workflows. Educators and admins use their own dashboards.
export const protectStudent = async (req, res, next) => {
  try {
    const user = await req.auth();

    if (normalizeRole(user?.role) !== "student") {
      return res.status(403).json({
        success: false,
        message: "Student access required for this action.",
      });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Course management is available to educators and admins.
export const protectEducator = async (req, res, next) => {
  try {
    const user = await req.auth();

    if (!canManageCourses(user?.role)) {
      return res.status(403).json({
        success: false,
        message: "Instructor or admin access required to manage courses.",
      });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
