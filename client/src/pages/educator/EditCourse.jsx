import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Quill from "quill";
import { toast } from "react-toastify";

import { useAppConfig } from "../../context/AppContext";
import { useAuth } from "../../context/AuthContext";
import { useCourses } from "../../context/CourseContext";
import Loading from "../../components/students/Loading";
import ErrorState from "../../components/common/ErrorState";
import LessonQuizModal from "../../components/educator/LessonQuizModal";
import AddLectureModal from "../../components/educator/AddLectureModal";
import LiveSessionModal from "../../components/educator/LiveSessionModal";
import ResourceManager from "../../components/educator/ResourceManager";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import {
  normalizeQuizSettingsForInput,
  quizDateInputValue,
  serializeQuizSettings,
} from "../../reducers/courseFormReducer";
import {
  CLASS_MODES,
  COURSE_LEVELS,
  COURSE_STATUSES,
  COURSE_VISIBILITIES,
  asText,
  courseCategory,
  courseModeForCategory,
  getListItems,
  getPreviewVideo,
  joinListItems,
  sessionProviderLabel,
} from "../../utils/courseHelpers";

function EditCourse() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { backendUrl, currency } = useAppConfig();
  const { getToken, isEducator, loading: authLoading } = useAuth();
  const { refetchCourses } = useCourses();
  const quillRef = useRef(null);
  const editorRef = useRef(null);

  const [course, setCourse] = useState(null);
  const [error, setError] = useState(null);
  const [details, setDetails] = useState({
    courseTitle: "",
    courseDescription: "",
    isPublished: false,
    courseMode: "online",
    venue: "",
    classMode: "recorded",
    coursePrice: 0,
    discount: 0,
    courseSubtitle: "",
    category: "General",
    level: "beginner",
    language: "English",
    objectives: "",
    requirements: "",
    tags: "",
    previewVideoUrl: "",
    status: "draft",
    visibility: "public",
    isFree: true,
    quizSettings: normalizeQuizSettingsForInput(),
  });
  const [sessionModal, setSessionModal] = useState({
    open: false,
    session: null,
  });
  const [zoomCreating, setZoomCreating] = useState(false);
  const [meetCreating, setMeetCreating] = useState(false);
  const [thumbnail, setThumbnail] = useState(null);
  const [quizModal, setQuizModal] = useState({
    open: false,
    chapterId: null,
    lectureId: null,
  });
  const [newChapterTitle, setNewChapterTitle] = useState("");
  const [editingChapter, setEditingChapter] = useState(null);
  const [lectureModal, setLectureModal] = useState({
    open: false,
    chapterId: null,
    lecture: null,
  });
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [resourceLectureId, setResourceLectureId] = useState(null);

  const thumbnailUrl = useMemo(() => {
    if (thumbnail) return URL.createObjectURL(thumbnail);
    return course?.courseThumbnail || null;
  }, [thumbnail, course]);

  useEffect(() => {
    return () => {
      if (thumbnail) URL.revokeObjectURL(thumbnailUrl);
    };
  }, [thumbnail, thumbnailUrl]);

  const authHeaders = async () => ({ Authorization: `Bearer ${await getToken()}` });

  const loadCourse = async () => {
    setError(null);
    const response = await fetch(`${backendUrl}/api/educator/courses/${id}`, {
      headers: await authHeaders(),
    });
    const payload = await response.json();
    const loaded = payload?.data?.course;
    if (!response.ok || !loaded) {
      throw new Error(payload?.message || "Could not load course");
    }
    setCourse(loaded);
    setDetails({
      courseTitle: loaded.courseTitle || "",
      courseDescription: loaded.courseDescription || "",
      isPublished: Boolean(loaded.isPublished),
      courseMode: courseModeForCategory(courseCategory(loaded)),
      venue: loaded.venue || "",
      classMode: courseCategory(loaded),
      coursePrice: Number(loaded.coursePrice) || 0,
      discount: Number(loaded.discount) || 0,
      courseSubtitle: asText(loaded.courseSubtitle),
      category: asText(loaded.category) || "General",
      level: loaded.level || "beginner",
      language: asText(loaded.language) || "English",
      objectives: joinListItems(loaded.objectives),
      requirements: joinListItems(loaded.requirements),
      tags: joinListItems(loaded.tags),
      previewVideoUrl: asText(loaded.previewVideoUrl),
      status: loaded.status || (loaded.isPublished ? "published" : "draft"),
      visibility: loaded.visibility || "public",
      isFree:
        typeof loaded.isFree === "boolean"
          ? loaded.isFree
          : Number(loaded.coursePrice) === 0,
      quizSettings: normalizeQuizSettingsForInput(loaded.quizSettings),
    });
  };

  useEffect(() => {
    if (!isEducator) return;
    loadCourse().catch((error) => setError(error.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isEducator, backendUrl]);

  useEffect(() => {
    if (!course || !editorRef.current || quillRef.current) return;
    quillRef.current = new Quill(editorRef.current, { theme: "snow" });
  }, [course]);

  useEffect(() => {
    if (!course || !quillRef.current) return;
    quillRef.current.root.innerHTML = course.courseDescription || "";
  }, [course]);

  // Backend responses mix top-level `success` with a nested `data` object.
  // Flatten them so every editor action can read `{ course, message }` uniformly.
  const request = async (path, options = {}) => {
    const response = await fetch(`${backendUrl}${path}`, {
      ...options,
      headers: { ...(await authHeaders()), ...(options.headers || {}) },
    });
    const payload = await response.json().catch(() => ({}));
    const nested =
      payload?.data && typeof payload.data === "object" ? payload.data : {};
    const message = payload?.message || nested?.message;
    const success = payload?.success ?? nested?.success ?? payload?.status === "success";

    if (!response.ok || success === false) {
      throw new Error(message || `Request failed (${response.status})`);
    }

    return { ...nested, message, success };
  };

  const runAction = async (key, action, successMessage) => {
    setBusyAction(key);
    try {
      const data = await action();
      if (data?.course) setCourse(data.course);
      if (successMessage) toast.success(data?.message || successMessage);
      return data;
    } catch (error) {
      toast.error(error.message);
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const buildCourseData = (overrides = {}) => ({
    courseTitle: details.courseTitle.trim(),
    courseDescription: quillRef.current?.root.innerHTML || details.courseDescription,
    coursePrice: Number(details.coursePrice) || 0,
    discount: Number(details.discount) || 0,
    isPublished: details.isPublished,
    courseMode: courseModeForCategory(details.classMode),
    venue: details.classMode === "offline" ? String(details.venue).trim() : "",
    classMode: details.classMode,
    courseSubtitle: details.courseSubtitle.trim(),
    category: details.category.trim() || "General",
    level: details.level,
    language: details.language.trim() || "English",
    objectives: getListItems(details.objectives),
    requirements: getListItems(details.requirements),
    tags: getListItems(details.tags),
    previewVideoUrl: details.previewVideoUrl.trim(),
    status: details.status,
    visibility: details.visibility,
    isFree: details.isFree,
    // Legacy course-level quiz is unused; quizzes belong to each lesson.
    quiz: [],
    quizSettings: serializeQuizSettings(details.quizSettings),
    ...overrides,
  });

  const buildFormData = (overrides = {}) => {
    const formData = new FormData();
    formData.append("courseData", JSON.stringify(buildCourseData(overrides)));
    if (thumbnail) formData.append("image", thumbnail);
    return formData;
  };

  const handleSaveDetails = async (event) => {
    event.preventDefault();
    const descriptionHtml = quillRef.current?.root.innerHTML || "";
    const descriptionText = new DOMParser()
      .parseFromString(descriptionHtml, "text/html")
      .body.textContent.trim();

    if (!details.courseTitle.trim() || !descriptionText) {
      toast.error("Title and description are required");
      return;
    }
    if (thumbnail && thumbnail.size > 4 * 1024 * 1024) {
      toast.error("Thumbnail must be smaller than 4 MB");
      return;
    }
    const price = Number(details.coursePrice);
    const discount = Number(details.discount);
    if (!Number.isFinite(price) || price < 0) {
      toast.error("Enter a valid course price");
      return;
    }
    if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
      toast.error("Discount must be between 0 and 100 percent");
      return;
    }
    const passScore = Number(details.quizSettings.passScore);
    if (
      !Number.isInteger(passScore) ||
      passScore < 1 ||
      passScore > 100
    ) {
      toast.error("Passing score must be between 1 and 100 percent");
      return;
    }
    const settings = serializeQuizSettings(details.quizSettings);
    if (
      settings.availableFrom &&
      settings.availableUntil &&
      new Date(settings.availableFrom) > new Date(settings.availableUntil)
    ) {
      toast.error("Quiz availability end must be after the start");
      return;
    }
    if (details.classMode === "offline" && !String(details.venue).trim()) {
      toast.error("Add a venue for this offline course");
      return;
    }
    if (details.previewVideoUrl.trim() && !getPreviewVideo(details.previewVideoUrl)) {
      toast.error("Enter a valid preview video URL (YouTube or a direct video link)");
      return;
    }

    const formData = buildFormData();

    setSaving(true);
    try {
      const data = await request(`/api/educator/courses/${id}`, {
        method: "PUT",
        body: formData,
      });
      setCourse(data.course);
      setDetails((previous) => ({
        ...previous,
        isPublished: data.course?.isPublished ?? previous.isPublished,
        status: data.course?.status ?? previous.status,
        isFree: data.course?.isFree ?? previous.isFree,
      }));
      setThumbnail(null);
      refetchCourses?.();
      toast.success(data.message || "Course details saved");
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const createZoomMeeting = async (payload) => {
    setZoomCreating(true);
    try {
      const data = await request(`/api/educator/zoom/meetings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      return data.meeting;
    } finally {
      setZoomCreating(false);
    }
  };

  const createGoogleMeetMeeting = async (payload) => {
    setMeetCreating(true);
    try {
      const data = await request(`/api/educator/google-meet/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      return data.meeting;
    } finally {
      setMeetCreating(false);
    }
  };

  const saveLiveSession = async (session) => {
    const isEdit = Boolean(session.sessionId);
    const path = isEdit
      ? `/api/educator/courses/${id}/sessions/${session.sessionId}`
      : `/api/educator/courses/${id}/sessions`;
    const result = await runAction(
      "session",
      () =>
        request(path, {
          method: isEdit ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(session),
        }),
      isEdit ? "Live session updated" : "Live session added"
    );
    if (!result) throw new Error("Could not save the live session");
    return result;
  };

  const startLiveSession = (session) =>
    runAction(
      `start-session-${session.sessionId}`,
      () =>
        request(
          `/api/educator/courses/${id}/sessions/${session.sessionId}/start`,
          { method: "POST" }
        ),
      "Session started"
    );

  const deleteLiveSession = (session) =>
    runAction(
      `delete-session-${session.sessionId}`,
      () =>
        request(`/api/educator/courses/${id}/sessions/${session.sessionId}`, {
          method: "DELETE",
        }),
      "Live session removed"
    );

  const handlePublish = async (isPublished, nextStatus) => {
    const status = nextStatus || (isPublished ? "published" : "draft");
    if (isPublished) {
      const allLessonsHaveQuiz = (course?.courseContent || []).every((chapter) =>
        (chapter.chapterContent || []).every(
          (lecture) => Array.isArray(lecture.quiz) && lecture.quiz.length > 0
        )
      );
      if (!allLessonsHaveQuiz) {
        toast.error("Every lesson needs at least one quiz question before publishing.");
        return;
      }
    }

    const result = await runAction(
      "publish",
      () =>
        request(`/api/educator/courses/${id}/publish`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isPublished }),
        }),
      "Publish state updated"
    );
    if (result) {
      setDetails((previous) => ({ ...previous, isPublished, status }));
      refetchCourses?.();
      // The quick publish endpoint only toggles isPublished, so keep the
      // editor-facing status in sync with a normal details save.
      try {
        const synced = await request(`/api/educator/courses/${id}`, {
          method: "PUT",
          body: buildFormData({ isPublished, status }),
        });
        if (synced.course) {
          setCourse(synced.course);
          setDetails((previous) => ({
            ...previous,
            isPublished: synced.course.isPublished ?? isPublished,
            status: synced.course.status ?? status,
          }));
        }
        setThumbnail(null);
      } catch (error) {
        toast.error(error.message);
      }
    }
  };

  const handleStatusChange = (status) => {
    setDetails((previous) => ({ ...previous, status }));
    if (status === "published" && !details.isPublished) handlePublish(true, status);
    if (status !== "published" && details.isPublished) handlePublish(false, status);
  };

  const updatePrice = (value) =>
    setDetails((previous) => ({
      ...previous,
      coursePrice: value,
      isFree: Number(value) === 0,
    }));

  const updateIsFree = (checked) =>
    setDetails((previous) => ({
      ...previous,
      isFree: checked,
      coursePrice: checked && Number(previous.coursePrice) !== 0 ? 0 : previous.coursePrice,
    }));

  const handleAddChapter = async (event) => {
    event.preventDefault();
    if (!newChapterTitle.trim()) return;
    const data = await runAction(
      "add-chapter",
      () =>
        request(`/api/educator/courses/${id}/chapters`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chapterTitle: newChapterTitle.trim() }),
        }),
      "Chapter added"
    );
    if (data) setNewChapterTitle("");
  };

  const handleSaveChapter = async (chapterId) =>
    runAction(
      `chapter-${chapterId}`,
      () =>
        request(`/api/educator/courses/${id}/chapters/${chapterId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chapterTitle: editingChapter?.title }),
        }),
      "Chapter renamed"
    ).then((data) => {
      if (data) setEditingChapter(null);
    });

  const handleMoveChapter = (chapterId, direction) =>
    runAction(
      "move-chapter",
      () =>
        request(`/api/educator/courses/${id}/chapters/${chapterId}/move`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ direction }),
        })
    );

  const handleMoveLecture = (chapterId, lectureId, direction) =>
    runAction(
      "move-lecture",
      () =>
        request(
          `/api/educator/courses/${id}/chapters/${chapterId}/lectures/${lectureId}/move`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ direction }),
          }
        )
    );

  const handleSaveLecture = async (lecture) => {
    const isEdit = Boolean(lecture.lectureId);
    const { lectureId, ...payload } = lecture;
    const data = await runAction(
      "save-lecture",
      () =>
        request(
          `/api/educator/courses/${id}/chapters/${lectureModal.chapterId}/lectures${
            isEdit ? `/${lectureId}` : ""
          }`,
          {
            method: isEdit ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        ),
      isEdit ? "Lesson updated" : "Lesson added"
    );
    if (data) setLectureModal({ open: false, chapterId: null, lecture: null });
  };

  const handleSaveLessonQuiz = async (quiz, settings) => {
    if (!quizLecture) return;
    const { lectureId, ...lecturePayload } = quizLecture;
    // The course owns the pass mark; do not store a lesson-level override.
    const lessonSettings = serializeQuizSettings(settings);
    delete lessonSettings.passScore;
    const data = await runAction(
      "save-lesson-quiz",
      () =>
        request(
          `/api/educator/courses/${id}/chapters/${quizModal.chapterId}/lectures/${lectureId}`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...lecturePayload,
              quiz,
              quizSettings: lessonSettings,
            }),
          }
        ),
      "Lesson quiz saved"
    );
    if (data) setQuizModal({ open: false, chapterId: null, lectureId: null });
  };

  const updateQuizSetting = (field, value) =>
    setDetails((previous) => ({
      ...previous,
      quizSettings: { ...previous.quizSettings, [field]: value },
    }));

  const handleResourcesUpdated = (lectureId, resources) =>
    setCourse((previous) => ({
      ...previous,
      courseContent: (previous.courseContent || []).map((chapter) => ({
        ...chapter,
        chapterContent: (chapter.chapterContent || []).map((lecture) =>
          lecture.lectureId === lectureId ? { ...lecture, resources } : lecture
        ),
      })),
    }));

  const askConfirm = (title, message, action) => setConfirm({ title, message, action });

  const handleConfirm = async () => {
    const action = confirm?.action;
    setConfirm(null);
    if (!action) return;
    await action();
  };

  if (authLoading) return <Loading label="Checking your account..." />;

  if (!isEducator) {
    return (
      <div className="ui-page">
        <ErrorState
          title="Educator access required"
          message="Only course creators can edit courses."
          backTo="/"
          backLabel="Go home"
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="ui-page">
        <ErrorState
          title="Could not open this course"
          message={error}
          onRetry={loadCourse}
          backTo="/educator/my-courses"
          backLabel="My courses"
        />
      </div>
    );
  }

  if (!course) return <Loading label="Opening course editor..." />;

  const totalLectures = course.courseContent.reduce(
    (total, chapter) => total + (chapter.chapterContent?.length || 0),
    0
  );
  const lessonsWithQuiz = course.courseContent.reduce(
    (total, chapter) =>
      total +
      (chapter.chapterContent || []).filter((lecture) => lecture.quiz?.length)
        .length,
    0
  );
  const quizLecture = quizModal.lectureId
    ? course.courseContent
        .flatMap((chapter) => chapter.chapterContent || [])
        .find((lecture) => lecture.lectureId === quizModal.lectureId)
    : null;
  const isBusy = Boolean(busyAction);

  return (
    <div className="ui-page">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-ink/20 pb-6">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="eyebrow">Studio / Edit</p>
            <span
              className={`ui-badge ${
                course.isPublished
                  ? "border-ink bg-lime text-ink"
                  : "border-ink/25 bg-canvas text-slate-600"
              }`}
            >
              {course.isPublished ? "Published" : "Draft"}
            </span>
          </div>
          <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
            Edit course
          </h1>
          <p className="mt-3 text-sm text-slate-600">
            Update details, lesson quizzes, chapters and lessons. Changes save immediately.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to={`/educator/courses/${id}/quiz-performance`}
            className="ui-btn ui-btn-soft"
          >
            Quiz performance
          </Link>
          <Link to="/educator/my-courses" className="ui-btn ui-btn-ghost">
            Back to my courses
          </Link>
          <button
            type="button"
            onClick={() =>
              askConfirm(
                "Delete this course?",
                `“${course.courseTitle}” and all of its enrollments, progress and certificates will be removed permanently.`,
                async () => {
                  const result = await runAction(
                    "delete-course",
                    () =>
                      request(`/api/educator/courses/${id}`, {
                        method: "DELETE",
                      }),
                    "Course deleted"
                  );
                  if (result) {
                    refetchCourses?.();
                    navigate("/educator/my-courses");
                  }
                }
              )
            }
            className="ui-btn ui-btn-danger"
          >
            Delete course
          </button>
        </div>
      </header>

      <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className="space-y-5">
          <form onSubmit={handleSaveDetails} className="ui-card space-y-4">
            <div>
              <h2 className="ui-section-title">Course details</h2>
              <p className="ui-subtitle">What learners see on the course page.</p>
            </div>

            <div>
              <label htmlFor="course-title" className="ui-label">
                Course title *
              </label>
              <input
                id="course-title"
                value={details.courseTitle}
                onChange={(event) =>
                  setDetails({ ...details, courseTitle: event.target.value })
                }
                className="ui-input"
              />
            </div>

            <div>
              <label className="ui-label">Course description *</label>
              <div ref={editorRef} />
            </div>

            <div>
              <label htmlFor="edit-course-subtitle" className="ui-label">
                Course subtitle
              </label>
              <input
                id="edit-course-subtitle"
                value={details.courseSubtitle}
                onChange={(event) =>
                  setDetails((previous) => ({
                    ...previous,
                    courseSubtitle: event.target.value,
                  }))
                }
                placeholder="A one-line promise for learners"
                className="ui-input"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="edit-course-category" className="ui-label">
                  Category
                </label>
                <input
                  id="edit-course-category"
                  value={details.category}
                  onChange={(event) =>
                    setDetails((previous) => ({
                      ...previous,
                      category: event.target.value,
                    }))
                  }
                  className="ui-input"
                />
              </div>
              <div>
                <label htmlFor="edit-course-level" className="ui-label">
                  Level
                </label>
                <select
                  id="edit-course-level"
                  value={details.level}
                  onChange={(event) =>
                    setDetails((previous) => ({
                      ...previous,
                      level: event.target.value,
                    }))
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
                <label htmlFor="edit-course-language" className="ui-label">
                  Language
                </label>
                <input
                  id="edit-course-language"
                  value={details.language}
                  onChange={(event) =>
                    setDetails((previous) => ({
                      ...previous,
                      language: event.target.value,
                    }))
                  }
                  className="ui-input"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-course-objectives" className="ui-label">
                  Learning objectives
                </label>
                <textarea
                  id="edit-course-objectives"
                  rows={5}
                  value={details.objectives}
                  onChange={(event) =>
                    setDetails((previous) => ({
                      ...previous,
                      objectives: event.target.value,
                    }))
                  }
                  className="ui-input min-h-[110px] resize-y"
                />
                <p className="mt-1 text-xs text-slate-500">One item per line.</p>
              </div>
              <div>
                <label htmlFor="edit-course-requirements" className="ui-label">
                  Requirements
                </label>
                <textarea
                  id="edit-course-requirements"
                  rows={5}
                  value={details.requirements}
                  onChange={(event) =>
                    setDetails((previous) => ({
                      ...previous,
                      requirements: event.target.value,
                    }))
                  }
                  className="ui-input min-h-[110px] resize-y"
                />
                <p className="mt-1 text-xs text-slate-500">One item per line.</p>
              </div>
            </div>

            <div>
              <label htmlFor="edit-course-tags" className="ui-label">
                Tags
              </label>
              <textarea
                id="edit-course-tags"
                rows={2}
                value={details.tags}
                onChange={(event) =>
                  setDetails((previous) => ({
                    ...previous,
                    tags: event.target.value,
                  }))
                }
                className="ui-input min-h-[70px] resize-y"
              />
              <p className="mt-1 text-xs text-slate-500">One tag per line.</p>
            </div>

            <div>
              <label htmlFor="edit-course-preview" className="ui-label">
                Preview video URL
              </label>
              <input
                id="edit-course-preview"
                type="url"
                value={details.previewVideoUrl}
                onChange={(event) =>
                  setDetails((previous) => ({
                    ...previous,
                    previewVideoUrl: event.target.value,
                  }))
                }
                placeholder="https://www.youtube.com/watch?v=..."
                className="ui-input"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="course-price" className="ui-label">
                  Price ({currency})
                </label>
                <input
                  id="course-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={details.coursePrice}
                  onChange={(event) => updatePrice(event.target.value)}
                  className="ui-input"
                />
              </div>
              <div>
                <label htmlFor="course-discount" className="ui-label">
                  Discount (%)
                </label>
                <input
                  id="course-discount"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={details.discount}
                  onChange={(event) =>
                    setDetails((previous) => ({
                      ...previous,
                      discount: event.target.value,
                    }))
                  }
                  className="ui-input"
                />
              </div>
              <p className="col-span-2 text-xs text-slate-500">
                Set the price to 0 to keep this course free.
              </p>
            </div>

            <label className="flex cursor-pointer items-center justify-between border border-ink/20 px-4 py-3">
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
                checked={details.isFree}
                onChange={(event) => updateIsFree(event.target.checked)}
                className="h-4 w-4 accent-accent"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="edit-course-status" className="ui-label">
                  Status
                </label>
                <select
                  id="edit-course-status"
                  value={details.status}
                  onChange={(event) => handleStatusChange(event.target.value)}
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
                <label htmlFor="edit-course-visibility" className="ui-label">
                  Visibility
                </label>
                <select
                  id="edit-course-visibility"
                  value={details.visibility}
                  onChange={(event) =>
                    setDetails((previous) => ({
                      ...previous,
                      visibility: event.target.value,
                    }))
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

            <div>
              <span className="ui-label">Course category</span>
              <p className="ui-subtitle mb-2">
                One category per course: online live classes, recorded lessons,
                or in-person sessions.
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {CLASS_MODES.filter((mode) => mode.id !== "all").map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      setDetails((previous) => ({
                        ...previous,
                        classMode: mode.id,
                        courseMode: courseModeForCategory(mode.id),
                        venue: mode.id === "offline" ? previous.venue : "",
                      }))
                    }
                    aria-pressed={details.classMode === mode.id}
                    className={`border px-3 py-3 text-left transition-colors ${
                      details.classMode === mode.id
                        ? "border-ink bg-ink text-paper"
                        : "border-ink/20 bg-canvas text-slate-700 hover:border-ink"
                    }`}
                  >
                    <span className="block text-sm font-semibold">{mode.label}</span>
                    <span className="mt-0.5 block text-xs opacity-75">{mode.hint}</span>
                  </button>
                ))}
              </div>
              {details.classMode === "offline" && (
                <div className="mt-4">
                  <label htmlFor="edit-course-venue" className="ui-label">
                    Main venue / address *
                  </label>
                  <input
                    id="edit-course-venue"
                    value={details.venue}
                    onChange={(event) =>
                      setDetails((previous) => ({
                        ...previous,
                        venue: event.target.value,
                      }))
                    }
                    placeholder="Studio 4, 12 Market Street"
                    className="ui-input"
                  />
                </div>
              )}
              <p className="mt-2 text-xs text-slate-500">
                Save details to apply the category.
              </p>
            </div>

            <label className="flex cursor-pointer items-center justify-between border border-ink/20 px-4 py-3">
              <span>
                <span className="block text-sm font-medium text-slate-800">
                  Published
                </span>
                <span className="text-xs text-slate-500">
                  Visible to students in the course catalog
                </span>
              </span>
              <input
                type="checkbox"
                checked={details.isPublished}
                onChange={(event) => handlePublish(event.target.checked)}
                disabled={busyAction === "publish"}
                className="h-4 w-4 accent-accent"
              />
            </label>

            <section className="border-t border-ink/20 pt-5" aria-labelledby="course-quiz-settings-title">
              <div>
                <p className="eyebrow">Assessment defaults</p>
                <h3 id="course-quiz-settings-title" className="ui-section-title mt-1">
                  Quiz settings
                </h3>
                <p className="ui-subtitle">
                  The pass mark applies to every lesson quiz. Other rules are
                  defaults that a lesson may override.
                </p>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="course-pass-score" className="ui-label">
                    Passing score (%)
                  </label>
                  <input
                    id="course-pass-score"
                    type="number"
                    min="1"
                    max="100"
                    step="1"
                    value={details.quizSettings.passScore}
                    onChange={(event) => updateQuizSetting("passScore", event.target.value)}
                    className="ui-input"
                  />
                </div>
                <div>
                  <label htmlFor="course-time-limit" className="ui-label">
                    Time limit (minutes)
                  </label>
                  <input
                    id="course-time-limit"
                    type="number"
                    min="0"
                    value={details.quizSettings.timeLimitMinutes}
                    onChange={(event) =>
                      updateQuizSetting("timeLimitMinutes", event.target.value)
                    }
                    className="ui-input"
                  />
                </div>
                <div>
                  <label htmlFor="course-max-attempts" className="ui-label">
                    Max attempts
                  </label>
                  <input
                    id="course-max-attempts"
                    type="number"
                    min="0"
                    value={details.quizSettings.maxAttempts}
                    onChange={(event) => updateQuizSetting("maxAttempts", event.target.value)}
                    className="ui-input"
                  />
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="course-quiz-from" className="ui-label">
                    Available from
                  </label>
                  <input
                    id="course-quiz-from"
                    type="datetime-local"
                    value={quizDateInputValue(details.quizSettings.availableFrom)}
                    onChange={(event) =>
                      updateQuizSetting("availableFrom", event.target.value)
                    }
                    className="ui-input"
                  />
                </div>
                <div>
                  <label htmlFor="course-quiz-until" className="ui-label">
                    Available until
                  </label>
                  <input
                    id="course-quiz-until"
                    type="datetime-local"
                    value={quizDateInputValue(details.quizSettings.availableUntil)}
                    onChange={(event) =>
                      updateQuizSetting("availableUntil", event.target.value)
                    }
                    className="ui-input"
                  />
                </div>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {[
                  ["showFeedback", "Show feedback", "Explanations after submission"],
                  ["showCorrectAnswers", "Show answers", "Reveal keys after submission"],
                  ["shuffleQuestions", "Shuffle", "Randomise question order"],
                ].map(([field, label, hint]) => (
                  <label
                    key={field}
                    className="flex items-start justify-between gap-3 border border-ink/20 bg-canvas px-3 py-3"
                  >
                    <span>
                      <span className="block text-sm font-medium text-slate-800">{label}</span>
                      <span className="text-xs text-slate-500">{hint}</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(details.quizSettings[field])}
                      onChange={(event) => updateQuizSetting(field, event.target.checked)}
                      aria-label={label}
                      className="mt-1 h-4 w-4 shrink-0 accent-accent"
                    />
                  </label>
                ))}
              </div>
              <p className="mono mt-2 text-xs uppercase tracking-[0.08em] text-slate-500">
                0 means no limit
              </p>
            </section>

            <button type="submit" disabled={saving} className="ui-btn ui-btn-primary">
              {saving ? "Saving..." : "Save details"}
            </button>
          </form>

          <section className="ui-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="ui-section-title">Lesson quizzes</h2>
                <p className="ui-subtitle">
                  Each lesson unlocks the next one when its quiz is passed at{" "}
                  {details.quizSettings.passScore}%. The certificate opens after
                  the final lesson.
                </p>
              </div>
              <span className="ui-badge bg-lime text-ink">
                {lessonsWithQuiz} / {totalLectures} ready
              </span>
            </div>
            <p className="mt-4 border border-ink/20 bg-canvas p-4 text-sm leading-relaxed text-slate-600">
              Use <strong className="text-ink">Add quiz</strong> beside each
              lesson in the syllabus below. Publishing is blocked until every
              lesson has a quiz.
            </p>
          </section>

          <section className="ui-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="ui-section-title">Chapters & lessons</h2>
                <p className="ui-subtitle">
                  {course.courseContent.length} chapters · {totalLectures} lessons
                </p>
              </div>
            </div>

            <form onSubmit={handleAddChapter} className="mt-4 flex gap-3">
              <input
                value={newChapterTitle}
                onChange={(event) => setNewChapterTitle(event.target.value)}
                placeholder="New chapter title"
                aria-label="New chapter title"
                className="ui-input"
              />
              <button
                type="submit"
                disabled={busyAction === "add-chapter"}
                className="ui-btn ui-btn-primary shrink-0"
              >
                Add chapter
              </button>
            </form>

            <div className="mt-5 space-y-4">
              {course.courseContent.map((chapter, chapterIndex) => (
                <div
                  key={chapter.chapterId}
                  className="overflow-hidden border border-ink/20"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
                    {editingChapter?.chapterId === chapter.chapterId ? (
                      <div className="flex flex-1 gap-2">
                        <input
                          value={editingChapter.title}
                          onChange={(event) =>
                            setEditingChapter({
                              ...editingChapter,
                              title: event.target.value,
                            })
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              handleSaveChapter(chapter.chapterId);
                            }
                          }}
                          aria-label="Chapter title"
                          className="ui-input"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveChapter(chapter.chapterId)}
                          disabled={isBusy}
                          className="ui-btn ui-btn-primary shrink-0"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingChapter(null)}
                          className="ui-btn ui-btn-ghost shrink-0"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <p className="text-sm font-semibold text-slate-800">
                        {chapterIndex + 1}. {chapter.chapterTitle}
                        <span className="ml-2 text-xs font-normal text-slate-500">
                          ({chapter.chapterContent?.length || 0} lessons)
                        </span>
                      </p>
                    )}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          handleMoveChapter(chapter.chapterId, "up")
                        }
                        disabled={chapterIndex === 0 || isBusy}
                        aria-label={`Move chapter ${chapter.chapterTitle} up`}
                        className="ui-btn ui-btn-ghost px-2 py-1.5 text-xs disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleMoveChapter(chapter.chapterId, "down")
                        }
                        disabled={
                          chapterIndex === course.courseContent.length - 1 || isBusy
                        }
                        aria-label={`Move chapter ${chapter.chapterTitle} down`}
                        className="ui-btn ui-btn-ghost px-2 py-1.5 text-xs disabled:opacity-30"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingChapter({
                            chapterId: chapter.chapterId,
                            title: chapter.chapterTitle,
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
                            `This will also remove all ${chapter.chapterContent?.length || 0} lessons in “${chapter.chapterTitle}”.`,
                            () =>
                              runAction(
                                "delete-chapter",
                                () =>
                                  request(
                                    `/api/educator/courses/${id}/chapters/${chapter.chapterId}`,
                                    { method: "DELETE" }
                                  ),
                                "Chapter deleted"
                              )
                          )
                        }
                        className="ui-btn ui-btn-danger px-3 py-1.5 text-xs"
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2 p-4">
                    {(chapter.chapterContent || []).map((lecture, lectureIndex) => (
                      <div key={lecture.lectureId}>
                      <div
                        className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 hover:bg-slate-50"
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
                          <button
                            type="button"
                            onClick={() =>
                              handleMoveLecture(
                                chapter.chapterId,
                                lecture.lectureId,
                                "up"
                              )
                            }
                            disabled={lectureIndex === 0 || isBusy}
                            aria-label={`Move lesson ${lecture.lectureTitle} up`}
                            className="ui-btn ui-btn-ghost px-2 py-1.5 text-xs disabled:opacity-30"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleMoveLecture(
                                chapter.chapterId,
                                lecture.lectureId,
                                "down"
                              )
                            }
                            disabled={
                              lectureIndex === chapter.chapterContent.length - 1 ||
                              isBusy
                            }
                            aria-label={`Move lesson ${lecture.lectureTitle} down`}
                            className="ui-btn ui-btn-ghost px-2 py-1.5 text-xs disabled:opacity-30"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setResourceLectureId(
                                resourceLectureId === lecture.lectureId
                                  ? null
                                  : lecture.lectureId
                              )
                            }
                            className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
                            aria-expanded={resourceLectureId === lecture.lectureId}
                          >
                            Resources ({lecture.resources?.length || 0})
                          </button>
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
                                `“${lecture.lectureTitle}” will be removed from this course.`,
                                () =>
                                  runAction(
                                    "delete-lecture",
                                    () =>
                                      request(
                                        `/api/educator/courses/${id}/chapters/${chapter.chapterId}/lectures/${lecture.lectureId}`,
                                        { method: "DELETE" }
                                      ),
                                    "Lesson deleted"
                                  )
                              )
                            }
                            className="ui-btn ui-btn-danger px-3 py-1.5 text-xs"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                      {resourceLectureId === lecture.lectureId && (
                        <ResourceManager
                          courseId={id}
                          chapterId={chapter.chapterId}
                          lecture={lecture}
                          onUpdated={(resources) =>
                            handleResourcesUpdated(lecture.lectureId, resources)
                          }
                        />
                      )}
                      </div>
                    ))}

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
                </div>
              ))}

              {course.courseContent.length === 0 && (
                <p className="border border-dashed border-ink/30 bg-canvas p-6 text-center text-sm text-slate-600">
                  Add your first chapter above to start building the course.
                </p>
              )}
            </div>
          </section>

          <section className="ui-card">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="ui-section-title">
                  {courseCategory(course) === "offline"
                    ? "In-person sessions"
                    : "Live sessions"}
                </h2>
                <p className="ui-subtitle">
                  {courseCategory(course) === "recorded"
                    ? "Recorded courses are self-paced and need no scheduled sessions."
                    : courseCategory(course) === "offline"
                      ? `${course.liveSessions?.length || 0} in-person session${course.liveSessions?.length === 1 ? "" : "s"}. Venues are shown to enrolled learners.`
                      : `${course.liveSessions?.length || 0} scheduled session${course.liveSessions?.length === 1 ? "" : "s"}. Join links stay private to enrolled learners.`}
                </p>
              </div>
              {course.classMode !== "recorded" && (
                <button
                  type="button"
                  onClick={() => setSessionModal({ open: true, session: null })}
                  className="ui-btn ui-btn-soft"
                >
                  + Schedule session
                </button>
              )}
            </div>

            {course.classMode !== "recorded" && (
              <div className="mt-4 space-y-2">
                {(course.liveSessions || []).map((session, index) => (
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
                      {session.provider === "google_meet" && session.joinUrl && (
                        <button
                          type="button"
                          disabled={Boolean(busyAction) || Boolean(session.startedAt)}
                          onClick={() => startLiveSession(session)}
                          className="ui-btn ui-btn-soft px-3 py-1.5 text-xs disabled:opacity-50"
                        >
                          {session.startedAt ? "Started" : "Start & notify"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSessionModal({ open: true, session })}
                        className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() =>
                          deleteLiveSession(session)
                        }
                        className="ui-btn ui-btn-danger px-3 py-1.5 text-xs"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
                {(course.liveSessions || []).length === 0 && (
                  <p className="border border-dashed border-ink/25 bg-canvas p-5 text-center text-sm text-slate-500">
                    No sessions yet. Schedule one here.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-5">
          <section className="ui-card">
            <h2 className="ui-section-title">Thumbnail</h2>
            {thumbnailUrl && (
              <img
                src={thumbnailUrl}
                alt="Course thumbnail"
                className="mt-3 aspect-video w-full object-cover"
              />
            )}
            <label className="ui-btn ui-btn-ghost mt-4 w-full cursor-pointer">
              Replace image
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => setThumbnail(event.target.files?.[0] || null)}
              />
            </label>
            <p className="mt-2 text-xs text-slate-500">
              Max 4 MB. Saved with the course details.
            </p>
          </section>

          <section className="ui-card">
            <h2 className="ui-section-title">At a glance</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Chapters</dt>
                <dd className="font-semibold text-slate-800">
                  {course.courseContent.length}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Lessons</dt>
                <dd className="font-semibold text-slate-800">{totalLectures}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Lesson quizzes</dt>
                <dd className="font-semibold text-slate-800">
                  {lessonsWithQuiz} / {totalLectures}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Students</dt>
                <dd className="font-semibold text-slate-800">
                  {course.enrolledStudents?.length || 0}
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>

      <AddLectureModal
        isOpen={lectureModal.open}
        onClose={() =>
          setLectureModal({ open: false, chapterId: null, lecture: null })
        }
        onAddLecture={handleSaveLecture}
        initialLecture={lectureModal.lecture}
      />

      <LessonQuizModal
        isOpen={quizModal.open}
        lessonId={quizLecture?.lectureId}
        lessonTitle={quizLecture?.lectureTitle}
        questions={quizLecture?.quiz || []}
        quizSettings={quizLecture?.quizSettings || details.quizSettings}
        coursePassScore={details.quizSettings.passScore}
        onClose={() =>
          setQuizModal({ open: false, chapterId: null, lectureId: null })
        }
        onSave={handleSaveLessonQuiz}
        saving={isBusy}
      />

      <LiveSessionModal
        isOpen={sessionModal.open}
        onClose={() => setSessionModal({ open: false, session: null })}
        onSave={saveLiveSession}
        initialSession={sessionModal.session}
        onZoomCreate={createZoomMeeting}
        zoomCreating={zoomCreating}
        onMeetCreate={createGoogleMeetMeeting}
        meetCreating={meetCreating}
        courseMode={courseModeForCategory(courseCategory(course))}
      />

      <ConfirmDialog
        isOpen={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        busy={Boolean(busyAction)}
        onConfirm={handleConfirm}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}

export default EditCourse;
