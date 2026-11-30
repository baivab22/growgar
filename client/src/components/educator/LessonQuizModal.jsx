import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

import {
  isQuizQuestionComplete,
  normalizeQuizQuestion,
  normalizeQuizSettingsForInput,
  serializeQuizQuestions,
  serializeQuizSettings,
  quizDateInputValue,
} from "../../reducers/courseFormReducer";
import QuizBuilder from "./QuizBuilder";
import { Close } from "../common/Icons";

const newId = () => `q_${Date.now()}_${Math.random().toString(16).slice(2)}`;

const newQuestion = () => ({
  id: newId(),
  questionId: newId(),
  question: "",
  type: "single",
  options: ["", ""],
  correctIndex: 0,
  correctIndices: [0],
  points: 1,
  explanation: "",
  optionExplanations: ["", ""],
});

function LessonQuizModal({
  isOpen,
  lessonId,
  lessonTitle,
  questions = [],
  quizSettings,
  onClose,
  onSave,
  saving = false,
}) {
  const [draft, setDraft] = useState([]);
  const [settings, setSettings] = useState(() => normalizeQuizSettingsForInput());
  const closeRef = useRef(onClose);
  const savingRef = useRef(saving);
  const seedRef = useRef({ questions, quizSettings });

  closeRef.current = onClose;
  savingRef.current = saving;
  seedRef.current = { questions, quizSettings };

  useEffect(() => {
    if (!isOpen) return undefined;
    const seed = seedRef.current;
    setDraft((Array.isArray(seed.questions) ? seed.questions : []).map(normalizeQuizQuestion));
    setSettings(normalizeQuizSettingsForInput(seed.quizSettings));

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !savingRef.current) closeRef.current?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, lessonId]);

  if (!isOpen) return null;

  const updateQuestion = (questionId, patch) =>
    setDraft((previous) =>
      previous.map((question) =>
        question.id === questionId ? { ...question, ...patch } : question
      )
    );

  const removeQuestion = (questionId) =>
    setDraft((previous) => previous.filter((question) => question.id !== questionId));

  const moveQuestion = (questionId, direction) =>
    setDraft((previous) => {
      const index = previous.findIndex((question) => question.id === questionId);
      const target = direction === "up" ? index - 1 : index + 1;
      if (index < 0 || target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const updateSetting = (field, value) =>
    setSettings((previous) => ({ ...previous, [field]: value }));

  const save = async () => {
    if (!draft.length || !draft.every(isQuizQuestionComplete)) {
      toast.error("Fill in every question and option, and choose a correct answer");
      return;
    }

    const serializedSettings = serializeQuizSettings(settings);
    if (
      serializedSettings.availableFrom &&
      serializedSettings.availableUntil &&
      new Date(serializedSettings.availableFrom) >
        new Date(serializedSettings.availableUntil)
    ) {
      toast.error("Availability end must be after the start");
      return;
    }

    await onSave(serializeQuizQuestions(draft), serializedSettings);
  };

  const passScore = Number(settings.passScore) || 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm animate-fadeIn"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) closeRef.current?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lesson-quiz-modal-title"
        className="max-h-[92vh] w-full max-w-3xl animate-slideUp overflow-y-auto border border-ink bg-card"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-ink bg-card px-6 py-4">
          <div>
            <p className="eyebrow">Studio / Lesson quiz</p>
            <h2
              id="lesson-quiz-modal-title"
              className="display mt-1 text-2xl font-semibold text-ink"
            >
              {lessonTitle || "Untitled lesson"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Learners need {passScore}% to pass this quiz and unlock the next lesson.
            </p>
          </div>
          <button
            type="button"
            onClick={() => closeRef.current?.()}
            disabled={saving}
            aria-label="Close"
            title="Close"
            className="ui-btn ui-btn-ghost px-2 py-1"
          >
            <Close className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-5">
          <QuizBuilder
            questions={draft}
            title="Lesson questions"
            description="Use single answer, multiple answers or True/False. Learners see the options without the answer key."
            emptyLabel="No questions yet. Add at least one question so learners can unlock the next lesson."
            onAdd={() => setDraft((previous) => [...previous, newQuestion()])}
            onUpdate={updateQuestion}
            onRemove={removeQuestion}
            onMove={moveQuestion}
          />

          <section className="ui-card" aria-labelledby="quiz-settings-title">
            <div>
              <p className="eyebrow">Settings</p>
              <h3 id="quiz-settings-title" className="display mt-1 text-xl font-semibold text-ink">
                Quiz rules
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                These values apply to this lesson. Leave the defaults to follow the course rules.
              </p>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="quiz-pass-score" className="ui-label">
                  Passing score (%)
                </label>
                <input
                  id="quiz-pass-score"
                  type="number"
                  min="0"
                  max="100"
                  value={settings.passScore}
                  onChange={(event) => updateSetting("passScore", event.target.value)}
                  className="ui-input"
                />
              </div>
              <div>
                <label htmlFor="quiz-time-limit" className="ui-label">
                  Time limit (minutes)
                </label>
                <input
                  id="quiz-time-limit"
                  type="number"
                  min="0"
                  value={settings.timeLimitMinutes}
                  onChange={(event) =>
                    updateSetting("timeLimitMinutes", event.target.value)
                  }
                  className="ui-input"
                />
              </div>
              <div>
                <label htmlFor="quiz-max-attempts" className="ui-label">
                  Max attempts
                </label>
                <input
                  id="quiz-max-attempts"
                  type="number"
                  min="0"
                  value={settings.maxAttempts}
                  onChange={(event) => updateSetting("maxAttempts", event.target.value)}
                  className="ui-input"
                />
              </div>
              <p className="mono col-span-full -mt-1 text-xs uppercase tracking-[0.08em] text-slate-500">
                0 means no limit
              </p>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="quiz-available-from" className="ui-label">
                  Available from
                </label>
                <input
                  id="quiz-available-from"
                  type="datetime-local"
                  value={quizDateInputValue(settings.availableFrom)}
                  onChange={(event) =>
                    updateSetting("availableFrom", event.target.value)
                  }
                  className="ui-input"
                />
              </div>
              <div>
                <label htmlFor="quiz-available-until" className="ui-label">
                  Available until
                </label>
                <input
                  id="quiz-available-until"
                  type="datetime-local"
                  value={quizDateInputValue(settings.availableUntil)}
                  onChange={(event) =>
                    updateSetting("availableUntil", event.target.value)
                  }
                  className="ui-input"
                />
              </div>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              {[
                ["showFeedback", "Show feedback", "Explain results after submission"],
                ["showCorrectAnswers", "Show answers", "Reveal the answer key after submission"],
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
                    checked={Boolean(settings[field])}
                    onChange={(event) => updateSetting(field, event.target.checked)}
                    aria-label={label}
                    className="mt-1 h-4 w-4 shrink-0 accent-accent"
                  />
                </label>
              ))}
            </div>
          </section>
        </div>

        <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-3 border-t border-ink bg-card px-6 py-4">
          <button
            type="button"
            onClick={() => closeRef.current?.()}
            disabled={saving}
            className="ui-btn ui-btn-ghost"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="ui-btn ui-btn-primary"
          >
            {saving ? "Saving..." : "Save lesson quiz"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default LessonQuizModal;
