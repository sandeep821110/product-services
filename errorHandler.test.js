import errorHandler from "./src/middleware/errorHandler.js";
import { logger } from "./src/utils/logger.js";

// Mock the logger to prevent console output during tests and to spy on it.
jest.mock("./src/utils/logger.js", () => ({
  logger: {
    error: jest.fn(),
  },
}));

describe("Error Handler Middleware", () => {
  let mockRequest;
  let mockResponse;
  let nextFunction;

  beforeEach(() => {
    mockRequest = {};
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
      headersSent: false,
    };
    nextFunction = jest.fn();
    // Clear mock history before each test
    logger.error.mockClear();
  });

  it("should call next if headers are already sent", () => {
    mockResponse.headersSent = true;
    const error = new Error("Something went wrong");
    errorHandler(error, mockRequest, mockResponse, nextFunction);
    expect(nextFunction).toHaveBeenCalledWith(error);
    expect(mockResponse.status).not.toHaveBeenCalled();
  });

  it("should handle Joi validation errors (400)", () => {
    const error = new Error("Validation failed");
    error.isJoi = true;
    error.details = [{ message: "Name is required" }];
    errorHandler(error, mockRequest, mockResponse, nextFunction);
    expect(mockResponse.status).toHaveBeenCalledWith(400);
    expect(mockResponse.json).toHaveBeenCalledWith({
      success: false,
      message: "Name is required",
      code: "VALIDATION_ERROR",
      details: ["Name is required"],
    });
  });

  it("should handle Mongoose validation errors (400)", () => {
    const error = new Error("Product validation failed");
    error.name = "ValidationError";
    error.errors = { name: { message: "Product name is required" } };
    errorHandler(error, mockRequest, mockResponse, nextFunction);
    expect(mockResponse.status).toHaveBeenCalledWith(400);
    expect(mockResponse.json).toHaveBeenCalledWith({
      success: false,
      message: "Validation failed",
      code: "VALIDATION_ERROR",
      details: ["Product name is required"],
    });
  });

  it("should handle Mongoose CastErrors (400)", () => {
    const error = new Error("Invalid ID");
    error.name = "CastError";
    error.path = "_id";
    errorHandler(error, mockRequest, mockResponse, nextFunction);
    expect(mockResponse.status).toHaveBeenCalledWith(400);
    expect(mockResponse.json).toHaveBeenCalledWith({
      success: false,
      message: "Invalid ID format",
      code: "INVALID_ID",
    });
  });

  it("should handle JWT TokenExpiredError (401)", () => {
    const error = new Error("Token expired");
    error.name = "TokenExpiredError";
    errorHandler(error, mockRequest, mockResponse, nextFunction);
    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(mockResponse.json).toHaveBeenCalledWith({
      success: false,
      message: "Token expired",
      code: "TOKEN_EXPIRED",
    });
  });

  it("should handle JWT JsonWebTokenError (401)", () => {
    const error = new Error("Invalid token");
    error.name = "JsonWebTokenError";
    errorHandler(error, mockRequest, mockResponse, nextFunction);
    expect(mockResponse.status).toHaveBeenCalledWith(401);
    expect(mockResponse.json).toHaveBeenCalledWith({
      success: false,
      message: "Invalid token",
      code: "INVALID_TOKEN",
    });
  });

  it("should handle custom NotFoundError (404)", () => {
    const error = new Error("Product not found");
    error.name = "NotFoundError";
    errorHandler(error, mockRequest, mockResponse, nextFunction);
    expect(mockResponse.status).toHaveBeenCalledWith(404);
    expect(mockResponse.json).toHaveBeenCalledWith({
      success: false,
      message: "Product not found",
      code: "NOT_FOUND",
    });
  });

  it("should handle MongoDB duplicate key error (409)", () => {
    const error = new Error("Duplicate key");
    error.code = 11000;
    error.keyPattern = { name: 1 };
    errorHandler(error, mockRequest, mockResponse, nextFunction);
    expect(mockResponse.status).toHaveBeenCalledWith(409);
    expect(mockResponse.json).toHaveBeenCalledWith({
      success: false,
      message: "name already exists",
      code: "DUPLICATE_ENTRY",
      field: "name",
    });
  });

  it("should handle generic errors with a 500 status", () => {
    const error = new Error("A generic server error");
    // In non-production env, the error message should be passed through
    errorHandler(error, mockRequest, mockResponse, nextFunction);
    expect(logger.error).toHaveBeenCalled();
    expect(mockResponse.status).toHaveBeenCalledWith(500);
    expect(mockResponse.json).toHaveBeenCalledWith({
      success: false,
      message: "A generic server error",
      code: "INTERNAL_ERROR",
    });
  });

  it("should hide error message in production for generic errors", () => {
    const originalNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";

    const error = new Error("A sensitive server error");
    errorHandler(error, mockRequest, mockResponse, nextFunction);

    expect(logger.error).toHaveBeenCalled();
    expect(mockResponse.status).toHaveBeenCalledWith(500);
    expect(mockResponse.json).toHaveBeenCalledWith({
      success: false,
      message: "An internal server error occurred",
      code: "INTERNAL_ERROR",
    });

    process.env.NODE_ENV = originalNodeEnv; // Restore original NODE_ENV
  });
});