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
      const validLevels = ["superadmin", "manager", "support"];
      const rawLevel = decoded.adminLevel || "superadmin";
      const adminLevel = validLevels.includes(rawLevel) ? rawLevel : "superadmin";
      const validStatuses = ["active", "inactive", "suspended", "pending"];
      const rawStatus = decoded.status || "active";
      const status = validStatuses.includes(rawStatus) ? rawStatus : "active";
      req.user = {
        id: decoded.id,
        email: decoded.email || null,
        role: decoded.role || "user",
        adminLevel,
        permissions: decoded.permissions || [],
        routes: decoded.routes || [],
        status,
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
    const validLevels = ["superadmin", "manager", "support"];
    const rawLevel = decoded.adminLevel || "superadmin";
    const adminLevel = validLevels.includes(rawLevel) ? rawLevel : "superadmin";
    const validStatuses = ["active", "inactive", "suspended", "pending"];
    const rawStatus = decoded.status || "active";
    const status = validStatuses.includes(rawStatus) ? rawStatus : "active";
    req.user = {
      id: decoded.id,
      email: decoded.email || null,
      role: decoded.role || "user",
      adminLevel,
      permissions: decoded.permissions || [],
      routes: decoded.routes || [],
      status,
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

export const requireAdminLevel = (...levels) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: "Authentication required", code: "NOT_AUTHENTICATED" });
  }
  if (req.user.role !== "admin") {
    return res.status(403).json({ success: false, message: "Admin access required", code: "FORBIDDEN" });
  }
  if (req.user.status !== "active") {
    return res.status(403).json({ success: false, message: `Admin account is ${req.user.status}`, code: "ADMIN_NOT_ACTIVE" });
  }
  if (req.user.adminLevel === "superadmin") return next();
  if (levels.length > 0 && !levels.includes(req.user.adminLevel)) {
    return res.status(403).json({ success: false, message: "Insufficient admin permissions", code: "INSUFFICIENT_LEVEL" });
  }
  next();
};

const LEVEL_PERMISSIONS = {
  manager: ["orders:read", "orders:update", "orders:cancel", "products:create", "products:update", "tracking:read", "tracking:update", "riders:read", "riders:manage", "coupons:create", "coupons:read", "queries:read", "queries:update", "slides:create", "slides:update", "search:manage"],
  support: ["orders:read", "tracking:read", "riders:read", "coupons:read", "queries:read", "queries:update"],
};

export const requirePermission = (...perms) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: "Authentication required", code: "NOT_AUTHENTICATED" });
  }
  if (req.user.role !== "admin") {
    return res.status(403).json({ success: false, message: "Admin access required", code: "FORBIDDEN" });
  }
  if (req.user.status !== "active") {
    return res.status(403).json({ success: false, message: `Admin account is ${req.user.status}`, code: "ADMIN_NOT_ACTIVE" });
  }
  if (req.user.adminLevel === "superadmin") return next();
  const userPerms = req.user.permissions || [];
  if (perms.some(p => userPerms.includes(p))) return next();
  const fallbackPerms = LEVEL_PERMISSIONS[req.user.adminLevel] || [];
  if (perms.some(p => fallbackPerms.includes(p))) return next();
  return res.status(403).json({ success: false, message: "Insufficient permissions", code: "INSUFFICIENT_PERMISSION" });
};
