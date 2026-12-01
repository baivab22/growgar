// Shared helpers for the lesson-by-lesson learning flow. Lessons are always
// ordered by chapter then lecture order, so the same rules apply on every API
// call regardless of how the client sends data.
import { publicQuiz as safePublicQuiz } from "./quizGrading.js";

const byOrder = (a, b) => (Number(a?.order) || 0) - (Number(b?.order) || 0);

export const orderedLectures = (course) => {
  const chapters = [...(course?.courseContent || [])].sort((a, b) =>
    byOrder(
      { order: a?.chapterOrder },
      { order: b?.chapterOrder }
    )
  );
  // Completion is per lesson: a course-level quiz is never a substitute for
  // the quiz attached to a lesson. A lesson without its own quiz cannot be
  // passed, so it also cannot unlock the next lesson or the certificate.
  return chapters.flatMap((chapter, chapterIndex) =>
    [...(chapter?.chapterContent || [])]
      .sort((a, b) => byOrder({ order: a?.lectureOrder }, { order: b?.lectureOrder }))
      .map((lecture, lectureIndex) => {
        const quiz = Array.isArray(lecture?.quiz) ? lecture.quiz : [];
        return {
          lectureId: String(lecture?.lectureId),
          lectureTitle: lecture?.lectureTitle || "",
          lectureDescription: String(lecture?.lectureDescription || ""),
          lectureUrl: String(lecture?.lectureUrl || ""),
          lectureDuration: Number(lecture?.lectureDuration) || 0,
          isPreviewFree: Boolean(lecture?.isPreviewFree),
          resources: Array.isArray(lecture?.resources) ? lecture.resources : [],
          quizSettings: lecture?.quizSettings || null,
          chapterTitle: chapter?.chapterTitle || "",
          chapterIndex,
          lectureIndex,
          chapterOrder: Number(chapter?.chapterOrder) || chapterIndex + 1,
          lectureOrder: Number(lecture?.lectureOrder) || lectureIndex + 1,
          quiz,
          hasQuiz: quiz.length > 0,
        };
      })
  );
};

export const publicQuiz = safePublicQuiz;

// Remove answer keys and internal storage pointers before sending a course to
// a learner. Download URLs are injected only by the authorised lesson-access
// endpoint, so public catalog/detail responses never expose protected files.
export const stripLessonQuizAnswers = (courseObject) => ({
  ...courseObject,
  courseContent: (courseObject?.courseContent || []).map((chapter) => ({
    ...chapter,
    chapterContent: (chapter?.chapterContent || []).map((lecture) => ({
      ...lecture,
      quiz: safePublicQuiz(lecture?.quiz),
      resources: [],
    })),
  })),
});

export const getLessonProgress = (progress, lectureId) =>
  (progress?.lessonProgress || []).find(
    (entry) => String(entry?.lectureId) === String(lectureId)
  );

// A lesson counts as passed only when its own quiz was passed. Watching a
// video or having a legacy `lectureCompleted` entry is never enough to unlock
// the next lesson or earn a certificate.
export const hasPassedLesson = (progress, lectureId) =>
  Boolean(getLessonProgress(progress, lectureId)?.quizPassed);

export const isLessonUnlocked = (progress, lectures, index) => {
  if (index <= 0) return true;
  const previous = lectures[index - 1];
  return Boolean(previous?.hasQuiz) && hasPassedLesson(progress, previous.lectureId);
};

export const ensureLessonProgress = (progress, lectureId) => {
  if (!Array.isArray(progress.lessonProgress)) progress.lessonProgress = [];
  let entry = getLessonProgress(progress, lectureId);
  if (!entry) {
    entry = {
      lectureId: String(lectureId),
      watched: false,
      quizPassed: false,
      bestScore: 0,
      attempts: 0,
    };
    progress.lessonProgress.push(entry);
    // Mongoose casts the plain object into a subdocument on push. Return the
    // stored subdocument so later writes (watched, quizPassed, scores) persist.
    return progress.lessonProgress[progress.lessonProgress.length - 1];
  }
  return entry;
};

export const averageLessonScore = (progress, lectures) => {
  const scored = lectures
    .filter((lesson) => lesson.hasQuiz)
    .map((lesson) => Number(getLessonProgress(progress, lesson.lectureId)?.bestScore) || 0);
  if (!scored.length) return Number(progress?.quizScore) || 0;
  return Math.round(scored.reduce((total, score) => total + score, 0) / scored.length);
};

// Keep the fields the rest of the app already uses in sync with per-lesson
// results: lectureCompleted now means "quiz passed for this lesson". Lessons
// without a quiz are never counted as passed.
export const syncLessonProgress = (progress, lectures) => {
  const passedIds = lectures
    .filter(
      (lesson) =>
        lesson.hasQuiz && hasPassedLesson(progress, lesson.lectureId)
    )
    .map((lesson) => String(lesson.lectureId));

  progress.lectureCompleted = passedIds;
  progress.quizScore = averageLessonScore(progress, lectures);
  progress.quizPassed = lectures.length > 0 && passedIds.length === lectures.length;
  progress.quizCompleted = progress.quizPassed;
  // Course completion is an explicit learner action; passing quizzes alone
  // makes a course eligible, it does not mark it complete.
  progress.progressPercent = lectures.length
    ? Math.min(100, Math.round((passedIds.length * 100) / lectures.length))
    : 0;
  if (!progress.startedAt && passedIds.length) progress.startedAt = new Date();
  return progress;
};

// A course can only be marked complete when every chapter/lesson has been
// watched and its own quiz has been passed. Watching alone never counts.
export const completionReadiness = (progress, course) => {
  const lessons = orderedLectures(course);
  const watched = lessons.filter((lesson) =>
    Boolean(getLessonProgress(progress, lesson.lectureId)?.watched)
  );
  const passed = lessons.filter((lesson) => hasPassedLesson(progress, lesson.lectureId));
  const missingQuizzes = lessons.filter((lesson) => !lesson.hasQuiz);
  const allWatched = lessons.length > 0 && watched.length === lessons.length;
  const allPassed = lessons.length > 0 && passed.length === lessons.length;
  const eligible =
    lessons.length > 0 &&
    missingQuizzes.length === 0 &&
    allWatched &&
    allPassed;

  let reason = "";
  if (!lessons.length) reason = "This course has no lessons to complete.";
  else if (missingQuizzes.length) {
    reason = "Every lesson needs a quiz before this course can be completed.";
  } else if (!allWatched) {
    reason = "Watch every lesson before marking this course complete.";
  } else if (!allPassed) {
    reason = "Pass the quiz for every lesson before marking this course complete.";
  }

  return {
    eligible,
    reason,
    totalLessons: lessons.length,
    watchedLessons: watched.length,
    passedLessons: passed.length,
    allWatched,
    allPassed,
    missingQuizzes: missingQuizzes.map((lesson) => lesson.lectureId),
  };
};
