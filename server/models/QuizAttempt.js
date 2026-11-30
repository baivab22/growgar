import mongoose from "mongoose";

// One document per quiz submission. Aggregate/result data lives here so the
// embedded lesson quiz in Course stays a lightweight authoring structure.
const answerSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    selectedIndices: { type: [Number], default: [] },
    correct: { type: Boolean, default: false },
  },
  { _id: false }
);

const quizAttemptSchema = new mongoose.Schema(
  {
    attemptId: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    courseId: { type: String, required: true },
    lectureId: { type: String, required: true },
    answers: { type: [answerSchema], default: [] },
    score: { type: Number, default: 0 },
    maxScore: { type: Number, default: 0 },
    percentage: { type: Number, default: 0 },
    passed: { type: Boolean, default: false },
    attemptNumber: { type: Number, required: true, min: 1 },
    submittedAt: { type: Date, default: Date.now },
    durationSeconds: { type: Number, default: 0, min: 0 },
    settingsSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

quizAttemptSchema.index(
  { userId: 1, courseId: 1, lectureId: 1, attemptNumber: 1 },
  { unique: true }
);
quizAttemptSchema.index({ courseId: 1, lectureId: 1, submittedAt: -1 });

const QuizAttempt = mongoose.model("QuizAttempt", quizAttemptSchema);
export default QuizAttempt;
