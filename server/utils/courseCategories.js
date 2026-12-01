// A course belongs to exactly one of three delivery categories:
//   online   - live classes on Zoom / Google Meet (or a pasted meeting link)
//   recorded - self-paced recorded lessons
//   offline  - in-person classes at a venue
//
// `classMode` is the canonical field. `courseMode` is kept as a derived
// online/offline flag for older clients and reports.

export const COURSE_CATEGORIES = ["online", "recorded", "offline"];

const LEGACY_CATEGORIES = {
  live: "online",
  hybrid: "online",
};

export const normalizeCourseCategory = (value, fallback = "recorded") => {
  if (COURSE_CATEGORIES.includes(value)) return value;
  if (LEGACY_CATEGORIES[value]) return LEGACY_CATEGORIES[value];
  return fallback;
};

export const normalizeCourseMode = (mode, fallback = "online") =>
  mode === "online" || mode === "offline" ? mode : fallback;

export const courseModeForCategory = (category) =>
  category === "offline" ? "offline" : "online";

// Read legacy rows (classMode "live"/"hybrid" or only courseMode) without
// rewriting them first.
export const categoryForCourse = (course) => {
  const fromClassMode = normalizeCourseCategory(course?.classMode, null);
  if (fromClassMode) return fromClassMode;
  return course?.courseMode === "offline" ? "offline" : "recorded";
};

export const modeForCourse = (course, category) =>
  courseModeForCategory(
    category === undefined ? categoryForCourse(course) : category
  );

export const usesLiveSessions = (category) => category !== "recorded";
