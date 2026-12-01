import fs from "node:fs";
import { v2 as cloudinary } from "cloudinary";
import Course from "../models/Course.js";
import Enrollment from "../models/Enrollment.js";
import User from "../models/User.js";
import CourseProgress from "../models/CourseProgress.js";
import { ensureDb } from "../configs/mongodb.js";
import { canManageCourse } from "../utils/access.js";
import { isPublicCourse } from "../utils/courseMetadata.js";
import { isCloudinaryConfigured } from "../configs/cloudinary.js";
import { uploadProfileImage } from "../configs/multer.js";
import { hashPassword, verifyPassword } from "./authController.js";
import { sanitizeLiveSessions } from "./sessionController.js";
import {
  completionReadiness,
  ensureLessonProgress,
  isLessonUnlocked,
  orderedLectures,
  publicQuiz,
  stripLessonQuizAnswers,
} from "../utils/courseFlow.js";
import { publicResources } from "../utils/resources.js";
import { enrollUserInCourse } from "../utils/enrollment.js";
import {
  calculateProgress,
  maybeIssueCertificate,
} from "../utils/certificate.js";
import { finalPrice } from "../utils/pricing.js";

// Get User Data:
export const getUserData = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId } = await req.auth();
    const user = await User.findById(userId);

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    res.status(200).json({
      status: "success",
      data: {
        user,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Users Enrolled Courses with Lecture Links:
export const userEnrolledCourses = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId } = await req.auth();

    const userData = await User.findById(userId).populate("enrolledCourses");
    if (!userData) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    // Quiz answers stay server-side, but learners need the prompts and
    // options in the player so they can actually take the quiz.
    const enrolledCourses = userData.enrolledCourses
      .map((course) => {
        const courseObject = stripLessonQuizAnswers(
          course?.toObject?.() || course
        );
        if (!courseObject) return null;
        const { quiz, ...safeCourse } = courseObject;
        return {
          ...safeCourse,
          liveSessions: sanitizeLiveSessions(safeCourse.liveSessions, true),
          quiz: (quiz || []).map(({ question, options }) => ({
            question,
            options,
          })),
        };
      })
      .filter(Boolean);

    res.status(200).json({
      status: "success",
      data: { enrolledCourses },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Paid courses are activated by an admin-approved student payment. Enrollment
// is a learner feature; educators preview courses through their studio access.
export const enrollCourse = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { courseId } = req.body;
    const { userId } = await req.auth();
    const userData = await User.findById(userId).select("enrolledCourses");
    const courseData = await Course.findById(courseId);

    if (!userData)
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    if (!courseData || !isPublicCourse(courseData))
      return res
        .status(404)
        .json({ success: false, message: "Course not found" });

    const alreadyEnrolled =
      userData.enrolledCourses.some((id) => String(id) === String(courseId)) ||
      (await Enrollment.exists({ userId, courseId: courseData._id }));
    if (alreadyEnrolled) {
      return res.status(200).json({
        status: "success",
        message: "You are already enrolled in this course.",
      });
    }

    if (finalPrice(courseData) > 0) {
      return res.status(402).json({
        success: false,
        code: "PAYMENT_REQUIRED",
        message: "This is a paid course. Complete the QR payment to enroll.",
      });
    }

    await enrollUserInCourse(userId, courseData);

    res.status(200).json({
      status: "success",
      message: "Enrolled successfully.",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
    console.error("Enrollment error:", error);
  }
};

// Marking a lesson complete reveals its quiz. Later lessons stay locked until
// that quiz is passed, so progress cannot be skipped by calling this endpoint.
export const updateUserCourseProgress = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId } = await req.auth();
    const {
      courseId,
      lectureId,
      positionSeconds,
      durationSeconds,
      percentWatched,
    } = req.body || {};

    const course = await Course.findById(courseId).select("courseContent quiz");
    if (!course) {
      return res
        .status(404)
        .json({ success: false, message: "Course not found" });
    }

    const lessons = orderedLectures(course);
    const index = lessons.findIndex(
      (lesson) => lesson.lectureId === String(lectureId)
    );
    if (index === -1) {
      return res
        .status(400)
        .json({ success: false, message: "Lecture not found in this course" });
    }

    const user = await User.findById(userId).select("enrolledCourses");
    const isEnrolled = user?.enrolledCourses?.some(
      (id) => String(id) === String(courseId)
    );
    if (!isEnrolled) {
      return res.status(403).json({
        success: false,
        message: "Enroll in this course before tracking progress.",
      });
    }

    let progressData = await CourseProgress.findOne({ userId, courseId });
    if (!progressData) {
      progressData = await CourseProgress.create({
        userId,
        courseId,
        lectureCompleted: [],
        lessonProgress: [],
      });
    }

    if (index > 0 && !isLessonUnlocked(progressData, lessons, index)) {
      return res.status(403).json({
        success: false,
        message: "Pass the previous lesson's quiz to unlock this lesson.",
      });
    }

    const lesson = lessons[index];
    // Every lesson must have its own quiz before a learner can continue. If a
    // quiz is missing, do not record a pass here — the learner stays on this
    // lesson until the educator adds a quiz.
    if (!lesson.hasQuiz) {
      return res.status(400).json({
        success: false,
        message:
          "This lesson has no quiz yet. Ask your educator to add one before continuing.",
      });
    }

    const entry = ensureLessonProgress(progressData, lesson.lectureId);
    const alreadyWatched = entry.watched;
    entry.watched = true;
    if (!entry.startedAt) entry.startedAt = new Date();
    const position = Math.max(0, Number(positionSeconds) || 0);
    const duration = Math.max(0, Number(durationSeconds) || 0);
    if (position) entry.lastPositionSeconds = position;
    if (duration) entry.durationSeconds = duration;
    entry.percentWatched = Math.min(
      100,
      Math.max(Number(percentWatched) || (duration ? (position * 100) / duration : 0), 0)
    );
    entry.lastAccessedAt = new Date();
    progressData.lastAccessedLessonId = lesson.lectureId;
    progressData.lastAccessedAt = new Date();
    if (!progressData.startedAt) progressData.startedAt = new Date();

    await progressData.save();
    progressData = await maybeIssueCertificate(userId, courseId);

    const { progressPercent } = calculateProgress(
      course,
      progressData?.lectureCompleted
    );

    return res.status(200).json({
      status: "success",
      message: alreadyWatched
        ? "Lesson already ready — pass its quiz to continue"
        : "Lesson ready — pass its quiz to continue",
      data: {
        requiresQuiz: lesson.hasQuiz && !entry.quizPassed,
        quizPassed: Boolean(entry.quizPassed),
        progressPercent,
        certificateId: progressData?.certificateId || null,
        nextLectureId: lessons[index + 1]?.lectureId || null,
      },
    });
  } catch (error) {
    console.error("Update course progress error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Get User Course Progress
export const getUserCourseProgress = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId } = await req.auth();
    const { courseId } = req.body;

    const course = await Course.findById(courseId).select("courseContent quiz");
    if (!course) {
      return res
        .status(404)
        .json({ success: false, message: "Course not found" });
    }

    let progressData = await CourseProgress.findOne({ userId, courseId });
    if (progressData) {
      progressData.lastAccessedAt = new Date();
      await progressData.save();
      progressData = await maybeIssueCertificate(userId, courseId);
    }

    const { totalLectures, completedLectures, progressPercent } =
      calculateProgress(course, progressData?.lectureCompleted);
    const readiness = completionReadiness(progressData, course);

    res.status(200).json({
      status: "success",
      data: {
        progressData,
        totalLectures,
        completedLectures,
        progressPercent,
        completionReadiness: readiness,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
    console.error("Get course progress error:", error);
  }
};

// Course completion is explicit: every lesson must be watched and every
// lesson quiz must be passed first. Passing the final quiz only makes the
// course eligible; it never silently completes the course or issues a
// certificate.
export const completeCourse = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId } = await req.auth();
    const { courseId } = req.body || {};

    const course = await Course.findById(courseId).select(
      "courseContent enrolledStudents educator courseTitle"
    );
    if (!course) {
      return res
        .status(404)
        .json({ success: false, message: "Course not found" });
    }

    const user = await User.findById(userId).select("enrolledCourses");
    const isEnrolled =
      user?.enrolledCourses?.some((id) => String(id) === String(courseId)) ||
      course.enrolledStudents?.some((id) => String(id) === String(userId)) ||
      (await Enrollment.exists({ userId, courseId: course._id }));
    if (!isEnrolled) {
      return res.status(403).json({
        success: false,
        message: "Enroll in this course before marking it complete.",
      });
    }

    let progressData = await CourseProgress.findOne({ userId, courseId });
    if (!progressData) {
      return res.status(400).json({
        success: false,
        message: "Watch every lesson and pass its quiz before completing this course.",
      });
    }

    const readiness = completionReadiness(progressData, course);
    progressData.eligibleForCompletion = readiness.eligible;
    await progressData.save();

    if (!readiness.eligible) {
      return res.status(400).json({
        success: false,
        message: readiness.reason,
        data: { completionReadiness: readiness },
      });
    }

    if (!progressData.completed) {
      progressData.completed = true;
      progressData.completedAt = new Date();
    }
    await progressData.save();

    progressData = await maybeIssueCertificate(userId, courseId);

    return res.status(200).json({
      status: "success",
      message: "Course marked as complete.",
      data: {
        completed: Boolean(progressData?.completed),
        completedAt: progressData?.completedAt || null,
        certificateId: progressData?.certificateId || null,
        completionReadiness: readiness,
      },
    });
  } catch (error) {
    console.error("Complete course error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Add User Rating to Course

export const addUserRating = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId } = await req.auth();
    const { courseId, rating } = req.body;
    if (!courseId || !rating || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: "Invalid input" });
    }

    const courseData = await Course.findById(courseId);
    if (!courseData) {
      return res
        .status(404)
        .json({ success: false, message: "Course not found" });
    }

    const user = await User.findById(userId);
    if (!user || !user.enrolledCourses.includes(courseId)) {
      return res.status(404).json({
        success: false,
        message: "You must enroll in this course before rating it.",
      });
    }
    const existingRatingIndex = courseData.courseRatings.findIndex(
      (item) => item.userId.toString() === userId.toString()
    );
    if (existingRatingIndex !== -1) {
      courseData.courseRatings[existingRatingIndex].rating = rating;
    } else {
      courseData.courseRatings.push({ userId, rating });
    }
    await courseData.save();
    res.status(200).json({
      status: "success",
      message: "Rating added/updated successfully",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
    console.error("Add user rating error:", error);
  }
};

const storeProfileImage = async (file) => {
  if (!file) return null;
  const dataUri = `data:${file.mimetype || "image/jpeg"};base64,${file.buffer.toString(
    "base64"
  )}`;
  if (!isCloudinaryConfigured()) return dataUri;
  const uploaded = await cloudinary.uploader.upload(dataUri, {
    folder: "growgar/profiles",
  });
  return uploaded.secure_url;
};

// Profile management: name, picture and educator bio. An image can be
// uploaded as multipart/form-data (`image`) or supplied as an existing
// `imageUrl`. Educators edit their own profile; there is no cross-user write.
const MAX_BIO_LENGTH = 500;

export const updateUserProfile = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const name = String(req.body?.name ?? "").trim();
    if (name) {
      user.name = name;
      user.firstName = name.split(/\s+/)[0];
      user.fullName = name;
    }

    if (req.body?.bio !== undefined) {
      if (typeof req.body.bio !== "string") {
        return res
          .status(400)
          .json({ success: false, message: "Bio must be text." });
      }
      const bio = req.body.bio.trim().replace(/\r\n?/g, "\n");
      if (bio.length > MAX_BIO_LENGTH) {
        return res.status(400).json({
          success: false,
          message: `Bio must be ${MAX_BIO_LENGTH} characters or fewer.`,
        });
      }
      user.bio = bio;
    }

    if (req.file) {
      user.imageUrl = await storeProfileImage(req.file);
    } else if (typeof req.body?.imageUrl === "string" && req.body.imageUrl.trim()) {
      user.imageUrl = req.body.imageUrl.trim();
    }
    await user.save();

    return res.status(200).json({
      status: "success",
      success: true,
      message: "Profile updated.",
      data: { user },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const changePassword = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const { currentPassword, newPassword } = req.body || {};
    if (typeof newPassword !== "string" || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 6 characters.",
      });
    }

    const user = await User.findById(userId).select("+passwordHash +salt");
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    if (!verifyPassword(String(currentPassword || ""), user.salt, user.passwordHash)) {
      return res.status(400).json({
        success: false,
        message: "Your current password is incorrect.",
      });
    }

    const { salt, passwordHash } = hashPassword(newPassword);
    user.salt = salt;
    user.passwordHash = passwordHash;
    user.authProvider = "local";
    await user.save();

    return res.status(200).json({
      status: "success",
      success: true,
      message: "Password changed successfully.",
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// One endpoint for the student dashboard so the client does not have to
// stitch together enrollments, progress and course data itself.
export const getStudentDashboard = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();

    const [user, progressDocs] = await Promise.all([
      User.findById(userId).populate("enrolledCourses"),
      CourseProgress.find({ userId }).lean(),
    ]);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const progressByCourse = new Map(
      progressDocs.map((item) => [String(item.courseId), item])
    );

    const courses = (user.enrolledCourses || [])
      .map((course) => {
        if (!course) return null;
        const progressDoc = progressByCourse.get(String(course._id));
        // Use per-lesson quiz results, not the legacy watched list, so a
        // course is only shown as finished after every quiz was passed.
        const passedLectureIds = (progressDoc?.lessonProgress || [])
          .filter((entry) => entry?.quizPassed)
          .map((entry) => String(entry.lectureId));
        const { totalLectures, completedLectures, progressPercent } =
          calculateProgress(course, passedLectureIds);
        const readiness = completionReadiness(progressDoc, course);
        const completed = Boolean(progressDoc?.completed && readiness.eligible);
        return {
          _id: String(course._id),
          courseTitle: course.courseTitle,
          courseThumbnail: course.courseThumbnail,
          courseSubtitle: course.courseSubtitle || "",
          category: course.category || "General",
          level: course.level || "beginner",
          educator: course.educator,
          totalLectures,
          completedLectures,
          progressPercent,
          completed,
          eligibleForCompletion: readiness.eligible,
          completionReadiness: readiness,
          lastAccessedAt: progressDoc?.lastAccessedAt || null,
          certificateId: progressDoc?.certificateId || null,
        };
      })
      .filter(Boolean);

    const completedCourses = courses.filter((course) => course.completed).length;
    const overallProgress = courses.length
      ? Math.round(
          courses.reduce((sum, course) => sum + course.progressPercent, 0) /
            courses.length
        )
      : 0;
    const continueLearning = courses
      .filter((course) => !course.completed && course.progressPercent > 0)
      .sort(
        (a, b) =>
          new Date(b.lastAccessedAt || 0) - new Date(a.lastAccessedAt || 0)
      )
      .slice(0, 4);
    const recentlyAccessed = [...courses]
      .sort(
        (a, b) =>
          new Date(b.lastAccessedAt || 0) - new Date(a.lastAccessedAt || 0)
      )
      .slice(0, 6);

    return res.status(200).json({
      status: "success",
      data: {
        summary: {
          enrolledCourses: courses.length,
          completedCourses,
          inProgress: courses.length - completedCourses,
          overallProgress,
        },
        courses,
        continueLearning,
        recentlyAccessed,
        completedCoursesList: courses.filter((course) => course.completed),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Lightweight playback checkpoint. The client calls this periodically while
// playing; only seconds are persisted, never the video file itself.
export const saveVideoPosition = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const { courseId, lectureId, positionSeconds, durationSeconds } = req.body || {};

    const course = await Course.findById(courseId).select("courseContent enrolledStudents");
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    const lessons = orderedLectures(course);
    const index = lessons.findIndex((lesson) => lesson.lectureId === String(lectureId));
    if (index === -1) {
      return res.status(400).json({ success: false, message: "Lesson not found in this course" });
    }
    const enrolled =
      (await Enrollment.exists({ userId, courseId: course._id })) ||
      course.enrolledStudents?.some((id) => String(id) === String(userId));
    if (!enrolled && !lessons[index].isPreviewFree) {
      return res.status(403).json({ success: false, message: "Enroll in this course to save progress." });
    }
    if (index > 0 && enrolled && !isLessonUnlocked(
      await CourseProgress.findOne({ userId, courseId }),
      lessons,
      index
    )) {
      return res.status(403).json({
        success: false,
        message: "Pass the previous lesson's quiz to unlock this lesson.",
      });
    }

    let progress = await CourseProgress.findOne({ userId, courseId });
    if (!progress) {
      progress = await CourseProgress.create({ userId, courseId, lectureCompleted: [], lessonProgress: [] });
    }
    const entry = ensureLessonProgress(progress, String(lectureId));
    const position = Math.max(0, Number(positionSeconds) || 0);
    const duration = Math.max(0, Number(durationSeconds) || 0);
    if (entry.lastPositionSeconds && position > entry.lastPositionSeconds) {
      entry.timeSpentSeconds =
        (Number(entry.timeSpentSeconds) || 0) +
        Math.min(position - entry.lastPositionSeconds, 60);
    }
    entry.lastPositionSeconds = position;
    if (duration) entry.durationSeconds = duration;
    entry.percentWatched = Math.min(
      100,
      Math.max(duration ? (position * 100) / duration : Number(entry.percentWatched) || 0, 0)
    );
    if (!entry.startedAt) entry.startedAt = new Date();
    entry.lastAccessedAt = new Date();
    progress.lastAccessedLessonId = String(lectureId);
    progress.lastAccessedAt = new Date();
    if (!progress.startedAt) progress.startedAt = new Date();
    await progress.save();

    return res.status(200).json({
      status: "success",
      success: true,
      data: { lessonProgress: entry },
    });
  } catch (error) {
    console.error("Save video position error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Explicit lesson access check. Public previews are always allowed; protected
// lessons require a real enrollment record.
export const getLessonAccess = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const viewer = await req.auth();
    const { userId } = viewer;
    const { courseId, lectureId } = req.body || {};

    const course = await Course.findById(courseId).select(
      "courseContent isPublished status visibility educator"
    );
    if (
      !course ||
      (!isPublicCourse(course) && !canManageCourse(viewer, course))
    ) {
      return res.status(404).json({ success: false, message: "Course not found" });
    }

    const lesson = orderedLectures(course).find(
      (item) => item.lectureId === String(lectureId)
    );
    if (!lesson) {
      return res.status(404).json({ success: false, message: "Lesson not found" });
    }

    const enrolled = await Enrollment.exists({ userId, courseId: course._id });
    const progress = await CourseProgress.findOne({ userId, courseId }).lean();
    const lessons = orderedLectures(course);
    const lessonIndex = lessons.findIndex(
      (item) => item.lectureId === lesson.lectureId
    );
    const canManage = canManageCourse(viewer, course);
    const allowed =
      Boolean(enrolled) || Boolean(lesson.isPreviewFree) || canManage;
    // Enrolled learners cannot open a lesson until every earlier quiz is
    // passed and their own lesson has a quiz to take.
    const previousLocked =
      enrolled &&
      lessonIndex > 0 &&
      !isLessonUnlocked(progress, lessons, lessonIndex);
    const missingQuiz = Boolean(enrolled) && !lesson.hasQuiz && !canManage;
    const locked = previousLocked || missingQuiz;
    const lessonProgress = (progress?.lessonProgress || []).find(
      (entry) => String(entry.lectureId) === lesson.lectureId
    );

    return res.status(200).json({
      status: "success",
      data: {
        allowed: Boolean(allowed) && !locked,
        locked: Boolean(locked),
        missingQuiz,
        isPreviewFree: Boolean(lesson.isPreviewFree),
        lectureUrl: allowed && !locked ? lesson.lectureUrl : "",
        lectureTitle: lesson.lectureTitle,
        lectureDescription: lesson.lectureDescription,
        lectureDuration: lesson.lectureDuration,
        chapterTitle: lesson.chapterTitle,
        hasQuiz: lesson.hasQuiz,
        quiz: allowed && !locked ? publicQuiz(lesson.quiz) : [],
        quizSettings: allowed && !locked ? lesson.quizSettings : null,
        resources:
          allowed && !locked
            ? publicResources(lesson.resources, String(course._id), lesson.lectureId)
            : [],
        progress: lessonProgress || null,
        resumeSeconds: Number(lessonProgress?.lastPositionSeconds) || 0,
        completed: Boolean(lessonProgress?.quizPassed),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
