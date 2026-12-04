import express from "express";
import {
  handleUserSignup,
  handleUserLogin,
  handleUserLogout,
  googleLogin,
  forgotPassword,
  verifyOtp,
  resetPassword,
  verifySignupOtp,
  refreshAccessToken,
} from "../controllers/authController.js";
import rateLimit from "express-rate-limit";
import { validate } from "../middleware/validate.js";

import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  verifyOtpSchema,
  resetPasswordSchema
} from "../validators/authValidator.js";

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  message: {
    success: false,
    message: "Too many refresh requests. Please try again later.",
  },
});

const router = express.Router();

router.post("/register", authLimiter, validate(registerSchema), handleUserSignup);
router.post("/verify-signup-otp", authLimiter, validate(verifyOtpSchema), verifySignupOtp);
router.post("/login", authLimiter, validate(loginSchema), handleUserLogin);
router.post("/refresh", refreshLimiter, refreshAccessToken);
router.post("/logout", handleUserLogout);
router.post("/google", authLimiter, googleLogin);
router.post("/forgot-password", authLimiter, validate(forgotPasswordSchema), forgotPassword);
router.post("/verify-otp", authLimiter, validate(verifyOtpSchema), verifyOtp);
router.post("/reset-password", authLimiter, validate(resetPasswordSchema), resetPassword);

export default router;