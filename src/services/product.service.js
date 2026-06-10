import * as repo from "../repositories/product.repository.js";
import redis from "../config/redis.js";
import { publishEvent } from "../config/rabbitmq.js";
import { logger } from "../utils/logger.js";
import axios from "axios";

// A simple custom error for semantic purposes in the service layer.
class NotFoundError extends Error {
  constructor(message) {
    super(message);
    this.name = "NotFoundError";
  }
}

const PRODUCTS_LIST_CACHE_PREFIX = "products_list";
const PRODUCT_DETAIL_CACHE_PREFIX = "product";
const PRODUCTS_LIST_CACHE_SET = "products_list_cache_keys";

const CACHE_TIMEOUT = 3000;

const redisSafe = async (fn, fallback = null) => {
  try {
    return await Promise.race([
      fn(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Redis timeout")), CACHE_TIMEOUT)),
    ]);
  } catch (err) {
    logger.warn(`Redis operation skipped: ${err.message}`);
    return fallback;
  }
};

const invalidateCaches = async (productId) => {
  await redisSafe(async () => {
    const listCacheKeys = await redis.smembers(PRODUCTS_LIST_CACHE_SET);
    const keysToDelete = [];

    if (productId) {
      keysToDelete.push(`${PRODUCT_DETAIL_CACHE_PREFIX}:${productId}`);
    }

    if (listCacheKeys && listCacheKeys.length > 0) {
      keysToDelete.push(...listCacheKeys, PRODUCTS_LIST_CACHE_SET);
    }

    if (keysToDelete.length > 0) {
      await redis.del(keysToDelete);
    }
  });
};

const fireAndForget = (fn) => {
  fn().catch((err) => logger.warn(`Background task failed: ${err.message}`));
};

// Helper to generate a unique cache key for list queries.
const generateListCacheKey = (queryParams = {}) => {
  const sortedKeys = Object.keys(queryParams).sort();
  if (sortedKeys.length === 0) return `${PRODUCTS_LIST_CACHE_PREFIX}:all`;
  const queryString = sortedKeys
    .map((key) => `${key}=${JSON.stringify(queryParams[key])}`)
    .join("&");
  return `${PRODUCTS_LIST_CACHE_PREFIX}:${queryString}`;
};

export const createProduct = async (data) => {
  const product = await repo.create(data);

  await Promise.all([
    invalidateCaches().catch(err => logger.warn(`Cache invalidation failed: ${err.message}`)),
    publishEvent({ type: "PRODUCT_CREATED", product }).catch(() => {}),
  ]);

  return product;
};

export const getProducts = async (queryParams) => {
  const cacheKey = generateListCacheKey(queryParams);
  const cache = await redisSafe(() => redis.get(cacheKey));
  if (cache) return JSON.parse(cache);

  const products = await repo.findAll(queryParams);

  fireAndForget(async () => {
    await redisSafe(() => redis.set(cacheKey, JSON.stringify(products), "EX", 300));
    await redisSafe(() => redis.sadd(PRODUCTS_LIST_CACHE_SET, cacheKey));
  });
  return products;
};

export const getProductById = async (id) => {
  const cacheKey = `${PRODUCT_DETAIL_CACHE_PREFIX}:${id}`;
  const cache = await redisSafe(() => redis.get(cacheKey));
  if (cache) return JSON.parse(cache);

  const product = await repo.findById(id);
  if (!product) {
    throw new NotFoundError(`Product with ID ${id} not found.`);
  }

  fireAndForget(async () => {
    await redisSafe(() => redis.set(cacheKey, JSON.stringify(product), "EX", 60));
  });
  return product;
};

export const updateProduct = async (id, data) => {
  if (data.price !== undefined || data.discount !== undefined) {
    const existing = await repo.findById(id);
    if (existing) {
      const price = data.price !== undefined ? data.price : existing.price;
      const discount = data.discount !== undefined ? data.discount : existing.discount;
      data.discountPrice = Math.round(price - (price * (discount || 0)) / 100);
    }
  }
  const updatedProduct = await repo.update(id, data);

  if (!updatedProduct) {
    throw new NotFoundError(`Product with ID ${id} not found.`);
  }

  await Promise.all([
    invalidateCaches(id).catch(err => logger.warn(`Cache invalidation failed: ${err.message}`)),
    publishEvent({ type: "PRODUCT_UPDATED", product: updatedProduct }).catch(() => {}),
  ]);

  return updatedProduct;
};

export const deleteProduct = async (id) => {
  const product = await repo.softDelete(id);

  if (!product) {
    throw new NotFoundError(`Product with ID ${id} not found.`);
  }

  await Promise.all([
    invalidateCaches(id).catch(err => logger.warn(`Cache invalidation failed: ${err.message}`)),
    publishEvent({ type: "PRODUCT_DELETED", id }).catch(() => {}),
  ]);

  return product;
};

export const decrementStock = async (productId, stockDecrements) => {
  const updatedProduct = await repo.decrementStock(productId, stockDecrements);

  if (!updatedProduct) {
    throw new NotFoundError(`Product with ID ${productId} not found for stock decrement.`);
  }

  await invalidateCaches(productId).catch(err => logger.warn(`Cache invalidation failed: ${err.message}`));
  return updatedProduct;
};

export const getAvailableFilters = async () => {
  return repo.getAvailableFilters();
};

export const updateStock = async (productId, stockUpdates) => {
  const updatedProduct = await repo.updateStock(productId, stockUpdates);

  if (!updatedProduct) {
    throw new NotFoundError(`Product with ID ${productId} not found for stock update.`);
  }

  await Promise.all([
    invalidateCaches(productId).catch(err => logger.warn(`Cache invalidation failed: ${err.message}`)),
    publishEvent({ type: "PRODUCT_STOCK_UPDATED", product: updatedProduct }).catch(() => {}),
  ]);

  return updatedProduct;
};

export const checkPincodeServiceability = async (productId, pincode) => {
  const product = await repo.findById(productId);
  if (!product) {
    throw new NotFoundError(`Product with ID ${productId} not found.`);
  }

  // Check if pincode exists in the master pincode database
  let pincodeInDb = false;
  let pincodeServiceAvailable = true;
  try {
    const pincodeServiceUrl = process.env.PINCODE_SERVICE_URL || "http://localhost:5005";
    const response = await axios.get(`${pincodeServiceUrl}/api/pincodes/${pincode}`, {
      timeout: 3000,
      validateStatus: (status) => status === 200 || status === 404,
    });
    pincodeInDb = response.status === 200;
  } catch (err) {
    if (err.response?.status === 404) {
      pincodeInDb = false;
    } else {
      logger.warn(`Pincode service unavailable: ${err.message}, falling back to product-level check`);
      pincodeServiceAvailable = false;
    }
  }

  // Also check product-level pincode restrictions (if configured, only those pincodes are allowed)
  const productPincodes = product.pincodes || [];
  const inProductPincodes = productPincodes.length === 0 || productPincodes.includes(pincode);

  // If pincode-service is unavailable, fall back to product-level check only
  const isServiceable = pincodeServiceAvailable ? pincodeInDb && inProductPincodes : inProductPincodes;

  let effectiveDiscount = Number(product.discount) || 0;
  if (product.pincodeDiscount && product.pincodeDiscount.get) {
    const pincodeDiscount = product.pincodeDiscount.get(pincode);
    if (pincodeDiscount !== undefined) {
      effectiveDiscount = Number(pincodeDiscount);
    }
  }

  const price = Number(product.price) || 0;
  const discountPrice = price - (price * effectiveDiscount) / 100;

  return {
    isServiceable,
    pincode,
    productId: product._id,
    productName: product.name,
    discount: effectiveDiscount,
    price,
    discountPrice: Math.round(discountPrice),
    estimatedDays: isServiceable ? "1-2" : null,
  };
};

export const updatePincodes = async (productId, pincodes, pincodeDiscount) => {
  const updateData = { pincodes: pincodes || [] };
  if (pincodeDiscount) {
    updateData.pincodeDiscount = pincodeDiscount;
  }
  const updatedProduct = await repo.update(productId, updateData);
  if (!updatedProduct) {
    throw new NotFoundError(`Product with ID ${productId} not found.`);
  }
  await invalidateCaches(productId).catch(err => logger.warn(`Cache invalidation failed: ${err.message}`));
  return updatedProduct;
};