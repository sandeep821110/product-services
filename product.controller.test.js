import * as controller from "./src/controllers/product.controller.js";
import * as service from "./src/services/product.service.js";
import * as validator from "./src/utils/validators.js";

// Mock the service and validator modules
jest.mock("./src/services/product.service.js");
jest.mock("./src/utils/validators.js");

describe("Product Controller (Unit)", () => {
  let req;
  let res;
  let next;

  beforeEach(() => {
    // Reset mocks before each test
    jest.clearAllMocks();

    req = { params: {}, body: {}, query: {} };
    res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };
    next = jest.fn();

    // Default mock validation to pass
    validator.validateProductCreate.mockReturnValue({ error: null, value: { name: "Test" } });
    validator.validateProductUpdate.mockReturnValue({ error: null, value: { name: "Updated" } });
  });

  describe("createProduct", () => {
    it("should return 400 if validation fails", async () => {
      const validationError = { isJoi: true, details: [{ message: "Name is required" }] };
      validator.validateProductCreate.mockReturnValue({ error: validationError });
      await controller.createProduct(req, res, next);
      expect(next).toHaveBeenCalledWith(validationError);
    });

    it("should call next with error if service fails", async () => {
      const serviceError = new Error("Service failed");
      service.createProduct.mockRejectedValue(serviceError);
      await controller.createProduct(req, res, next);
      expect(next).toHaveBeenCalledWith(serviceError);
    });
  });

  describe("getProducts", () => {
    it("should call the service with parsed query options and return products", async () => {
      req.query = { page: "2", limit: "5", sortBy: "price" };
      const mockProducts = [{ name: "Product 1" }];
      const mockResult = {
        products: mockProducts,
        total: 1,
        page: 2,
        limit: 5,
        totalPages: 1,
      };
      service.getProducts.mockResolvedValue(mockResult);

      await controller.getProducts(req, res, next);

      expect(service.getProducts).toHaveBeenCalledWith({ page: 2, limit: 5, sortBy: "price", filters: {} });
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockProducts,
        pagination: { page: 2, limit: 5, total: 1, totalPages: 1 },
      });
    });

    it("should call next with error if service fails", async () => {
      const serviceError = new Error("Database connection lost");
      service.getProducts.mockRejectedValue(serviceError);

      await controller.getProducts(req, res, next);
      expect(next).toHaveBeenCalledWith(serviceError);
    });
  });

  describe("getProducts with filters", () => {
    it("should call the service with filters from the query", async () => {
      req.query = { page: "1", limit: "10", category: "Protein" };
      service.getProducts.mockResolvedValue([]);
      await controller.getProducts(req, res, next);
      expect(service.getProducts).toHaveBeenCalledWith(expect.objectContaining({
        filters: { category: "Protein" }
      }));
    });
  });

  describe("getProductById", () => {
    it("should call next with error if service throws NotFoundError", async () => {
      req.params.id = "non-existent-id";
      const notFoundError = new Error("Not Found");
      notFoundError.name = "NotFoundError";
      service.getProductById.mockRejectedValue(notFoundError);
      await controller.getProductById(req, res, next);
      expect(next).toHaveBeenCalledWith(notFoundError);
    });
  });

  describe("updateProduct", () => {
    it("should return 400 if validation fails", async () => {
      req.params.id = "some-id";
      const validationError = { isJoi: true, details: [{ message: "Invalid field" }] };
      validator.validateProductUpdate.mockReturnValue({ error: validationError });
      await controller.updateProduct(req, res, next);
      expect(next).toHaveBeenCalledWith(validationError);
    });

    it("should call next with error if service fails", async () => {
      req.params.id = "some-id";
      const serviceError = new Error("Service failed");
      service.updateProduct.mockRejectedValue(serviceError);
      await controller.updateProduct(req, res, next);
      expect(next).toHaveBeenCalledWith(serviceError);
    });
  });

  describe("deleteProduct", () => {
    it("should call next with error if service fails", async () => {
      req.params.id = "some-id";
      const serviceError = new Error("Service failed");
      service.deleteProduct.mockRejectedValue(serviceError);
      await controller.deleteProduct(req, res, next);
      expect(next).toHaveBeenCalledWith(serviceError);
    });
  });

  describe("updateStock", () => {
    it("should update stock and return the product", async () => {
      req.params.id = "some-id";
      req.body = [{ size: "M", quantity: 10 }];
      const mockProduct = { _id: "some-id", size: [{ size: "M", quantity: 10 }] };
      service.updateStock.mockResolvedValue(mockProduct);
      await controller.updateStock(req, res, next);
      expect(service.updateStock).toHaveBeenCalledWith("some-id", [{ size: "M", quantity: 10 }]);
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        message: "Product stock updated successfully",
        data: mockProduct,
      });
    });

    it("should call next with error if service fails", async () => {
      req.params.id = "some-id";
      req.body = [{ size: "M", quantity: 10 }];
      const serviceError = new Error("Service failed");
      service.updateStock.mockRejectedValue(serviceError);
      await controller.updateStock(req, res, next);
      expect(next).toHaveBeenCalledWith(serviceError);
    });

    it("should return 400 if updates are not an array", async () => {
      req.params.id = "some-id";
      req.body = "not-an-array";
      await controller.updateStock(req, res, next);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ success: false, message: "Invalid input. Expected an array of objects with 'size' and 'quantity'." });
    });

    it("should return 400 if updates array contains invalid items", async () => {
      req.params.id = "some-id";
      // Array contains an object missing 'quantity'
      req.body = [{ size: "M" }];
      await controller.updateStock(req, res, next);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: "Invalid input. Expected an array of objects with 'size' and 'quantity'.",
      });
    });
  });

  describe("getProductsByCategory", () => {
    it("should return products for a given category", async () => {
      req.params.category = "Protein";
      const mockProducts = [{ name: "Whey", category: "Protein" }];
      service.getProductsByCategory = jest.fn().mockResolvedValue(mockProducts);
      await controller.getProductsByCategory(req, res, next);
      expect(service.getProductsByCategory).toHaveBeenCalledWith("Protein");
      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({ success: true, data: mockProducts });
    });

    it("should call next with error if service fails", async () => {
      req.params.category = "some-category";
      const serviceError = new Error("Service failed");
      // Assuming getProductsByCategory exists in the service
      service.getProductsByCategory = jest.fn().mockRejectedValue(serviceError);
      await controller.getProductsByCategory(req, res, next);
      expect(next).toHaveBeenCalledWith(serviceError);
    });
  });
});