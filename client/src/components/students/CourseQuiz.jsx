import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";

import { ArrowRight, Check } from "../common/Icons";
import { useAuth } from "../../context/AuthContext";

const questionType = (value) => {
  const type = String(value || "single").toLowerCase();
  if (["multiple", "multi", "multi-select"].includes(type)) return "multiple";
  if (["boolean", "truefalse", "true-false", "true_false"].includes(type)) {
    return "boolean";
  }
  return "single";
};

const normalizeQuestions = (quiz) =>
  (Array.isArray(quiz) ? quiz : [])
    .map((question, index) => {
      const type = questionType(question?.type);
      const options = (Array.isArray(question?.options) ? question.options : [])
        .map((option) => String(option ?? "").trim())
        .filter(Boolean);
      const safeOptions =
        type === "boolean" && options.length === 0 ? ["True", "False"] : options;
      return {
        questionId: String(question?.questionId || `q_${index + 1}`),
        question: String(question?.question || "").trim(),
        type,
        options: safeOptions,
      };
    })
    .filter((question) => question.question && question.options.length > 0);

const numberOr = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

function CourseQuiz({
  courseId,
  lesson,
  progress,
  onSubmit,
  onNext,
  hasNext = true,
  nextUnlocked = true,
  quizSettings,
  onFetchHistory,
}) {
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [attempts, setAttempts] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const { apiRequest } = useAuth();

  const lectureId = lesson?.lectureId;
  const questions = useMemo(() => normalizeQuestions(lesson?.quiz), [lesson?.quiz]);

  const settings = useMemo(() => {
    const source = quizSettings || lesson?.quizSettings || {};
    return {
      passScore: Math.min(100, Math.max(0, numberOr(source.passScore, 70))),
      maxAttempts: Math.max(0, numberOr(source.maxAttempts, 0)),
      showFeedback: source.showFeedback !== false,
      timeLimitMinutes: Math.max(0, numberOr(source.timeLimitMinutes, 0)),
    };
  }, [lesson?.quizSettings, quizSettings]);

  useEffect(() => {
    setAnswers({});
    setResult(null);
    setSubmitting(false);
    setStartedAt(Date.now());
    if (courseId && lectureId && settings.timeLimitMinutes > 0) {
      apiRequest("/api/user/start-lesson-quiz", {
        method: "post",
        data: { courseId, lectureId },
      }).catch(() => {});
    }
  }, [apiRequest, courseId, lectureId, settings.timeLimitMinutes]);

  const loadHistory = useCallback(async () => {
    if (!lectureId || !onFetchHistory) return;
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const items = await onFetchHistory();
      setAttempts(Array.isArray(items) ? items : []);
    } catch {
      setHistoryError("Attempt history could not be loaded.");
    } finally {
      setHistoryLoading(false);
    }
  }, [lectureId, onFetchHistory]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  if (!lesson || questions.length === 0) {
    return (
      <p className="font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
        This lesson has no quiz yet.
      </p>
    );
  }

  const entry = (progress?.lessonProgress || []).find(
    (item) => String(item.lectureId) === String(lectureId)
  );
  const passed = Boolean(entry?.quizPassed) || Boolean(result?.passed);
  const certificateId = result?.certificateId || progress?.certificateId;
  const passScore = result?.passScore ?? settings.passScore;

  const historyAttempt = attempts.reduce(
    (latest, attempt) => Math.max(latest, numberOr(attempt?.attemptNumber, 0)),
    0
  );
  const attemptNumber =
    result?.attemptNumber ?? historyAttempt ?? numberOr(entry?.attempts, 0);
  const remainingAttempts =
    result?.remainingAttempts !== undefined && result?.remainingAttempts !== null
      ? Number(result.remainingAttempts)
      : settings.maxAttempts > 0
        ? Math.max(0, settings.maxAttempts - attemptNumber)
        : null;
  const canRetake =
    !passed && (remainingAttempts === null || remainingAttempts > 0);

  const selectAnswer = (question, optionIndex) => {
    setAnswers((previous) => {
      const current = previous[question.questionId] || [];
      if (question.type === "multiple") {
        const next = current.includes(optionIndex)
          ? current.filter((index) => index !== optionIndex)
          : [...current, optionIndex];
        return {
          ...previous,
          [question.questionId]: next.sort((a, b) => a - b),
        };
      }
      return { ...previous, [question.questionId]: [optionIndex] };
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const unanswered = questions.find(
      (question) => !(answers[question.questionId] || []).length
    );
    if (unanswered) {
      toast.error("Answer every question before submitting");
      return;
    }

    const payload = questions.map((question) => ({
      questionId: question.questionId,
      selectedIndices: [...answers[question.questionId]].sort((a, b) => a - b),
    }));

    setSubmitting(true);
    try {
      const data = await onSubmit(payload, {
        durationSeconds: Math.max(0, Math.round((Date.now() - startedAt) / 1000)),
        attemptNumber: attemptNumber + 1,
      });
      if (data) {
        setResult(data);
        loadHistory();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetake = () => {
    setAnswers({});
    setResult(null);
    setStartedAt(Date.now());
    if (courseId && lectureId && settings.timeLimitMinutes > 0) {
      apiRequest("/api/user/start-lesson-quiz", {
        method: "post",
        data: { courseId, lectureId },
      }).catch(() => {});
    }
  };

  const feedbackFor = (question) =>
    result?.answers?.find(
      (answer) => String(answer?.questionId) === question.questionId
    );

  const optionFeedbackFor = (feedback, optionIndex) =>
    feedback?.optionFeedback?.find(
      (item) => Number(item?.index) === optionIndex
    );

  return (
    <div className="border-t border-ink/15 pt-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Lesson check</p>
          <h3 className="display mt-1 text-xl font-semibold text-ink">
            Quiz · {lesson.lectureTitle}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {attemptNumber > 0 && (
            <span className="ui-badge bg-canvas">
              Attempt {attemptNumber}
              {settings.maxAttempts > 0 ? ` of ${settings.maxAttempts}` : ""}
            </span>
          )}
          <span className="ui-badge">
            Need {passScore}% · {questions.length} question
            {questions.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>

      {settings.timeLimitMinutes > 0 && !passed && (
        <p className="mono mt-3 text-xs uppercase tracking-[0.08em] text-slate-500">
          Suggested time · {settings.timeLimitMinutes} minute
          {settings.timeLimitMinutes === 1 ? "" : "s"}
        </p>
      )}

      {passed && (
        <p className="mt-3 text-sm text-slate-600">
          Best score:{" "}
          <strong className="text-ink">
            {entry?.bestScore ?? result?.percentage ?? 0}%
          </strong>{" "}
          <span className="ml-2 inline-flex items-center gap-1 font-semibold text-accent">
            <Check className="h-3.5 w-3.5" /> Passed
          </span>
        </p>
      )}

      {result && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-5 border p-4 text-sm ${
            result.passed
              ? "border-ink bg-lime text-ink"
              : "border-ink/20 bg-canvas text-slate-700"
          }`}
        >
          <p className="font-semibold">
            You scored {result.percentage}% ({result.score}/{result.maxScore} points).
          </p>
          <p className="mt-1">
            {result.passed
              ? `Passed — the next lesson is unlocked.`
              : `You need ${passScore}% to unlock the next lesson. Review the lesson and try again.`}
          </p>
        </div>
      )}

      {!passed && canRetake && (
        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {questions.map((question, index) => {
            const selected = answers[question.questionId] || [];
            const feedback = feedbackFor(question);
            const showOutcome = Boolean(settings.showFeedback && feedback);
            const correctIndices = feedback?.correctIndices || [];
            return (
              <fieldset
                key={question.questionId}
                className="border border-ink/15 bg-canvas p-3"
              >
                <legend className="px-1 text-sm font-semibold text-ink">
                  <span className="mr-2 font-mono text-xs text-accent">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  {question.question}
                  {question.type === "multiple" && (
                    <span className="ml-2 font-mono text-[11px] font-normal uppercase tracking-[0.06em] text-slate-500">
                      Select all
                    </span>
                  )}
                  {question.type === "boolean" && (
                    <span className="ml-2 font-mono text-[11px] font-normal uppercase tracking-[0.06em] text-slate-500">
                      True / False
                    </span>
                  )}
                </legend>

                <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {question.options.map((option, optionIndex) => {
                    const checked = selected.includes(optionIndex);
                    const optionFeedback = showOutcome
                      ? optionFeedbackFor(feedback, optionIndex)
                      : null;
                    const isCorrect =
                      optionFeedback?.isCorrect ??
                      correctIndices.includes(optionIndex);
                    const selectedWrong = checked && !isCorrect;
                    return (
                      <label
                        key={`${question.questionId}-${optionIndex}`}
                        className={`flex cursor-pointer items-start gap-3 border px-3 py-2 text-sm transition-colors ${
                          showOutcome
                            ? isCorrect
                              ? "border-ink bg-lime text-ink"
                              : selectedWrong
                                ? "border-accent bg-ember-50 text-ink"
                                : "border-ink/15 bg-card text-slate-600"
                            : "border-ink/15 bg-card text-slate-700 hover:border-ink"
                        }`}
                      >
                        <input
                          type={question.type === "multiple" ? "checkbox" : "radio"}
                          name={`lesson-quiz-${lectureId}-${question.questionId}`}
                          checked={checked}
                          disabled={submitting || Boolean(feedback)}
                          onChange={() => selectAnswer(question, optionIndex)}
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            question.type === "multiple"
                              ? "accent-cobalt"
                              : "accent-accent"
                          }`}
                        />
                        <span className="min-w-0">
                          <span className="block">{option}</span>
                          {optionFeedback && (
                            <span className="mt-0.5 block">
                              <span
                                className={`font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${
                                  isCorrect
                                    ? "text-emerald-700"
                                    : selectedWrong
                                      ? "text-accent"
                                      : "text-slate-500"
                                }`}
                              >
                                {isCorrect
                                  ? checked
                                    ? "Correct · selected"
                                    : "Correct · missed"
                                  : selectedWrong
                                    ? "Not correct · selected"
                                    : "Not correct"}
                              </span>
                              {optionFeedback.explanation && (
                                <span className="mt-0.5 block text-xs leading-snug text-slate-600">
                                  {optionFeedback.explanation}
                                </span>
                              )}
                            </span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>

                {showOutcome && feedback?.explanation && (
                  <p className="mt-2 text-xs leading-relaxed text-slate-600">
                    <strong className="font-semibold text-ink">
                      Why this question:{" "}
                    </strong>
                    {feedback.explanation}
                  </p>
                )}
              </fieldset>
            );
          })}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
              className="ui-btn ui-btn-primary"
            >
              {submitting ? (
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 animate-spin border-2 border-ink/30 border-t-ink"
                />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              {submitting ? "Submitting..." : "Submit quiz"}
            </button>
            {result && (
              <button
                type="button"
                onClick={handleRetake}
                disabled={submitting}
                className="ui-btn ui-btn-soft"
              >
                Try again
              </button>
            )}
          </div>
        </form>
      )}

      {!passed && !canRetake && (
        <p className="mt-5 border border-ink/20 bg-canvas p-4 text-sm text-slate-600">
          You have reached the maximum number of attempts for this quiz. Review
          the lesson, then ask your educator for another chance.
        </p>
      )}

      {passed && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {hasNext && nextUnlocked ? (
            <button type="button" onClick={onNext} className="ui-btn ui-btn-soft">
              Start next lesson <ArrowRight className="h-4 w-4" />
            </button>
          ) : hasNext ? (
            <span className="inline-flex items-center gap-2 border border-ink/25 bg-canvas px-3 py-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-slate-600">
              Next lesson is locked
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 border border-ink bg-lime px-3 py-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-ink">
              <Check className="h-3.5 w-3.5" /> Final lesson passed
            </span>
          )}
          {certificateId && (
            <Link
              to={`/certificate/${certificateId}`}
              className="link-underline font-mono text-xs font-semibold uppercase tracking-[0.08em] text-accent"
            >
              View your certificate <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      )}

      {onFetchHistory && (
        <section className="mt-6 border-t border-ink/15 pt-4">
          <p className="eyebrow">Attempt history</p>
          {historyLoading && (
            <p className="mt-2 font-mono text-xs uppercase tracking-[0.08em] text-slate-500">
              Loading attempts...
            </p>
          )}
          {historyError && (
            <p className="mt-2 text-xs text-slate-500" role="alert">
              {historyError}
            </p>
          )}
          {!historyLoading && !historyError && attempts.length === 0 && (
            <p className="mt-2 text-xs text-slate-500">
              No attempts yet — your first result will appear here.
            </p>
          )}
          {attempts.length > 0 && (
            <ul className="mt-2 space-y-1.5">
              {attempts.map((attempt) => (
                <li
                  key={attempt.attemptId || attempt._id || attempt.attemptNumber}
                  className="flex flex-wrap items-center justify-between gap-2 border border-ink/15 bg-canvas px-3 py-2 text-xs text-slate-600"
                >
                  <span className="font-semibold text-ink">
                    Attempt {attempt.attemptNumber || "–"}
                  </span>
                  <span className="mono uppercase tracking-[0.06em]">
                    {numberOr(attempt.percentage, 0)}% ·{" "}
                    {attempt.passed ? "Passed" : "Not passed"}
                    {attempt.submittedAt
                      ? ` · ${new Date(attempt.submittedAt).toLocaleDateString()}`
                      : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

export default CourseQuiz;
