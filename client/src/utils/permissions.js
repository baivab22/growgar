// Canonical roles stored by the server. Public-facing aliases are normalised
// so an old cached session cannot show the wrong menu or access page.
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

export const normalizeRole = (role) => {
  if (typeof role !== "string") return ROLES.STUDENT;
  return ROLE_ALIASES[role.trim().toLowerCase()] || ROLES.STUDENT;
};

export const isStudent = (role) => normalizeRole(role) === ROLES.STUDENT;
export const isAdmin = (role) => normalizeRole(role) === ROLES.ADMIN;
export const isEducator = (role) => normalizeRole(role) === ROLES.EDUCATOR;

// `isEducator` historically meant "can manage courses", which includes admins.
export const canManageCourses = (role) => {
  const normalized = normalizeRole(role);
  return normalized === ROLES.EDUCATOR || normalized === ROLES.ADMIN;
};

export const canUseLearnerFeatures = (role) => isStudent(role);

export const roleLabel = (role) => {
  const normalized = normalizeRole(role);
  if (normalized === ROLES.ADMIN) return "Admin";
  if (normalized === ROLES.EDUCATOR) return "Educator";
  return "Student";
};
