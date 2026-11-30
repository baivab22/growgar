import express from "express";
import {
  createSession,
  forgotPassword,
  googleAuth,
  logout,
  resetPassword,
  signIn,
} from "../controllers/authController.js";

const authRouter = express.Router();

authRouter.post("/signup", createSession);
authRouter.post("/signin", signIn);
authRouter.post("/google", googleAuth);
authRouter.post("/logout", logout);
authRouter.post("/forgot-password", forgotPassword);
authRouter.post("/reset-password", resetPassword);

// Backwards-compatible alias used by older clients.
authRouter.post("/session", createSession);

export default authRouter;
