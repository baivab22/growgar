import express from "express";
import {
  cancelPayment,
  createCheckout,
  getMyPayments,
  getPaymentById,
  getPaymentConfig,
  getQrForOrder,
  submitPaymentEvidence,
} from "../controllers/paymentController.js";
import { uploadEvidence } from "../configs/multer.js";
import { protectStudent, requireAuth } from "../middlewares/authMiddleware.js";

const paymentRouter = express.Router();

// Public: the QR itself is not sensitive and the course page needs it before
// the learner signs in.
paymentRouter.get("/config", getPaymentConfig);
paymentRouter.get("/qr/:id", getQrForOrder);

// Orders belong to learners. Payment review and configuration live under
// /api/admin for staff accounts.
paymentRouter.use(requireAuth, protectStudent);

paymentRouter.post("/checkout", createCheckout);
paymentRouter.get("/my", getMyPayments);
paymentRouter.get("/:id", getPaymentById);
paymentRouter.post("/:id/evidence", uploadEvidence, submitPaymentEvidence);
paymentRouter.post("/:id/cancel", cancelPayment);

export default paymentRouter;
