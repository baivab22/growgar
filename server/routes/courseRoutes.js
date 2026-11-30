import express from "express";
import {
  getAllCourses,
  getCourseFacets,
  getCourseId,
} from "../controllers/courseController.js";
import { getCourseReviews } from "../controllers/reviewController.js";
import { getCourseQuestions } from "../controllers/questionController.js";
import { optionalAuth } from "../middlewares/authMiddleware.js";

const courseRouter = express.Router();

courseRouter.get("/all", getAllCourses);
courseRouter.get("/facets", getCourseFacets);
courseRouter.get("/:id/reviews", getCourseReviews);
courseRouter.get("/:id/questions", getCourseQuestions);

courseRouter.get("/:id", optionalAuth, getCourseId);

export default courseRouter;
