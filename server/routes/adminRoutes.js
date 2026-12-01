import express from "express";
import {
  getAdminOverview,
  listAdminCourses,
  listAdminReviews,
  listUsers,
  updateUserRole,
  updateUserStatus,
} from "../controllers/adminController.js";
import {
  getPaymentSettingsForAdmin,
  listPayments,
  removePaymentQr,
  reviewPayment,
  updatePaymentSettingsForAdmin,
  uploadPaymentQr,
} from "../controllers/adminPaymentController.js";
import { protectAdmin, requireAuth } from "../middlewares/authMiddleware.js";
import { uploadQrImage } from "../configs/multer.js";

const adminRouter = express.Router();

adminRouter.use(requireAuth, protectAdmin);

adminRouter.get("/overview", getAdminOverview);
adminRouter.get("/courses", listAdminCourses);
adminRouter.get("/reviews", listAdminReviews);
adminRouter.get("/users", listUsers);
adminRouter.put("/users/:id/role", updateUserRole);
adminRouter.put("/users/:id/status", updateUserStatus);

// Manual QR payment verification and configuration.
adminRouter.get("/payments", listPayments);
adminRouter.put("/payments/:id/review", reviewPayment);
adminRouter.get("/payment-settings", getPaymentSettingsForAdmin);
adminRouter.put("/payment-settings", updatePaymentSettingsForAdmin);
adminRouter.post("/payment-settings/qr", uploadQrImage, uploadPaymentQr);
adminRouter.delete("/payment-settings/qr", removePaymentQr);

export default adminRouter;
