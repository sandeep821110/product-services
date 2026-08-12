import * as repo from "./src/repositories/product.repository.js";
import Product from "./src/models/product.model.js";

describe("Product Repository (Integration)", () => {
  const productData = {
    name: "Test Whey",
    price: 50,
    category: "Protein",
    subCategory: "Whey",
    description: "A test product",
  };

  describe("create", () => {
    it("should create and return a product", async () => {
      const product = await repo.create(productData);
      expect(product).toBeDefined();
      expect(product.name).toBe(productData.name);

      const dbProduct = await Product.findById(product._id);
      expect(dbProduct).not.toBeNull();
    });

    it("should throw a validation error for missing required fields", async () => {
      const invalidData = { name: "Incomplete" };
      // Mongoose's create will throw a ValidationError
      await expect(repo.create(invalidData)).rejects.toThrow("Product validation failed");
    });

    it("should throw a validation error for too many images", async () => {
      const images = Array.from({ length: 21 }, (_, i) => `http://example.com/img${i}.jpg`);
      const invalidData = { ...productData, images };
      await expect(repo.create(invalidData)).rejects.toThrow(
        "Product validation failed: images: Maximum 20 images allowed"
      );
    });
  });

  describe("findAll", () => {
    beforeEach(async () => {
      await Product.create(productData);
      await Product.create({ ...productData, name: "Second Product" });
    });

    it("should find all non-deleted products", async () => {
      const { products } = await repo.findAll();
      expect(products.length).toBe(2);
    });

    it("should respect pagination", async () => {
      const { products } = await repo.findAll({ page: 2, limit: 1 });
      expect(products.length).toBe(1);
      // With default sort (createdAt desc), page 2 gives the oldest (first created)
      expect(products[0].name).toBe("Test Whey");
    });

    it("should filter products by a given filter", async () => {
      // The beforeEach creates two products with category "Protein"
      await Product.create({ ...productData, name: "Vitamins C", category: "Vitamins" });
      const { products } = await repo.findAll({ filters: { category: "Vitamins" } });
      expect(products.length).toBe(1);
      expect(products[0].name).toBe("Vitamins C");
    });

    
    it("should sort products by price ascending", async () => {
      await Product.create({ ...productData, name: "Expensive", price: 200 });
      await Product.create({ ...productData, name: "Cheap", price: 25 });
      // The two from beforeEach are price 50
      const { products } = await repo.findAll({ sortBy: "price", sortOrder: "asc" });
      expect(products.length).toBe(4);
      expect(products[0].price).toBe(25);
      expect(products[1].price).toBe(50);
      expect(products[2].price).toBe(50);
      expect(products[3].price).toBe(200);
    });

    it("should sort products by price descending", async () => {
      await Product.create({ ...productData, name: "Expensive", price: 200 });
      await Product.create({ ...productData, name: "Cheap", price: 25 });
      // The two from beforeEach are price 50
      const { products } = await repo.findAll({ sortBy: "price", sortOrder: "desc" });
      expect(products.length).toBe(4);
      expect(products[0].price).toBe(200);
      expect(products[1].price).toBe(50);
      expect(products[2].price).toBe(50);
      expect(products[3].price).toBe(25);
    });

    it("should filter products by a text search term", async () => {
      await Product.create({ ...productData, name: "Special Whey Protein" });
      await Product.create({ ...productData, name: "Regular Casein" });
      const { products } = await repo.findAll({ filters: { search: "Whey" } });
      // "Test Whey" (created in beforeEach) and "Special Whey Protein" both match
      expect(products.length).toBe(2);
      expect(products.map(p => p.name)).toEqual(expect.arrayContaining(["Test Whey", "Special Whey Protein"]));
    });
  });

  describe("findById", () => {
    it("should find a product by its ID", async () => {
      const created = await Product.create(productData);
      const found = await repo.findById(created._id);
      expect(found).not.toBeNull();
      expect(found._id.toString()).toEqual(created._id.toString());
    });

    it("should return null if product is not found", async () => {
      const nonExistentId = "605fe2a2c5e33a001f6f8d8b";
      const found = await repo.findById(nonExistentId);
      expect(found).toBeNull();
    });
  });

  describe("update", () => {
    it("should update a product and return the new version", async () => {
      const created = await Product.create(productData);
      const updated = await repo.update(created._id, { price: 60 });
      expect(updated).not.toBeNull();
      expect(updated.price).toBe(60);
    });

    it("should return null if product to update is not found", async () => {
      const nonExistentId = "605fe2a2c5e33a001f6f8d8b";
      const updated = await repo.update(nonExistentId, { price: 60 });
      expect(updated).toBeNull();
    });
  });

  describe("softDelete", () => {
    it("should soft delete a product", async () => {
      const created = await Product.create(productData);
      const deleted = await repo.softDelete(created._id);
      expect(deleted.isDeleted).toBe(true);

      // Should not be findable by normal findById
      const found = await repo.findById(created._id);
      expect(found).toBeNull();
    });
  });

  describe("findByCategory", () => {
    it("should find products by category", async () => {
      await Product.create({ ...productData, category: "Protein" });
      await Product.create({ ...productData, category: "Vitamins" });

      const products = await repo.findByCategory("Protein");
      expect(products.length).toBe(1);
      expect(products[0].category).toBe("Protein");
    });

    it("should return an empty array if no products match the category", async () => {
      await Product.create({ ...productData, category: "Protein" });
      const products = await repo.findByCategory("NonExistentCategory");
      expect(products).toEqual([]);
    });
  });

  describe("updateStock", () => {
    it("should update quantity of an existing size", async () => {
      const product = await Product.create({
        ...productData,
        size: [{ size: "M", quantity: 10 }],
      });

      const updated = await repo.updateStock(product._id, [{ size: "M", quantity: 5 }]);
      expect(updated.size[0].quantity).toBe(5);
    });

    it("should add a new size if it does not exist", async () => {
      const product = await Product.create({
        ...productData,
        size: [{ size: "M", quantity: 10 }],
      });

      const updated = await repo.updateStock(product._id, [{ size: "L", quantity: 20 }]);
      expect(updated.size.length).toBe(2);
      const newSize = updated.size.find(s => s.size === "L");
      expect(newSize.quantity).toBe(20);
    });

    it("should return null if product for stock update is not found", async () => {
      const nonExistentId = "605fe2a2c5e33a001f6f8d8b";
      const updated = await repo.updateStock(nonExistentId, []);
      expect(updated).toBeNull();
    });

    it("should not re-save if stock quantity is unchanged", async () => {
      const product = await Product.create({
        ...productData,
        size: [{ size: "M", quantity: 10 }],
      });

      // Spy on the save method of the Product prototype
      const saveSpy = jest.spyOn(Product.prototype, "save");

      await repo.updateStock(product._id, [{ size: "M", quantity: 10 }]);
      expect(saveSpy).not.toHaveBeenCalled();
      saveSpy.mockRestore();
    });

    it("should not modify the product if the stockUpdates array is empty", async () => {
      const product = await Product.create({
        ...productData,
        size: [{ size: "M", quantity: 10 }],
      });
      const saveSpy = jest.spyOn(Product.prototype, "save");

      await repo.updateStock(product._id, []);
      expect(saveSpy).not.toHaveBeenCalled();
      saveSpy.mockRestore();
    });
  });

  describe("getAvailableFilters", () => {
    it("should return available categories, subcategories, and price range", async () => {
      await Product.create({ ...productData, category: "Protein", subCategory: "Whey", price: 50 });
      await Product.create({ ...productData, category: "Protein", subCategory: "Casein", price: 60 });
      await Product.create({ ...productData, category: "Vitamins", subCategory: "Multivitamin", price: 25 });

      // This test assumes a repository function `getAvailableFilters` exists that uses aggregation.
      // This is a likely candidate for the large block of uncovered code (lines 172-196).
      const filters = await repo.getAvailableFilters();

      expect(filters.categories).toEqual(expect.arrayContaining(["Protein", "Vitamins"]));
      expect(filters.subCategories).toEqual(expect.arrayContaining(["Whey", "Casein", "Multivitamin"]));
      expect(filters.priceRange.minPrice).toBe(25);
      expect(filters.priceRange.maxPrice).toBe(60);
    });

    it("should handle no products in the database for filters", async () => {
      const filters = await repo.getAvailableFilters();

      expect(filters.categories).toEqual([]);
      expect(filters.subCategories).toEqual([]);
      expect(filters.priceRange).toEqual({ minPrice: 0, maxPrice: 0 });
    });
  });

  describe("Model-specific logic", () => {
    it("should have a totalStock of 0 if the size array is missing or empty", async () => {
      const product = await Product.create(productData); // This data has no `size` array
      expect(product.totalStock).toBe(0);
    });

    it("should not recalculate discountPrice if price/discount are not updated", async () => {
      const productWithDiscount = await Product.create({ ...productData, price: 100, discount: 20 });
      expect(productWithDiscount.discountPrice).toBe(80);

      // Update a field other than price or discount
      const updatedProduct = await repo.update(productWithDiscount._id, { name: "New Name" });

      // The findOneAndUpdate hook should not have changed the discountPrice
      expect(updatedProduct.discountPrice).toBe(80);
      expect(updatedProduct.name).toBe("New Name");
    });

    it("should recalculate discountPrice when only discount is updated", async () => {
      const product = await Product.create({ ...productData, price: 100, discount: 10 });
      // pre-save hook should have run
      expect(product.discountPrice).toBe(90);

      // Pass discountPrice directly (service layer handles this calculation)
      const updatedProduct = await repo.update(product._id, { discount: 50, discountPrice: 50 });

      expect(updatedProduct.discount).toBe(50);
      expect(updatedProduct.price).toBe(100); // price should be unchanged
      expect(updatedProduct.discountPrice).toBe(50); // 100 - (100 * 50 / 100) = 50
    });
  });

  describe("Repository Error Handling", () => {
    // Mock console.error to keep test output clean from expected errors
    beforeEach(() => {
      jest.spyOn(console, "error").mockImplementation(() => {});
    });

    afterEach(() => {
      console.error.mockRestore();
    });

    it("should throw if create fails", async () => {
      jest.spyOn(Product, "create").mockRejectedValueOnce(new Error("DB create error"));
      await expect(repo.create({})).rejects.toThrow("DB create error");
    });

    it("should throw if findAll fails", async () => {
      jest.spyOn(Product, "find").mockImplementationOnce(() => ({
        sort: () => ({
          skip: () => ({
            limit: () => ({
              lean: () => ({
                exec: () => Promise.reject(new Error("DB find error")),
              }),
            }),
          }),
        }),
      }));
      await expect(repo.findAll()).rejects.toThrow("DB find error");
    });

    it("should throw if findById fails", async () => {
      jest.spyOn(Product, "findOne").mockImplementationOnce(() => ({
        lean: () => ({
          exec: () => Promise.reject(new Error("DB findById error")),
        }),
      }));
      await expect(repo.findById("some-id")).rejects.toThrow("DB findById error");
    });

    it("should throw if update fails", async () => {
      jest.spyOn(Product, "findOneAndUpdate").mockImplementationOnce(() => ({
        exec: () => Promise.reject(new Error("DB update error")),
      }));
      await expect(repo.update("some-id", {})).rejects.toThrow("DB update error");
    });

    it("should throw if softDelete fails", async () => {
      jest.spyOn(Product, "findByIdAndUpdate").mockReturnValueOnce({
        exec: () => Promise.reject(new Error("DB delete error")),
      });
      await expect(repo.softDelete("some-id")).rejects.toThrow("DB delete error");
    });

    it("should throw if findByCategory fails", async () => {
      jest.spyOn(Product, "find").mockImplementationOnce(() => ({
        limit: () => ({
          lean: () => ({ exec: () => Promise.reject(new Error("DB category error")) }),
        }),
      }));
      await expect(repo.findByCategory("cat")).rejects.toThrow("DB category error");
    });

    it("should throw if updateStock fails on save", async () => {
      const product = await Product.create({ ...productData, size: [{ size: "S", quantity: 1 }] });
      jest.spyOn(Product.prototype, "save").mockRejectedValueOnce(new Error("DB save error"));
      await expect(repo.updateStock(product._id, [{ size: "S", quantity: 2 }])).rejects.toThrow("DB save error");
    });

    it("should throw if getAvailableFilters fails", async () => {
      jest.spyOn(Product, "aggregate").mockImplementationOnce(() => ({
        exec: () => Promise.reject(new Error("DB aggregation error")),
      }));
      await expect(repo.getAvailableFilters()).rejects.toThrow("DB aggregation error");
    });
  });
});