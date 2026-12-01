import humanizeDuration from "humanize-duration";
import { extractYouTubeId } from "./VideoHelpers";

export function calculateRatings(course) {
  if (!course?.courseRatings?.length) return 0;
  const totalRating = course.courseRatings.reduce(
    (sum, rating) => sum + Number(rating.rating || 0),
    0
  );
  return +(totalRating / course.courseRatings.length).toFixed(1);
}

const chaptersOf = (course) => course?.courseContent || [];
const lecturesOf = (chapter) => chapter?.chapterContent || [];

// Function to calculate course chapter time:
export const calculateChapterTime = (chapter) => {
  const totalMinutes = lecturesOf(chapter).reduce(
    (total, lecture) => total + (Number(lecture.lectureDuration) || 0),
    0
  );
  return humanizeDuration(totalMinutes * 60 * 1000, {
    units: ["h", "m"],
    round: true,
  });
};

// Function to calculate course duration:
export const calculateCourseDuration = (course) => {
  const totalMinutes = chaptersOf(course).reduce(
    (courseTotal, chapter) =>
      courseTotal +
      lecturesOf(chapter).reduce(
        (chapterTotal, lecture) =>
          chapterTotal + (Number(lecture.lectureDuration) || 0),
        0
      ),
    0
  );
  return humanizeDuration(totalMinutes * 60 * 1000, {
    units: ["h", "m"],
    round: true,
  });
};

// Function to calculate Num of Lectures in the course:
export const calculateNumOfLectures = (course) =>
  chaptersOf(course).reduce(
    (total, chapter) => total + lecturesOf(chapter).length,
    0
  );

// Flatten chapters into the order learners move through them.
export const getOrderedLessons = (course) => {
  const legacyQuiz = Array.isArray(course?.quiz) ? course.quiz : [];

  return [...(course?.courseContent || [])]
    .sort((a, b) => (Number(a.chapterOrder) || 0) - (Number(b.chapterOrder) || 0))
    .flatMap((chapter, chapterIndex) =>
      [...(chapter.chapterContent || [])]
        .sort(
          (a, b) => (Number(a.lectureOrder) || 0) - (Number(b.lectureOrder) || 0)
        )
        .map((lecture, lectureIndex) => {
          const quiz =
            Array.isArray(lecture.quiz) && lecture.quiz.length
              ? lecture.quiz
              : legacyQuiz;
          return {
            ...lecture,
            chapterTitle: chapter.chapterTitle,
            chapterIndex,
            lectureIndex,
            quiz,
            hasQuiz: quiz.length > 0,
          };
        })
    );
};

// Exactly three delivery categories. "Online" means a live class on Zoom or
// Google Meet; "recorded" is self-paced; "offline" is in person at a venue.
export const CLASS_MODES = [
  { id: "all", label: "All classes" },
  { id: "online", label: "Online", hint: "Live on Zoom or Google Meet" },
  { id: "recorded", label: "Recorded", hint: "Self-paced lessons" },
  { id: "offline", label: "Offline", hint: "In person at a venue" },
];

// Kept for older saved links that still use a courseMode query parameter.
export const COURSE_MODES = [
  { id: "all", label: "All" },
  { id: "online", label: "Online" },
  { id: "offline", label: "Offline" },
];

const LEGACY_CATEGORIES = { live: "online", hybrid: "online" };

export const normalizeCourseCategory = (mode, fallback = "recorded") => {
  if (["online", "recorded", "offline"].includes(mode)) return mode;
  if (LEGACY_CATEGORIES[mode]) return LEGACY_CATEGORIES[mode];
  return fallback;
};

export const courseCategory = (course) =>
  normalizeCourseCategory(
    course?.classMode,
    course?.courseMode === "offline" ? "offline" : "recorded"
  );

export const courseModeForCategory = (category) =>
  category === "offline" ? "offline" : "online";

export const courseCategoryLabel = (course) => {
  const category = typeof course === "string" ? course : courseCategory(course);
  if (category === "online") return "Online · Meet/Zoom";
  if (category === "offline") return "Offline";
  return "Recorded";
};

export const courseModeLabel = (mode) =>
  mode === "offline" ? "Offline" : "Online";

export const isOfflineCourse = (course) =>
  courseCategory(course) === "offline";

export const sessionProviderLabel = (provider) => {
  if (provider === "zoom") return "Zoom";
  if (provider === "google_meet") return "Google Meet";
  if (provider === "offline") return "In person";
  return "Meeting link";
};

export const sessionVenue = (session, course) =>
  session?.venue || course?.venue || "";


// A course is paid only when its final price is positive. Discounts are
// validated on the server; these helpers mirror the same calculation for UI.
export const finalCoursePrice = (course) => {
  const price = Math.max(0, Number(course?.coursePrice) || 0);
  const discount = Math.min(100, Math.max(0, Number(course?.discount) || 0));
  return Math.round(price * (1 - discount / 100) * 100) / 100;
};

export const isPaidCourse = (course) => finalCoursePrice(course) > 0;

export const currencySymbol = (currency = "NPR") => {
  const code = String(currency || "").trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(code)) {
    try {
      const parts = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: code,
        maximumFractionDigits: 0,
      }).formatToParts(0);
      return parts.find((part) => part.type === "currency")?.value || code;
    } catch {
      return code;
    }
  }
  return String(currency || "NPR");
};

export const formatMoney = (amount, currency = "NPR") => {
  const value = Number(amount) || 0;
  const code = String(currency || "").trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(code)) {
    try {
      return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: code,
        maximumFractionDigits: 2,
      }).format(value);
    } catch {
      // Fall through to a plain symbol/number for unknown codes.
    }
  }
  const symbol = String(currency || "NPR");
  const digits = Number.isInteger(value) ? value.toFixed(0) : value.toFixed(2);
  return `${symbol}${digits}`;
};

export const coursePriceLabel = (course, currency = "NPR") =>
  isPaidCourse(course)
    ? formatMoney(finalCoursePrice(course), currency)
    : "Free";

export const classModeLabel = (mode) => courseCategoryLabel(mode);

export const getLiveSessions = (course) =>
  Array.isArray(course?.liveSessions) ? [...course.liveSessions] : [];

export const sortLiveSessions = (sessions) =>
  [...sessions].sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));

export const isSessionUpcoming = (session) =>
  Boolean(session?.startsAt) &&
  new Date(session.startsAt).getTime() + (Number(session.durationMinutes) || 0) * 60_000 >
    Date.now();

export const getNextLiveSession = (course) =>
  sortLiveSessions(getLiveSessions(course)).find(isSessionUpcoming) || null;

export const formatSessionDate = (startsAt, timezone) => {
  if (!startsAt) return "Date to be announced";
  try {
    const date = new Date(startsAt);
    const datePart = new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    }).format(date);
    const timePart = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
    return `${datePart} · ${timePart}${timezone && timezone !== "UTC" ? ` ${timezone}` : " UTC"}`;
  } catch {
    return String(startsAt);
  }
};

/**
 * Strip unsafe markup from educator-authored rich text before rendering it.
 * Keeps the formatting Quill produces (headings, lists, links, etc.).
 */
export const sanitizeHtml = (html = "") => {
  if (typeof document === "undefined") return "";
  const doc = new DOMParser().parseFromString(String(html), "text/html");

  doc.querySelectorAll("script, style, iframe, object, embed, form").forEach(
    (node) => node.remove()
  );

  doc.querySelectorAll("*").forEach((node) => {
    [...node.attributes].forEach((attribute) => {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim().toLowerCase();
      const isEventHandler = name.startsWith("on");
      const unsafeUrl =
        ["href", "src", "xlink:href"].includes(name) &&
        /^(javascript|data|vbscript):/.test(value);
      if (isEventHandler || unsafeUrl) node.removeAttribute(attribute.name);
    });
  });

  return doc.body.innerHTML;
};

// --- Marketplace metadata -------------------------------------------------
// Course records created before these fields existed simply fall back to the
// same defaults the server uses, so older courses render without special cases.

export const COURSE_LEVELS = [
  { id: "beginner", label: "Beginner" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
  { id: "all", label: "All levels" },
];

export const COURSE_STATUSES = [
  { id: "draft", label: "Draft" },
  { id: "published", label: "Published" },
  { id: "archived", label: "Archived" },
];

export const COURSE_VISIBILITIES = [
  { id: "public", label: "Public" },
  { id: "unlisted", label: "Unlisted" },
  { id: "private", label: "Private" },
];

const optionLabel = (options, value, fallback) =>
  options.find((option) => option.id === value)?.label || fallback;

export const levelLabel = (level) =>
  optionLabel(COURSE_LEVELS, level, "Beginner");

export const statusLabel = (status) =>
  optionLabel(COURSE_STATUSES, status, "Draft");

export const visibilityLabel = (visibility) =>
  optionLabel(COURSE_VISIBILITIES, visibility, "Public");

export const asText = (value) =>
  value === null || value === undefined ? "" : String(value);

// Textareas keep one item per line; the API accepts either lines or an array.
export const getListItems = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => asText(item).trim()).filter(Boolean);
  }
  if (typeof value !== "string") return [];
  return value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);
};

export const joinListItems = (value) => getListItems(value).join("\n");

export const getResources = (lecture) => {
  if (!Array.isArray(lecture?.resources)) return [];
  return lecture.resources
    .map((resource) => ({
      title: asText(resource?.title).trim(),
      url: asText(resource?.url).trim(),
    }))
    .filter((resource) => resource.title || resource.url);
};

export const resourceCount = (lecture) => getResources(lecture).length;

export const countCourseResources = (course) =>
  chaptersOf(course).reduce(
    (total, chapter) =>
      total + lecturesOf(chapter).reduce((sum, lecture) => sum + resourceCount(lecture), 0),
    0
  );

// Preview videos may be YouTube links or direct video files. Returns the
// shape VideoPlayer expects without guessing a source for unknown links.
export const getPreviewVideo = (url) => {
  const value = asText(url).trim();
  if (!value) return null;
  if (extractYouTubeId(value)) {
    return { lectureTitle: "Course preview", lectureUrl: value, videoSource: "youtube" };
  }
  try {
    const parsed = new URL(value);
    if (!["http:", "https:"].includes(parsed.protocol)) return null;
    return { lectureTitle: "Course preview", lectureUrl: value, videoSource: "direct" };
  } catch {
    return null;
  }
};
