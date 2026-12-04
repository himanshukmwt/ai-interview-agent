import crypto from "crypto";
import jwt from "jsonwebtoken";

const ACCESS_TOKEN_EXPIRY=process.env.ACCESS_TOKEN_EXPIRY || "15m";
const REFRESH_TOKEN_EXPIRY=process.env.REFRESH_TOKEN_EXPIRY || "7d";
const RESET_TOKEN_EXPIRY=process.env.RESET_TOKEN_EXPIRY || "10m";
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const REFRESH_COOKIE_NAME = "refreshToken";

const getAccessSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }
  return secret;
};

const getRefreshSecret = () => {
  const secret = process.env.JWT_REFRESH_SECRET || process.env.REFRESH_TOKEN_SECRET;
  if (!secret) {
    throw new Error("JWT_REFRESH_SECRET is not configured");
  }
  return secret;
};

export const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

export const getRefreshCookieOptions = () => {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    maxAge: REFRESH_TOKEN_TTL_MS,
    path: "/",
  };
};

export const getClearCookieOptions = () => {
  const { maxAge, ...options } = getRefreshCookieOptions();
  return options;
};

export function setUser(user) {
  return jwt.sign(
    {
      _id: user._id,
      email: user.email,
      authProvider: user.authProvider,
      type: "access",
    },
    getAccessSecret(),
    {
      expiresIn: ACCESS_TOKEN_EXPIRY,
    }
  );
}

export function getUser(token) {
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, getAccessSecret());
    if (decoded?.type && decoded.type !== "access") {
      return null;
    }
    if (decoded?.purpose) {
      return null;
    }
    return decoded;
  } catch (error) {
    return null;
  }
}

export function generateRefreshToken(user, familyId = crypto.randomUUID()) {
  return jwt.sign(
    {
      _id: user._id,
      familyId,
      jti: crypto.randomUUID(),
      type: "refresh",
    },
    getRefreshSecret(),
    {
      expiresIn: REFRESH_TOKEN_EXPIRY,
    }
  );
}

export function verifyRefreshToken(token) {
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, getRefreshSecret());
    if (decoded?.type !== "refresh" || !decoded?._id || !decoded?.familyId) {
      return null;
    }
    return decoded;
  } catch (error) {
    return null;
  }
}

export function generateResetToken(user) {
  return jwt.sign(
    {
      _id: user._id,
      purpose: "password_reset",
    },
    getAccessSecret(),
    {
      expiresIn:RESET_TOKEN_EXPIRY,
    }
  );
}

export function verifyResetToken(token) {
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, getAccessSecret());
    if (decoded?.purpose !== "password_reset" || !decoded?._id) {
      return null;
    }
    return decoded;
  } catch (error) {
    return null;
  }
}

