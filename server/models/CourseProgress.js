import mongoose from "mongoose";

const courseProgressSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
    },
    courseId: {
      type: String,
      required: true,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    lectureCompleted: [],
    lessonProgress: [
      {
        lectureId: { type: String, required: true },
        watched: { type: Boolean, default: false },
        quizPassed: { type: Boolean, default: false },
        bestScore: { type: Number, default: 0 },
        attempts: { type: Number, default: 0 },
        // Playback resume data. Storing seconds only keeps this collection small;
        // video files stay in YouTube/Cloudinary/direct storage.
        lastPositionSeconds: { type: Number, default: 0, min: 0 },
        durationSeconds: { type: Number, default: 0, min: 0 },
        percentWatched: { type: Number, default: 0, min: 0, max: 100 },
        timeSpentSeconds: { type: Number, default: 0, min: 0 },
        startedAt: { type: Date, default: null },
        quizStartedAt: { type: Date, default: null },
        lastAccessedAt: { type: Date, default: null },
        completedAt: { type: Date, default: null },
      },
    ],
    progressPercent: { type: Number, default: 0 },
    lastAccessedLessonId: { type: String, default: null },
    lastAccessedAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    quizScore: { type: Number, default: 0 },
    eligibleForCompletion: { type: Boolean, default: false },
    quizPassed: { type: Boolean, default: false },
    quizCompleted: { type: Boolean, default: false },
    quizAttempts: [
      {
        score: Number,
        submittedAt: { type: Date, default: Date.now },
      },
    ],
    certificateId: { type: String, default: null },
    certificateIssuedAt: { type: Date, default: null },
  },
  { minimize: false, timestamps: true }
);

courseProgressSchema.index({ userId: 1, courseId: 1 }, { unique: true });

const CourseProgress = mongoose.model("CourseProgress", courseProgressSchema);
export default CourseProgress;
