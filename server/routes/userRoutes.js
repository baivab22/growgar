import express from "express";
import {
  addUserRating,
  changePassword,
  completeCourse,
  enrollCourse,
  getLessonAccess,
  getStudentDashboard,
  getUserCourseProgress,
  getUserData,
  updateUserCourseProgress,
  updateUserProfile,
  userEnrolledCourses,
} from "../controllers/userController.js";
import {
  getQuizHistory,
  startLessonQuiz,
  submitLessonQuiz,
  submitQuiz,
} from "../controllers/quizController.js";
import { uploadProfileImage } from "../configs/multer.js";
import {
  deleteReview,
  getMyReview,
  saveReview,
} from "../controllers/reviewController.js";
import {
  addToWishlist,
  getWishlist,
  removeFromWishlist,
} from "../controllers/wishlistController.js";
import {
  askQuestion,
  deleteQuestion,
  updateQuestion,
} from "../controllers/questionController.js";
import {
  deleteNotification,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../controllers/notificationController.js";
import { getLessonResource } from "../controllers/resourceController.js";
import { saveVideoPosition } from "../controllers/userController.js";
import { protectStudent } from "../middlewares/authMiddleware.js";

const userRouter = express.Router();

// Shared account endpoints, available to every signed-in role.
userRouter.get("/profile", getUserData);
userRouter.put("/profile", uploadProfileImage, updateUserProfile);
userRouter.post("/change-password", changePassword);
userRouter.get("/notifications", getNotifications);
userRouter.put("/notifications/read-all", markAllNotificationsRead);
userRouter.put("/notifications/:id/read", markNotificationRead);
userRouter.delete("/notifications/:id", deleteNotification);

// Public previews and owner/admin previews are allowed to check lesson access;
// protected content is still gated inside the controller.
userRouter.post("/lesson-access", getLessonAccess);
userRouter.get(
  "/resources/:courseId/:lectureId/:resourceId",
  getLessonResource
);

// Learner-only workflows. Educators and admins use their own dashboards.
userRouter.get("/dashboard", protectStudent, getStudentDashboard);
userRouter.get("/enrolled-courses", protectStudent, userEnrolledCourses);
userRouter.post("/enroll", protectStudent, enrollCourse);
userRouter.post(
  "/update-course-progress",
  protectStudent,
  updateUserCourseProgress
);
userRouter.post("/get-course-progress", protectStudent, getUserCourseProgress);
userRouter.post("/complete-course", protectStudent, completeCourse);
userRouter.post("/add-rating", protectStudent, addUserRating);
userRouter.post("/submit-quiz", protectStudent, submitQuiz);
userRouter.post("/start-lesson-quiz", protectStudent, startLessonQuiz);
userRouter.post("/submit-lesson-quiz", protectStudent, submitLessonQuiz);
userRouter.get("/quiz-history", protectStudent, getQuizHistory);
userRouter.post("/save-video-position", protectStudent, saveVideoPosition);
userRouter.get("/reviews/:courseId/mine", protectStudent, getMyReview);
userRouter.post("/reviews", protectStudent, saveReview);
userRouter.put("/reviews/:courseId", protectStudent, saveReview);
userRouter.delete("/reviews/:courseId", protectStudent, deleteReview);
userRouter.get("/wishlist", protectStudent, getWishlist);
userRouter.post("/wishlist", protectStudent, addToWishlist);
userRouter.delete("/wishlist/:courseId", protectStudent, removeFromWishlist);
userRouter.post("/courses/:courseId/questions", protectStudent, askQuestion);
userRouter.put("/questions/:id", protectStudent, updateQuestion);
userRouter.delete("/questions/:id", protectStudent, deleteQuestion);

export default userRouter;
