import express from "express";
import {
  downloadCertificatePdf,
  getMyCertificates,
  issueMyCertificates,
  verifyCertificate,
} from "../controllers/certificateController.js";
import { protectStudent, requireAuth } from "../middlewares/authMiddleware.js";

const certificateRouter = express.Router();

// Public verification by certificate ID.
certificateRouter.get("/verify/:id", verifyCertificate);

// Signed-in learner's own certificates.
certificateRouter.get("/mine", requireAuth, protectStudent, getMyCertificates);
certificateRouter.get(
  "/:id/pdf",
  requireAuth,
  protectStudent,
  downloadCertificatePdf
);
certificateRouter.post("/issue", requireAuth, protectStudent, issueMyCertificates);

export default certificateRouter;
