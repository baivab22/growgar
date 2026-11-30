import Course from "../models/Course.js";
import Wishlist from "../models/Wishlist.js";
import { ensureDb } from "../configs/mongodb.js";

export const getWishlist = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const items = await Wishlist.find({ userId }).sort({ createdAt: -1 });
    const courseIds = items.map((item) => item.courseId);
    const courses = await Course.find({ _id: { $in: courseIds } }).select(
      "courseTitle courseSubtitle thumbnail category level isFree price discount educator ratingAverage ratingCount enrolledStudents"
    );
    const courseMap = new Map(courses.map((course) => [String(course._id), course]));
    return res.status(200).json({
      status: "success",
      success: true,
      data: {
        items: items
          .filter((item) => courseMap.has(String(item.courseId)))
          .map((item) => ({
            courseId: item.courseId,
            addedAt: item.createdAt,
            course: courseMap.get(String(item.courseId)),
          })),
      },
    });
  } catch (error) {
    console.error("Get wishlist error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const addToWishlist = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const courseId = String(req.body?.courseId || "");
    const course = await Course.exists({ _id: courseId });
    if (!course) {
      return res.status(404).json({ success: false, message: "Course not found" });
    }
    let item = await Wishlist.findOne({ userId, courseId });
    if (!item) {
      try {
        item = await Wishlist.create({ userId, courseId });
      } catch (error) {
        if (error.code === 11000) item = await Wishlist.findOne({ userId, courseId });
        else throw error;
      }
    }
    return res.status(200).json({
      status: "success",
      success: true,
      message: "Course added to your wishlist",
      data: { courseId, added: true },
    });
  } catch (error) {
    console.error("Add to wishlist error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const removeFromWishlist = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    await Wishlist.deleteOne({ userId, courseId: String(req.params.courseId) });
    return res.status(200).json({
      status: "success",
      success: true,
      message: "Course removed from your wishlist",
      data: { courseId: String(req.params.courseId), added: false },
    });
  } catch (error) {
    console.error("Remove from wishlist error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};
