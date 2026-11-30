// Canonical roles stored in the database and accepted by the API.
export const ROLES = Object.freeze({
  STUDENT: "student",
  EDUCATOR: "educator",
  ADMIN: "admin",
});

const ROLE_ALIASES = Object.freeze({
  student: ROLES.STUDENT,
  learner: ROLES.STUDENT,
  teacher: ROLES.EDUCATOR,
  instructor: ROLES.EDUCATOR,
  mentor: ROLES.EDUCATOR,
  educator: ROLES.EDUCATOR,
  admin: ROLES.ADMIN,
  administrator: ROLES.ADMIN,
});

// Old sessions and admin role changes may contain public-facing aliases.
// Normalise once so every controller uses the same three stored values.
export const normalizeRole = (role) => {
  if (typeof role !== "string") return ROLES.STUDENT;
  return ROLE_ALIASES[role.trim().toLowerCase()] || ROLES.STUDENT;
};

export const isAdminRole = (role) => normalizeRole(role) === ROLES.ADMIN;

export const isEducatorRole = (role) => normalizeRole(role) === ROLES.EDUCATOR;

export const isStudentRole = (role) => normalizeRole(role) === ROLES.STUDENT;

// Admins supervise every course; educators only manage their own courses.
export const canManageCourses = (role) => {
  const normalized = normalizeRole(role);
  return normalized === ROLES.EDUCATOR || normalized === ROLES.ADMIN;
};

// Learner-only features (enrollment, checkout, progress, quizzes, wishlist and
// certificates) are not part of the educator or admin toolsets.
export const canUseLearnerFeatures = (role) => isStudentRole(role);
