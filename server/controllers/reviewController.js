import Course from "../models/Course.js";
import Review from "../models/Review.js";
import User from "../models/User.js";
import { ensureDb } from "../configs/mongodb.js";

const isEnrolled = (user, course, userId, courseId) =>
  Boolean(
    user?.enrolledCourses?.some((id) => String(id) === String(courseId)) ||
      course?.enrolledStudents?.some((id) => String(id) === String(userId))
  );

const syncCourseRatings = async (courseId) => {
  const reviews = await Review.find({ courseId: String(courseId) });
  const ratingCount = reviews.length;
  const ratingAverage = ratingCount
    ? Math.round((reviews.reduce((sum, review) => sum + Number(review.rating || 0), 0) / ratingCount) * 10) / 10
    : 0;
  await Course.findByIdAndUpdate(courseId, {
    ratingAverage,
    ratingCount,
    courseRatings: reviews.map((review) => ({ userId: review.userId, rating: review.rating })),
  });
  return { ratingAverage, ratingCount };
};

const validate = ({ rating, title, body }) => {
  const value = Number(rating);
  if (!Number.isInteger(value) || value < 1 || value > 5) {
    return "Rating must be a whole number from 1 to 5.";
  }
  if (String(body || "").trim().length > 2000 || String(title || "").trim().length > 150) {
    return "Review title or body is too long.";
  }
  return "";
};

export const getCourseReviews = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const courseId = String(req.params.courseId || req.params.id || "");
    const course = await Course.exists({ _id: courseId });
    if (!course) {
      return res.status(404).json({ success: false, message: "Course not found" });
    }
    const reviews = await Review.find({ courseId })
      .sort({ createdAt: -1 })
      .limit(100);
    const userIds = [...new Set(reviews.map((review) => String(review.userId)))];
    const users = await User.find({ _id: { $in: userIds } }).select("name imageUrl");
    const userMap = new Map(users.map((user) => [String(user._id), user]));
    return res.status(200).json({
      status: "success",
      success: true,
      data: {
        reviews: reviews.map((review) => ({
          reviewId: review.reviewId,
          userId: review.userId,
          userName: userMap.get(String(review.userId))?.name || "Student",
          imageUrl: userMap.get(String(review.userId))?.imageUrl || null,
          profilePicture: userMap.get(String(review.userId))?.imageUrl || null,
          rating: review.rating,
          title: review.title,
          body: review.body,
          createdAt: review.createdAt,
          updatedAt: review.updatedAt,
        })),
      },
    });
  } catch (error) {
    console.error("Get reviews error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getMyReview = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const review = await Review.findOne({ userId, courseId: String(req.params.courseId) });
    return res.status(200).json({ status: "success", success: true, data: { review: review || null } });
  } catch (error) {
    console.error("Get my review error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const saveReview = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const courseId = String(req.body?.courseId || "");
    const invalid = validate(req.body || {});
    if (invalid) return res.status(400).json({ success: false, message: invalid });

    const [course, user] = await Promise.all([
      Course.findById(courseId).select("enrolledStudents courseTitle"),
      User.findById(userId).select("enrolledCourses"),
    ]);
    if (!course) return res.status(404).json({ success: false, message: "Course not found" });
    if (!isEnrolled(user, course, userId, courseId)) {
      return res.status(403).json({
        success: false,
        message: "Only enrolled students can review this course.",
      });
    }

    const payload = {
      rating: Number(req.body.rating),
      title: String(req.body.title || "").trim(),
      body: String(req.body.body || "").trim(),
    };
    let review = await Review.findOne({ userId, courseId });
    let created = false;
    if (review) {
      Object.assign(review, payload);
      await review.save();
    } else {
      created = true;
      review = await Review.create({
        reviewId: `review_${crypto.randomUUID()}`,
        userId,
        courseId,
        ...payload,
      });
    }
    const aggregates = await syncCourseRatings(courseId);
    return res.status(200).json({
      status: "success",
      success: true,
      message: created ? "Review submitted" : "Review saved",
      data: { review, ...aggregates },
    });
  } catch (error) {
    console.error("Save review error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteReview = async (req, res) => {
  try {
    if (!ensureDb(res)) return;
    const { userId } = await req.auth();
    const review = await Review.findOne({
      userId,
      courseId: String(req.params.courseId || req.params.id),
    });
    if (!review) {
      return res.status(404).json({ success: false, message: "Review not found" });
    }
    await review.deleteOne();
    const aggregates = await syncCourseRatings(review.courseId);
    return res.status(200).json({
      status: "success",
      success: true,
      message: "Review deleted",
      data: aggregates,
    });
  } catch (error) {
    console.error("Delete review error:", error);
    return res.status(500).json({ success: false, message: error.message });
  }
};
