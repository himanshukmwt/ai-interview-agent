import crypto from "crypto";
import models from "../models/userModel.js";
const { User, PendingSignup } = models;
import RefreshToken from "../models/refreshTokenModel.js";
import bcrypt from "bcryptjs";
import {
  setUser,
  generateRefreshToken,
  verifyRefreshToken,
  generateResetToken,
  verifyResetToken,
  hashToken,
  getRefreshCookieOptions,
  getClearCookieOptions,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_TTL_MS,
} from "../services/authServices.js";
import { OAuth2Client } from "google-auth-library";
import { sendOtpEmail } from "../config/mailer.js";

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const issueAuthSession = async (user, res) => {
  const accessToken = setUser(user);
  const familyId = crypto.randomUUID();
  const refreshToken = generateRefreshToken(user, familyId);

  await RefreshToken.create({
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    familyId,
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
  });

  res.cookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions());
  return accessToken;
};

const formatAuthUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  credits: user.credits,
  authProvider: user.authProvider,
  isVerified: user.isVerified,
});

export const handleUserSignup = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json({ message: "User already exist" });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();

    const otpExpiry = new Date(
      Date.now() + 10 * 60 * 1000
    );

    const hashedPassword = await bcrypt.hash(password, 10);
    await PendingSignup.findOneAndUpdate(
      { email },
      { name, email, password: hashedPassword, otp, otpExpiry },
      { upsert: true, new: true }
    );

    try {
      await sendOtpEmail(email, otp);
    } catch (emailError) {
      return res.status(502).json({
        message: "Could not send OTP email. Please try again in a moment.",
      });
    }

    return res.status(200).json({
      message: "OTP sent to your email",
      email
    });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export const verifySignupOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    const pending = await PendingSignup.findOne({ email });

    if (!pending) {
      return res.status(400).json({ message: "No pending signup found for this email" });
    }


    if (!pending.otp || !pending.otpExpiry) {
      return res.status(400).json({
        message: "OTP not found"
      });
    }

    if (pending.otpExpiry < new Date()) {
      return res.status(400).json({
        message: "OTP has expired"
      });
    }

    if (pending.otp !== otp) {
      return res.status(400).json({
        message: "Invalid OTP"
      });
    }

    const claimed = await PendingSignup.findOneAndDelete({
      _id: pending._id,
      otp,
    });

    if (!claimed) {
      return res.status(400).json({
        message: "OTP already used or expired"
      });
    }

    await User.create({
      name: claimed.name,
      email: claimed.email,
      password: claimed.password,
      isVerified: true
    });

    return res.status(200).json({
      message: "Email verified successfully"
    });

  } catch (error) {
    console.log(error);

    return res.status(500).json({
      message: "Something went wrong"
    });
  }
};

export const handleUserLogin = async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if (!user || !user.password) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    if (!user.isVerified) {
      return res.status(403).json({
        message: "Please verify your email first"
      });
    }

    const accessToken = await issueAuthSession(user, res);
    res.setHeader("Authorization", `Bearer ${accessToken}`);
    return res.status(200).json({
      message: "user login seccessfull",
      name: user.name,
      email: user.email,
      token: accessToken,
      accessToken,
      user: formatAuthUser(user),
    });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export const refreshAccessToken = async (req, res) => {
  try {
    const incomingRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!incomingRefreshToken) {
      return res.status(401).json({ message: "Refresh token missing" });
    }

    const decoded = verifyRefreshToken(incomingRefreshToken);
    if (!decoded) {
      res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
      return res.status(401).json({ message: "Invalid or expired refresh token" });
    }

    const incomingHash = hashToken(incomingRefreshToken);
    const storedToken = await RefreshToken.findOne({ tokenHash: incomingHash });

    if (!storedToken) {
      res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
      return res.status(401).json({ message: "Invalid refresh session" });
    }

    if (storedToken.revokedAt) {
      await RefreshToken.updateMany(
        { familyId: storedToken.familyId, revokedAt: null },
        { revokedAt: new Date() }
      );
      res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
      return res.status(401).json({ message: "Refresh token reuse detected" });
    }

    if (storedToken.expiresAt <= new Date()) {
      res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
      return res.status(401).json({ message: "Refresh token expired" });
    }

    const user = await User.findById(storedToken.userId).select(
      "-password -resetOtp -resetOtpExpiry"
    );
    if (!user) {
      res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
      return res.status(401).json({ message: "User not found" });
    }

    const newAccessToken = setUser(user);
    const newRefreshToken = generateRefreshToken(user, storedToken.familyId);
    const newTokenHash = hashToken(newRefreshToken);

    const rotated = await RefreshToken.findOneAndUpdate(
      { _id: storedToken._id, revokedAt: null },
      { revokedAt: new Date(), replacedByHash: newTokenHash }
    );

    if (!rotated) {
      await RefreshToken.updateMany(
        { familyId: storedToken.familyId, revokedAt: null },
        { revokedAt: new Date() }
      );
      res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
      return res.status(401).json({ message: "Refresh token already rotated" });
    }

    await RefreshToken.create({
      userId: user._id,
      tokenHash: newTokenHash,
      familyId: storedToken.familyId,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });

    res.cookie(REFRESH_COOKIE_NAME, newRefreshToken, getRefreshCookieOptions());
    return res.status(200).json({
      accessToken: newAccessToken,
      token: newAccessToken,
      user: formatAuthUser(user),
    });
  } catch (error) {
    console.error("Refresh token error:", error);
    res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const handleUserLogout = async (req, res) => {
  try {
    const incomingRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

    if (incomingRefreshToken) {
      const incomingHash = hashToken(incomingRefreshToken);
      const storedToken = await RefreshToken.findOneAndUpdate(
        { tokenHash: incomingHash, revokedAt: null },
        { revokedAt: new Date() }
      );

      if (storedToken?.familyId) {
        await RefreshToken.updateMany(
          { familyId: storedToken.familyId, revokedAt: null },
          { revokedAt: new Date() }
        );
      }
    }

    res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
    res.clearCookie("uid", getClearCookieOptions());

    return res.status(200).json({
      message: "Logged out successfully",
    });
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE_NAME, getClearCookieOptions());
    res.clearCookie("uid", getClearCookieOptions());
    return res.status(500).json({
      message: "Internal Server Error",
    });
  }
};

export const googleLogin = async (req, res) => {
  try {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({ message: "Google token is required" });
    }

    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: process.env.GOOGLE_CLIENT_ID
    });

    const payload = ticket.getPayload();
    if (!payload?.email || !payload?.email_verified) {
      return res.status(401).json({ message: "Google email is not verified" });
    }

    const { sub: googleId, email, name } = payload;

    let user = await User.findOne({ email });

    if (!user) {
      user = await User.create({
        name,
        email,
        googleId,
        authProvider: "google",
        isVerified: true,
      });
    } else if (!user.googleId) {
      user.googleId = googleId;
      user.authProvider = "google";
      user.isVerified = true;

      await user.save();
    }

    const accessToken = await issueAuthSession(user, res);
    res.clearCookie("uid", getClearCookieOptions());
    res.setHeader("Authorization", `Bearer ${accessToken}`);

    return res.status(200).json({
      token: accessToken,
      accessToken,
      user: formatAuthUser(user),
    });
  } catch (error) {
    console.error("Google auth error:", error);
    return res.status(401).json({ message: "Google authentication failed" });
  }
};

export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const otp = crypto.randomInt(100000, 1000000);
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);

    user.resetOtp = otp;
    user.resetOtpExpiry = otpExpiry;
    await user.save();

    await sendOtpEmail(email, otp);
    res.status(200).json({ message: "OTP sent to your email" });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    const user = await User.findOne({ email });

    if (!user || !user.resetOtp) {
      return res.status(400).json({ message: "Invalid request" });
    }

    if (user.resetOtp !== Number(otp)) {
      return res.status(400).json({ message: "Invalid otp" });
    }

    if (user.resetOtpExpiry < new Date()) {
      return res.status(400).json({ message: "Otp Expired" });
    }

    const resetToken = generateResetToken(user);
    user.resetOtp = undefined;
    user.resetOtpExpiry = undefined;
    await user.save();

    return res.status(200).json({
      message: "Otp Verified",
      resetToken,
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const resetPassword = async (req, res) => {
  try {
    const { resetToken, newPassword } = req.body;

    if (!resetToken || !newPassword) {
      return res.status(400).json({
        message: "Reset token and new password are required",
      });
    }

    const decoded = verifyResetToken(resetToken);
    if (!decoded) {
      return res.status(400).json({
        message: "Invalid or expired reset token",
      });
    }

    const user = await User.findById(decoded._id);

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    user.password = hashedPassword;
    user.resetOtp = undefined;
    user.resetOtpExpiry = undefined;

    await user.save();

    await RefreshToken.updateMany(
      { userId: user._id, revokedAt: null },
      { revokedAt: new Date() }
    );

    res.status(200).json({
      message: "Password reset successful",
    });
  } catch (error) {
    console.error(error);

    return res.status(400).json({
      message: "Invalid reset token",
    });
  }
}


