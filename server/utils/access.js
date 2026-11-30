// Course ownership rules shared by the educator and live-session controllers.
// Students never reach these helpers through the API, but keeping the rule in
// one place makes sure an admin can manage any course while educators only
// manage the courses they created.
import { normalizeRole } from "./roles.js";

export const actorId = (user) => user?._id || user?.userId;

export const canManageCourse = (user, course) => {
  const role = normalizeRole(user?.role);

  // A demoted educator must lose course access even if their id is still
  // stored on the course document.
  if (role === "admin") return true;
  if (role !== "educator") return false;

  const id = actorId(user);
  // `educator` is usually a string id, but detail endpoints populate it into
  // a user document. Compare against either shape.
  const educatorId = course?.educator?._id || course?.educator;
  return Boolean(id) && Boolean(educatorId) && String(educatorId) === String(id);
};

export const managedCourseFilter = (user) =>
  normalizeRole(user?.role) === "admin" ? {} : { educator: actorId(user) };
