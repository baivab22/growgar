import Course from "../models/Course.js";
import CourseProgress from "../models/CourseProgress.js";
import QuizAttempt from "../models/QuizAttempt.js";
import User from "../models/User.js";
import { ensureDb } from "../configs/mongodb.js";
import { maybeIssueCertificate } from "../utils/certificate.js";
import {
  ensureLessonProgress,
  getLessonProgress,
  isLessonUnlocked,
  orderedLectures,
  syncLessonProgress,
} from "../utils/courseFlow.js";
import {
  effectiveQuizSettings,
  gradeQuiz,
  normalizeQuizQuestions,
  quizAvailability,
} from "../utils/quizGrading.js";
import { notifyUser } from "../utils/notifications.js";

const enrolmentCheck = (user, course, userId, courseId) =>
  Boolean(
    user?.enrolledCourses?.some((id) => String(id) === String(courseId)) ||
      course.enrolledStudents?.some((id) => String(id) === String(userId))
  );

// Older clients send an array of numbers in question order. Convert those to
// the question-id shape used by multiple-select questions.
const normalizeSubmittedAnswers = (answers, quiz) => {
  const questions = normalizeQuizQuestions(quiz);
  return (Array.isArray(answers) ? answers : []).map((answer, index) => {
    const questionId = questions[index]?.questionId || `q_${index + 1}`;
    if (typeof answer === "number") {
      return { questionId, selectedIndices: [answer] };
    }
    if (Array.isArray(answer)) {
      return { questionId, selectedIndices: answer };
    }
    return {
      questionId: String(answer?.questionId || questionId),
      selectedIndices: Array.isArray(answer?.selectedIndices)
        ? answer.selectedIndices
        : answer?.selectedIndex !== undefined
          ? [answer.selectedIndex]
          : [],
    };
  });
};

const validateAnswerCount = (quiz, submitted) => {
  const questions = normalizeQuizQuestions(quiz);
  if (!Array.isArray(submitted) || submitted.length !== questions.length) {
    return "Answer every question before submitting.";
  }
  for (let index = 0; index < questions.length; index += 1) {
    const selected = submitted[index]?.selectedIndices;
    if (!Array.isArray(selected) || selected.some((value) => !Number.isInteger(Number(value)))) {
      return "Invalid quiz answers.";
    }
  }
  return "";
};

// Legacy course-level quiz endpoint. Kept for older clients while new quizzes
// are authored per lesson.
export const submitQuiz = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const { courseId, answers } = req.body || {};
    const course = await Course.findById(courseId).select(
      "courseTitle quiz enrolledStudents quizSettings"
    );
    if (!course) {
      return res.status(404).json({ success: false, message: "Course not found" });
    }
    if (!normalizeQuizQuestions(course.quiz).length) {
      return res.status(400).json({
        success: false,
        message: "This course does not have a quiz yet.",
      });
    }
    const user = await User.findById(userId).select("enrolledCourses");
    if (!enrolmentCheck(user, course, userId, courseId)) {
      return res.status(403).json({
        success: false,
        message: "Enroll in this course before taking its quiz.",
      });
    }

    const submitted = normalizeSubmittedAnswers(answers, course.quiz);
    const invalid = validateAnswerCount(course.quiz, submitted);
    if (invalid) return res.status(400).json({ success: false, message: invalid });

    const settings = effectiveQuizSettings(course, null);
    const availability = quizAvailability(settings, 0);
    if (!availability.allowed) {
      return res.status(403).json({ success: false, message: availability.reason });
    }

    const result = gradeQuiz(course.quiz, submitted, settings);
    let progress = await CourseProgress.findOne({ userId, courseId });
    if (!progress) {
      progress = await CourseProgress.create({ userId, courseId, lectureCompleted: [] });
    }
    // This legacy course-level quiz is practice only. Completion, lesson
    // unlocks and certificates come exclusively from per-lesson quiz passes.
    progress.quizScore = Math.max(Number(progress.quizScore) || 0, result.percentage);
    progress.quizAttempts.push({ score: result.percentage, submittedAt: new Date() });
    if (progress.quizAttempts.length > 10) progress.quizAttempts.shift();
    await progress.save();

    return res.status(200).json({
      status: "success",
      success: true,
      message: `Quiz submitted: ${result.percentage}%`,
      data: {
        ...result,
        certificateId: progress?.certificateId || null,
      },
    });
  } catch (error) {
    console.error("Submit quiz error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Records the moment a learner starts a timed quiz. The deadline is checked on
// submission so a long-running tab cannot bypass the configured time limit.
export const startLessonQuiz = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const { courseId, lectureId } = req.body || {};
    const course = await Course.findById(courseId).select(
      "courseContent quiz quizSettings enrolledStudents"
    );
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    const lesson = orderedLectures(course).find(
      (item) => item.lectureId === String(lectureId)
    );
    if (!lesson || !lesson.hasQuiz) {
      return res.status(400).json({ success: false, message: "Lesson quiz not found" });
    }
    const user = await User.findById(userId).select("enrolledCourses");
    if (!enrolmentCheck(user, course, userId, courseId)) {
      return res.status(403).json({ success: false, message: "Enroll first" });
    }
    let progress = await CourseProgress.findOne({ userId, courseId });
    if (!progress) {
      progress = await CourseProgress.create({ userId, courseId, lectureCompleted: [], lessonProgress: [] });
    }
    const lessons = orderedLectures(course);
    const lessonIndex = lessons.findIndex(
      (item) => item.lectureId === lesson.lectureId
    );
    if (lessonIndex > 0 && !isLessonUnlocked(progress, lessons, lessonIndex)) {
      return res.status(403).json({
        success: false,
        message: "Pass the previous lesson's quiz to unlock this lesson.",
      });
    }
    const entry = ensureLessonProgress(progress, lesson.lectureId);
    if (!entry.watched) {
      return res.status(403).json({
        success: false,
        message: "Mark this lesson complete before starting its quiz.",
      });
    }

    const settings = effectiveQuizSettings(course, lesson);
    const startedAt = new Date(entry.quizStartedAt || 0).getTime();
    const expired =
      !startedAt ||
      (settings.timeLimitMinutes > 0 &&
        Date.now() > startedAt + settings.timeLimitMinutes * 60_000);
    // Do not reset an active timer on repeated calls; that would let learners
    // extend a timed quiz indefinitely. A finished attempt may restart.
    if (expired) entry.quizStartedAt = new Date();
    entry.lastAccessedAt = new Date();
    await progress.save();
    return res.status(200).json({
      status: "success",
      success: true,
      data: {
        startedAt: entry.quizStartedAt,
        timeLimitMinutes: settings.timeLimitMinutes,
        deadlineAt: settings.timeLimitMinutes
          ? new Date(entry.quizStartedAt.getTime() + settings.timeLimitMinutes * 60_000)
          : null,
      },
    });
  } catch (error) {
    console.error("Start lesson quiz error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Main lesson quiz flow: sequential unlock, attempts, grading, results.
export const submitLessonQuiz = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { userId } = await req.auth();
    const { courseId, lectureId, answers, durationSeconds } = req.body || {};

    const course = await Course.findById(courseId).select(
      "courseTitle courseContent quiz quizSettings enrolledStudents"
    );
    if (!course) {
      return res.status(404).json({ success: false, message: "Course not found" });
    }

    const lessons = orderedLectures(course);
    const index = lessons.findIndex(
      (lesson) => lesson.lectureId === String(lectureId)
    );
    if (index === -1) {
      return res.status(400).json({ success: false, message: "Lesson not found in this course" });
    }

    const lesson = lessons[index];
    if (!lesson.hasQuiz) {
      return res.status(400).json({
        success: false,
        message: "This lesson does not have a quiz yet.",
      });
    }

    const user = await User.findById(userId).select("enrolledCourses name");
    if (!enrolmentCheck(user, course, userId, courseId)) {
      return res.status(403).json({
        success: false,
        message: "Enroll in this course before taking its quizzes.",
      });
    }

    let progress = await CourseProgress.findOne({ userId, courseId });
    if (!progress) {
      progress = await CourseProgress.create({
        userId,
        courseId,
        lectureCompleted: [],
        lessonProgress: [],
      });
    }

    if (index > 0 && !isLessonUnlocked(progress, lessons, index)) {
      return res.status(403).json({
        success: false,
        message: "Pass the previous lesson's quiz to unlock this lesson.",
      });
    }

    const entry = getLessonProgress(progress, lesson.lectureId);
    if (!entry?.watched) {
      return res.status(403).json({
        success: false,
        message: "Mark this lesson complete before starting its quiz.",
      });
    }

    const settings = effectiveQuizSettings(course, lesson);
    const availability = quizAvailability(settings, entry?.attempts || 0);
    if (!availability.allowed) {
      return res.status(403).json({ success: false, message: availability.reason });
    }
    if (settings.timeLimitMinutes > 0) {
      if (!entry?.quizStartedAt) {
        return res.status(403).json({
          success: false,
          message: "Start the quiz before submitting your answers.",
        });
      }
      const deadline =
        new Date(entry.quizStartedAt).getTime() + settings.timeLimitMinutes * 60_000;
      if (Date.now() > deadline) {
        return res.status(403).json({
          success: false,
          message: `The ${settings.timeLimitMinutes}-minute time limit has expired.`,
        });
      }
    }

    const submitted = normalizeSubmittedAnswers(answers, lesson.quiz);
    const invalid = validateAnswerCount(lesson.quiz, submitted);
    if (invalid) return res.status(400).json({ success: false, message: invalid });

    const result = gradeQuiz(lesson.quiz, submitted, settings);
    const attemptNumber = (entry?.attempts || 0) + 1;
    const attempt = await QuizAttempt.create({
      attemptId: `attempt_${crypto.randomUUID()}`,
      userId,
      courseId,
      lectureId: lesson.lectureId,
      answers: result.answers,
      score: result.score,
      maxScore: result.maxScore,
      percentage: result.percentage,
      passed: result.passed,
      attemptNumber,
      durationSeconds: Math.max(0, Number(durationSeconds) || 0),
      settingsSnapshot: settings,
    });

    const updatedEntry = ensureLessonProgress(progress, lesson.lectureId);
    updatedEntry.attempts = attemptNumber;
    updatedEntry.bestScore = Math.max(Number(updatedEntry.bestScore) || 0, result.percentage);
    if (result.passed) {
      updatedEntry.quizPassed = true;
      if (!updatedEntry.completedAt) updatedEntry.completedAt = new Date();
    }
    updatedEntry.lastAccessedAt = new Date();
    progress.lastAccessedLessonId = lesson.lectureId;
    progress.lastAccessedAt = new Date();
    syncLessonProgress(progress, lessons);
    await progress.save();
    progress = await maybeIssueCertificate(userId, courseId);

    await notifyUser(userId, {
      type: "quiz-result",
      title: result.passed ? "Quiz passed" : "Quiz result",
      message: `${lesson.lectureTitle}: ${result.percentage}%`,
      data: {
        courseId,
        lectureId: lesson.lectureId,
        attemptId: attempt.attemptId,
        passed: result.passed,
      },
    });

    return res.status(200).json({
      status: "success",
      success: true,
      message: result.passed ? "Lesson quiz passed" : "Quiz submitted",
      data: {
        ...result,
        attemptId: attempt.attemptId,
        attemptNumber,
        progressPercent: progress?.progressPercent || 0,
        courseComplete: Boolean(progress?.quizPassed),
        certificateId: progress?.certificateId || null,
        nextLectureId: result.passed ? lessons[index + 1]?.lectureId || null : null,
        remainingAttempts: settings.maxAttempts
          ? Math.max(0, settings.maxAttempts - attemptNumber)
          : null,
      },
    });
  } catch (error) {
    console.error("Submit lesson quiz error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getQuizHistory = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const { courseId, lectureId } = req.query || {};
    const filter = { userId };
    if (courseId) filter.courseId = String(courseId);
    if (lectureId) filter.lectureId = String(lectureId);
    const attempts = await QuizAttempt.find(filter)
      .sort({ submittedAt: -1 })
      .limit(100)
      .select("-settingsSnapshot");
    return res.status(200).json({
      status: "success",
      success: true,
      data: { attempts },
    });
  } catch (error) {
    console.error("Get quiz history error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Instructor analytics for quizzes in a course they own.
export const getQuizPerformance = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId, role } = await req.auth();
    const course = await Course.findById(req.params.id).select("educator courseTitle courseContent quiz");
    if (!course) {
      return res.status(404).json({ success: false, message: "Course not found" });
    }
    if (role !== "admin" && String(course.educator) !== String(userId)) {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to view this course's quiz results.",
      });
    }
    const attempts = await QuizAttempt.find({ courseId: String(req.params.id) })
      .sort({ submittedAt: -1 })
      .limit(500);
    const lessons = orderedLectures(course);
    const perLesson = lessons
      .filter((lesson) => lesson.hasQuiz)
      .map((lesson) => {
        const lessonAttempts = attempts.filter(
          (attempt) => String(attempt.lectureId) === lesson.lectureId
        );
        const passed = lessonAttempts.filter((attempt) => attempt.passed).length;
        return {
          lectureId: lesson.lectureId,
          lectureTitle: lesson.lectureTitle,
          attempts: lessonAttempts.length,
          uniqueStudents: new Set(lessonAttempts.map((attempt) => String(attempt.userId))).size,
          averagePercentage: lessonAttempts.length
            ? Math.round(
                lessonAttempts.reduce((sum, attempt) => sum + (Number(attempt.percentage) || 0), 0) /
                  lessonAttempts.length
              )
            : 0,
          passRate: lessonAttempts.length ? Math.round((passed * 100) / lessonAttempts.length) : 0,
        };
      });
    return res.status(200).json({
      status: "success",
      success: true,
      data: {
        courseTitle: course.courseTitle,
        totalAttempts: attempts.length,
        uniqueStudents: new Set(attempts.map((attempt) => String(attempt.userId))).size,
        averagePercentage: attempts.length
          ? Math.round(
              attempts.reduce((sum, attempt) => sum + (Number(attempt.percentage) || 0), 0) /
                attempts.length
            )
          : 0,
        passRate: attempts.length
          ? Math.round((attempts.filter((attempt) => attempt.passed).length * 100) / attempts.length)
          : 0,
        perLesson,
        recentAttempts: attempts.slice(0, 50).map((attempt) => ({
          attemptId: attempt.attemptId,
          userId: attempt.userId,
          lectureId: attempt.lectureId,
          lectureTitle: lessons.find((lesson) => lesson.lectureId === attempt.lectureId)?.lectureTitle || "",
          percentage: attempt.percentage,
          passed: attempt.passed,
          attemptNumber: attempt.attemptNumber,
          submittedAt: attempt.submittedAt,
        })),
      },
    });
  } catch (error) {
    console.error("Get quiz performance error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};
