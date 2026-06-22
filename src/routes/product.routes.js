import { Router } from "express";
import * as productController from "../controllers/product.controller.js";
import upload from "../middleware/upload.middleware.js";

import { parseMultipartData } from "../middleware/parseMultipartData.middleware.js";
import { validate, productSchema, productUpdateSchema } from "../middleware/validate.js";
// The AUTHENTICATION.md file mentions verifyToken and verifyAdmin middleware for securing endpoints.
import { verifyToken, requirePermission } from "../middleware/auth.middleware.js";


const router = Router();

// Public routes
router.get("/", productController.getProducts);
router.get("/filters", productController.getAvailableFilters);
router.get("/:id", productController.getProductById);

router.post(
  "/",
  verifyToken,
  requirePermission("products:create"),
  upload.array("images", 10),
  parseMultipartData,
  validate(productSchema),
  productController.createProduct
);

router.put(
  "/:id",
  verifyToken,
  requirePermission("products:update"),
  upload.array("images", 10),
  parseMultipartData,
  validate(productUpdateSchema),
  productController.updateProduct
);

router.delete(
  "/:id",
  verifyToken,
  requirePermission("products:delete"),
  productController.deleteProduct
);

router.patch(
  "/:id/stock",
  verifyToken,
  requirePermission("products:update"),
  productController.updateStock
);

router.patch(
  "/:id/stock/decrement",
  productController.decrementStock
);

router.get(
  "/:id/pincode/:pincode",
  productController.checkPincode
);

router.put(
  "/:id/pincodes",
  verifyToken,
  requirePermission("products:update"),
  productController.updatePincodes
);

export default router;