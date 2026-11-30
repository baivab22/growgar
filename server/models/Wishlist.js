import mongoose from "mongoose";

const wishlistSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, ref: "User" },
    courseId: { type: String, required: true, ref: "Course" },
  },
  { timestamps: true }
);

wishlistSchema.index({ userId: 1, courseId: 1 }, { unique: true });
wishlistSchema.index({ userId: 1, createdAt: -1 });

const Wishlist = mongoose.model("Wishlist", wishlistSchema);
export default Wishlist;
