import { Router } from "express";
import * as productController from "../controllers/product.controller.js";
import * as translateController from "../controllers/translate.controller.js";
import upload from "../middleware/upload.middleware.js";

import { parseMultipartData } from "../middleware/parseMultipartData.middleware.js";
import { validate, productSchema, productUpdateSchema } from "../middleware/validate.js";
// The AUTHENTICATION.md file mentions verifyToken and verifyAdmin middleware for securing endpoints.
import { verifyToken, requirePermission } from "../middleware/auth.middleware.js";
import { requireInternalToken } from "../middleware/internalAuth.middleware.js";


const router = Router();

// Public routes
router.get("/", productController.getProducts);
router.get("/filters", productController.getAvailableFilters);
router.get("/:id", productController.getProductById);
router.post("/translate", translateController.translateText);

// Internal routes (service-to-service, require internal token)
router.post("/internal/stock/deduct", requireInternalToken, productController.internalDeductStock);
router.post("/internal/stock/restore", requireInternalToken, productController.internalRestoreStock);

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
  verifyToken,
  requirePermission("products:update"),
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

router.patch(
  "/:id/rating",
  requireInternalToken,
  productController.updateProductRating
);

export default router;