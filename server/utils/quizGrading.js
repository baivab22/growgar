// Authoring-time normalization and submission-time grading for lesson quizzes.
// Legacy quizzes used { correctIndex } with string options. New quizzes also
// support multiple-select and true/false via { type, correctIndices }.

// A pass mark is always an instructor choice. Legacy rows that never stored
// one still grade at 70%, but new courses must submit an explicit value.
export const MIN_PASS_SCORE = 1;
export const MAX_PASS_SCORE = 100;

const DEFAULT_SETTINGS = {
  timeLimitMinutes: 0,
  passScore: 70,
  maxAttempts: 0,
  availableFrom: null,
  availableUntil: null,
  showFeedback: true,
  showCorrectAnswers: false,
  shuffleQuestions: false,
};

export const normalizeQuizSettings = (value = {}) => {
  const source = value && typeof value === "object" ? value : {};
  const numberOr = (key, fallback) => {
    const parsed = Number(source[key]);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  return {
    timeLimitMinutes: Math.max(0, numberOr("timeLimitMinutes", DEFAULT_SETTINGS.timeLimitMinutes)),
    passScore: Math.min(
      MAX_PASS_SCORE,
      Math.max(MIN_PASS_SCORE, numberOr("passScore", DEFAULT_SETTINGS.passScore))
    ),
    maxAttempts: Math.max(0, numberOr("maxAttempts", DEFAULT_SETTINGS.maxAttempts)),
    availableFrom: source.availableFrom || null,
    availableUntil: source.availableUntil || null,
    showFeedback:
      source.showFeedback === undefined ? DEFAULT_SETTINGS.showFeedback : Boolean(source.showFeedback),
    showCorrectAnswers:
      source.showCorrectAnswers === undefined
        ? DEFAULT_SETTINGS.showCorrectAnswers
        : Boolean(source.showCorrectAnswers),
    shuffleQuestions: Boolean(source.shuffleQuestions),
  };
};

// Lesson settings can tune timing and feedback, but the pass mark belongs to
// the course. Instructors set it once while creating the course, so a lesson
// can never quietly change which score counts as a pass.
export const effectiveQuizSettings = (course, lecture) => {
  const courseSettings = normalizeQuizSettings(
    course?.quizSettings
      ? course.quizSettings.toObject?.() || course.quizSettings
      : {}
  );
  const rawLessonSettings = lecture?.quizSettings
    ? lecture.quizSettings.toObject?.() || lecture.quizSettings
    : null;
  if (!rawLessonSettings || !Object.keys(rawLessonSettings).length) {
    return courseSettings;
  }
  return {
    ...normalizeQuizSettings(rawLessonSettings),
    passScore: courseSettings.passScore,
  };
};

export const normalizeQuizQuestions = (rawQuestions = []) =>
  (Array.isArray(rawQuestions) ? rawQuestions : [])
    .filter((question) => question && String(question.question || "").trim())
    .map((question, index) => {
      const options = (Array.isArray(question.options) ? question.options : [])
        .map((option) => String(option ?? "").trim())
        .filter(Boolean);
      const type = ["single", "multiple", "boolean"].includes(question.type)
        ? question.type
        : "single";
      const rawIndices = Array.isArray(question.correctIndices)
        ? question.correctIndices
        : question.correctIndex !== undefined
          ? [question.correctIndex]
          : [];
      const correctIndices = rawIndices
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value >= 0 && value < options.length);
      const finalIndices = correctIndices.length
        ? [...new Set(correctIndices)]
        : [0].filter((value) => options.length > 0);
      return {
        questionId: String(question.questionId || `q_${index + 1}`),
        question: String(question.question).trim(),
        type,
        options: type === "boolean" && options.length === 0 ? ["True", "False"] : options,
        correctIndex: finalIndices[0] ?? 0,
        correctIndices: finalIndices,
        points: Math.max(1, Number(question.points) || 1),
        explanation: String(question.explanation || ""),
        optionExplanations: options.map((_, optionIndex) =>
          String(
            Array.isArray(question.optionExplanations)
              ? question.optionExplanations[optionIndex] || ""
              : ""
          )
        ),
      };
    });

export const quizAvailability = (settings, attemptCount = 0) => {
  const normalized = normalizeQuizSettings(settings);
  const now = new Date();
  if (normalized.availableFrom && new Date(normalized.availableFrom) > now) {
    return { allowed: false, reason: "This quiz is not available yet." };
  }
  if (normalized.availableUntil && new Date(normalized.availableUntil) < now) {
    return { allowed: false, reason: "This quiz is no longer available." };
  }
  if (
    normalized.maxAttempts > 0 &&
    Number(attemptCount) >= normalized.maxAttempts
  ) {
    return {
      allowed: false,
      reason: `You have reached the maximum of ${normalized.maxAttempts} attempt(s).`,
    };
  }
  return { allowed: true, reason: "" };
};

export const gradeQuiz = (quiz = [], submittedAnswers = [], settings = {}) => {
  const normalizedSettings = normalizeQuizSettings(settings);
  const questions = normalizeQuizQuestions(quiz);
  const answerMap = new Map(
    (Array.isArray(submittedAnswers) ? submittedAnswers : []).map((answer) => [
      String(answer?.questionId),
      Array.isArray(answer?.selectedIndices)
        ? answer.selectedIndices.map(Number)
        : answer?.selectedIndex !== undefined
          ? [Number(answer.selectedIndex)]
          : [],
    ])
  );

  let score = 0;
  let maxScore = 0;
  const graded = questions.map((question) => {
    const selected = (answerMap.get(question.questionId) || [])
      .filter((index) => Number.isInteger(index) && index >= 0 && index < question.options.length);
    const expected = [...new Set(question.correctIndices)].sort((a, b) => a - b);
    const actual = [...new Set(selected)].sort((a, b) => a - b);
    const correct =
      expected.length > 0 &&
      actual.length === expected.length &&
      actual.every((value, index) => value === expected[index]);
    const points = Number(question.points) || 1;
    maxScore += points;
    if (correct) score += points;
    const optionFeedback = question.options.map((_, index) => ({
      index,
      selected: actual.includes(index),
      isCorrect: expected.includes(index),
      explanation:
        question.optionExplanations?.[index] ||
        (expected.includes(index)
          ? question.explanation || "This option is part of the answer key."
          : "This option is not part of the answer key."),
    }));
    return {
      questionId: question.questionId,
      question: question.question,
      selectedIndices: actual,
      correct,
      points,
      ...(normalizedSettings.showFeedback
        ? { explanation: question.explanation || "", optionFeedback }
        : {}),
      ...(normalizedSettings.showCorrectAnswers ? { correctIndices: expected } : {}),
    };
  });

  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;
  return {
    answers: graded,
    score,
    maxScore,
    percentage,
    passed: percentage >= normalizedSettings.passScore,
    passScore: normalizedSettings.passScore,
  };
};

// Public quiz data never includes correctIndices, points explanations or keys.
export const publicQuiz = (quiz = []) =>
  normalizeQuizQuestions(quiz).map(({ questionId, question, type, options }) => ({
    questionId,
    question,
    type,
    options,
  }));
