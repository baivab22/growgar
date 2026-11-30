import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
  {
    reviewId: { type: String, required: true, unique: true },
    userId: { type: String, required: true, ref: "User" },
    courseId: { type: String, required: true, ref: "Course" },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, default: "" },
    body: { type: String, default: "" },
  },
  { timestamps: true }
);

// A learner gets one review per course; edits update the existing document.
reviewSchema.index({ userId: 1, courseId: 1 }, { unique: true });
reviewSchema.index({ courseId: 1, createdAt: -1 });

const Review = mongoose.model("Review", reviewSchema);
export default Review;
