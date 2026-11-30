// Shared normalization for marketplace fields so creation, editing and seeds
// all store the same shapes.

const LEVELS = ["beginner", "intermediate", "advanced", "all"];
const STATUSES = ["draft", "published", "archived"];
const VISIBILITIES = ["public", "unlisted", "private"];

export const normalizeList = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item ?? "").trim()).filter(Boolean);
  }
  if (typeof value !== "string") return [];
  return value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
};

export const normalizeCourseMetadata = (input = {}, existing = {}) => {
  const price = Number(
    input.coursePrice ?? existing.coursePrice ?? 0
  );
  const hasPriceInput = Object.prototype.hasOwnProperty.call(input, "coursePrice");
  const requestedStatus = input.status;
  const status = STATUSES.includes(requestedStatus)
    ? requestedStatus
    : input.isPublished === false
      ? "draft"
      : existing.status || "published";
  const visibility = VISIBILITIES.includes(input.visibility)
    ? input.visibility
    : existing.visibility || "public";
  const level = LEVELS.includes(input.level)
    ? input.level
    : existing.level || "beginner";
  const isFree =
    typeof input.isFree === "boolean"
      ? input.isFree
      : hasPriceInput
        ? price === 0
        : existing.isFree !== undefined
          ? Boolean(existing.isFree)
          : price === 0;

  return {
    courseSubtitle: String(
      input.courseSubtitle ?? existing.courseSubtitle ?? ""
    ).trim(),
    category: String(input.category ?? existing.category ?? "General").trim() || "General",
    level,
    language: String(input.language ?? existing.language ?? "English").trim() || "English",
    objectives: Object.prototype.hasOwnProperty.call(input, "objectives")
      ? normalizeList(input.objectives)
      : existing.objectives || [],
    requirements: Object.prototype.hasOwnProperty.call(input, "requirements")
      ? normalizeList(input.requirements)
      : existing.requirements || [],
    tags: Object.prototype.hasOwnProperty.call(input, "tags")
      ? normalizeList(input.tags)
      : existing.tags || [],
    previewVideoUrl: String(
      input.previewVideoUrl ?? existing.previewVideoUrl ?? ""
    ).trim(),
    status,
    visibility,
    isFree,
    isPublished: status === "published",
  };
};

// Legacy courses predate status/visibility, so missing fields fall back to the
// old published/public behaviour. Drafts, archived courses, unlisted courses
// and private courses are never part of the public catalog.
export const isPublicCourse = (course) =>
  course?.isPublished !== false &&
  (!course?.status || course.status === "published") &&
  (!course?.visibility || course.visibility === "public");

// Same rule for MongoDB queries (aggregations and facet lookups).
export const publicCourseFilter = () => ({
  $and: [
    { isPublished: { $ne: false } },
    { $or: [{ status: "published" }, { status: { $exists: false } }] },
    { $or: [{ visibility: "public" }, { visibility: { $exists: false } }] },
  ],
});
