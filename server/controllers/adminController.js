import Course from "../models/Course.js";
import Certificate from "../models/Certificate.js";
import User from "../models/User.js";
import Payment from "../models/Payment.js";
import Enrollment from "../models/Enrollment.js";
import Review from "../models/Review.js";
import { ensureDb } from "../configs/mongodb.js";
import { normalizeRole } from "../utils/roles.js";

// Admins supervise every course, regardless of who authored it. Keep this
// separate from the educator endpoint so the admin table never depends on the
// requesting user's own course ownership.
export const listAdminCourses = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));

    const [courses, total] = await Promise.all([
      Course.find({})
        .populate("educator", "name imageUrl bio")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Course.countDocuments({}),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        courses,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Admin can read every course/student review, including reviews of courses
// authored by other educators.
export const listAdminReviews = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));

    const [reviews, total] = await Promise.all([
      Review.find({})
        .populate({
          path: "courseId",
          select: "courseTitle educator",
          populate: { path: "educator", select: "name" },
        })
        .populate("userId", "name imageUrl")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Review.countDocuments({}),
    ]);

    const data = reviews.map((review) => ({
      reviewId: review.reviewId,
      rating: Number(review.rating) || 0,
      title: review.title || "",
      body: review.body || "",
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
      courseId: String(review.courseId?._id || review.courseId || ""),
      courseTitle: review.courseId?.courseTitle || "Course",
      educatorName: review.courseId?.educator?.name || "Unknown educator",
      userId: String(review.userId?._id || review.userId || ""),
      userName: review.userId?.name || "Student",
      imageUrl: review.userId?.imageUrl || null,
    }));

    return res.status(200).json({
      status: "success",
      success: true,
      data: {
        reviews: data,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getAdminOverview = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const [
      roleCounts,
      courses,
      courseStatusCounts,
      certificates,
      enrollmentCount,
      reviewCount,
      paymentStats,
      recentUsers,
      recentCourses,
      recentEnrollments,
    ] = await Promise.all([
      User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
      Course.countDocuments({}),
      Course.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Certificate.countDocuments({ valid: true }),
      Enrollment.countDocuments({}),
      Review.countDocuments({}),
      Payment.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            amount: { $sum: "$amount" },
          },
        },
      ]),
      User.find({})
        .select("name email role createdAt")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      Course.find({})
        .select("courseTitle status createdAt educator")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
      Enrollment.find({})
        .select("userId courseId createdAt")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    const statusCounts = { draft: 0, published: 0, archived: 0 };
    courseStatusCounts.forEach(({ _id, count }) => {
      if (_id in statusCounts) statusCounts[_id] = count;
    });

    const recentActivities = [
      ...recentUsers.map((item) => ({
        type: "user",
        label: `${item.name || item.email} joined`,
        at: item.createdAt,
      })),
      ...recentCourses.map((item) => ({
        type: "course",
        label: `${item.courseTitle} was ${item.status || "published"}`,
        at: item.createdAt,
      })),
      ...recentEnrollments.map((item) => ({
        type: "enrollment",
        label: "A learner enrolled in a course",
        at: item.createdAt,
      })),
    ]
      .filter((item) => item.at)
      .sort((a, b) => new Date(b.at) - new Date(a.at))
      .slice(0, 8);

    const usersByRole = { student: 0, educator: 0, admin: 0 };
    roleCounts.forEach(({ _id, count }) => {
      if (_id in usersByRole) usersByRole[_id] = count;
    });
    // Public-facing name for the educator role.
    usersByRole.instructor = usersByRole.educator;

    const awaitingReview = paymentStats
      .filter((item) => item._id === "submitted")
      .reduce((sum, item) => sum + item.count, 0);
    const approvedPayments = paymentStats.find((item) => item._id === "approved");

    return res.status(200).json({
      status: "success",
      success: true,
      data: {
        usersByRole,
        totalCourses: courses,
        statusCounts,
        publishedCourses: statusCounts.published,
        draftCourses: statusCounts.draft,
        recentActivities,
        totalCertificates: certificates,
        totalEnrollments: enrollmentCount,
        totalReviews: reviewCount,
        paymentsAwaitingReview: awaitingReview,
        approvedPayments: approvedPayments?.count || 0,
        approvedRevenue: Math.round((approvedPayments?.amount || 0) * 100) / 100,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const listUsers = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const search = String(req.query.search || "").trim();
    const filter = search
      ? {
          $or: [
            { name: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") },
            { email: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") },
          ],
        }
      : {};

    const [users, total] = await Promise.all([
      User.find(filter)
        .select("name email role imageUrl isActive createdAt")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    return res.status(200).json({
      status: "success",
      success: true,
      data: {
        users,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateUserRole = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { role } = req.body || {};
    const userId = req.params.id || req.body?.userId;
    // `instructor` is the public name for the stored `educator` role.
    const nextRole = normalizeRole(role);
    if (!["student", "educator"].includes(nextRole)) {
      return res.status(400).json({
        success: false,
        message: "Role must be student or instructor.",
      });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }
    if (normalizeRole(user.role) === "admin") {
      return res
        .status(403)
        .json({ success: false, message: "The main admin role cannot be changed." });
    }

    user.role = nextRole;
    await user.save();

    return res.status(200).json({
      status: "success",
      success: true,
      message: `${user.name} is now ${nextRole === "educator" ? "an instructor" : "a student"}.`,
      data: { user },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

// Admins can deactivate/reactivate accounts without deleting user data.
export const updateUserStatus = async (req, res) => {
  try {
    if (!ensureDb(res)) return;

    const { isActive } = req.body || {};
    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be true or false.",
      });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }
    if (normalizeRole(user.role) === "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin accounts cannot be deactivated.",
      });
    }

    user.isActive = isActive;
    await user.save();

    return res.status(200).json({
      status: "success",
      success: true,
      message: `${user.name} is now ${isActive ? "active" : "deactivated"}.`,
      data: { user },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
