import * as productService from "./src/services/product.service.js";
import * as repo from "./src/repositories/product.repository.js";
import redis from "./src/config/redis.js";
import { publishEvent } from "./src/config/rabbitmq.js";

// Mock dependencies
jest.mock("./src/repositories/product.repository.js");
jest.mock("./src/config/redis.js", () => ({
  get: jest.fn(),
  set: jest.fn(),
  del: jest.fn(),
  smembers: jest.fn(),
  sadd: jest.fn(),
}));
jest.mock("./src/config/rabbitmq.js");

describe("Product Service (Unit)", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe("getProductById", () => {
    it("should return a product from cache if available", async () => {
      const productId = "some-id";
      const cachedProduct = { _id: productId, name: "Cached Product" };
      redis.get.mockResolvedValue(JSON.stringify(cachedProduct));

      const result = await productService.getProductById(productId);

      expect(result).toEqual(cachedProduct);
      expect(redis.get).toHaveBeenCalledWith(`product:${productId}`);
      expect(repo.findById).not.toHaveBeenCalled();
    });

    it("should fetch from repository and set cache if not in cache", async () => {
      const productId = "some-id";
      const dbProduct = { _id: productId, name: "DB Product" };
      redis.get.mockResolvedValue(null);
      repo.findById.mockResolvedValue(dbProduct);

      const result = await productService.getProductById(productId);

      expect(result).toEqual(dbProduct);
      expect(redis.get).toHaveBeenCalledWith(`product:${productId}`);
      expect(repo.findById).toHaveBeenCalledWith(productId);
      expect(redis.set).toHaveBeenCalledWith(`product:${productId}`, JSON.stringify(dbProduct), "EX", 3600);
    });

    it("should throw NotFoundError if product is not found", async () => {
      const productId = "non-existent-id";
      redis.get.mockResolvedValue(null);
      repo.findById.mockResolvedValue(null);

      await expect(productService.getProductById(productId)).rejects.toThrow(`Product with ID ${productId} not found.`);
    });
  });

  describe("createProduct", () => {
    it("should create a product, invalidate list caches, and publish an event", async () => {
      const productData = { name: "New Product", price: 100 };
      const createdProduct = { _id: "new-id", ...productData };
      const listCacheKeys = ["products_list:all", "products_list:category=A"];

      repo.create.mockResolvedValue(createdProduct);
      redis.smembers.mockResolvedValue(listCacheKeys);

      const result = await productService.createProduct(productData);

      expect(result).toEqual(createdProduct);
      expect(repo.create).toHaveBeenCalledWith(productData);

      // Check cache invalidation
      expect(redis.smembers).toHaveBeenCalledWith("products_list_cache_keys");
      expect(redis.del).toHaveBeenCalledWith(expect.arrayContaining([...listCacheKeys, "products_list_cache_keys"]));

      // Check event publishing
      expect(publishEvent).toHaveBeenCalledWith({ type: "PRODUCT_CREATED", product: createdProduct });
    });

    it("should not call redis.del if no list caches exist on create", async () => {
      const productData = { name: "New Product", price: 100 };
      const createdProduct = { _id: "new-id", ...productData };
      repo.create.mockResolvedValue(createdProduct);
      redis.smembers.mockResolvedValue([]); // No list caches

      await productService.createProduct(productData);

      expect(repo.create).toHaveBeenCalledWith(productData);
      expect(redis.smembers).toHaveBeenCalledWith("products_list_cache_keys");
      expect(redis.del).not.toHaveBeenCalled();
      expect(publishEvent).toHaveBeenCalledWith({ type: "PRODUCT_CREATED", product: createdProduct });
    });
  });

  describe("getProducts", () => {
    it("should return products from cache if available", async () => {
      const queryParams = { page: 1, limit: 10 };
      const cachedProducts = [{ name: "Cached Product" }];
      redis.get.mockResolvedValue(JSON.stringify(cachedProducts));

      const result = await productService.getProducts(queryParams);

      expect(result).toEqual(cachedProducts);
      expect(repo.findAll).not.toHaveBeenCalled();
    });

    it("should fetch products from repository and set cache if not in cache", async () => {
      const queryParams = { page: 1, limit: 10 };
      const dbProducts = [{ name: "DB Product" }];
      const cacheKey = "products_list:limit=10&page=1";
      redis.get.mockResolvedValue(null);
      repo.findAll.mockResolvedValue(dbProducts);

      const result = await productService.getProducts(queryParams);

      expect(result).toEqual(dbProducts);
      expect(repo.findAll).toHaveBeenCalledWith(queryParams);
      expect(redis.set).toHaveBeenCalledWith(cacheKey, JSON.stringify(dbProducts), "EX", 300);
      // Cache writes are fire-and-forget; wait a tick for the microtask to run.
      await new Promise(resolve => setImmediate(resolve));
      expect(redis.sadd).toHaveBeenCalledWith("products_list_cache_keys", cacheKey);
    });
  });

  describe("updateProduct", () => {
    it("should update a product, invalidate all caches, and publish an event", async () => {
      const productId = "some-id";
      const updateData = { price: 150 };
      const updatedProduct = { _id: productId, name: "Updated Product", price: 150 };
      const listCacheKeys = ["products_list:all"];

      repo.update.mockResolvedValue(updatedProduct);
      redis.smembers.mockResolvedValue(listCacheKeys);

      const result = await productService.updateProduct(productId, updateData);

      expect(result).toEqual(updatedProduct);
      expect(repo.update).toHaveBeenCalledWith(productId, updateData);

      // Check cache invalidation
      const expectedKeysToDelete = [`product:${productId}`, "products_list_cache_keys", ...listCacheKeys];
      expect(redis.smembers).toHaveBeenCalledWith("products_list_cache_keys");
      expect(redis.del).toHaveBeenCalledWith(expect.arrayContaining(expectedKeysToDelete));

      // Check event publishing
      expect(publishEvent).toHaveBeenCalledWith({ type: "PRODUCT_UPDATED", product: updatedProduct });
    });

    it("should invalidate only product cache on update if no list caches exist", async () => {
      const productId = "some-id";
      const updateData = { price: 150 };
      const updatedProduct = { _id: productId, name: "Updated Product", price: 150 };
      repo.update.mockResolvedValue(updatedProduct);
      redis.smembers.mockResolvedValue([]); // No list caches

      await productService.updateProduct(productId, updateData);

      expect(repo.update).toHaveBeenCalledWith(productId, updateData);
      expect(redis.smembers).toHaveBeenCalledWith("products_list_cache_keys");
      expect(redis.del).toHaveBeenCalledWith([`product:${productId}`]);
      expect(publishEvent).toHaveBeenCalledWith({ type: "PRODUCT_UPDATED", product: updatedProduct });
    });

    it("should throw NotFoundError if product to update is not found", async () => {
      const productId = "non-existent-id";
      repo.update.mockResolvedValue(null);

      await expect(productService.updateProduct(productId, { price: 100 })).rejects.toThrow(
        `Product with ID ${productId} not found.`
      );
    });
  });

  describe("deleteProduct", () => {
    it("should soft delete a product, invalidate product cache, and publish an event", async () => {
      const productId = "some-id";
      const deletedProduct = { _id: productId, isDeleted: true };
      redis.smembers.mockResolvedValue([]); // No list caches

      repo.softDelete.mockResolvedValue(deletedProduct);

      await productService.deleteProduct(productId);

      expect(repo.softDelete).toHaveBeenCalledWith(productId);
      expect(redis.del).toHaveBeenCalledWith([`product:${productId}`]);
      expect(publishEvent).toHaveBeenCalledWith({ type: "PRODUCT_DELETED", id: productId });
    });

    it("should invalidate product and list caches on delete", async () => {
      const productId = "some-id";
      const deletedProduct = { _id: productId, isDeleted: true };
      const listCacheKeys = ["products_list:all"];
      redis.smembers.mockResolvedValue(listCacheKeys);
      repo.softDelete.mockResolvedValue(deletedProduct);

      await productService.deleteProduct(productId);

      const expectedKeysToDelete = [`product:${productId}`, ...listCacheKeys, "products_list_cache_keys"];
      expect(redis.del).toHaveBeenCalledWith(expect.arrayContaining(expectedKeysToDelete));
      expect(redis.del.mock.calls[0][0].length).toBe(expectedKeysToDelete.length);
    });

    it("should throw NotFoundError if product to delete is not found", async () => {
      const productId = "non-existent-id";
      repo.softDelete.mockResolvedValue(null);

      await expect(productService.deleteProduct(productId)).rejects.toThrow(`Product with ID ${productId} not found.`);
    });
  });

  describe("updateStock", () => {
    it("should update stock, invalidate all caches, and publish an event", async () => {
      const productId = "some-id";
      const stockUpdates = [{ size: "M", quantity: 5 }];
      const updatedProduct = { _id: productId, name: "Product with updated stock" };

      repo.updateStock.mockResolvedValue(updatedProduct);
      redis.smembers.mockResolvedValue(["products_list:all"]);

      const result = await productService.updateStock(productId, stockUpdates);

      expect(result).toEqual(updatedProduct);
      expect(repo.updateStock).toHaveBeenCalledWith(productId, stockUpdates);
      const expectedKeysToDelete = [`product:${productId}`, "products_list:all", "products_list_cache_keys"];
      expect(redis.del).toHaveBeenCalledWith(expect.arrayContaining(expectedKeysToDelete));
      expect(publishEvent).toHaveBeenCalledWith({ type: "PRODUCT_STOCK_UPDATED", product: updatedProduct });
    });

    it("should invalidate only product cache on stock update if no list caches exist", async () => {
      const productId = "some-id";
      const stockUpdates = [{ size: "M", quantity: 5 }];
      const updatedProduct = { _id: productId, name: "Product with updated stock" };
      repo.updateStock.mockResolvedValue(updatedProduct);
      redis.smembers.mockResolvedValue([]); // No list caches
      await productService.updateStock(productId, stockUpdates);
      expect(redis.del).toHaveBeenCalledWith([`product:${productId}`]);
    });

    it("should throw NotFoundError if product for stock update is not found", async () => {
      const productId = "non-existent-id";
      repo.updateStock.mockResolvedValue(null);

      await expect(productService.updateStock(productId, [])).rejects.toThrow(
        `Product with ID ${productId} not found for stock update.`
      );
    });
  });
});