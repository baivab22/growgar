import Course from "../models/Course.js";
import Enrollment from "../models/Enrollment.js";
import { ensureDb } from "../configs/mongodb.js";
import { sanitizeLiveSessions } from "./sessionController.js";
import { stripLessonQuizAnswers } from "../utils/courseFlow.js";
import {
  isPublicCourse,
  publicCourseFilter,
} from "../utils/courseMetadata.js";
import { canManageCourse } from "../utils/access.js";
import { normalizeCourseCategory } from "../utils/courseCategories.js";

const escapeRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const positiveInt = (value, fallback, max) => {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
};

// Marketplace listing: every course authored by any educator/mentor, with
// search, filters, sorting and pagination applied on the server.
export const getAllCourses = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const {
      search = "",
      category,
      instructor,
      price,
      level,
      tag,
      classMode,
      courseMode,
      sort = "newest",
    } = req.query || {};

    const page = positiveInt(req.query.page, 1, 10000);
    const limit = positiveInt(req.query.limit, 12, 48);
    // Only public, published courses belong in the marketplace. Legacy rows
    // without status/visibility remain discoverable.
    const match = publicCourseFilter();

    const term = String(search).trim();
    if (term) {
      const expression = new RegExp(escapeRegex(term), "i");
      match.$or = [
        { courseTitle: expression },
        { courseSubtitle: expression },
        { courseDescription: expression },
        { tags: expression },
      ];
    }
    if (category) match.category = String(category);
    if (instructor) match.educator = String(instructor);
    if (level) match.level = String(level);
    if (tag) match.tags = String(tag);
    // Delivery category is a single three-way choice. Legacy "live"/"hybrid"
    // filters are read as online courses; old courseMode filters still work.
    const classCategory = normalizeCourseCategory(classMode, null);
    if (classCategory) match.classMode = classCategory;
    else if (courseMode === "offline") match.classMode = "offline";
    else if (courseMode === "online") match.classMode = { $in: ["online", "recorded"] };
    if (price === "free") match.isFree = true;
    if (price === "paid") match.isFree = false;

    const sortMap = {
      newest: { createdAt: -1 },
      popular: { enrollmentCountComputed: -1, createdAt: -1 },
      learners: { enrollmentCountComputed: -1, createdAt: -1 },
      rating: { ratingAverageComputed: -1, ratingCountComputed: -1 },
      "price-low": { finalPrice: 1 },
      "price-high": { finalPrice: -1 },
      featured: { ratingAverageComputed: -1, enrollmentCountComputed: -1 },
    };

    const decorate = [
      {
        $addFields: {
          ratingCountComputed: { $size: { $ifNull: ["$courseRatings", []] } },
          ratingAverageComputed: {
            $cond: [
              { $gt: [{ $size: { $ifNull: ["$courseRatings", []] } }, 0] },
              { $round: [{ $avg: "$courseRatings.rating" }, 2] },
              0,
            ],
          },
          enrollmentCountComputed: {
            $size: { $ifNull: ["$enrolledStudents", []] },
          },
          sectionCount: { $size: { $ifNull: ["$courseContent", []] } },
          lessonCount: {
            $sum: {
              $map: {
                input: { $ifNull: ["$courseContent", []] },
                as: "chapter",
                in: { $size: { $ifNull: ["$$chapter.chapterContent", []] } },
              },
            },
          },
          finalPrice: {
            $multiply: [
              { $ifNull: ["$coursePrice", 0] },
              { $subtract: [1, { $divide: [{ $ifNull: ["$discount", 0] }, 100] }] },
            ],
          },
        },
      },
    ];

    const [docs, countResult] = await Promise.all([
      Course.aggregate([
        { $match: match },
        ...decorate,
        { $sort: sortMap[sort] || sortMap.newest },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        {
          $lookup: {
            from: "users",
            localField: "educator",
            foreignField: "_id",
            as: "educatorInfo",
          },
        },
        {
          $unwind: { path: "$educatorInfo", preserveNullAndEmptyArrays: true },
        },
        {
          $addFields: {
            educator: {
              _id: "$educatorInfo._id",
              name: "$educatorInfo.name",
              imageUrl: "$educatorInfo.imageUrl",
              bio: "$educatorInfo.bio",
              role: "$educatorInfo.role",
            },
          },
        },
        {
          $project: {
            educatorInfo: 0,
            courseContent: 0,
            enrolledStudents: 0,
            quiz: 0,
          },
        },
      ]),
      Course.aggregate([{ $match: match }, { $count: "total" }]),
    ]);

    const total = countResult[0]?.total || 0;
    const courses = docs.map((doc) => ({
      ...doc,
      ratingAverage: doc.ratingAverageComputed || 0,
      ratingCount: doc.ratingCountComputed || 0,
      enrollmentCount: doc.enrollmentCountComputed || 0,
      liveSessions: sanitizeLiveSessions(doc.liveSessions, false),
    }));

    res.status(200).json({
      status: "success",
      resultsNum: total,
      data: {
        courses,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Facet values are derived from every course in the catalog, not just the
// current page, so learners can discover and filter by any instructor/mentor.
export const getCourseFacets = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const courses = await Course.find(publicCourseFilter())
      .select("category educator tags")
      .populate({ path: "educator", select: "name imageUrl bio" })
      .lean();

    const categories = new Set();
    const tags = new Set();
    const instructors = new Map();

    courses.forEach((course) => {
      if (course.category) categories.add(String(course.category));

      (Array.isArray(course.tags) ? course.tags : []).forEach((tag) => {
        if (tag) tags.add(String(tag));
      });

      const educator = course.educator;
      if (!educator) return;

      const id =
        typeof educator === "object"
          ? String(educator._id || educator.id || "")
          : String(educator);
      if (!id) return;

      const isObject = typeof educator === "object";
      const name = isObject && educator.name ? String(educator.name) : "Growgar educator";
      const imageUrl = isObject && educator.imageUrl ? String(educator.imageUrl) : "";
      const bio = isObject && educator.bio ? String(educator.bio) : "";

      if (!instructors.has(id)) {
        instructors.set(id, { id, name, imageUrl, bio });
      }
    });

    const alphabetically = (a, b) => String(a).localeCompare(String(b));

    res.status(200).json({
      status: "success",
      data: {
        categories: [...categories].sort(alphabetically),
        instructors: [...instructors.values()].sort((a, b) =>
          a.name.localeCompare(b.name)
        ),
        tags: [...tags].sort(alphabetically).slice(0, 60),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getCourseId = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { id } = req.params;
    const course = await Course.findById(id).populate({
      path: "educator",
      select: "name imageUrl bio role",
    });

    const viewer = await req.auth?.();

    if (!course) {
      return res
        .status(404)
        .json({ success: false, message: "Course not found" });
    }

    if (!isPublicCourse(course) && !canManageCourse(viewer, course)) {
      return res
        .status(404)
        .json({ success: false, message: "Course not found" });
    }

    // Public detail pages only expose explicitly free preview lessons.
    // Enrolled learners receive protected URLs from /api/user/enrolled-courses.
    course.courseContent.forEach((chapter) => {
      chapter.chapterContent.forEach((lecture) => {
        if (!lecture.isPreviewFree) {
          lecture.lectureUrl = "";
        }
      });
    });

    const viewerId = viewer?.userId;
    const canJoinLive =
      Boolean(viewerId) &&
      Boolean(
        await Enrollment.exists({
          courseId: String(course._id),
          userId: String(viewerId),
        })
      );

    const courseObject = course.toObject();
    // Quiz answers and Zoom credentials must stay server-side.
    const quiz = (courseObject.quiz || []).map(({ question, options }) => ({
      question,
      options,
    }));
    const { quiz: _quizWithAnswers, ...safeCourse } =
      stripLessonQuizAnswers(courseObject);
    safeCourse.liveSessions = sanitizeLiveSessions(
      courseObject.liveSessions,
      canJoinLive
    );

    res.status(200).json({
      success: true,
      data: {
        course: { ...safeCourse, quiz },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
