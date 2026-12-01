import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  effectiveQuizSettings,
  gradeQuiz,
  MAX_PASS_SCORE,
  MIN_PASS_SCORE,
  normalizeQuizSettings,
} from "../utils/quizGrading.js";

describe("Course pass mark", () => {
  it("uses the course pass mark even when a lesson carries older settings", () => {
    const settings = effectiveQuizSettings(
      { quizSettings: { passScore: 85, timeLimitMinutes: 10 } },
      { quizSettings: { passScore: 40, timeLimitMinutes: 5 } }
    );

    assert.equal(settings.passScore, 85);
    assert.equal(settings.timeLimitMinutes, 5);
  });

  it("grades against the course pass mark", () => {
    const questions = [
      {
        questionId: "q1",
        question: "One",
        options: ["Yes", "No"],
        correctIndex: 0,
        correctIndices: [0],
      },
      {
        questionId: "q2",
        question: "Two",
        options: ["Yes", "No"],
        correctIndex: 0,
        correctIndices: [0],
      },
    ];
    const answers = [
      { questionId: "q1", selectedIndices: [0] },
      { questionId: "q2", selectedIndices: [1] },
    ];

    const atSeventy = gradeQuiz(questions, answers, { passScore: 70 });
    const atEighty = gradeQuiz(questions, answers, { passScore: 80 });

    assert.equal(atSeventy.percentage, 50);
    assert.equal(atSeventy.passed, false);
    assert.equal(atEighty.passScore, 80);
    assert.equal(atEighty.passed, false);
  });

  it("clamps stored pass marks to a valid percentage range", () => {
    assert.equal(normalizeQuizSettings({ passScore: 0 }).passScore, MIN_PASS_SCORE);
    assert.equal(normalizeQuizSettings({ passScore: 500 }).passScore, MAX_PASS_SCORE);
  });
});
