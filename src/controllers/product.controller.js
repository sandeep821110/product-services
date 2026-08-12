import * as productService from "../services/product.service.js";
import {
  validateProductCreate,
  validateProductUpdate,
} from "../utils/validators.js";

export const createProduct = async (req, res, next) => {
  try {
    const { error, value } = validateProductCreate(req.body);
    if (error) {
      return next(error);
    }
    const product = await productService.createProduct(value);
    res.status(201).json({
      success: true,
      message: "Product created successfully",
      data: product,
    });
  } catch (err) {
    next(err);
  }
};

const ALLOWED_FILTERS = [
  "search",
  "size",
  "category",
  "subCategory",
  "brand",
  "bestseller",
  "isShown",
  "rating",
  "minPrice",
  "maxPrice",
  "productCode",
];

const ALLOWED_SORT_FIELDS = [
  "createdAt",
  "price",
  "discountPrice",
  "rating",
  "name",
];

const MAX_LIMIT = 100;

const sanitizeFilters = (rawFilters) => {
  const filters = {};
  for (const key of Object.keys(rawFilters)) {
    if (!ALLOWED_FILTERS.includes(key)) continue;
    const value = rawFilters[key];
    if (
      value === null ||
      typeof value === "object" ||
      typeof value === "string" && value.startsWith("$")
    ) {
      continue;
    }
    filters[key] = value;
  }
  return filters;
};

export const getProducts = async (req, res, next) => {
  try {
    const { page, limit, sortBy, sortOrder, ...rawFilters } = req.query;
    const options = {
      page: Math.max(parseInt(page, 10) || 1, 1),
      limit: Math.min(Math.max(parseInt(limit, 10) || 10, 1), MAX_LIMIT),
      filters: sanitizeFilters(rawFilters),
    };
    if (sortBy !== undefined && ALLOWED_SORT_FIELDS.includes(sortBy)) {
      options.sortBy = sortBy;
    }
    if (sortOrder === "asc" || sortOrder === "desc") {
      options.sortOrder = sortOrder;
    }
    const result = await productService.getProducts(options);
    res.status(200).json({
      success: true,
      data: result.products,
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getProductById = async (req, res, next) => {
  try {
    const product = await productService.getProductById(req.params.id);
    res.status(200).json({ success: true, data: product });
  } catch (err) {
    next(err);
  }
};

export const updateProduct = async (req, res, next) => {
  try {
    const { error, value } = validateProductUpdate(req.body);
    if (error) {
      return next(error);
    }
    const product = await productService.updateProduct(req.params.id, value);
    res.status(200).json({
      success: true,
      message: "Product updated successfully",
      data: product,
    });
  } catch (err) {
    next(err);
  }
};

export const getAvailableFilters = async (req, res, next) => {
  try {
    const filters = await productService.getAvailableFilters();
    res.status(200).json({ success: true, data: filters });
  } catch (err) {
    next(err);
  }
};

export const getProductsByCategory = async (req, res, next) => {
  try {
    const { category } = req.params;
    const products = await productService.getProductsByCategory(category);
    res.status(200).json({ success: true, data: products });
  } catch (err) {
    next(err);
  }
};

export const updateStock = async (req, res, next) => {
  try {
    const { id } = req.params;
    const stockUpdates = req.body; // Expects an array: [{ size: "M", quantity: 10 }]

    // Basic validation
    if (!Array.isArray(stockUpdates) || stockUpdates.some(item => !item.size || typeof item.quantity !== 'number' || item.quantity < 0)) {
      return res.status(400).json({ success: false, message: "Invalid input. Expected an array of objects with 'size' and 'quantity'." });
    }

    const product = await productService.updateStock(id, stockUpdates);
    res.status(200).json({
      success: true,
      message: "Product stock updated successfully",
      data: product,
    });
  } catch (err) {
    next(err);
  }
};

export const decrementStock = async (req, res, next) => {
  try {
    const { id } = req.params;
    const stockDecrements = req.body;

    if (!Array.isArray(stockDecrements) || stockDecrements.some(item => !item.size || typeof item.quantity !== 'number' || item.quantity <= 0)) {
      return res.status(400).json({ success: false, message: "Invalid input. Expected an array of objects with 'size' and a positive 'quantity'." });
    }

    const product = await productService.decrementStock(id, stockDecrements);
    res.status(200).json({
      success: true,
      message: "Product stock decremented successfully",
      data: product,
    });
  } catch (err) {
    next(err);
  }
};

export const internalDeductStock = async (req, res, next) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "items array is required" });
    }
    const result = await productService.deductOrderStock(items);
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

export const internalRestoreStock = async (req, res, next) => {
  try {
    const { items } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "items array is required" });
    }
    const result = await productService.restoreOrderStock(items);
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
};

export const deleteProduct = async (req, res, next) => {
  try {
    await productService.deleteProduct(req.params.id);
    res.status(200).json({
      success: true,
      message: "Product deleted successfully",
    });
  } catch (err) {
    next(err);
  }
};

export const checkPincode = async (req, res, next) => {
  try {
    const { id, pincode } = req.params;
    const result = await productService.checkPincodeServiceability(id, pincode);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

export const updatePincodes = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { pincodes, pincodeDiscount } = req.body;
    const product = await productService.updatePincodes(id, pincodes, pincodeDiscount);
    res.status(200).json({
      success: true,
      message: "Product pincodes updated successfully",
      data: product,
    });
  } catch (err) {
    next(err);
  }
};

export const updateProductRating = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { rating, reviewCount } = req.body;
    if (rating === undefined) {
      return res.status(400).json({ success: false, message: "rating is required" });
    }
    const product = await productService.updateProductRating(id, rating, reviewCount);
    res.status(200).json({
      success: true,
      message: "Product rating updated successfully",
      data: product,
    });
  } catch (err) {
    next(err);
  }
};