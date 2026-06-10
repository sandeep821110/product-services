import { Router } from "express";
import * as productController from "../controllers/product.controller.js";
import upload from "../middleware/upload.middleware.js";

import { parseMultipartData } from "../middleware/parseMultipartData.middleware.js";
import { validate, productSchema, productUpdateSchema } from "../middleware/validate.js";
// The AUTHENTICATION.md file mentions verifyToken and verifyAdmin middleware for securing endpoints.
import { verifyToken, verifyAdmin } from "../middleware/auth.middleware.js";


const router = Router();

// Public routes
router.get("/", productController.getProducts);
router.get("/filters", productController.getAvailableFilters);
router.get("/:id", productController.getProductById);

// Admin-protected routes
router.post(
  "/",
  verifyToken,
  verifyAdmin,
  upload.array("images", 10), // 'images' is the field name, 10 is the max number of files
  parseMultipartData,
  validate(productSchema),
  productController.createProduct
);

router.put(
  "/:id",
  verifyToken,
  verifyAdmin,
  upload.array("images", 10),
  parseMultipartData,
  validate(productUpdateSchema),
  productController.updateProduct
);

router.delete(
  "/:id",
  verifyToken,
  verifyAdmin,
  productController.deleteProduct
);

// Route to update stock for specific sizes
router.patch(
  "/:id/stock",
  verifyToken,
  verifyAdmin,
  productController.updateStock
);

// Internal route to decrement stock when orders are placed
router.patch(
  "/:id/stock/decrement",
  productController.decrementStock
);

// Check pincode serviceability for a product
router.get(
  "/:id/pincode/:pincode",
  productController.checkPincode
);

// Update product pincodes (admin only)
router.put(
  "/:id/pincodes",
  verifyToken,
  verifyAdmin,
  productController.updatePincodes
);

export default router;