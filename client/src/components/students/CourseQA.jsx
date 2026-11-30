import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import ConfirmDialog from "../common/ConfirmDialog";
import Loading from "./Loading";

const formatTimestamp = (value) =>
  value
    ? new Date(value).toLocaleString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

const emptyForm = { title: "", body: "", lessonId: "" };

const validateQuestion = ({ title, body }) => {
  const cleanTitle = String(title || "").trim();
  const cleanBody = String(body || "").trim();
  if (cleanTitle.length < 5) return "Use at least 5 characters for the title.";
  if (cleanBody.length < 10) return "Add at least 10 characters of detail.";
  if (cleanTitle.length > 150 || cleanBody.length > 4000) {
    return "Your question is too long.";
  }
  return "";
};

function CourseQA({ course, isEnrolled = false }) {
  const { user, userData, apiRequest } = useAuth();
  const courseId = course?._id;

  const [questions, setQuestions] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ title: "", body: "" });
  const [loading, setLoading] = useState(Boolean(courseId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [formError, setFormError] = useState("");
  const [questionToDelete, setQuestionToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const currentUserId = String(userData?._id || user?._id || "");
  const lessons = (course?.courseContent || []).flatMap((chapter, chapterIndex) =>
    (chapter.chapterContent || []).map((lecture) => ({
      value: String(lecture.lectureId || ""),
      label: `${String(chapterIndex + 1).padStart(2, "0")} · ${
        chapter.chapterTitle || "Section"
      } / ${lecture.lectureTitle || "Lesson"}`,
    }))
  );

  const load = useCallback(async () => {
    if (!courseId) return;
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest(
        `/api/courses/${encodeURIComponent(courseId)}/questions`
      );
      setQuestions(response?.data?.questions || []);
    } catch (loadError) {
      setError(loadError?.message || "Could not load course questions.");
    } finally {
      setLoading(false);
    }
  }, [apiRequest, courseId]);

  useEffect(() => {
    load();
  }, [load]);

  const isOwnQuestion = (question) =>
    Boolean(currentUserId && String(question.userId) === currentUserId);

  const submitQuestion = async (event) => {
    event.preventDefault();
    const invalid = validateQuestion(form);
    if (invalid) {
      setFormError(invalid);
      return;
    }
    setFormError("");
    setSaving(true);
    try {
      const response = await apiRequest(
        `/api/user/courses/${encodeURIComponent(courseId)}/questions`,
        {
          method: "post",
          data: {
            title: form.title.trim(),
            body: form.body.trim(),
            lessonId: form.lessonId || "",
          },
        }
      );
      toast.success(response?.message || "Question posted");
      setForm(emptyForm);
      await load();
    } catch (saveError) {
      toast.error(saveError?.message || "Could not post your question.");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (question) => {
    setEditingId(question.questionId);
    setEditForm({
      title: question.title || "",
      body: question.body || "",
    });
    setFormError("");
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    const invalid = validateQuestion(editForm);
    if (invalid) {
      setFormError(invalid);
      return;
    }
    setFormError("");
    setSaving(true);
    try {
      const response = await apiRequest(
        `/api/user/questions/${encodeURIComponent(editingId)}`,
        { method: "put", data: editForm }
      );
      toast.success(response?.message || "Question updated");
      setEditingId(null);
      await load();
    } catch (saveError) {
      toast.error(saveError?.message || "Could not update your question.");
    } finally {
      setSaving(false);
    }
  };

  const deleteQuestion = async () => {
    if (!questionToDelete) return;
    setDeleting(true);
    try {
      const response = await apiRequest(
        `/api/user/questions/${encodeURIComponent(questionToDelete.questionId)}`,
        { method: "delete" }
      );
      toast.success(response?.message || "Question deleted");
      setQuestionToDelete(null);
      if (editingId === questionToDelete.questionId) setEditingId(null);
      await load();
    } catch (deleteError) {
      toast.error(deleteError?.message || "Could not delete your question.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="mt-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">05 / Course support</p>
          <h2 className="display mt-2 text-3xl font-semibold text-ink">
            Questions &amp; answers
          </h2>
        </div>
        <span className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
          {questions.length} {questions.length === 1 ? "thread" : "threads"}
        </span>
      </div>

      {user && isEnrolled && editingId === null && (
        <form onSubmit={submitQuestion} className="ui-card mt-6" aria-label="Ask a question">
          <h3 className="font-display text-lg font-semibold text-ink">
            Ask the instructor
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Your instructor&apos;s reply appears here and in your notifications.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="question-title" className="ui-label">
                Question title
              </label>
              <input
                id="question-title"
                value={form.title}
                maxLength={150}
                required
                onChange={(event) =>
                  setForm((current) => ({ ...current, title: event.target.value }))
                }
                placeholder="e.g. How do I reset this exercise?"
                className="ui-input"
              />
            </div>
            <div>
              <label htmlFor="question-lesson" className="ui-label">
                Related lesson <span className="font-normal">(optional)</span>
              </label>
              <select
                id="question-lesson"
                value={form.lessonId}
                onChange={(event) =>
                  setForm((current) => ({ ...current, lessonId: event.target.value }))
                }
                className="ui-input"
              >
                <option value="">General course question</option>
                {lessons.map((lesson) => (
                  <option key={lesson.value} value={lesson.value}>
                    {lesson.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-4">
            <label htmlFor="question-body" className="ui-label">
              Details
            </label>
            <textarea
              id="question-body"
              value={form.body}
              rows={3}
              required
              onChange={(event) =>
                setForm((current) => ({ ...current, body: event.target.value }))
              }
              placeholder="Describe what you tried and what you expected..."
              className="ui-input resize-y"
            />
          </div>
          {formError && (
            <p role="alert" className="mt-3 text-sm text-accent-dark">
              {formError}
            </p>
          )}
          <button type="submit" disabled={saving} className="ui-btn ui-btn-primary mt-4">
            {saving ? "Posting..." : "Post question"}
          </button>
        </form>
      )}

      {!user && (
        <p className="mt-6 border border-ink/20 bg-canvas p-4 text-sm text-slate-600">
          Sign in and enroll to ask the instructor a question.
        </p>
      )}
      {user && !isEnrolled && (
        <p className="mt-6 border border-ink/20 bg-canvas p-4 text-sm text-slate-600">
          Enroll in this course to ask questions. Existing threads are public.
        </p>
      )}

      {loading ? (
        <div className="mt-6">
          <Loading label="Loading questions..." compact />
        </div>
      ) : error ? (
        <div className="mt-6 ui-card" role="alert">
          <p className="text-sm text-slate-700">{error}</p>
          <button type="button" onClick={load} className="ui-btn ui-btn-primary mt-4">
            Try again
          </button>
        </div>
      ) : questions.length === 0 ? (
        <p className="mt-6 border border-dashed border-ink/30 bg-canvas p-6 text-center text-sm text-slate-500">
          No questions yet. Ask one if you get stuck.
        </p>
      ) : (
        <div className="mt-6 space-y-3">
          {questions.map((question) => {
            const own = isOwnQuestion(question);
            const editing = editingId === question.questionId;
            return (
              <article key={question.questionId} className="ui-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">
                        {question.userName || "Student"}
                      </span>
                      {own && (
                        <span className="ui-badge border-ink bg-lime text-ink">You</span>
                      )}
                      {question.resolved && (
                        <span className="ui-badge border-ink bg-lime text-ink">
                          Answered
                        </span>
                      )}
                    </div>
                    <span className="mono mt-1 block text-xs uppercase tracking-[0.08em] text-slate-500">
                      {formatTimestamp(question.createdAt)}
                      {question.updatedAt &&
                      new Date(question.updatedAt).getTime() >
                        new Date(question.createdAt).getTime()
                        ? ` · edited ${formatTimestamp(question.updatedAt)}`
                        : ""}
                    </span>
                  </div>
                  {own && !editing && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(question)}
                        className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-accent underline underline-offset-4"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuestionToDelete(question)}
                        className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-accent-dark underline underline-offset-4"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>

                {editing ? (
                  <form onSubmit={saveEdit} className="mt-4">
                    <label htmlFor={`edit-title-${question.questionId}`} className="ui-label">
                      Title
                    </label>
                    <input
                      id={`edit-title-${question.questionId}`}
                      value={editForm.title}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          title: event.target.value,
                        }))
                      }
                      className="ui-input"
                    />
                    <label htmlFor={`edit-body-${question.questionId}`} className="ui-label mt-3">
                      Details
                    </label>
                    <textarea
                      id={`edit-body-${question.questionId}`}
                      value={editForm.body}
                      rows={3}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          body: event.target.value,
                        }))
                      }
                      className="ui-input resize-y"
                    />
                    {formError && (
                      <p role="alert" className="mt-2 text-sm text-accent-dark">
                        {formError}
                      </p>
                    )}
                    <div className="mt-3 flex gap-2">
                      <button type="submit" disabled={saving} className="ui-btn ui-btn-primary">
                        {saving ? "Saving..." : "Save changes"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setFormError("");
                        }}
                        className="ui-btn ui-btn-ghost"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <h3 className="mt-3 font-display text-lg font-semibold text-ink">
                      {question.title}
                    </h3>
                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                      {question.body}
                    </p>
                  </>
                )}

                {(question.answers || []).length > 0 && (
                  <div className="mt-4 space-y-3 border-t border-line pt-4">
                    {question.answers.map((answer) => (
                      <div
                        key={answer.answerId}
                        className="border-l-2 border-accent bg-canvas p-4"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-ink">
                            {answer.userName || "Instructor"}
                          </span>
                          {answer.isInstructor && (
                            <span className="ui-badge border-ink bg-lime text-ink">
                              Instructor
                            </span>
                          )}
                          <span className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
                            {formatTimestamp(answer.createdAt)}
                          </span>
                        </div>
                        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                          {answer.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(questionToDelete)}
        title="Delete this question?"
        message="Your question and its answers will be removed from this course."
        busy={deleting}
        onConfirm={deleteQuestion}
        onClose={() => setQuestionToDelete(null)}
      />
    </section>
  );
}

export default CourseQA;
