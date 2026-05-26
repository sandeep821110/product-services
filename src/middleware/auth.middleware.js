import jwt from "jsonwebtoken";
import { logger } from "../utils/logger.js";

const getAccessSecret = () => process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
const getRefreshSecret = () => process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;

const extractAccessToken = (req) => {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith("Bearer ")) return auth.split(" ")[1];
  if (req.cookies?.authToken) return req.cookies.authToken;
  return null;
};

export const authenticate = (req, res, next) => {
  try {
    const accessToken = extractAccessToken(req);

    if (!accessToken) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
        code: "NO_TOKEN",
      });
    }

    try {
      const decoded = jwt.verify(accessToken, getAccessSecret());
      req.user = {
        id: decoded.id,
        email: decoded.email || null,
        role: decoded.role || "user",
      };
      return next();
    } catch (err) {
      if (err.name === "TokenExpiredError") {
        return res.status(401).json({
          success: false,
          message: "Access token expired",
          code: "TOKEN_EXPIRED",
        });
      }
      if (err.name === "JsonWebTokenError") {
        return res.status(401).json({
          success: false,
          message: "Invalid access token",
          code: "INVALID_TOKEN",
        });
      }
      throw err;
    }
  } catch (err) {
    logger.error("Authentication middleware error:", err.message);
    return res.status(500).json({
      success: false,
      message: "Authentication error",
      code: "AUTH_ERROR",
    });
  }
};

export const verifyToken = (req, res, next) => {
  try {
    const token = extractAccessToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        message: "No authorization token provided",
        code: "NO_TOKEN",
      });
    }
    const decoded = jwt.verify(token, getAccessSecret());
    req.user = {
      id: decoded.id,
      email: decoded.email || null,
      role: decoded.role || "user",
    };
    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        message: "Token has expired",
        code: "TOKEN_EXPIRED",
      });
    }
    if (err.name === "JsonWebTokenError") {
      return res.status(401).json({
        success: false,
        message: "Invalid or malformed token",
        code: "INVALID_TOKEN",
      });
    }
    logger.error("Token verification error:", err.message);
    res.status(500).json({
      success: false,
      message: "Authentication error",
      code: "AUTH_ERROR",
    });
  }
};

export const verifyAdmin = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
      code: "NOT_AUTHENTICATED",
    });
  }

  if (req.user.role !== "admin") {
    logger.warn("Admin access denied", {
      path: req.path,
      userId: req.user.id,
      userRole: req.user.role,
    });
    return res.status(403).json({
      success: false,
      message: "Admin access required",
      code: "FORBIDDEN",
    });
  }

  next();
};
