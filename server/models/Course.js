import mongoose from "mongoose";

const quizSettingsSchema = new mongoose.Schema(
  {
    // 0 keeps the legacy behaviour: no wall-clock limit.
    timeLimitMinutes: { type: Number, default: 0, min: 0 },
    passScore: { type: Number, default: 70, min: 0, max: 100 },
    // 0 means unlimited attempts.
    maxAttempts: { type: Number, default: 0, min: 0 },
    availableFrom: { type: Date, default: null },
    availableUntil: { type: Date, default: null },
    showFeedback: { type: Boolean, default: true },
    showCorrectAnswers: { type: Boolean, default: false },
    shuffleQuestions: { type: Boolean, default: false },
  },
  { _id: false }
);

const quizQuestionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    question: { type: String, required: true },
    type: {
      type: String,
      enum: ["single", "multiple", "boolean"],
      default: "single",
    },
    options: [{ type: String, required: true }],
    // `correctIndex` is kept for legacy single-choice quizzes. New questions
    // use correctIndices so multiple-select and boolean questions work too.
    correctIndex: { type: Number, default: 0, min: 0 },
    correctIndices: { type: [Number], default: undefined },
    points: { type: Number, default: 1, min: 1 },
    explanation: { type: String, default: "" },
    // Optional reason for each option, revealed with feedback after submission.
    optionExplanations: { type: [String], default: undefined },
  },
  { _id: false }
);

const resourceSchema = new mongoose.Schema(
  {
    resourceId: { type: String, required: true },
    title: { type: String, required: true },
    url: { type: String, required: true },
    // Internal storage pointer. Public APIs strip resources entirely; only
    // instructor-owned endpoints return it so uploads survive later edits.
    storagePath: { type: String, default: "" },
    mimeType: { type: String, default: "" },
    sizeBytes: { type: Number, default: 0 },
    uploadedAt: { type: Date, default: Date.now },
    uploadedBy: { type: String, default: "" },
  },
  { _id: false }
);

const lectureSchema = new mongoose.Schema({
  lectureId: { type: String, required: true },
  lectureTitle: { type: String, required: true },
  lectureDescription: { type: String, default: "" },
  lectureDuration: { type: Number, required: true },
  lectureUrl: { type: String, required: true },
  videoSource: {
    type: String,
    enum: ["youtube", "cloudinary", "direct"],
    default: "youtube", // Default to youtube for backward compatibility
  },
  isPreviewFree: { type: Boolean, default: false },
  lectureOrder: { type: Number, required: true },
  quiz: { type: [quizQuestionSchema], default: [] },
  // Lesson-level overrides. When absent, the course-level settings apply.
  quizSettings: { type: quizSettingsSchema, default: null },
  // Lesson downloads: either an uploaded file proxy URL or an external URL.
  resources: { type: [resourceSchema], default: [] },
});

const liveSessionSchema = new mongoose.Schema(
  {
    sessionId: { type: String, required: true },
    title: { type: String, required: true },
    startsAt: { type: Date, required: true },
    durationMinutes: { type: Number, required: true, min: 1 },
    timezone: { type: String, default: "UTC" },
    host: { type: String, default: "" },
    description: { type: String, default: "" },
    provider: {
      type: String,
      enum: ["zoom", "google_meet", "offline", "manual"],
      default: "manual",
    },
    meetingId: { type: String, default: "" },
    joinUrl: { type: String, default: "" },
    hostUrl: { type: String, default: "" },
    passcode: { type: String, default: "" },
    venue: { type: String, default: "" },
    sessionOrder: { type: Number, required: true },
    startedAt: { type: Date, default: null },
  },
  { _id: false }
);

const chapterSchema = new mongoose.Schema(
  {
    chapterId: { type: String, required: true },
    chapterOrder: { type: Number, required: true },
    chapterTitle: { type: String, required: true },
    chapterContent: [lectureSchema],
  },
  { _id: false }
);

const courseSchema = new mongoose.Schema(
  {
    courseTitle: {
      type: String,
      required: true,
    },
    courseDescription: {
      type: String,
      required: true,
    },
    courseSubtitle: { type: String, default: "" },
    coursePrice: {
      type: Number,
      default: 0,
    },
    courseThumbnail: {
      type: String,
      required: true,
    },
    // Marketplace taxonomy used by discovery filters.
    category: { type: String, default: "General" },
    level: {
      type: String,
      enum: ["beginner", "intermediate", "advanced", "all"],
      default: "beginner",
    },
    language: { type: String, default: "English" },
    objectives: { type: [String], default: [] },
    requirements: { type: [String], default: [] },
    tags: { type: [String], default: [] },
    previewVideoUrl: { type: String, default: "" },
    // `status` is the editor-facing state; `isPublished` is kept in sync so
    // older queries and clients continue to work.
    status: {
      type: String,
      enum: ["draft", "published", "archived"],
      default: "published",
    },
    visibility: {
      type: String,
      enum: ["public", "unlisted", "private"],
      default: "public",
    },
    isFree: { type: Boolean, default: true },
    enrollmentCount: { type: Number, default: 0 },
    ratingAverage: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    isPublished: {
      type: Boolean,
      default: false,
    },
    discount: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    courseContent: [chapterSchema],
    // Exactly one delivery category: online (Meet/Zoom), recorded or offline.
    // Older "live"/"hybrid" values are normalized on write and read.
    classMode: {
      type: String,
      enum: ["online", "recorded", "offline"],
      default: "recorded",
    },
    // Online courses run on a meeting platform; offline courses meet at a venue.
    courseMode: {
      type: String,
      enum: ["online", "offline"],
      default: "online",
    },
    venue: { type: String, default: "" },
    liveSessions: { type: [liveSessionSchema], default: [] },
    quiz: { type: [quizQuestionSchema], default: [] },
    quizSettings: { type: quizSettingsSchema, default: () => ({}) },
    courseRatings: [
      { userId: { type: String }, rating: { type: Number, min: 1, max: 5 } },
    ],
    educator: { type: String, required: true, ref: "User" },
    enrolledStudents: [{ type: String, ref: "User" }],
  },
  { timestamps: true, minimize: false }
);

courseSchema.index({ status: 1, visibility: 1, createdAt: -1 });
courseSchema.index({ category: 1, level: 1 });
courseSchema.index({ courseTitle: "text", courseDescription: "text", tags: "text" });

const Course = mongoose.model("Course", courseSchema);
export default Course;
