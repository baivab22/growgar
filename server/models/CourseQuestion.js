import mongoose from "mongoose";

const answerSchema = new mongoose.Schema(
  {
    answerId: { type: String, required: true },
    userId: { type: String, required: true, ref: "User" },
    body: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const courseQuestionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true, unique: true },
    userId: { type: String, required: true, ref: "User" },
    courseId: { type: String, required: true, ref: "Course" },
    lessonId: { type: String, default: "" },
    title: { type: String, required: true },
    body: { type: String, required: true },
    answers: { type: [answerSchema], default: [] },
    resolved: { type: Boolean, default: false },
  },
  { timestamps: true }
);

courseQuestionSchema.index({ courseId: 1, createdAt: -1 });

const CourseQuestion = mongoose.model("CourseQuestion", courseQuestionSchema);
export default CourseQuestion;
