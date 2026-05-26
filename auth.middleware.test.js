import jwt from "jsonwebtoken";
import { authenticate, verifyToken, verifyAdmin } from "./src/middleware/auth.middleware.js";

jest.mock("./src/utils/logger.js", () => ({
  logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn(), debug: jest.fn() },
}));

const JWT_SECRET = "test-secret";
const JWT_REFRESH_SECRET = "test-refresh-secret";
const ORIGINAL_JWT_SECRET = process.env.JWT_SECRET;
const ORIGINAL_JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;
const ORIGINAL_JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN;
const ORIGINAL_JWT_EXPIRES_MS = process.env.JWT_EXPIRES_MS;

beforeAll(() => {
  process.env.JWT_SECRET = JWT_SECRET;
  process.env.JWT_REFRESH_SECRET = JWT_REFRESH_SECRET;
  process.env.JWT_EXPIRES_IN = "15m";
  process.env.JWT_EXPIRES_MS = "900000";
});

afterAll(() => {
  process.env.JWT_SECRET = ORIGINAL_JWT_SECRET;
  process.env.JWT_REFRESH_SECRET = ORIGINAL_JWT_REFRESH_SECRET;
  process.env.JWT_EXPIRES_IN = ORIGINAL_JWT_EXPIRES_IN;
  process.env.JWT_EXPIRES_MS = ORIGINAL_JWT_EXPIRES_MS;
});

const validToken = jwt.sign({ id: "user1", role: "admin" }, JWT_SECRET, { expiresIn: "15m" });
const expiredToken = jwt.sign({ id: "user1", role: "admin" }, JWT_SECRET, { expiresIn: "0s" });
const validRefreshToken = jwt.sign({ id: "user1", role: "admin" }, JWT_REFRESH_SECRET, { expiresIn: "7d" });

let req, res, next;

beforeEach(() => {
  req = { headers: {}, cookies: {}, path: "/test", method: "GET" };
  res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
    cookie: jest.fn().mockReturnThis(),
    setHeader: jest.fn(),
  };
  next = jest.fn();
});

describe("verifyToken", () => {
  it("should return 401 if no token is provided", () => {
    verifyToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false, message: "No authorization token provided", code: "NO_TOKEN",
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("should set req.user and call next() for a valid Bearer token", () => {
    req.headers.authorization = `Bearer ${validToken}`;
    verifyToken(req, res, next);
    expect(req.user).toMatchObject({ id: "user1", role: "admin" });
    expect(next).toHaveBeenCalled();
  });

  it("should set req.user and call next() for a valid cookie token", () => {
    req.cookies.accessToken = validToken;
    verifyToken(req, res, next);
    expect(req.user).toMatchObject({ id: "user1", role: "admin" });
    expect(next).toHaveBeenCalled();
  });

  it("should return 401 if token is expired", () => {
    req.headers.authorization = `Bearer ${expiredToken}`;
    verifyToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false, message: "Token has expired", code: "TOKEN_EXPIRED",
    });
  });

  it("should return 401 if token is malformed", () => {
    req.headers.authorization = "Bearer invalid-token";
    verifyToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false, message: "Invalid or malformed token", code: "INVALID_TOKEN",
    });
  });

  it("should return 401 if Authorization header has no Bearer scheme", () => {
    req.headers.authorization = `Basic ${validToken}`;
    verifyToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false, message: "No authorization token provided", code: "NO_TOKEN",
    });
  });

  it("should return 500 on unexpected JWT error", () => {
    jest.spyOn(jwt, "verify").mockImplementationOnce(() => {
      throw new Error("Unexpected crypto failure");
    });
    req.headers.authorization = `Bearer ${validToken}`;
    verifyToken(req, res, next);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false, message: "Authentication error", code: "AUTH_ERROR",
    });
  });
});

describe("verifyAdmin", () => {
  it("should return 401 if req.user is missing", () => {
    verifyAdmin(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false, message: "Authentication required", code: "NOT_AUTHENTICATED",
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("should return 403 if user role is not admin", () => {
    req.user = { id: "user1", role: "user" };
    verifyAdmin(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      success: false, message: "Admin access required", code: "FORBIDDEN",
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("should call next() if user is admin", () => {
    req.user = { id: "user1", role: "admin" };
    verifyAdmin(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  it("should return 500 if an error is thrown", () => {
    req.user = { id: "user1", role: "admin" };
    const error = new Error("Unexpected");
    next = jest.fn(() => { throw error; });
    verifyAdmin(req, res, next);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false, message: "Authorization error", code: "AUTH_ERROR",
    });
  });
});

describe("authenticate", () => {
  it("should call next() if a valid access token is in Authorization header", () => {
    req.headers.authorization = `Bearer ${validToken}`;
    authenticate(req, res, next);
    expect(req.user).toMatchObject({ id: "user1", role: "admin" });
    expect(next).toHaveBeenCalled();
  });

  it("should call next() if a valid access token is in cookies", () => {
    req.cookies.accessToken = validToken;
    authenticate(req, res, next);
    expect(req.user).toMatchObject({ id: "user1", role: "admin" });
    expect(next).toHaveBeenCalled();
  });

  it("should return 401 if access token is malformed and no refresh token", () => {
    req.headers.authorization = "Bearer bad-token";
    authenticate(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false, message: "Invalid or malformed access token", code: "INVALID_TOKEN",
    });
  });

  it("should return 401 if no token is provided at all", () => {
    authenticate(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false, message: "Authentication required", code: "NO_TOKEN",
    });
  });

  it("should issue a new access token via refresh token when access token is expired", () => {
    req.headers.authorization = `Bearer ${expiredToken}`;
    req.cookies.refreshToken = validRefreshToken;
    authenticate(req, res, next);
    expect(res.cookie).toHaveBeenCalledWith("accessToken", expect.any(String), expect.objectContaining({
      httpOnly: true, sameSite: "strict",
    }));
    expect(res.setHeader).toHaveBeenCalledWith("x-access-token", expect.any(String));
    expect(req.user).toMatchObject({ id: "user1", role: "admin" });
    expect(next).toHaveBeenCalled();
  });

  it("should return 401 if refresh token is expired", () => {
    const expiredRefresh = jwt.sign({ id: "user1", role: "admin" }, JWT_REFRESH_SECRET, { expiresIn: "0s" });
    req.headers.authorization = `Bearer ${expiredToken}`;
    req.cookies.refreshToken = expiredRefresh;
    authenticate(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false, message: "Refresh token expired", code: "REFRESH_EXPIRED",
    });
  });

  it("should return 401 if refresh token is invalid", () => {
    req.headers.authorization = `Bearer ${expiredToken}`;
    req.cookies.refreshToken = "invalid-refresh";
    authenticate(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false, message: "Invalid refresh token", code: "INVALID_REFRESH",
    });
  });

  it("should fall back to refreshToken cookie key if refreshToken is not set", () => {
    req.headers.authorization = `Bearer ${expiredToken}`;
    req.cookies.refresh_token = validRefreshToken;
    authenticate(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.user).toMatchObject({ id: "user1", role: "admin" });
  });

  it("should return 500 on unexpected error", () => {
    req.headers.authorization = `Bearer ${validToken}`;
    next = jest.fn(() => { throw new Error("crash"); });
    authenticate(req, res, next);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false, message: "Authentication error", code: "AUTH_ERROR",
    });
  });
});
