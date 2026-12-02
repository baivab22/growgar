import fs from "fs";
import crypto from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import Course from "../models/Course.js";
import Enrollment from "../models/Enrollment.js";
import User from "../models/User.js";
import CourseProgress from "../models/CourseProgress.js";
import Certificate from "../models/Certificate.js";
import { ensureDb } from "../configs/mongodb.js";
import { isCloudinaryConfigured } from "../configs/cloudinary.js";
import { canManageCourse, managedCourseFilter } from "../utils/access.js";
import {
  sanitizeDiscount,
  sanitizePrice,
} from "../utils/pricing.js";
import {
  normalizeLiveSessions,
  sanitizeLiveSessions,
} from "./sessionController.js";
import {
  categoryForCourse,
  courseModeForCategory,
  normalizeCourseCategory,
  usesLiveSessions,
} from "../utils/courseCategories.js";
import { normalizeCourseMetadata } from "../utils/courseMetadata.js";
import {
  MAX_PASS_SCORE,
  MIN_PASS_SCORE,
  normalizeQuizQuestions,
  normalizeQuizSettings,
} from "../utils/quizGrading.js";
import { normalizeResources as normalizeResourceList } from "../utils/resources.js";
import { notifyCourseUpdate } from "./announcementController.js";

const newId = () => crypto.randomBytes(8).toString("hex");

const normalizeQuiz = (quiz) => {
  const questions = Array.isArray(quiz) ? quiz : [];
  // Never filter blank options: that can silently change which answer is
  // marked correct. Reject the whole question instead.
  const valid = questions.every((question) => {
    const prompt = String(question?.question || "").trim();
    const rawOptions = Array.isArray(question?.options) ? question.options : [];
    const options = rawOptions.map((option) => String(option ?? "").trim());
    const indices = Array.isArray(question?.correctIndices)
      ? question.correctIndices
      : [question?.correctIndex];
    return (
      prompt &&
      options.length >= 2 &&
      options.every(Boolean) &&
      indices.some((index) => {
        const parsed = Number(index);
        return Number.isInteger(parsed) && parsed >= 0 && parsed < options.length;
      })
    );
  });

  return { valid, questions: normalizeQuizQuestions(questions) };
};

const lessonsHaveQuizzes = (course) =>
  (course?.courseContent || []).every((chapter) =>
    (chapter?.chapterContent || []).every(
      (lecture) => Array.isArray(lecture?.quiz) && lecture.quiz.length > 0
    )
  );

const requireLessonQuizzes = (res, course) => {
  if (lessonsHaveQuizzes(course)) return false;
  res.status(400).json({
    success: false,
    message: "Every lesson needs at least one quiz question before publishing.",
  });
  return true;
};

// Every new course must carry the instructor's chosen pass mark. Do not
// silently fall back to the legacy 70% default here: that would hide a
// missing authoring step and make grading rules unclear to learners.
const requireCoursePassMark = (res, quizSettings) => {
  const raw = quizSettings?.passScore;
  const passScore = Number(raw);
  if (
    raw === undefined ||
    raw === null ||
    raw === "" ||
    !Number.isInteger(passScore) ||
    passScore < MIN_PASS_SCORE ||
    passScore > MAX_PASS_SCORE
  ) {
    res.status(400).json({
      success: false,
      message: `Specify a course pass mark between ${MIN_PASS_SCORE} and ${MAX_PASS_SCORE} percent.`,
    });
    return true;
  }
  return false;
};

// A course has one delivery category. `courseMode` is kept derived so older
// clients and reports still see online/offline.
const resolveCategory = (input = {}, existing = null) => {
  const requested = normalizeCourseCategory(input.classMode, null);
  if (requested) return requested;
  if (input.courseMode === "offline") return "offline";
  return existing ? categoryForCourse(existing) : "recorded";
};

const applyCategory = (course, category) => {
  course.classMode = category;
  course.courseMode = courseModeForCategory(category);
};

const sessionsForCategory = (sessions, category) => {
  if (!usesLiveSessions(category)) return [];
  return (Array.isArray(sessions) ? sessions : []).map((session) => {
    const plain =
      typeof session?.toObject === "function" ? session.toObject() : session;
    if (category === "offline") {
      return { ...plain, provider: "offline", joinUrl: "" };
    }
    if (plain?.provider === "offline") {
      return { ...plain, provider: "manual" };
    }
    return plain;
  });
};

// Paid courses are opt-in: an omitted price means a free course. Discounts are
// always clamped server-side so a crafted client cannot create a negative order.
const normalizePriceFields = (input = {}) => ({
  coursePrice: sanitizePrice(input.coursePrice ?? 0),
  discount: sanitizeDiscount(input.discount ?? 0),
});

const storeThumbnail = async (imageFile) => {
  if (!imageFile) return null;
  try {
    if (isCloudinaryConfigured()) {
      const imageUpload = await cloudinary.uploader.upload(imageFile.path);
      return imageUpload.secure_url;
    }
    const image = await fs.promises.readFile(imageFile.path);
    return `data:${imageFile.mimetype || "image/jpeg"};base64,${image.toString(
      "base64"
    )}`;
  } finally {
    if (imageFile.path) await fs.promises.unlink(imageFile.path).catch(() => {});
  }
};

const findManageableCourse = async (req, res) => {
  const user = await req.auth();
  const course = await Course.findById(req.params.id);
  if (!course) {
    res.status(404).json({ success: false, message: "Course not found" });
    return null;
  }
  if (!canManageCourse(user, course)) {
    res.status(403).json({
      success: false,
      message: "You can only manage courses you created.",
    });
    return null;
  }
  return course;
};

// Certificates print the instructor's signature photograph, so a course may
// not go live until that image is on file. Drafts stay editable without one.
const requireInstructorSignature = async (res, userId) => {
  const instructor = await User.findById(userId).select("signatureUrl");
  if (instructor?.signatureUrl) return false;
  res.status(400).json({
    success: false,
    message:
      "Upload your signature photograph before publishing a course. Certificates for your courses display your signature.",
  });
  return true;
};

const storeSignatureImage = async (imageFile) => {
  const dataUri = `data:${imageFile.mimetype || "image/jpeg"};base64,${imageFile.buffer.toString(
    "base64"
  )}`;
  if (!isCloudinaryConfigured()) return dataUri;
  const uploaded = await cloudinary.uploader.upload(dataUri, {
    folder: "growgar/signatures",
  });
  return uploaded.secure_url;
};

// Signature photograph for course certificates. Only the signed-in educator's
// own profile is written; the image is an allowed type capped at 2 MB by
// multer, so it is safe to keep inline when Cloudinary is not configured.
export const updateEducatorSignature = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message:
          "Choose a signature photograph (JPG, PNG, WEBP or GIF up to 2 MB) to upload.",
      });
    }

    user.signatureUrl = await storeSignatureImage(req.file);
    await user.save();

    return res.status(200).json({
      status: "success",
      success: true,
      message:
        "Signature photograph saved. It now appears on certificates for your courses.",
      data: { user },
    });
  } catch (error) {
    console.error("Update signature error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

const normalizeResources = (resources, existing = []) => {
  const existingById = new Map(
    (Array.isArray(existing) ? existing : []).map((resource) => [
      String(resource?.resourceId),
      resource,
    ])
  );
  return normalizeResourceList(resources).map((resource) => {
    const previous = existingById.get(resource.resourceId) || {};
    return {
      ...previous.toObject?.(),
      ...resource,
      storagePath: resource.storagePath || String(previous.storagePath || ""),
      uploadedBy: resource.uploadedBy || String(previous.uploadedBy || ""),
    };
  });
};

const normalizeLecture = (lecture, existing = {}) => {
  const lectureTitle = String(lecture?.lectureTitle ?? existing.lectureTitle ?? "").trim();
  const lectureDescription = String(
    lecture?.lectureDescription ?? existing.lectureDescription ?? ""
  ).trim();
  const lectureDuration = Number(
    lecture?.lectureDuration ?? existing.lectureDuration
  );
  const videoSource =
    lecture?.videoSource ?? existing.videoSource ?? "youtube";
  const lectureUrl = String(
    lecture?.lectureUrl ?? existing.lectureUrl ?? ""
  ).trim();
  const isPreviewFree =
    lecture?.isPreviewFree ?? existing.isPreviewFree ?? false;
  const quizInput =
    lecture && Object.prototype.hasOwnProperty.call(lecture, "quiz")
      ? lecture.quiz
      : existing.quiz;
  const quiz = normalizeQuiz(quizInput);
  const quizSettingsInput =
    lecture && Object.prototype.hasOwnProperty.call(lecture, "quizSettings")
      ? lecture.quizSettings
      : existing.quizSettings;
  const quizSettings = quizSettingsInput
    ? normalizeQuizSettings(
        quizSettingsInput.toObject?.() || quizSettingsInput
      )
    : null;
  const resourcesInput =
    lecture && Object.prototype.hasOwnProperty.call(lecture, "resources")
      ? lecture.resources
      : existing.resources;

  if (
    !lectureTitle ||
    !Number.isFinite(lectureDuration) ||
    lectureDuration <= 0 ||
    !["youtube", "cloudinary", "direct"].includes(videoSource) ||
    !lectureUrl ||
    !quiz.valid
  ) {
    return null;
  }

  return {
    lectureTitle,
    lectureDescription,
    lectureDuration,
    lectureUrl,
    videoSource,
    isPreviewFree: Boolean(isPreviewFree),
    quiz: quiz.questions,
    quizSettings,
    resources: normalizeResources(resourcesInput, existing.resources),
  };
};

// Course creation receives the whole editor state at once. Fill in any
// client-generated ids here as well so the API is safe on its own.
const normalizeCourseContent = (content) => {
  const chapters = Array.isArray(content) ? content : [];
  const normalized = [];

  for (const [chapterIndex, chapter] of chapters.entries()) {
    const lectures = Array.isArray(chapter?.chapterContent)
      ? chapter.chapterContent
      : [];
    const chapterContent = [];

    for (const [lectureIndex, lecture] of lectures.entries()) {
      const normalizedLecture = normalizeLecture(lecture);
      if (!normalizedLecture) {
        return {
          valid: false,
          message: `Chapter ${chapterIndex + 1}, lesson ${
            lectureIndex + 1
          } needs a title, a positive duration, a video URL and valid quiz answers.`,
        };
      }
      if (!normalizedLecture.quiz.length) {
        return {
          valid: false,
          message: `Add at least one quiz question to chapter ${
            chapterIndex + 1
          }, lesson ${lectureIndex + 1}.`,
        };
      }

      chapterContent.push({
        ...normalizedLecture,
        lectureId: String(lecture?.lectureId || newId()),
        lectureOrder: Number(lecture?.lectureOrder) || lectureIndex + 1,
      });
    }

    normalized.push({
      chapterId: String(chapter?.chapterId || newId()),
      chapterTitle:
        String(chapter?.chapterTitle || "").trim() || `Chapter ${chapterIndex + 1}`,
      chapterOrder: Number(chapter?.chapterOrder) || chapterIndex + 1,
      chapterContent,
    });
  }

  return { valid: true, chapters: normalized };
};

// Add New Course:
export const addCourse = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { courseData } = req.body;
    const imageFile = req.file;
    const { userId } = await req.auth();

    if (!userId) {
      return res
        .status(401)
        .json({ success: false, message: "User not authenticated" });
    }

    if (!imageFile) {
      return res
        .status(400)
        .json({ success: false, message: "Thumbnail is required" });
    }

    let parsedCourseData;
    try {
      parsedCourseData = JSON.parse(courseData);
    } catch {
      return res
        .status(400)
        .json({ success: false, message: "Invalid course data format" });
    }

    const quiz = normalizeQuiz(parsedCourseData.quiz);
    if (!quiz.valid) {
      return res.status(400).json({
        success: false,
        message:
          "Each quiz question needs a prompt, at least two options and a correct answer.",
      });
    }
    parsedCourseData.quiz = quiz.questions;

    const content = normalizeCourseContent(parsedCourseData.courseContent);
    if (!content.valid) {
      return res.status(400).json({
        success: false,
        message: content.message,
      });
    }
    parsedCourseData.courseContent = content.chapters;

    const category = resolveCategory(parsedCourseData);
    const venue = String(parsedCourseData.venue || "").trim();
    if (category === "offline" && !venue) {
      return res.status(400).json({
        success: false,
        message: "Add a venue for offline courses.",
      });
    }
    if (category === "recorded" && venue) parsedCourseData.venue = "";

    const sessions = normalizeLiveSessions(
      sessionsForCategory(parsedCourseData.liveSessions, category)
    );
    if (!sessions.valid) {
      return res.status(400).json({ success: false, message: sessions.message });
    }
    parsedCourseData.liveSessions = sessions.sessions;

    const courseTitle = String(parsedCourseData.courseTitle || "").trim();
    const courseDescription = String(parsedCourseData.courseDescription || "").trim();
    if (!courseTitle || !courseDescription) {
      return res.status(400).json({
        success: false,
        message: "A course title and description are required.",
      });
    }

    if (requireCoursePassMark(res, parsedCourseData.quizSettings)) return;

    const prices = normalizePriceFields(parsedCourseData);
    const metadata = normalizeCourseMetadata({
      ...parsedCourseData,
      ...prices,
      // Existing clients do not send a status; keep new courses public so the
      // current marketplace and test flows keep working. Drafts are opt-in.
      status: parsedCourseData.status || "published",
    });
    if (metadata.status === "published" && requireLessonQuizzes(res, { courseContent: parsedCourseData.courseContent })) {
      return;
    }
    if (
      metadata.status === "published" &&
      (await requireInstructorSignature(res, userId))
    ) {
      return;
    }
    const newCourse = await Course.create({
      courseTitle,
      courseDescription,
      ...prices,
      ...metadata,
      courseContent: parsedCourseData.courseContent,
      quiz: parsedCourseData.quiz,
      quizSettings: normalizeQuizSettings(parsedCourseData.quizSettings),
      liveSessions: parsedCourseData.liveSessions,
      classMode: category,
      courseMode: courseModeForCategory(category),
      venue: category === "offline" ? venue : "",
      courseThumbnail: await storeThumbnail(imageFile),
      educator: userId,
    });

    res.status(201).json({
      success: true,
      message: "Course created successfully",
      data: newCourse,
    });
  } catch (error) {
    console.error("Add course error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// Get one course with all editor data (including quiz answers and video URLs).
export const getEducatorCourse = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await findManageableCourse(req, res);
    if (!course) return;

    return res.status(200).json({
      status: "success",
      success: true,
      data: { course },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Update course details, quiz and publish state. Thumbnail is optional.
export const updateCourse = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await findManageableCourse(req, res);
    if (!course) return;
    const { userId } = await req.auth();

    let payload = req.body || {};
    if (payload.courseData) {
      try {
        payload = JSON.parse(payload.courseData);
      } catch {
        return res
          .status(400)
          .json({ success: false, message: "Invalid course data format" });
      }
    }

    const wasPublished = Boolean(course.isPublished);
    const {
      courseTitle,
      courseDescription,
      quiz,
      isPublished,
      venue,
      classMode,
      liveSessions,
    } = payload;
    if (
      typeof courseTitle !== "string" ||
      !courseTitle.trim() ||
      typeof courseDescription !== "string" ||
      !courseDescription.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Title and description are required.",
      });
    }

    const normalizedQuiz = normalizeQuiz(quiz ?? []);
    if (!normalizedQuiz.valid) {
      return res.status(400).json({
        success: false,
        message:
          "Each quiz question needs a prompt, at least two options and a correct answer.",
      });
    }

    course.courseTitle = courseTitle.trim();
    course.courseDescription = courseDescription;
    course.quiz = normalizedQuiz.questions;
    if (payload.quizSettings !== undefined) {
      if (requireCoursePassMark(res, payload.quizSettings)) return;
      course.quizSettings = normalizeQuizSettings(payload.quizSettings);
    }
    if (payload.coursePrice !== undefined || payload.discount !== undefined) {
      const prices = normalizePriceFields(payload);
      if (payload.coursePrice !== undefined) course.coursePrice = prices.coursePrice;
      if (payload.discount !== undefined) course.discount = prices.discount;
    }

    const metadata = normalizeCourseMetadata(
      {
        ...payload,
        ...(typeof isPublished === "boolean" ? { isPublished } : {}),
      },
      course
    );
    if (metadata.status === "published" && requireLessonQuizzes(res, course)) return;
    // Editing an already-live course stays possible; only the transition to
    // published requires the signature photograph on file.
    if (
      metadata.status === "published" &&
      !wasPublished &&
      (await requireInstructorSignature(res, userId))
    ) {
      return;
    }
    Object.assign(course, metadata);
    const nextCategory = resolveCategory(
      { ...payload, classMode: classMode ?? payload.classMode },
      course
    );
    const nextVenue = venue !== undefined ? String(venue).trim() : course.venue || "";
    if (nextCategory === "offline" && !nextVenue) {
      return res.status(400).json({
        success: false,
        message: "Add a venue for offline courses.",
      });
    }
    applyCategory(course, nextCategory);
    course.venue = nextCategory === "offline" ? nextVenue : "";

    const sourceSessions =
      liveSessions !== undefined
        ? liveSessions
        : course.liveSessions || [];
    const normalizedSessions = normalizeLiveSessions(
      sessionsForCategory(sourceSessions, nextCategory)
    );
    if (!normalizedSessions.valid) {
      return res.status(400).json({
        success: false,
        message: normalizedSessions.message,
      });
    }
    course.liveSessions = normalizedSessions.sessions;
    if (req.file) course.courseThumbnail = await storeThumbnail(req.file);

    await course.save();
    if (!wasPublished && course.isPublished) {
      await notifyCourseUpdate(
        course,
        "Course update",
        `${course.courseTitle} now has new published content.`
      );
    }

    return res.status(200).json({
      status: "success",
      success: true,
      message: "Course updated successfully",
      data: { course },
    });
  } catch (error) {
    console.error("Update course error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Delete a course and the records that belong to it.
export const deleteCourse = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await findManageableCourse(req, res);
    if (!course) return;

    const courseId = String(course._id);
    await Promise.all([
      Course.deleteOne({ _id: course._id }),
      Enrollment.deleteMany({ courseId: course._id }),
      CourseProgress.deleteMany({ courseId }),
      Certificate.deleteMany({ courseId }),
      User.updateMany(
        { enrolledCourses: course._id },
        { $pull: { enrolledCourses: course._id } }
      ),
    ]);

    return res.status(200).json({
      status: "success",
      success: true,
      message: "Course deleted successfully",
    });
  } catch (error) {
    console.error("Delete course error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

const findChapter = (course, chapterId) =>
  course.courseContent.find(
    (chapter) => String(chapter.chapterId) === String(chapterId)
  );

export const addChapter = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await findManageableCourse(req, res);
    if (!course) return;

    const chapterTitle = String(req.body?.chapterTitle || "").trim();
    if (!chapterTitle) {
      return res
        .status(400)
        .json({ success: false, message: "Chapter title is required." });
    }

    course.courseContent.push({
      chapterId: newId(),
      chapterTitle,
      chapterContent: [],
      chapterOrder: course.courseContent.length + 1,
      collapsed: false,
    });
    await course.save();

    return res.status(201).json({
      status: "success",
      success: true,
      message: "Chapter added successfully",
      data: { course },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateChapter = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await findManageableCourse(req, res);
    if (!course) return;

    const chapter = findChapter(course, req.params.chapterId);
    if (!chapter) {
      return res.status(404).json({ success: false, message: "Chapter not found" });
    }

    const chapterTitle = String(req.body?.chapterTitle || "").trim();
    if (!chapterTitle) {
      return res
        .status(400)
        .json({ success: false, message: "Chapter title is required." });
    }

    chapter.chapterTitle = chapterTitle;
    await course.save();

    return res.status(200).json({
      status: "success",
      success: true,
      message: "Chapter updated successfully",
      data: { course },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteChapter = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await findManageableCourse(req, res);
    if (!course) return;

    const index = course.courseContent.findIndex(
      (chapter) => String(chapter.chapterId) === String(req.params.chapterId)
    );
    if (index === -1) {
      return res.status(404).json({ success: false, message: "Chapter not found" });
    }

    course.courseContent.splice(index, 1);
    course.courseContent.forEach((chapter, position) => {
      chapter.chapterOrder = position + 1;
    });
    await course.save();

    return res.status(200).json({
      status: "success",
      success: true,
      message: "Chapter deleted successfully",
      data: { course },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const addLecture = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await findManageableCourse(req, res);
    if (!course) return;

    const chapter = findChapter(course, req.params.chapterId);
    if (!chapter) {
      return res.status(404).json({ success: false, message: "Chapter not found" });
    }

    const lecture = normalizeLecture(req.body);
    if (!lecture) {
      return res.status(400).json({
        success: false,
        message: "Title, duration and video URL are required.",
      });
    }

    chapter.chapterContent.push({
      ...lecture,
      lectureId: newId(),
      lectureOrder: chapter.chapterContent.length + 1,
    });
    await course.save();

    return res.status(201).json({
      status: "success",
      success: true,
      message: "Lecture added successfully",
      data: { course },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateLecture = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await findManageableCourse(req, res);
    if (!course) return;

    const chapter = findChapter(course, req.params.chapterId);
    const existing = chapter?.chapterContent.find(
      (lecture) => String(lecture.lectureId) === String(req.params.lectureId)
    );
    if (!existing) {
      return res.status(404).json({ success: false, message: "Lecture not found" });
    }

    const lecture = normalizeLecture(req.body, existing);
    if (!lecture) {
      return res.status(400).json({
        success: false,
        message: "Title, duration and video URL are required.",
      });
    }

    Object.assign(existing, lecture);
    await course.save();

    return res.status(200).json({
      status: "success",
      success: true,
      message: "Lecture updated successfully",
      data: { course },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteLecture = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await findManageableCourse(req, res);
    if (!course) return;

    const chapter = findChapter(course, req.params.chapterId);
    const index = chapter?.chapterContent.findIndex(
      (lecture) => String(lecture.lectureId) === String(req.params.lectureId)
    );
    if (index === undefined || index === -1) {
      return res.status(404).json({ success: false, message: "Lecture not found" });
    }

    chapter.chapterContent.splice(index, 1);
    chapter.chapterContent.forEach((lecture, position) => {
      lecture.lectureOrder = position + 1;
    });
    await course.save();

    return res.status(200).json({
      status: "success",
      success: true,
      message: "Lecture deleted successfully",
      data: { course },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Quick publish/unpublish toggle used by the course list.
export const updateCoursePublish = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await findManageableCourse(req, res);
    if (!course) return;
    const { userId } = await req.auth();

    if (typeof req.body?.isPublished !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isPublished must be true or false.",
      });
    }

    if (req.body.isPublished && requireLessonQuizzes(res, course)) return;
    if (
      req.body.isPublished &&
      !course.isPublished &&
      (await requireInstructorSignature(res, userId))
    ) {
      return;
    }
    course.isPublished = req.body.isPublished;
    await course.save();

    return res.status(200).json({
      status: "success",
      success: true,
      message: course.isPublished
          ? "Course published"
          : "Course unpublished",
      data: { course },
    });
  } catch (error) {
    console.error("Publish course error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Move a chapter up or down in the course outline.
export const moveChapter = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await findManageableCourse(req, res);
    if (!course) return;

    const index = course.courseContent.findIndex(
      (chapter) => String(chapter.chapterId) === String(req.params.chapterId)
    );
    const step = req.body?.direction === "up" ? -1 : 1;
    const target = index + step;
    if (index === -1 || target < 0 || target >= course.courseContent.length) {
      return res.status(400).json({
        success: false,
        message: "Chapter cannot be moved any further.",
      });
    }

    const [chapter] = course.courseContent.splice(index, 1);
    course.courseContent.splice(target, 0, chapter);
    course.courseContent.forEach((item, position) => {
      item.chapterOrder = position + 1;
    });
    await course.save();

    return res.status(200).json({
      status: "success",
      success: true,
      message: "Chapter moved successfully",
      data: { course },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Move a lesson up or down inside its chapter.
export const moveLecture = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const course = await findManageableCourse(req, res);
    if (!course) return;

    const chapter = findChapter(course, req.params.chapterId);
    const index = chapter?.chapterContent.findIndex(
      (lecture) => String(lecture.lectureId) === String(req.params.lectureId)
    );
    const step = req.body?.direction === "up" ? -1 : 1;
    const target = (index ?? -1) + step;
    if (
      index === -1 ||
      index === undefined ||
      target < 0 ||
      target >= chapter.chapterContent.length
    ) {
      return res.status(400).json({
        success: false,
        message: "Lesson cannot be moved any further.",
      });
    }

    const [lecture] = chapter.chapterContent.splice(index, 1);
    chapter.chapterContent.splice(target, 0, lecture);
    chapter.chapterContent.forEach((item, position) => {
      item.lectureOrder = position + 1;
    });
    await course.save();

    return res.status(200).json({
      status: "success",
      success: true,
      message: "Lesson moved successfully",
      data: { course },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Get Edu Courses:
export const getEducatorCourses = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const user = await req.auth();
    if (!user?.userId) {
      return res
        .status(401)
        .json({ success: false, message: "User not authenticated" });
    }
    // Admins see every course in the studio; educators see only their own.
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const filter = managedCourseFilter(user);
    const [courses, total] = await Promise.all([
      Course.find(filter)
        .populate("educator", "name imageUrl bio")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Course.countDocuments(filter),
    ]);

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

// Get Educator Dashboard Data (Courses, Students, Enrollments)
export const educatorDashboardData = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const user = await req.auth();
    const courses = await Course.find(managedCourseFilter(user));
    const totalCourses = courses.length;

    const courseIds = courses.map((course) => course._id);
    const enrollments = await Enrollment.find({
      courseId: { $in: courseIds },
    });

    const enrolledStudentsData = [];
    for (const course of courses) {
      const students = await User.find(
        { _id: { $in: course.enrolledStudents } },
        "name imageUrl"
      );
      for (const student of students) {
        enrolledStudentsData.push({
          student,
          courseTitle: course.courseTitle,
        });
      }
    }

    res.status(200).json({
      status: "success",
      data: {
        enrolledStudentsData,
        totalEnrollments: enrollments.length,
        totalStudents: new Set(enrollments.map((item) => item.userId)).size,
        totalCourses,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Get Enrolled Students Data with Enrollment Records:
export const getEnrolledStudentsData = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const user = await req.auth();
    const courses = await Course.find(managedCourseFilter(user));
    const courseIds = courses.map((course) => course._id);
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const filter = { courseId: { $in: courseIds } };
    const [enrollments, total] = await Promise.all([
      Enrollment.find(filter)
        .populate("userId", "name imageUrl")
        .populate("courseId", "courseTitle")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Enrollment.countDocuments(filter),
    ]);

    const enrolledStudents = enrollments.map((enrollment) => ({
      student: enrollment.userId,
      courseTitle: enrollment.courseId?.courseTitle,
      enrollmentDate: enrollment.createdAt,
    }));

    res.status(200).json({
      status: "success",
      resultsNum: total,
      data: {
        enrolledStudents,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

