import { useState } from "react";

import {
  isQuizQuestionComplete,
  normalizeQuizQuestion,
} from "../../reducers/courseFormReducer";
import { Plus } from "../common/Icons";

const TYPE_LABELS = {
  single: "Single answer",
  multiple: "Multiple answers",
  boolean: "True / False",
};

const questionKey = (question, index) =>
  String(question?.id || question?.questionId || `q_${index + 1}`);

function QuizBuilder({
  questions = [],
  onAdd,
  onUpdate,
  onRemove,
  onMove,
  title = "Course quiz",
  description = "Learners need 70% lecture completion and a 70% quiz score to earn a certificate. Fill in every option and mark the correct answer.",
  emptyLabel = "No quiz questions yet. Add one to let learners earn a certificate.",
  preview,
  onPreviewChange,
}) {
  const [localPreview, setLocalPreview] = useState(Boolean(preview));
  const isPreview = preview === undefined ? localPreview : Boolean(preview);

  const togglePreview = () => {
    const next = !isPreview;
    setLocalPreview(next);
    onPreviewChange?.(next);
  };

  const update = (questionId, patch) => onUpdate?.(questionId, patch);

  const changeType = (question, index, type) => {
    const item = normalizeQuizQuestion(question, index);
    const id = questionKey(question, index);
    if (type === "boolean") {
      update(id, {
        type,
        options: ["True", "False"],
        optionExplanations: ["", ""],
        correctIndex: 0,
        correctIndices: [0],
      });
      return;
    }

    let correctIndices = item.correctIndices.filter(
      (index) => index < item.options.length
    );
    if (type === "single") correctIndices = correctIndices.slice(0, 1);
    if (!correctIndices.length) correctIndices = [0];
    update(id, {
      type,
      options: item.options,
      correctIndex: correctIndices[0],
      correctIndices,
    });
  };

  const updateOption = (question, index, optionIndex, value) => {
    const item = normalizeQuizQuestion(question, index);
    update(questionKey(question, index), {
      options: item.options.map((option, position) =>
        position === optionIndex ? value : option
      ),
    });
  };

  const updateOptionExplanation = (question, index, optionIndex, value) => {
    const item = normalizeQuizQuestion(question, index);
    update(questionKey(question, index), {
      optionExplanations: item.optionExplanations.map((note, position) =>
        position === optionIndex ? value : note
      ),
    });
  };

  const addOption = (question, index) => {
    const item = normalizeQuizQuestion(question, index);
    if (item.type === "boolean" || item.options.length >= 4) return;
    update(questionKey(question, index), {
      options: [...item.options, ""],
      optionExplanations: [...item.optionExplanations, ""],
    });
  };

  const removeOption = (question, index, optionIndex) => {
    const item = normalizeQuizQuestion(question, index);
    if (item.type === "boolean" || item.options.length <= 2) return;
    const options = item.options.filter((_, index) => index !== optionIndex);
    const correctIndices = [
      ...new Set(
        item.correctIndices
          .filter((index) => index !== optionIndex)
          .map((index) => (index > optionIndex ? index - 1 : index))
      ),
    ];
    if (!correctIndices.length) {
      correctIndices.push(Math.min(optionIndex, options.length - 1));
    }
    update(questionKey(question, index), {
      options,
      optionExplanations: item.optionExplanations.filter(
        (_, position) => position !== optionIndex
      ),
      correctIndex: correctIndices[0],
      correctIndices,
    });
  };

  const setCorrect = (question, index, optionIndex) => {
    const item = normalizeQuizQuestion(question, index);
    if (item.type === "multiple") {
      const selected = item.correctIndices.includes(optionIndex);
      // Never allow a question to be saved without a correct answer.
      if (selected && item.correctIndices.length === 1) return;
      const correctIndices = selected
        ? item.correctIndices.filter((index) => index !== optionIndex)
        : [...item.correctIndices, optionIndex].sort((a, b) => a - b);
      update(questionKey(question, index), {
        correctIndex: correctIndices[0],
        correctIndices,
      });
      return;
    }
    update(questionKey(question, index), {
      correctIndex: optionIndex,
      correctIndices: [optionIndex],
    });
  };

  return (
    <section className="ui-card" aria-labelledby="quiz-builder-title">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="eyebrow">Assessment</p>
          <h3 id="quiz-builder-title" className="display mt-1 text-2xl font-semibold text-ink">
            {title}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {description}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="ui-badge bg-lime text-ink">
            {questions.length} question{questions.length === 1 ? "" : "s"}
          </span>
          <button
            type="button"
            onClick={togglePreview}
            aria-pressed={isPreview}
            className="ui-btn ui-btn-ghost px-3 py-1.5 text-xs"
          >
            {isPreview ? "Back to editing" : "Preview"}
          </button>
        </div>
      </div>

      {isPreview && (
        <p className="mt-4 border border-ink/20 bg-canvas px-4 py-3 text-xs leading-relaxed text-slate-600">
          Learner preview — answer keys and explanations are hidden.
        </p>
      )}

      <div className="mt-5 space-y-4">
        {questions.map((question, questionIndex) => {
          const id = questionKey(question, questionIndex);
          const item = normalizeQuizQuestion(question, questionIndex);
          const complete = isQuizQuestionComplete(question);

          if (isPreview) {
            return (
              <div
                key={id}
                className="border border-ink/20 bg-canvas p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-accent">
                    Question {String(questionIndex + 1).padStart(2, "0")}
                  </p>
                  <span className="ui-badge bg-paper text-slate-600">
                    {TYPE_LABELS[item.type]}
                  </span>
                </div>
                <p className="mt-3 text-sm font-medium text-ink">
                  {item.question || <span className="text-slate-400">Untitled question</span>}
                </p>
                <ul className="mt-3 space-y-2">
                  {item.options.map((option, optionIndex) => (
                    <li
                      key={optionIndex}
                      className="flex items-start gap-3 border border-ink/15 bg-card px-3 py-2 text-sm text-slate-700"
                    >
                      <span className="font-mono text-xs text-slate-400">
                        {String.fromCharCode(65 + optionIndex)}
                      </span>
                      <span>{option || `Option ${optionIndex + 1}`}</span>
                    </li>
                  ))}
                </ul>
                <p className="mono mt-3 text-xs uppercase tracking-[0.08em] text-slate-500">
                  {item.points} point{item.points === 1 ? "" : "s"}
                </p>
              </div>
            );
          }

          return (
            <div key={id} className="border border-ink/20 bg-slate-50/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-xs font-semibold uppercase tracking-[0.08em] text-accent">
                  Question {String(questionIndex + 1).padStart(2, "0")}
                </p>
                <div className="flex gap-1">
                  {onMove && (
                    <>
                      <button
                        type="button"
                        onClick={() => onMove(id, "up")}
                        disabled={questionIndex === 0}
                        aria-label={`Move question ${questionIndex + 1} up`}
                        className="ui-btn ui-btn-ghost px-2 py-1 text-xs disabled:opacity-40"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => onMove(id, "down")}
                        disabled={questionIndex === questions.length - 1}
                        aria-label={`Move question ${questionIndex + 1} down`}
                        className="ui-btn ui-btn-ghost px-2 py-1 text-xs disabled:opacity-40"
                      >
                        ↓
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemove?.(id)}
                    className="ui-btn ui-btn-danger px-3 py-1 text-xs"
                  >
                    Remove
                  </button>
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div>
                  <label className="ui-label" htmlFor={`quiz-q-${id}`}>
                    Question prompt
                  </label>
                  <input
                    id={`quiz-q-${id}`}
                    value={item.question}
                    onChange={(event) => update(id, { question: event.target.value })}
                    placeholder="Enter your question"
                    className="ui-input"
                  />
                </div>
                <div>
                  <label className="ui-label" htmlFor={`quiz-type-${id}`}>
                    Type
                  </label>
                  <select
                    id={`quiz-type-${id}`}
                    value={item.type}
                    onChange={(event) => changeType(question, questionIndex, event.target.value)}
                    className="ui-input"
                  >
                    <option value="single">Single answer</option>
                    <option value="multiple">Multiple answers</option>
                    <option value="boolean">True / False</option>
                  </select>
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="ui-label" htmlFor={`quiz-points-${id}`}>
                    Points
                  </label>
                  <input
                    id={`quiz-points-${id}`}
                    type="number"
                    min="1"
                    value={item.points}
                    onChange={(event) =>
                      update(id, { points: Math.max(1, Number(event.target.value) || 1) })
                    }
                    className="ui-input"
                  />
                </div>
                <div>
                  <label className="ui-label" htmlFor={`quiz-explanation-${id}`}>
                    Explanation (optional)
                  </label>
                  <input
                    id={`quiz-explanation-${id}`}
                    value={item.explanation}
                    onChange={(event) =>
                      update(id, { explanation: event.target.value })
                    }
                    placeholder="Why this answer is correct"
                    className="ui-input"
                  />
                </div>
              </div>

              <div className="mt-3 space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {item.type === "multiple"
                    ? "Options — check every correct answer"
                    : "Options — select the correct answer"}
                </p>
                {item.options.map((option, optionIndex) => (
                  <div
                    key={optionIndex}
                    className="border border-ink/15 bg-canvas p-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type={item.type === "multiple" ? "checkbox" : "radio"}
                        name={`correct-${id}`}
                        checked={item.correctIndices.includes(optionIndex)}
                        onChange={() => setCorrect(question, questionIndex, optionIndex)}
                        aria-label={`Mark option ${optionIndex + 1} as correct`}
                        className="h-4 w-4 shrink-0 accent-accent"
                      />
                      <input
                        type="text"
                        value={option}
                        onChange={(event) =>
                          updateOption(
                            question,
                            questionIndex,
                            optionIndex,
                            event.target.value
                          )
                        }
                        placeholder={`Option ${optionIndex + 1}`}
                        aria-label={`Option ${optionIndex + 1}`}
                        disabled={item.type === "boolean"}
                        className="ui-input disabled:opacity-70"
                      />
                      {item.type !== "boolean" && item.options.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            removeOption(question, questionIndex, optionIndex)
                          }
                          aria-label={`Remove option ${optionIndex + 1}`}
                          className="ui-btn ui-btn-ghost shrink-0 px-2 py-1 text-xs"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={item.optionExplanations[optionIndex] || ""}
                      onChange={(event) =>
                        updateOptionExplanation(
                          question,
                          questionIndex,
                          optionIndex,
                          event.target.value
                        )
                      }
                      placeholder="Why is this option right or wrong? (optional)"
                      aria-label={`Explanation for option ${optionIndex + 1}`}
                      className="ui-input mt-2 text-xs"
                    />
                  </div>
                ))}
                {item.type !== "boolean" && item.options.length < 4 && (
                  <button
                    type="button"
                    onClick={() => addOption(question, questionIndex)}
                    className="ui-btn ui-btn-soft px-3 py-1.5 text-xs"
                  >
                    + Add option
                  </button>
                )}
                {!complete && (
                  <p className="text-xs font-medium text-rose-600" role="status">
                    Fill in every option and choose at least one correct answer.
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {questions.length === 0 && (
          <p className="border border-dashed border-ink/30 bg-canvas p-5 text-center text-sm text-slate-600">
            {emptyLabel}
          </p>
        )}
      </div>

      {!isPreview && (
        <button type="button" onClick={onAdd} className="ui-btn ui-btn-soft mt-4 w-full">
          <Plus className="h-4 w-4" /> Add question
        </button>
      )}
    </section>
  );
}

export default QuizBuilder;
