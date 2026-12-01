// Action types
export const COURSE_ACTIONS = {
  SET_COURSE_TITLE: "SET_COURSE_TITLE",
  SET_COURSE_PRICE: "SET_COURSE_PRICE",
  SET_DISCOUNT: "SET_DISCOUNT",
  SET_IMAGE: "SET_IMAGE",
  SET_COURSE_MODE: "SET_COURSE_MODE",
  SET_CLASS_MODE: "SET_CLASS_MODE",
  SET_VENUE: "SET_VENUE",

  // Marketplace metadata
  SET_COURSE_SUBTITLE: "SET_COURSE_SUBTITLE",
  SET_CATEGORY: "SET_CATEGORY",
  SET_LEVEL: "SET_LEVEL",
  SET_LANGUAGE: "SET_LANGUAGE",
  SET_OBJECTIVES: "SET_OBJECTIVES",
  SET_REQUIREMENTS: "SET_REQUIREMENTS",
  SET_TAGS: "SET_TAGS",
  SET_PREVIEW_VIDEO_URL: "SET_PREVIEW_VIDEO_URL",
  SET_STATUS: "SET_STATUS",
  SET_VISIBILITY: "SET_VISIBILITY",
  SET_IS_FREE: "SET_IS_FREE",

  // Live session actions
  ADD_LIVE_SESSION: "ADD_LIVE_SESSION",
  UPDATE_LIVE_SESSION: "UPDATE_LIVE_SESSION",
  REMOVE_LIVE_SESSION: "REMOVE_LIVE_SESSION",
  MOVE_LIVE_SESSION: "MOVE_LIVE_SESSION",

  // Chapter actions
  ADD_CHAPTER: "ADD_CHAPTER",
  UPDATE_CHAPTER: "UPDATE_CHAPTER",
  REMOVE_CHAPTER: "REMOVE_CHAPTER",
  MOVE_CHAPTER: "MOVE_CHAPTER",
  TOGGLE_CHAPTER: "TOGGLE_CHAPTER",

  // Lecture actions
  ADD_LECTURE: "ADD_LECTURE",
  UPDATE_LECTURE: "UPDATE_LECTURE",
  REMOVE_LECTURE: "REMOVE_LECTURE",
  MOVE_LECTURE: "MOVE_LECTURE",

  // Quiz actions
  ADD_QUIZ_QUESTION: "ADD_QUIZ_QUESTION",
  UPDATE_QUIZ_QUESTION: "UPDATE_QUIZ_QUESTION",
  REMOVE_QUIZ_QUESTION: "REMOVE_QUIZ_QUESTION",
  MOVE_QUIZ_QUESTION: "MOVE_QUIZ_QUESTION",
  SET_QUIZ_SETTINGS: "SET_QUIZ_SETTINGS",

  // Reset
  RESET_FORM: "RESET_FORM",
};

// --- Quiz authoring helpers ------------------------------------------------
// These are shared by the course form and the authoring modals so legacy
// `{ correctIndex }` questions keep working alongside multi-select and
// true/false questions.

export const DEFAULT_QUIZ_SETTINGS = Object.freeze({
  timeLimitMinutes: 0,
  passScore: "",
  maxAttempts: 0,
  availableFrom: null,
  availableUntil: null,
  showFeedback: true,
  showCorrectAnswers: false,
  shuffleQuestions: false,
});

const numberOr = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const dateOrNull = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

export const normalizeQuizSettings = (value = {}) => {
  const source = value && typeof value === "object" ? value : {};
  return {
    timeLimitMinutes: Math.max(
      0,
      Math.floor(numberOr(source.timeLimitMinutes, DEFAULT_QUIZ_SETTINGS.timeLimitMinutes))
    ),
    passScore: Math.min(
      100,
      Math.max(0, Math.round(numberOr(source.passScore, DEFAULT_QUIZ_SETTINGS.passScore)))
    ),
    maxAttempts: Math.max(
      0,
      Math.floor(numberOr(source.maxAttempts, DEFAULT_QUIZ_SETTINGS.maxAttempts))
    ),
    availableFrom: dateOrNull(source.availableFrom),
    availableUntil: dateOrNull(source.availableUntil),
    showFeedback:
      source.showFeedback === undefined
        ? DEFAULT_QUIZ_SETTINGS.showFeedback
        : Boolean(source.showFeedback),
    showCorrectAnswers: Boolean(source.showCorrectAnswers),
    shuffleQuestions: Boolean(source.shuffleQuestions),
  };
};

// HTML datetime-local inputs need local wall-clock values; the API stores UTC.
export const toDateTimeLocalValue = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
};

export const fromDateTimeLocalValue = (value) => dateOrNull(value);

// Keep partially typed datetime-local strings intact while editing.
export const quizDateInputValue = (value) => {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    return value;
  }
  return toDateTimeLocalValue(value);
};

// Editor state keeps datetime-local strings so partially typed dates survive.
export const normalizeQuizSettingsForInput = (value = {}) => {
  const normalized = normalizeQuizSettings(value);
  return {
    ...normalized,
    availableFrom: toDateTimeLocalValue(normalized.availableFrom),
    availableUntil: toDateTimeLocalValue(normalized.availableUntil),
  };
};

// Serialize back to the API shape (UTC ISO dates, clamped numbers).
export const serializeQuizSettings = (value = {}) =>
  normalizeQuizSettings(value);

export const normalizeQuizQuestion = (question, index = 0) => {
  const source = question && typeof question === "object" ? question : {};
  const type = ["single", "multiple", "boolean"].includes(source.type)
    ? source.type
    : "single";
  const rawOptions = Array.isArray(source.options) ? source.options : [];
  const options =
    type === "boolean"
      ? ["True", "False"]
      : rawOptions.map((option) => String(option ?? "").trim());

  let rawIndices = Array.isArray(source.correctIndices)
    ? source.correctIndices
    : source.correctIndex !== undefined
    ? [source.correctIndex]
    : [];

  // A boolean question persists fixed options, but older records may have had
  // their own order; translate the key back onto True/False.
  if (type === "boolean" && rawOptions.length) {
    rawIndices = rawIndices.map((value) => {
      const label = String(rawOptions[Number(value)] ?? "").trim().toLowerCase();
      if (label === "true") return 0;
      if (label === "false") return 1;
      return Number(value);
    });
  }

  const correctIndices = [
    ...new Set(
      rawIndices
        .map(Number)
        .filter((value) => Number.isInteger(value) && value >= 0 && value < options.length)
    ),
  ];
  if (!correctIndices.length && options.length) correctIndices.push(0);

  const id = String(source.id || source.questionId || `q_${index + 1}`);
  return {
    id,
    questionId: source.questionId ? String(source.questionId) : id,
    question: String(source.question || "").trim(),
    type,
    options,
    correctIndex: correctIndices[0] ?? 0,
    correctIndices,
    points: Math.max(1, Math.floor(numberOr(source.points, 1))),
    explanation: String(source.explanation || ""),
    optionExplanations: options.map((_, optionIndex) =>
      String(
        Array.isArray(source.optionExplanations)
          ? source.optionExplanations[optionIndex] || ""
          : ""
      )
    ),
  };
};

export const isQuizQuestionComplete = (question) => {
  const item = normalizeQuizQuestion(question);
  return Boolean(
    item.question &&
      item.options.length >= 2 &&
      item.options.every((option) => option) &&
      item.correctIndices.length > 0
  );
};

export const serializeQuizQuestion = (question, index = 0) => {
  const item = normalizeQuizQuestion(question, index);
  return {
    questionId: item.questionId,
    question: item.question,
    type: item.type,
    options: item.options,
    correctIndex: item.correctIndices[0] ?? 0,
    correctIndices: item.correctIndices,
    points: item.points,
    explanation: item.explanation,
    optionExplanations: item.optionExplanations,
  };
};

export const serializeQuizQuestions = (questions = []) =>
  (Array.isArray(questions) ? questions : []).map(serializeQuizQuestion);

export const normalizeLectureResources = (resources = []) =>
  (Array.isArray(resources) ? resources : [])
    .map((resource, index) => {
      const source = resource && typeof resource === "object" ? resource : {};
      const item = {
        resourceId: source.resourceId ? String(source.resourceId) : `res_${index + 1}`,
        title: String(source.title || "").trim(),
        url: String(source.url || source.path || "").trim(),
      };
      if (source.mimeType) item.mimeType = String(source.mimeType);
      if (source.sizeBytes !== undefined) item.sizeBytes = Number(source.sizeBytes) || 0;
      if (source.uploadedAt) item.uploadedAt = source.uploadedAt;
      if (source.storagePath) item.storagePath = String(source.storagePath);
      if (source.uploadedBy) item.uploadedBy = String(source.uploadedBy);
      return item;
    })
    .filter((resource) => resource.title || resource.url);

export const serializeLectureResources = (resources = []) =>
  normalizeLectureResources(resources).map((resource) => {
    const payload = {
      resourceId: resource.resourceId,
      title: resource.title,
      url: resource.url,
    };
    if (resource.mimeType) payload.mimeType = resource.mimeType;
    if (resource.sizeBytes) payload.sizeBytes = resource.sizeBytes;
    if (resource.uploadedAt) payload.uploadedAt = resource.uploadedAt;
    if (resource.storagePath) payload.storagePath = resource.storagePath;
    if (resource.uploadedBy) payload.uploadedBy = resource.uploadedBy;
    return payload;
  });

// Initial state
export const initialCourseFormState = {
  courseTitle: "",
  coursePrice: 0,
  discount: 0,
  image: null,
  courseMode: "online",
  classMode: "recorded",
  venue: "",
  // Draft is the safe default; the API still accepts older payloads without a
  // status and treats them as published for backward compatibility.
  status: "draft",
  visibility: "public",
  isFree: true,
  courseSubtitle: "",
  category: "General",
  level: "beginner",
  language: "English",
  // Kept as raw text while editing so newlines behave normally; normalized to
  // arrays in the submit payload.
  objectives: "",
  requirements: "",
  tags: "",
  previewVideoUrl: "",
  liveSessions: [],
  chapters: [],
  quiz: [],
  quizSettings: { ...DEFAULT_QUIZ_SETTINGS },
};

const renumberSessions = (sessions) =>
  sessions.map((session, index) => ({ ...session, sessionOrder: index + 1 }));

const renumberChapters = (chapters) =>
  chapters.map((chapter, chapterIndex) => ({
    ...chapter,
    chapterOrder: chapterIndex + 1,
    chapterContent: chapter.chapterContent.map((lecture, lectureIndex) => ({
      ...lecture,
      lectureOrder: lectureIndex + 1,
    })),
  }));

// Reducer function
export const courseFormReducer = (state, action) => {
  switch (action.type) {
    case COURSE_ACTIONS.SET_COURSE_TITLE:
      return { ...state, courseTitle: action.payload };

    case COURSE_ACTIONS.SET_COURSE_PRICE:
      return { ...state, coursePrice: action.payload };

    case COURSE_ACTIONS.SET_DISCOUNT:
      return { ...state, discount: action.payload };

    case COURSE_ACTIONS.SET_IMAGE:
      return { ...state, image: action.payload };

    case COURSE_ACTIONS.SET_COURSE_MODE:
      return { ...state, courseMode: action.payload === "offline" ? "offline" : "online" };

    case COURSE_ACTIONS.SET_CLASS_MODE: {
      const classMode = action.payload;
      return {
        ...state,
        classMode,
        courseMode: classMode === "offline" ? "offline" : "online",
        liveSessions: classMode === "recorded" ? [] : state.liveSessions,
        venue: classMode === "offline" ? state.venue : "",
      };
    }

    case COURSE_ACTIONS.SET_VENUE:
      return { ...state, venue: action.payload };

    case COURSE_ACTIONS.SET_COURSE_SUBTITLE:
      return { ...state, courseSubtitle: action.payload };

    case COURSE_ACTIONS.SET_CATEGORY:
      return { ...state, category: action.payload };

    case COURSE_ACTIONS.SET_LEVEL:
      return { ...state, level: action.payload };

    case COURSE_ACTIONS.SET_LANGUAGE:
      return { ...state, language: action.payload };

    case COURSE_ACTIONS.SET_OBJECTIVES:
      return { ...state, objectives: action.payload };

    case COURSE_ACTIONS.SET_REQUIREMENTS:
      return { ...state, requirements: action.payload };

    case COURSE_ACTIONS.SET_TAGS:
      return { ...state, tags: action.payload };

    case COURSE_ACTIONS.SET_PREVIEW_VIDEO_URL:
      return { ...state, previewVideoUrl: action.payload };

    case COURSE_ACTIONS.SET_STATUS:
      return { ...state, status: action.payload };

    case COURSE_ACTIONS.SET_VISIBILITY:
      return { ...state, visibility: action.payload };

    case COURSE_ACTIONS.SET_IS_FREE:
      return { ...state, isFree: action.payload };

    case COURSE_ACTIONS.SET_QUIZ_SETTINGS:
      return {
        ...state,
        quizSettings: normalizeQuizSettings({
          ...state.quizSettings,
          ...(action.payload || {}),
        }),
      };

    case COURSE_ACTIONS.ADD_LIVE_SESSION:
      return {
        ...state,
        liveSessions: renumberSessions([...state.liveSessions, action.payload]),
      };

    case COURSE_ACTIONS.UPDATE_LIVE_SESSION:
      return {
        ...state,
        liveSessions: renumberSessions(
          state.liveSessions.map((session) =>
            session.sessionId === action.payload.sessionId
              ? { ...session, ...action.payload.session }
              : session
          )
        ),
      };

    case COURSE_ACTIONS.REMOVE_LIVE_SESSION:
      return {
        ...state,
        liveSessions: renumberSessions(
          state.liveSessions.filter(
            (session) => session.sessionId !== action.payload
          )
        ),
      };

    case COURSE_ACTIONS.MOVE_LIVE_SESSION: {
      const index = state.liveSessions.findIndex(
        (session) => session.sessionId === action.payload.sessionId
      );
      const target = index + (action.payload.direction === "up" ? -1 : 1);
      if (index < 0 || target < 0 || target >= state.liveSessions.length) {
        return state;
      }
      const liveSessions = [...state.liveSessions];
      const [session] = liveSessions.splice(index, 1);
      liveSessions.splice(target, 0, session);
      return { ...state, liveSessions: renumberSessions(liveSessions) };
    }

    case COURSE_ACTIONS.ADD_CHAPTER:
      return {
        ...state,
        chapters: renumberChapters([...state.chapters, action.payload]),
      };

    case COURSE_ACTIONS.UPDATE_CHAPTER:
      return {
        ...state,
        chapters: state.chapters.map((chapter) =>
          chapter.chapterId === action.payload.chapterId
            ? { ...chapter, chapterTitle: action.payload.chapterTitle }
            : chapter
        ),
      };

    case COURSE_ACTIONS.REMOVE_CHAPTER:
      return {
        ...state,
        chapters: renumberChapters(
          state.chapters.filter(
            (chapter) => chapter.chapterId !== action.payload
          )
        ),
      };

    case COURSE_ACTIONS.MOVE_CHAPTER: {
      const { chapterId, direction } = action.payload;
      const index = state.chapters.findIndex(
        (chapter) => chapter.chapterId === chapterId
      );
      const target = index + (direction === "up" ? -1 : 1);
      if (index < 0 || target < 0 || target >= state.chapters.length) return state;
      const chapters = [...state.chapters];
      const [chapter] = chapters.splice(index, 1);
      chapters.splice(target, 0, chapter);
      return { ...state, chapters: renumberChapters(chapters) };
    }

    case COURSE_ACTIONS.TOGGLE_CHAPTER:
      return {
        ...state,
        chapters: state.chapters.map((chapter) =>
          chapter.chapterId === action.payload
            ? { ...chapter, collapsed: !chapter.collapsed }
            : chapter
        ),
      };

    case COURSE_ACTIONS.ADD_LECTURE:
      return {
        ...state,
        chapters: renumberChapters(
          state.chapters.map((chapter) =>
            chapter.chapterId === action.payload.chapterId
              ? {
                  ...chapter,
                  collapsed: false,
                  chapterContent: [
                    ...chapter.chapterContent,
                    {
                      ...action.payload.lecture,
                      lectureDuration: Number(action.payload.lecture.lectureDuration),
                    },
                  ],
                }
              : chapter
          )
        ),
      };

    case COURSE_ACTIONS.UPDATE_LECTURE:
      return {
        ...state,
        chapters: renumberChapters(
          state.chapters.map((chapter) =>
            chapter.chapterId === action.payload.chapterId
              ? {
                  ...chapter,
                  chapterContent: chapter.chapterContent.map((lecture) =>
                    lecture.lectureId === action.payload.lecture.lectureId
                      ? {
                          ...lecture,
                          ...action.payload.lecture,
                          lectureDuration: Number(
                            action.payload.lecture.lectureDuration
                          ),
                        }
                      : lecture
                  ),
                }
              : chapter
          )
        ),
      };

    case COURSE_ACTIONS.REMOVE_LECTURE:
      return {
        ...state,
        chapters: renumberChapters(
          state.chapters.map((chapter) =>
            chapter.chapterId === action.payload.chapterId
              ? {
                  ...chapter,
                  chapterContent: chapter.chapterContent.filter(
                    (lecture) => lecture.lectureId !== action.payload.lectureId
                  ),
                }
              : chapter
          )
        ),
      };

    case COURSE_ACTIONS.MOVE_LECTURE: {
      const { chapterId, lectureId, direction } = action.payload;
      const chapter = state.chapters.find(
        (item) => item.chapterId === chapterId
      );
      if (!chapter) return state;
      const index = chapter.chapterContent.findIndex(
        (lecture) => lecture.lectureId === lectureId
      );
      const target = index + (direction === "up" ? -1 : 1);
      if (index < 0 || target < 0 || target >= chapter.chapterContent.length) {
        return state;
      }
      const chapterContent = [...chapter.chapterContent];
      const [lecture] = chapterContent.splice(index, 1);
      chapterContent.splice(target, 0, lecture);
      return {
        ...state,
        chapters: renumberChapters(
          state.chapters.map((item) =>
            item.chapterId === chapterId ? { ...item, chapterContent } : item
          )
        ),
      };
    }

    case COURSE_ACTIONS.ADD_QUIZ_QUESTION:
      return {
        ...state,
        quiz: [...state.quiz, action.payload],
      };

    case COURSE_ACTIONS.UPDATE_QUIZ_QUESTION:
      return {
        ...state,
        quiz: state.quiz.map((question) =>
          question.id === action.payload.questionId
            ? { ...question, ...action.payload.patch }
            : question
        ),
      };

    case COURSE_ACTIONS.REMOVE_QUIZ_QUESTION:
      return {
        ...state,
        quiz: state.quiz.filter((question) => question.id !== action.payload),
      };

    case COURSE_ACTIONS.MOVE_QUIZ_QUESTION: {
      const { questionId, direction } = action.payload;
      const index = state.quiz.findIndex((item) => item.id === questionId);
      const target = index + (direction === "up" ? -1 : 1);
      if (index < 0 || target < 0 || target >= state.quiz.length) return state;
      const quiz = [...state.quiz];
      const [question] = quiz.splice(index, 1);
      quiz.splice(target, 0, question);
      return { ...state, quiz };
    }

    case COURSE_ACTIONS.RESET_FORM:
      return initialCourseFormState;

    default:
      return state;
  }
};
