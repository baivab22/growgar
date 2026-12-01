import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import uniqid from "uniqid";
import Quill from "quill";
import { toast } from "react-toastify";
import axios from "axios";

import { useAuth } from "../../context/AuthContext";
import { useAppConfig } from "../../context/AppContext";
import { useCourses } from "../../context/CourseContext";
import EduPopup from "../../components/educator/EduPopup";
import AddLectureModal from "../../components/educator/AddLectureModal";
import LiveSessionModal from "../../components/educator/LiveSessionModal";
import LessonQuizModal from "../../components/educator/LessonQuizModal";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import {
  CLASS_MODES,
  COURSE_LEVELS,
  COURSE_STATUSES,
  COURSE_VISIBILITIES,
  courseModeForCategory,
  getListItems,
  getPreviewVideo,
  levelLabel,
  sessionProviderLabel,
  statusLabel,
  visibilityLabel,
} from "../../utils/courseHelpers";
import ErrorState from "../../components/common/ErrorState";
import Loading from "../../components/students/Loading";
import {
  courseFormReducer,
  initialCourseFormState,
  COURSE_ACTIONS,
  isQuizQuestionComplete,
  normalizeQuizSettings,
} from "../../reducers/courseFormReducer";

const MoveButtons = ({ onMove, disableUp, disableDown, label }) => (
  <div className="flex gap-1">
    <button
      type="button"
      onClick={() => onMove("up")}
      disabled={disableUp}
      aria-label={`Move ${label} up`}
      title="Move up"
      className="ui-btn ui-btn-ghost px-2 py-1 text-xs disabled:opacity-30"
    >
      ↑
    </button>
    <button
      type="button"
      onClick={() => onMove("down")}
      disabled={disableDown}
      aria-label={`Move ${label} down`}
      title="Move down"
      className="ui-btn ui-btn-ghost px-2 py-1 text-xs disabled:opacity-30"
    >
      ↓
    </button>
  </div>
);

function AddCourse() {
  const quillRef = useRef(null);
  const editorRef = useRef(null);
  const navigate = useNavigate();

  const { getToken, isEducator, loading: authLoading } = useAuth();
  const { backendUrl, currency } = useAppConfig();
  const { refetchCourses } = useCourses();

  // The pass mark is deliberately blank until the instructor enters it. It is
  // a required authoring decision, not a hidden default.
  const [formState, dispatch] = useReducer(
    courseFormReducer,
    initialCourseFormState,
    (state) => ({
      ...state,
      quizSettings: { ...state.quizSettings, passScore: "" },
    })
  );

  const [chapterModal, setChapterModal] = useState({ open: false, chapterId: null });
  const [lectureModal, setLectureModal] = useState({
    open: false,
    chapterId: null,
    lecture: null,
  });
  const [quizModal, setQuizModal] = useState({
    open: false,
    chapterId: null,
    lectureId: null,
  });
  const [sessionModal, setSessionModal] = useState({
    open: false,
    session: null,
  });
  const [zoomCreating, setZoomCreating] = useState(false);
  const [meetCreating, setMeetCreating] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!quillRef.current && editorRef.current) {
      quillRef.current = new Quill(editorRef.current, { theme: "snow" });
    }
  }, []);

  const thumbnailUrl = useMemo(
    () => (formState.image ? URL.createObjectURL(formState.image) : null),
    [formState.image]
  );

  useEffect(() => {
    return () => {
      if (thumbnailUrl) URL.revokeObjectURL(thumbnailUrl);
    };
  }, [thumbnailUrl]);

  const lessonCount = formState.chapters.reduce(
    (total, chapter) => total + chapter.chapterContent.length,
    0
  );
  const lessonsWithQuiz = formState.chapters.reduce(
    (total, chapter) =>
      total + chapter.chapterContent.filter((lecture) => lecture.quiz?.length).length,
    0
  );
  const quizLecture = quizModal.lectureId
    ? formState.chapters
        .flatMap((chapter) => chapter.chapterContent)
        .find((lecture) => lecture.lectureId === quizModal.lectureId)
    : null;

  const saveChapter = (title) => {
    if (chapterModal.chapterId) {
      dispatch({
        type: COURSE_ACTIONS.UPDATE_CHAPTER,
        payload: { chapterId: chapterModal.chapterId, chapterTitle: title },
      });
      toast.success("Chapter renamed");
    } else {
      dispatch({
        type: COURSE_ACTIONS.ADD_CHAPTER,
        payload: {
          chapterId: uniqid(),
          chapterTitle: title,
          chapterContent: [],
          collapsed: false,
          chapterOrder: formState.chapters.length + 1,
        },
      });
      toast.success("Chapter added");
    }
    setChapterModal({ open: false, chapterId: null });
  };

  const saveLecture = (lecture) => {
    const isEdit = Boolean(lecture.lectureId);
    const lectureWithId = isEdit ? lecture : { ...lecture, lectureId: uniqid() };

    dispatch({
      type: isEdit ? COURSE_ACTIONS.UPDATE_LECTURE : COURSE_ACTIONS.ADD_LECTURE,
      payload: { chapterId: lectureModal.chapterId, lecture: lectureWithId },
    });
    toast.success(isEdit ? "Lesson updated" : "Lesson added");
    setLectureModal({ open: false, chapterId: null, lecture: null });
  };

  const saveLessonQuiz = (quiz, settings) => {
    if (!quizLecture) return;
    // The pass mark is course-wide; never store a per-lesson override.
    const lessonSettings = normalizeQuizSettings(settings);
    delete lessonSettings.passScore;
    dispatch({
      type: COURSE_ACTIONS.UPDATE_LECTURE,
      payload: {
        chapterId: quizModal.chapterId,
        lecture: {
          ...quizLecture,
          quiz,
          quizSettings: lessonSettings,
        },
      },
    });
    toast.success("Lesson quiz saved");
    setQuizModal({ open: false, chapterId: null, lectureId: null });
  };

  const askConfirm = (title, message, action) => setConfirm({ title, message, action });

  const updateQuizSetting = (field, value) =>
    dispatch({
      type: COURSE_ACTIONS.SET_QUIZ_SETTINGS,
      payload: { ...formState.quizSettings, [field]: value },
    });

  const updatePrice = (value) => {
    dispatch({ type: COURSE_ACTIONS.SET_COURSE_PRICE, payload: value });
    dispatch({ type: COURSE_ACTIONS.SET_IS_FREE, payload: Number(value) === 0 });
  };

  const updateIsFree = (checked) => {
    dispatch({ type: COURSE_ACTIONS.SET_IS_FREE, payload: checked });
    if (checked && Number(formState.coursePrice) !== 0) {
      dispatch({ type: COURSE_ACTIONS.SET_COURSE_PRICE, payload: 0 });
    }
  };

  const updateList = (type, value) => dispatch({ type, payload: value });

  const runConfirm = () => {
    const action = confirm?.action;
    setConfirm(null);
    action?.();
  };

  const saveSession = (session) => {
    const isEdit = Boolean(session.sessionId);
    const finalSession = isEdit ? session : { ...session, sessionId: uniqid() };

    dispatch({
      type: isEdit
        ? COURSE_ACTIONS.UPDATE_LIVE_SESSION
        : COURSE_ACTIONS.ADD_LIVE_SESSION,
      payload: {
        sessionId: finalSession.sessionId,
        session: finalSession,
      },
    });
    toast.success(isEdit ? "Live session updated" : "Live session added");
    setSessionModal({ open: false, session: null });
  };

  const createZoomMeeting = async (payload) => {
    setZoomCreating(true);
    try {
      const token = await getToken();
      const { data } = await axios.post(
        `${backendUrl}/api/educator/zoom/meetings`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!data.success) throw new Error(data.message || "Zoom request failed");
      return data.data.meeting;
    } finally {
      setZoomCreating(false);
    }
  };

  const createGoogleMeetMeeting = async (payload) => {
    setMeetCreating(true);
    try {
      const token = await getToken();
      const { data } = await axios.post(
        `${backendUrl}/api/educator/google-meet/events`,
        payload,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!data.success) throw new Error(data.message || "Google Meet request failed");
      return data.data.meeting;
    } finally {
      setMeetCreating(false);
    }
  };

  const validate = () => {
    const description = quillRef.current?.root.innerHTML || "";
    const hasText = new DOMParser().parseFromString(description, "text/html").body.textContent.trim();

    if (!formState.courseTitle.trim()) return "Enter a course title";
    if (!hasText) return "Add a course description";
    if (!formState.image) return "Select a course thumbnail";
    if (formState.image.size > 4 * 1024 * 1024) {
      return "Thumbnail must be smaller than 4 MB";
    }
    if (formState.classMode === "offline" && !formState.venue.trim()) {
      return "Add a venue for this offline course";
    }
    const price = Number(formState.coursePrice);
    const discount = Number(formState.discount);
    if (!Number.isFinite(price) || price < 0) return "Enter a valid course price";
    if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
      return "Discount must be between 0 and 100 percent";
    }
    const passScore = Number(formState.quizSettings.passScore);
    if (
      formState.quizSettings.passScore === "" ||
      formState.quizSettings.passScore === null ||
      !Number.isInteger(passScore) ||
      passScore < 1 ||
      passScore > 100
    ) {
      return "Specify a course pass mark between 1 and 100 percent";
    }
    if (formState.previewVideoUrl.trim() && !getPreviewVideo(formState.previewVideoUrl)) {
      return "Enter a valid preview video URL (YouTube or a direct video link)";
    }
    if (formState.chapters.length === 0) return "Add at least one chapter";
    if (lessonCount === 0) return "Add at least one lesson";
    if (formState.classMode !== "recorded" && formState.liveSessions.length === 0) {
      return formState.classMode === "online"
        ? "Schedule at least one Zoom or Google Meet session"
        : "Schedule at least one in-person session";
    }
    if (formState.classMode === "online") {
      const hasMeeting = formState.liveSessions.some(
        (session) =>
          ["zoom", "google_meet"].includes(session.provider) ||
          Boolean(session.joinUrl?.trim())
      );
      if (!hasMeeting) {
        return "Add a Zoom or Google Meet link to your online session";
      }
    }
    // Every lesson must have a quiz for learners to progress and finish the course.
    for (const chapter of formState.chapters) {
      for (const lecture of chapter.chapterContent) {
        if (!lecture.quiz?.length) {
          return `Add a quiz for “${lecture.lectureTitle}”`;
        }
        if (lecture.quiz.some((question) => !isQuizQuestionComplete(question))) {
          return `Fill in every question and option for “${lecture.lectureTitle}”`;
        }
      }
    }
    return null;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const error = validate();
    if (error) {
      toast.error(error);
      return;
    }

    setIsSubmitting(true);
    try {
      const courseData = {
        courseTitle: formState.courseTitle.trim(),
        courseDescription: quillRef.current?.root.innerHTML || "",
        coursePrice: Number(formState.coursePrice) || 0,
        discount: Number(formState.discount) || 0,
        courseMode: courseModeForCategory(formState.classMode),
        classMode: formState.classMode,
        venue: formState.classMode === "offline" ? formState.venue.trim() : "",
        courseSubtitle: formState.courseSubtitle.trim(),
        category: formState.category.trim() || "General",
        level: formState.level,
        language: formState.language.trim() || "English",
        objectives: getListItems(formState.objectives),
        requirements: getListItems(formState.requirements),
        tags: getListItems(formState.tags),
        previewVideoUrl: formState.previewVideoUrl.trim(),
        status: formState.status,
        visibility: formState.visibility,
        isFree: formState.isFree,
        liveSessions: formState.liveSessions,
        courseContent: formState.chapters.map((chapter) => ({
          ...chapter,
          collapsed: false,
          chapterContent: chapter.chapterContent.map((lecture) => ({
            ...lecture,
            lectureDuration: Number(lecture.lectureDuration),
          })),
        })),
        // Legacy course-level quiz is unused; each lesson carries its own quiz.
        quiz: [],
        quizSettings: normalizeQuizSettings(formState.quizSettings),
      };

      const formData = new FormData();
      formData.append("courseData", JSON.stringify(courseData));
      formData.append("image", formState.image);

      const token = await getToken();
      const { data } = await axios.post(
        `${backendUrl}/api/educator/add-course`,
        formData,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (!data.success) throw new Error(data.message || "Failed to create course");

      toast.success(data.message || "Course created successfully");
      dispatch({ type: COURSE_ACTIONS.RESET_FORM });
      if (quillRef.current) quillRef.current.root.innerHTML = "";
      await refetchCourses?.();
      navigate("/educator/my-courses");
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (authLoading) return <Loading label="Checking your account..." />;

  if (!isEducator) {
    return (
      <div className="ui-page">
        <div className="max-w-xl">
          <ErrorState
            title="Educator access required"
            message="Ask an administrator to give you educator access before creating courses."
            backTo="/"
            backLabel="Back to site"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="ui-page">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-ink/20 pb-6">
        <div>
          <p className="eyebrow">Studio / New course</p>
          <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
            Create a new course
          </h1>
          <p className="mt-3 text-sm text-slate-600">
            Add the details, structure the lessons and set a quiz. Everything
            stays editable after publishing.
          </p>
        </div>
        <Link to="/educator/my-courses" className="ui-btn ui-btn-ghost">
          My courses
        </Link>
      </header>

      <form onSubmit={handleSubmit} className="mx-auto mt-7 grid max-w-6xl gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className="space-y-5">
          <section className="ui-card space-y-4">
            <div>
              <h2 className="ui-section-title">Course details</h2>
              <p className="ui-subtitle">What learners see on the course page.</p>
            </div>
            <div>
              <label htmlFor="new-course-title" className="ui-label">
                Course title *
              </label>
              <input
                id="new-course-title"
                value={formState.courseTitle}
                onChange={(event) =>
                  dispatch({
                    type: COURSE_ACTIONS.SET_COURSE_TITLE,
                    payload: event.target.value,
                  })
                }
                placeholder="e.g. Complete Guide to React"
                className="ui-input"
              />
            </div>
            <div>
              <label className="ui-label">Course description *</label>
              <div ref={editorRef} />
            </div>

            <div>
              <label htmlFor="new-course-subtitle" className="ui-label">
                Course subtitle
              </label>
              <input
                id="new-course-subtitle"
                value={formState.courseSubtitle}
                onChange={(event) =>
                  dispatch({
                    type: COURSE_ACTIONS.SET_COURSE_SUBTITLE,
                    payload: event.target.value,
                  })
                }
                placeholder="A one-line promise for learners"
                className="ui-input"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="new-course-category" className="ui-label">
                  Category
                </label>
                <input
                  id="new-course-category"
                  value={formState.category}
                  onChange={(event) =>
                    dispatch({
                      type: COURSE_ACTIONS.SET_CATEGORY,
                      payload: event.target.value,
                    })
                  }
                  placeholder="General"
                  className="ui-input"
                />
              </div>
              <div>
                <label htmlFor="new-course-level" className="ui-label">
                  Level
                </label>
                <select
                  id="new-course-level"
                  value={formState.level}
                  onChange={(event) =>
                    dispatch({
                      type: COURSE_ACTIONS.SET_LEVEL,
                      payload: event.target.value,
                    })
                  }
                  className="ui-input"
                >
                  {COURSE_LEVELS.map((level) => (
                    <option key={level.id} value={level.id}>
                      {level.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="new-course-language" className="ui-label">
                  Language
                </label>
                <input
                  id="new-course-language"
                  value={formState.language}
                  onChange={(event) =>
                    dispatch({
                      type: COURSE_ACTIONS.SET_LANGUAGE,
                      payload: event.target.value,
                    })
                  }
                  placeholder="English"
                  className="ui-input"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="new-course-objectives" className="ui-label">
                  Learning objectives
                </label>
                <textarea
                  id="new-course-objectives"
                  rows={5}
                  value={formState.objectives}
                  onChange={(event) =>
                    updateList(COURSE_ACTIONS.SET_OBJECTIVES, event.target.value)
                  }
                  placeholder={"One objective per line\nBuild a simple React app"}
                  className="ui-input min-h-[110px] resize-y"
                />
                <p className="mt-1 text-xs text-slate-500">One item per line.</p>
              </div>
              <div>
                <label htmlFor="new-course-requirements" className="ui-label">
                  Requirements
                </label>
                <textarea
                  id="new-course-requirements"
                  rows={5}
                  value={formState.requirements}
                  onChange={(event) =>
                    updateList(COURSE_ACTIONS.SET_REQUIREMENTS, event.target.value)
                  }
                  placeholder={"One requirement per line\nBasic JavaScript knowledge"}
                  className="ui-input min-h-[110px] resize-y"
                />
                <p className="mt-1 text-xs text-slate-500">One item per line.</p>
              </div>
            </div>

            <div>
              <label htmlFor="new-course-tags" className="ui-label">
                Tags
              </label>
              <textarea
                id="new-course-tags"
                rows={2}
                value={formState.tags}
                onChange={(event) => updateList(COURSE_ACTIONS.SET_TAGS, event.target.value)}
                placeholder={"One tag per line\nreact\nfrontend"}
                className="ui-input min-h-[70px] resize-y"
              />
              <p className="mt-1 text-xs text-slate-500">
                One tag per line. Helps learners find your course.
              </p>
            </div>

            <div>
              <label htmlFor="new-course-preview" className="ui-label">
                Preview video URL
              </label>
              <input
                id="new-course-preview"
                type="url"
                value={formState.previewVideoUrl}
                onChange={(event) =>
                  dispatch({
                    type: COURSE_ACTIONS.SET_PREVIEW_VIDEO_URL,
                    payload: event.target.value,
                  })
                }
                placeholder="https://www.youtube.com/watch?v=..."
                className="ui-input"
              />
              <p className="mt-1 text-xs text-slate-500">
                Optional YouTube or direct video link shown before enrollment.
              </p>
            </div>

            <div>
              <span className="ui-label">Course category</span>
              <p className="ui-subtitle mb-2">
                Choose one: online live classes, recorded lessons, or in-person.
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {CLASS_MODES.filter((mode) => mode.id !== "all").map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      dispatch({
                        type: COURSE_ACTIONS.SET_CLASS_MODE,
                        payload: mode.id,
                      })
                    }
                    aria-pressed={formState.classMode === mode.id}
                    className={`border px-3 py-3 text-left transition-colors ${
                      formState.classMode === mode.id
                        ? "border-ink bg-ink text-paper"
                        : "border-ink/20 bg-canvas text-slate-700 hover:border-ink"
                    }`}
                  >
                    <span className="block text-sm font-semibold">{mode.label}</span>
                    <span className="mt-0.5 block text-xs opacity-75">{mode.hint}</span>
                  </button>
                ))}
              </div>
              {formState.classMode === "offline" && (
                <div className="mt-4">
                  <label htmlFor="course-venue" className="ui-label">
                    Main venue / address *
                  </label>
                  <input
                    id="course-venue"
                    value={formState.venue}
                    onChange={(event) =>
                      dispatch({
                        type: COURSE_ACTIONS.SET_VENUE,
                        payload: event.target.value,
                      })
                    }
                    placeholder="Studio 4, 12 Market Street"
                    className="ui-input"
                  />
                </div>
              )}
            </div>
          </section>

          <section className="ui-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="ui-section-title">Course content</h2>
                <p className="ui-subtitle">
                  {formState.chapters.length} chapters · {lessonCount} lessons
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {formState.chapters.map((chapter, index) => (
                <div
                  key={chapter.chapterId}
                  className="overflow-hidden border border-ink/20"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        dispatch({
                          type: COURSE_ACTIONS.TOGGLE_CHAPTER,
                          payload: chapter.chapterId,
                        })
                      }
                      className="flex items-center gap-2 text-left"
                      aria-expanded={!chapter.collapsed}
                    >
                      <span
                        className={`text-slate-400 transition-transform ${
                          chapter.collapsed ? "-rotate-90" : ""
                        }`}
                        aria-hidden="true"
                      >
                        ▾
                      </span>
                      <span className="text-sm font-semibold text-slate-800">
                        {index + 1}. {chapter.chapterTitle}
                      </span>
                      <span className="text-xs text-slate-500">
                        ({chapter.chapterContent.length} lessons)
                      </span>
                    </button>
                    <div className="flex items-center gap-1">
                      <MoveButtons
                        label={`chapter ${chapter.chapterTitle}`}
                        disableUp={index === 0}
                        disableDown={index === formState.chapters.length - 1}
                        onMove={(direction) =>
                          dispatch({
                            type: COURSE_ACTIONS.MOVE_CHAPTER,
                            payload: { chapterId: chapter.chapterId, direction },
                          })
                        }
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setChapterModal({
                            open: true,
                            chapterId: chapter.chapterId,
                          })
                        }
                        className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          askConfirm(
                            "Delete chapter?",
                            `“${chapter.chapterTitle}” and its ${chapter.chapterContent.length} lessons will be removed.`,
                            () =>
                              dispatch({
                                type: COURSE_ACTIONS.REMOVE_CHAPTER,
                                payload: chapter.chapterId,
                              })
                          )
                        }
                        className="ui-btn ui-btn-danger px-3 py-1.5 text-xs"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {!chapter.collapsed && (
                    <div className="space-y-2 p-4">
                      {chapter.chapterContent.map((lecture, lectureIndex) => (
                        <div
                          key={lecture.lectureId}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-800">
                              {lectureIndex + 1}. {lecture.lectureTitle}
                            </p>
                            <p className="text-xs text-slate-500">
                              {lecture.lectureDuration} min · {lecture.videoSource}
                              {lecture.isPreviewFree ? " · Free preview" : ""}
                              {" · "}
                              <span
                                className={
                                  lecture.quiz?.length
                                    ? "font-semibold text-accent"
                                    : "font-semibold text-rose-600"
                                }
                              >
                                {lecture.quiz?.length
                                  ? `${lecture.quiz.length} quiz question${lecture.quiz.length === 1 ? "" : "s"}`
                                  : "Quiz needed"}
                              </span>
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            <MoveButtons
                              label={`lesson ${lecture.lectureTitle}`}
                              disableUp={lectureIndex === 0}
                              disableDown={
                                lectureIndex === chapter.chapterContent.length - 1
                              }
                              onMove={(direction) =>
                                dispatch({
                                  type: COURSE_ACTIONS.MOVE_LECTURE,
                                  payload: {
                                    chapterId: chapter.chapterId,
                                    lectureId: lecture.lectureId,
                                    direction,
                                  },
                                })
                              }
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setQuizModal({
                                  open: true,
                                  chapterId: chapter.chapterId,
                                  lectureId: lecture.lectureId,
                                })
                              }
                              className="ui-btn ui-btn-soft px-3 py-1.5 text-xs"
                            >
                              {lecture.quiz?.length ? "Edit quiz" : "Add quiz"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setLectureModal({
                                  open: true,
                                  chapterId: chapter.chapterId,
                                  lecture,
                                })
                              }
                              className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                askConfirm(
                                  "Delete lesson?",
                                  `“${lecture.lectureTitle}” will be removed from this chapter.`,
                                  () =>
                                    dispatch({
                                      type: COURSE_ACTIONS.REMOVE_LECTURE,
                                      payload: {
                                        chapterId: chapter.chapterId,
                                        lectureId: lecture.lectureId,
                                      },
                                    })
                                )
                              }
                              className="ui-btn ui-btn-danger px-3 py-1.5 text-xs"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                      {chapter.chapterContent.length === 0 && (
                        <p className="border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                          No lessons in this chapter yet.
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setLectureModal({
                            open: true,
                            chapterId: chapter.chapterId,
                            lecture: null,
                          })
                        }
                        className="ui-btn ui-btn-soft w-full"
                      >
                        + Add lesson
                      </button>
                    </div>
                  )}
                </div>
              ))}

              <button
                type="button"
                onClick={() => setChapterModal({ open: true, chapterId: null })}
                className="ui-btn ui-btn-soft w-full"
              >
                + Add chapter
              </button>
            </div>
          </section>

          <section className="ui-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="ui-section-title">
                  {formState.classMode === "offline"
                    ? "In-person sessions"
                    : "Live sessions"}
                </h2>
                <p className="ui-subtitle">
                  {formState.classMode === "recorded"
                    ? "Recorded courses are self-paced and need no scheduled sessions."
                    : formState.classMode === "offline"
                      ? `${formState.liveSessions.length} in-person session${formState.liveSessions.length === 1 ? "" : "s"}. Venues are shown to enrolled learners.`
                      : `${formState.liveSessions.length} scheduled session${formState.liveSessions.length === 1 ? "" : "s"}. Create a Zoom or Google Meet link, or paste one manually.`}
                </p>
              </div>
              {formState.classMode !== "recorded" && (
                <button
                  type="button"
                  onClick={() => setSessionModal({ open: true, session: null })}
                  className="ui-btn ui-btn-soft"
                >
                  + Schedule session
                </button>
              )}
            </div>

            {formState.classMode !== "recorded" && (
              <div className="mt-4 space-y-2">
                {formState.liveSessions.map((session, index) => (
                  <div
                    key={session.sessionId}
                    className="flex flex-wrap items-center justify-between gap-3 border border-ink/20 bg-canvas px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {index + 1}. {session.title}
                      </p>
                      <p className="mono mt-1 text-xs uppercase tracking-[0.06em] text-slate-500">
                        {new Date(session.startsAt).toLocaleString()} · {session.durationMinutes} min
                        {" · "}{sessionProviderLabel(session.provider)}
                        {session.venue ? ` · ${session.venue}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setSessionModal({ open: true, session })
                        }
                        className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          askConfirm(
                            "Delete live session?",
                            `“${session.title}” will be removed from the schedule.`,
                            () =>
                              dispatch({
                                type: COURSE_ACTIONS.REMOVE_LIVE_SESSION,
                                payload: session.sessionId,
                              })
                          )
                        }
                        className="ui-btn ui-btn-danger px-3 py-1.5 text-xs"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
                {formState.liveSessions.length === 0 && (
                  <p className="border border-dashed border-ink/25 bg-canvas p-5 text-center text-sm text-slate-500">
                    No sessions yet. Schedule one with Zoom or Google Meet, or paste an existing link.
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="ui-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="ui-section-title">Lesson quizzes</h2>
                <p className="ui-subtitle">
                  Every lesson needs its own quiz. Learners pass at the course
                  pass mark you set below; the certificate opens only after the
                  course is marked complete.
                </p>
              </div>
              <span className="ui-badge bg-lime text-ink">
                {lessonsWithQuiz} / {lessonCount} ready
              </span>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,220px)_1fr]">
              <div>
                <label htmlFor="new-course-pass-score" className="ui-label">
                  Course pass mark (%) *
                </label>
                <input
                  id="new-course-pass-score"
                  type="number"
                  min="1"
                  max="100"
                  step="1"
                  required
                  value={formState.quizSettings.passScore}
                  onChange={(event) =>
                    updateQuizSetting("passScore", event.target.value)
                  }
                  className="ui-input"
                  placeholder="e.g. 70"
                />
                <p className="mono mt-1 text-[11px] uppercase tracking-[0.08em] text-slate-500">
                  Applies to every lesson quiz
                </p>
              </div>
              <p className="border border-ink/20 bg-canvas p-4 text-sm leading-relaxed text-slate-600">
                Use <strong className="text-ink">Add quiz</strong> on each lesson in
                the syllabus above. A lesson without a quiz cannot be published,
                and learners pass each lesson at the pass mark set here.
              </p>
            </div>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="ui-card">
            <h2 className="ui-section-title">Thumbnail *</h2>
            <label
              htmlFor="thumbnailImage"
              className="ui-btn ui-btn-ghost mt-3 w-full cursor-pointer"
            >
              {formState.image ? "Change image" : "Choose image"}
              <input
                id="thumbnailImage"
                type="file"
                accept="image/*"
                hidden
                onChange={(event) =>
                  dispatch({
                    type: COURSE_ACTIONS.SET_IMAGE,
                    payload: event.target.files?.[0] || null,
                  })
                }
              />
            </label>
            {thumbnailUrl && (
              <img
                src={thumbnailUrl}
                alt="Selected thumbnail preview"
                className="mt-3 aspect-video w-full object-cover"
              />
            )}
            <p className="mt-2 text-xs text-slate-500">
              JPG or PNG, max 4 MB. A preview appears here before publishing.
            </p>
          </section>

          <section className="ui-card">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="ui-section-title">Pricing</h2>
                <p className="ui-subtitle">
                  Set 0 for a free course. Paid courses use QR verification.
                </p>
              </div>
              <span className="ui-badge bg-lime text-ink">
                {Number(formState.coursePrice) > 0 ? "Paid" : "Free"}
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="new-course-price" className="ui-label">
                  Price ({currency})
                </label>
                <input
                  id="new-course-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={formState.coursePrice}
                  onChange={(event) => updatePrice(event.target.value)}
                  className="ui-input"
                />
              </div>
              <div>
                <label htmlFor="new-course-discount" className="ui-label">
                  Discount (%)
                </label>
                <input
                  id="new-course-discount"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={formState.discount}
                  onChange={(event) =>
                    dispatch({
                      type: COURSE_ACTIONS.SET_DISCOUNT,
                      payload: event.target.value,
                    })
                  }
                  className="ui-input"
                />
              </div>
            </div>

            <label className="mt-4 flex cursor-pointer items-center justify-between border border-ink/20 px-4 py-3">
              <span>
                <span className="block text-sm font-medium text-slate-800">
                  Free course
                </span>
                <span className="text-xs text-slate-500">
                  Listed in free-course filters. Checking resets the price to 0.
                </span>
              </span>
              <input
                type="checkbox"
                checked={formState.isFree}
                onChange={(event) => updateIsFree(event.target.checked)}
                className="h-4 w-4 accent-accent"
              />
            </label>

            <div className="mt-4 grid gap-3">
              <div>
                <label htmlFor="new-course-status" className="ui-label">
                  Status
                </label>
                <select
                  id="new-course-status"
                  value={formState.status}
                  onChange={(event) =>
                    dispatch({
                      type: COURSE_ACTIONS.SET_STATUS,
                      payload: event.target.value,
                    })
                  }
                  className="ui-input"
                >
                  {COURSE_STATUSES.map((status) => (
                    <option key={status.id} value={status.id}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="new-course-visibility" className="ui-label">
                  Visibility
                </label>
                <select
                  id="new-course-visibility"
                  value={formState.visibility}
                  onChange={(event) =>
                    dispatch({
                      type: COURSE_ACTIONS.SET_VISIBILITY,
                      payload: event.target.value,
                    })
                  }
                  className="ui-input"
                >
                  {COURSE_VISIBILITIES.map((visibility) => (
                    <option key={visibility.id} value={visibility.id}>
                      {visibility.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <section className="ui-card sticky top-5">
            <h2 className="ui-section-title">Ready to publish?</h2>
            <p className="ui-subtitle">
              New courses start as drafts unless you choose Published. Publishing
              needs a quiz on every lesson. You can change everything later from
              My courses.
            </p>
            <dl className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Status</dt>
                <dd className="font-semibold text-slate-800">
                  {statusLabel(formState.status)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Level</dt>
                <dd className="font-semibold text-slate-800">
                  {levelLabel(formState.level)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Visibility</dt>
                <dd className="font-semibold text-slate-800">
                  {visibilityLabel(formState.visibility)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Chapters</dt>
                <dd className="font-semibold text-slate-800">
                  {formState.chapters.length}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Lessons</dt>
                <dd className="font-semibold text-slate-800">{lessonCount}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Live sessions</dt>
                <dd className="font-semibold text-slate-800">
                  {formState.liveSessions.length}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Lesson quizzes</dt>
                <dd className="font-semibold text-slate-800">
                  {lessonsWithQuiz} / {lessonCount}
                </dd>
              </div>
            </dl>
            <button
              type="submit"
              disabled={isSubmitting}
              className="ui-btn ui-btn-primary mt-5 w-full py-3"
            >
              {isSubmitting ? "Creating course..." : "Create course"}
            </button>
          </section>
        </aside>
      </form>

      {chapterModal.open && (
        <EduPopup
          message={chapterModal.chapterId ? "Rename chapter" : "New chapter"}
          label="Chapter title"
          confirmLabel={chapterModal.chapterId ? "Save" : "Add"}
          initialValue={
            formState.chapters.find(
              (chapter) => chapter.chapterId === chapterModal.chapterId
            )?.chapterTitle || ""
          }
          onSubmit={saveChapter}
          onClose={() => setChapterModal({ open: false, chapterId: null })}
        />
      )}

      <AddLectureModal
        isOpen={lectureModal.open}
        onClose={() =>
          setLectureModal({ open: false, chapterId: null, lecture: null })
        }
        onAddLecture={saveLecture}
        initialLecture={lectureModal.lecture}
      />

      <LessonQuizModal
        isOpen={quizModal.open}
        lessonId={quizLecture?.lectureId}
        lessonTitle={quizLecture?.lectureTitle}
        questions={quizLecture?.quiz || []}
        quizSettings={quizLecture?.quizSettings || formState.quizSettings}
        coursePassScore={formState.quizSettings.passScore}
        onClose={() =>
          setQuizModal({ open: false, chapterId: null, lectureId: null })
        }
        onSave={saveLessonQuiz}
      />

      <LiveSessionModal
        isOpen={sessionModal.open}
        onClose={() => setSessionModal({ open: false, session: null })}
        onSave={saveSession}
        initialSession={sessionModal.session}
        onZoomCreate={createZoomMeeting}
        zoomCreating={zoomCreating}
        onMeetCreate={createGoogleMeetMeeting}
        meetCreating={meetCreating}
        courseMode={courseModeForCategory(formState.classMode)}
      />

      <ConfirmDialog
        isOpen={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        onConfirm={runConfirm}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}

export default AddCourse;
