import express from "express";
import {
  addChapter,
  addCourse,
  addLecture,
  deleteChapter,
  deleteCourse,
  deleteLecture,
  educatorDashboardData,
  getEducatorCourse,
  getEducatorCourses,
  getEnrolledStudentsData,
  moveChapter,
  moveLecture,
  updateChapter,
  updateCourse,
  updateCoursePublish,
  updateEducatorSignature,
  updateLecture,
} from "../controllers/educatorController.js";
import {
  addLiveSession,
  createGoogleMeetHandler,
  createZoomMeetingHandler,
  startLiveSession,
  deleteLiveSession,
  updateLiveSession,
} from "../controllers/sessionController.js";
import upload, { uploadResource, uploadSignature } from "../configs/multer.js";
import { requireAuth, protectEducator } from "../middlewares/authMiddleware.js";
import { getQuizPerformance } from "../controllers/quizController.js";
import {
  deleteLessonResource,
  uploadLessonResource,
} from "../controllers/resourceController.js";
import { announceCourse } from "../controllers/announcementController.js";
import {
  answerQuestion,
  deleteAnswer,
  deleteQuestion,
  updateAnswer,
} from "../controllers/questionController.js";

const educatorRouter = express.Router();

// All educator routes require a valid local session.
educatorRouter.use(requireAuth);

// Role changes are admin-only and live under /api/admin/users/:id/role.

// Signature photograph printed on certificates for the educator's courses.
educatorRouter.put(
  "/signature",
  protectEducator,
  uploadSignature,
  updateEducatorSignature
);

// Meeting creation stays on the server so credentials are never exposed.
educatorRouter.post("/zoom/meetings", protectEducator, createZoomMeetingHandler);
educatorRouter.post(
  "/google-meet/events",
  protectEducator,
  createGoogleMeetHandler
);

// Live class sessions for a course.
educatorRouter.post("/courses/:id/sessions", protectEducator, addLiveSession);
educatorRouter.post(
  "/courses/:id/sessions/:sessionId/start",
  protectEducator,
  startLiveSession
);
educatorRouter.put(
  "/courses/:id/sessions/:sessionId",
  protectEducator,
  updateLiveSession
);
educatorRouter.delete(
  "/courses/:id/sessions/:sessionId",
  protectEducator,
  deleteLiveSession
);

// Add New Course
educatorRouter.post(
  "/add-course",
  protectEducator,
  upload.single("image"),
  addCourse
);

// Course detail and CRUD for the educator's own courses
educatorRouter.get("/courses/:id", protectEducator, getEducatorCourse);
educatorRouter.put(
  "/courses/:id",
  protectEducator,
  upload.single("image"),
  updateCourse
);
educatorRouter.delete("/courses/:id", protectEducator, deleteCourse);
educatorRouter.patch(
  "/courses/:id/publish",
  protectEducator,
  updateCoursePublish
);

// Chapter CRUD
educatorRouter.post("/courses/:id/chapters", protectEducator, addChapter);
educatorRouter.put(
  "/courses/:id/chapters/:chapterId",
  protectEducator,
  updateChapter
);
educatorRouter.delete(
  "/courses/:id/chapters/:chapterId",
  protectEducator,
  deleteChapter
);
educatorRouter.put(
  "/courses/:id/chapters/:chapterId/move",
  protectEducator,
  moveChapter
);

// Lecture CRUD
educatorRouter.post(
  "/courses/:id/chapters/:chapterId/lectures",
  protectEducator,
  addLecture
);
educatorRouter.put(
  "/courses/:id/chapters/:chapterId/lectures/:lectureId",
  protectEducator,
  updateLecture
);
educatorRouter.delete(
  "/courses/:id/chapters/:chapterId/lectures/:lectureId",
  protectEducator,
  deleteLecture
);
educatorRouter.put(
  "/courses/:id/chapters/:chapterId/lectures/:lectureId/move",
  protectEducator,
  moveLecture
);

// Lesson resources (files stay outside MongoDB)
educatorRouter.post(
  "/courses/:id/lectures/:lectureId/resources",
  protectEducator,
  uploadResource,
  uploadLessonResource
);
educatorRouter.delete(
  "/courses/:id/lectures/:lectureId/resources/:resourceId",
  protectEducator,
  deleteLessonResource
);

// Quiz results and course announcements
educatorRouter.get(
  "/courses/:id/quiz-performance",
  protectEducator,
  getQuizPerformance
);
educatorRouter.post(
  "/courses/:id/announcements",
  protectEducator,
  announceCourse
);

// Course Q&A management
educatorRouter.post(
  "/courses/:id/questions/:questionId/answers",
  protectEducator,
  answerQuestion
);
educatorRouter.put(
  "/courses/:id/questions/:questionId/answers/:answerId",
  protectEducator,
  updateAnswer
);
educatorRouter.delete(
  "/courses/:id/questions/:questionId/answers/:answerId",
  protectEducator,
  deleteAnswer
);
educatorRouter.delete(
  "/courses/:id/questions/:questionId",
  protectEducator,
  deleteQuestion
);

// Get All Courses for Educator
educatorRouter.get("/courses", protectEducator, getEducatorCourses);

// Get Educator Dashboard Data
educatorRouter.get("/dashboard", protectEducator, educatorDashboardData);

// Get Enrolled Students Data
educatorRouter.get(
  "/enrolled-students",
  protectEducator,
  getEnrolledStudentsData
);

export default educatorRouter;
