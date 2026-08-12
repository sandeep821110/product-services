import request from "supertest";
import createApp from "./src/app.js";
import Product from "./src/models/product.model.js";

const app = createApp();

// Mock middleware that has external dependencies or requires secrets
jest.mock("./src/middleware/auth.middleware.js", () => ({
  verifyToken: (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (authHeader) {
      const token = authHeader.split(" ")[1];
      if (token === "admin-token") {
        req.user = { id: "admin-user-id", role: "admin" };
      } else if (token === "user-token") {
        req.user = { id: "normal-user-id", role: "user" };
      }
    }
    next();
  },
  verifyAdmin: (req, res, next) => {
    if (req.user && req.user.role === "admin") {
      return next();
    }
    return res.status(403).json({ success: false, message: "Admin access required", code: "FORBIDDEN" });
  },
  requirePermission: () => (req, res, next) => {
    if (req.user && req.user.role === "admin") {
      return next();
    }
    return res.status(403).json({ success: false, message: "Admin access required", code: "FORBIDDEN" });
  },
}));

jest.mock("./src/middleware/upload.middleware.js", () => ({
  __esModule: true,
  default: {
    array: () => (req, res, next) => {
      req.files = [{ path: "http://cloudinary.com/mock-image.jpg" }];
      next();
    },
  },
}));

describe("Product API (Integration)", () => {
  const adminToken = "admin-token";
  const userToken = "user-token";

  describe("GET /api/products", () => {
    it("should return an empty array when no products exist", async () => {
      const res = await request(app).get("/api/products");
      expect(res.statusCode).toBe(200);
      expect(res.body.data).toEqual([]);
    });

    it("should return a list of products", async () => {
      await Product.create({
        name: "Test Product",
        price: 10,
        category: "Test",
        subCategory: "SubTest",
        size: [{ size: "S", quantity: 10 }],
      });

      const res = await request(app).get("/api/products");
      expect(res.statusCode).toBe(200);
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].name).toBe("Test Product");
    });
  });

  describe("GET /api/products/:id", () => {
    it("should return a single product if found", async () => {
      const product = await Product.create({
        name: "FindMe Product",
        price: 99,
        category: "Test",
        subCategory: "SubTest",
        size: [{ size: "M", quantity: 1 }],
      });

      const res = await request(app).get(`/api/products/${product._id}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.data.name).toBe("FindMe Product");
    });

    it("should return 404 if product is not found", async () => {
      // A valid MongoDB ObjectId that doesn't exist in the database
      const nonExistentId = "605fe2a2c5e33a001f6f8d8b";
      const res = await request(app).get(`/api/products/${nonExistentId}`);

      expect(res.statusCode).toBe(404);
    });
  });

  describe("POST /api/products", () => {
    const newProductData = {
      name: "New Awesome Product",
      price: 199.99,
      category: "Gadgets",
      subCategory: "Cool Stuff",
      size: [{ size: "One Size", quantity: 50 }],
    };

    it("should return 403 if user is not an admin", async () => {
      const res = await request(app).post("/api/products").set("Authorization", `Bearer ${userToken}`).send(newProductData);

      expect(res.statusCode).toBe(403);
    });

    it("should return 403 if no token is provided", async () => {
      const res = await request(app).post("/api/products").send(newProductData);
      expect(res.statusCode).toBe(403);
    });

    it("should create a product if user is an admin", async () => {
      const res = await request(app).post("/api/products").set("Authorization", `Bearer ${adminToken}`).send(newProductData);

      expect(res.statusCode).toBe(201);
      expect(res.body.data.name).toBe("New Awesome Product");
      expect(res.body.data.price).toBe(199.99);
      expect(res.body.data.discountPrice).toBe(199.99);
      expect(res.body.data.images).toEqual(["http://cloudinary.com/mock-image.jpg"]);

      const productInDb = await Product.findById(res.body.data._id);
      expect(productInDb).not.toBeNull();
    });

    it("should return 400 for invalid data (missing price)", async () => {
      const invalidData = {
        name: "Incomplete Product",
        category: "Gadgets",
        subCategory: "Cool Stuff",
        size: [{ size: "One Size", quantity: 50 }],
      };
      const res = await request(app).post("/api/products").set("Authorization", `Bearer ${adminToken}`).send(invalidData);

      expect(res.statusCode).toBe(400);
      expect(res.body.message).toContain('"price" is required');
    });
  });

  describe("PUT /api/products/:id", () => {
    let product;
    beforeEach(async () => {
      product = await Product.create({
        name: "Updatable Product",
        price: 150,
        category: "Test",
        subCategory: "SubTest",
      });
    });

    it("should return 403 if user is not an admin", async () => {
      const res = await request(app)
        .put(`/api/products/${product._id}`)
        .set("Authorization", `Bearer ${userToken}`)
        .send({ price: 200 });
      expect(res.statusCode).toBe(403);
    });

    it("should update the product if user is an admin", async () => {
      const res = await request(app)
        .put(`/api/products/${product._id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ price: 200, name: "Updated Product Name" });

      expect(res.statusCode).toBe(200);
      expect(res.body.data.price).toBe(200);
      expect(res.body.data.name).toBe("Updated Product Name");

      const productInDb = await Product.findById(product._id);
      expect(productInDb.price).toBe(200);
    });
  });

  describe("DELETE /api/products/:id", () => {
    let product;
    beforeEach(async () => {
      product = await Product.create({
        name: "Deletable Product",
        price: 50,
        category: "Test",
        subCategory: "SubTest",
      });
    });

    it("should return 403 if user is not an admin", async () => {
      const res = await request(app)
        .delete(`/api/products/${product._id}`)
        .set("Authorization", `Bearer ${userToken}`);
      expect(res.statusCode).toBe(403);
    });

    it("should soft delete the product if user is an admin", async () => {
      const res = await request(app)
        .delete(`/api/products/${product._id}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.message).toBe("Product deleted successfully");

      // Verify it doesn't show up in public findById queries after deletion
      const findRes = await request(app).get(`/api/products/${product._id}`);
      expect(findRes.statusCode).toBe(404);
    });
  });
});