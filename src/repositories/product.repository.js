import Product from "../models/product.model.js";
import { logger } from "../utils/logger.js";

/**
 * Creates a new product in the database
 * @param {object} data - The product data to create
 * @returns {Promise<object>} The created product document
 * @throws {Error} Throws an error if the database operation fails
 */
export const create = async (data) => {
  try {
    const product = await Product.create(data);
    logger.debug("Product created in database", { productId: product._id });
    return product;
  } catch (error) {
    logger.error("Error creating product:", error.message);
    throw error;
  }
};

/**
 * Finds all non-deleted products with filtering, sorting, and pagination
 * @param {object} options - Query options
 * @param {object} [options.filters={}] - Filter criteria
 * @param {number} [options.page=1] - Page number
 * @param {number} [options.limit=10] - Items per page
 * @param {object} [options.sortBy={createdAt:-1}] - Sort order
 * @returns {Promise<Array<object>>} Array of product documents
 * @throws {Error} Throws an error if the database operation fails
 */
export const findAll = async ({
  filters = {},
  page = 1,
  limit = 10,
  sortBy = "createdAt",
  sortOrder = "desc",
} = {}) => {
  try {
    const skip = (page - 1) * limit;
    const queryFilters = { isDeleted: false };

    if (filters.search) {
      queryFilters.$text = { $search: filters.search };
      delete filters.search;
    }

    if (filters.size) {
      queryFilters["size.size"] = filters.size;
      delete filters.size;
    }

    Object.assign(queryFilters, filters);

    const sortObj = {};
    sortObj[sortBy] = sortOrder === "asc" ? 1 : -1;

    const [products, total] = await Promise.all([
      Product.find(queryFilters)
        .sort(sortObj)
        .skip(skip)
        .limit(limit)
        .lean()
        .exec(),
      Product.countDocuments(queryFilters).exec(),
    ]);

    logger.debug("Products retrieved", { count: products.length, total, page, limit });
    return { products, total, page, limit, totalPages: Math.ceil(total / limit) };
  } catch (error) {
    logger.error("Error retrieving products:", error.message);
    throw error;
  }
};

/**
 * Finds a single non-deleted product by ID
 * @param {string} id - The product ID
 * @returns {Promise<object|null>} The product document or null if not found
 * @throws {Error} Throws an error if the database operation fails
 */
export const findById = async (id) => {
  try {
    const product = await Product.findOne({ _id: id, isDeleted: false })
      .lean()
      .exec();

    if (!product) {
      logger.debug("Product not found", { productId: id });
      return null;
    }

    return product;
  } catch (error) {
    logger.error("Error finding product by ID:", error.message);
    throw error;
  }
};

/**
 * Updates a product by ID (will not update soft-deleted products)
 * @param {string} id - The product ID
 * @param {object} data - The data to update
 * @returns {Promise<object|null>} The updated product document or null if not found
 * @throws {Error} Throws an error if the database operation fails
 */
export const update = async (id, data) => {
  try {
    const product = await Product.findOneAndUpdate(
      { _id: id, isDeleted: false },
      data,
      { new: true, runValidators: true }
    ).exec();

    if (product) {
      logger.debug("Product updated", { productId: id });
    }

    return product;
  } catch (error) {
    logger.error("Error updating product:", error.message);
    throw error;
  }
};

/**
 * Soft deletes a product by ID
 * @param {string} id - The product ID
 * @returns {Promise<object|null>} The updated product document with isDeleted: true
 * @throws {Error} Throws an error if the database operation fails
 */
export const softDelete = async (id) => {
  try {
    const product = await Product.findByIdAndUpdate(
      id,
      { isDeleted: true },
      { new: true }
    ).exec();

    if (product) {
      logger.debug("Product soft deleted", { productId: id });
    }

    return product;
  } catch (error) {
    logger.error("Error deleting product:", error.message);
    throw error;
  }
};

/**
 * Finds products by category
 * @param {string} category - The category name
 * @param {number} limit - Maximum number of results
 * @returns {Promise<Array<object>>} Array of product documents
 * @throws {Error} Throws an error if the database operation fails
 */
export const findByCategory = async (category, limit = 20) => {
  try {
    const products = await Product.find({
      category,
      isDeleted: false,
      isShown: true,
    })
      .limit(limit)
      .lean()
      .exec();

    return products;
  } catch (error) {
    logger.error("Error finding products by category:", error.message);
    throw error;
  }
};

/**
 * Updates the stock quantity for one or more sizes of a product.
 * This method finds the product, modifies its size array in memory, and then saves it.
 * Note: This is not a fully atomic operation and could be subject to race conditions under very high concurrency.
 * @param {string} id - The product ID.
 * @param {Array<object>} stockUpdates - An array of objects with size and quantity. e.g. [{size: 'M', quantity: 10}]
 * @returns {Promise<object|null>} The updated product document.
 */
export const getAvailableFilters = async () => {
  try {
    const pipeline = [
      { $match: { isDeleted: false } },
      { $unwind: { path: "$size", preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: null,
          categories: { $addToSet: "$category" },
          subCategories: { $addToSet: "$subCategory" },
          sizes: { $addToSet: "$size.size" },
          minPrice: { $min: "$price" },
          maxPrice: { $max: "$price" },
        },
      },
    ];

    const result = await Product.aggregate(pipeline).exec();

    if (result.length === 0) {
      return { categories: [], subCategories: [], sizes: [], priceRange: { minPrice: 0, maxPrice: 0 } };
    }

    const data = result[0];
    return {
      categories: data.categories.sort(),
      subCategories: data.subCategories.sort(),
      sizes: (data.sizes || []).filter(Boolean).sort(),
      priceRange: { minPrice: data.minPrice, maxPrice: data.maxPrice },
    };
  } catch (error) {
    logger.error("Error getting available filters:", error.message);
    throw error;
  }
};

export const decrementStock = async (id, stockDecrements) => {
  try {
    const product = await Product.findOne({ _id: id, isDeleted: false });
    if (!product) {
      logger.debug("Product not found for stock decrement", { productId: id });
      return null;
    }

    let stockWasModified = false;
    for (const dec of stockDecrements) {
      const sizeIndex = product.size.findIndex(s => s.size === dec.size);
      if (sizeIndex > -1) {
        const current = product.size[sizeIndex].quantity;
        const deduct = dec.quantity || 1;
        if (current < deduct) {
          logger.warn("Insufficient stock for product", { productId: id, size: dec.size, available: current, requested: deduct });
          throw new Error(`Insufficient stock for size ${dec.size}. Available: ${current}, Requested: ${deduct}`);
        }
        product.size[sizeIndex].quantity = current - deduct;
        stockWasModified = true;
      } else {
        logger.warn("Size not found for stock decrement", { productId: id, size: dec.size });
        throw new Error(`Size ${dec.size} not found for product ${id}`);
      }
    }

    if (stockWasModified) {
      await product.save();
      logger.debug("Product stock decremented in database", { productId: id });
    }

    return product;
  } catch (error) {
    logger.error("Error decrementing product stock:", error.message);
    throw error;
  }
};

export const updateStock = async (id, stockUpdates) => {
  try {
    const product = await Product.findOne({ _id: id, isDeleted: false });
    if (!product) {
      logger.debug("Product not found for stock update", { productId: id });
      return null;
    }

    let stockWasModified = false;
    stockUpdates.forEach(update => {
      const sizeIndex = product.size.findIndex(s => s.size === update.size);
      if (sizeIndex > -1) {
        // Update existing size quantity if it's different
        if (product.size[sizeIndex].quantity !== update.quantity) {
          product.size[sizeIndex].quantity = update.quantity;
          stockWasModified = true;
        }
      } else {
        // Add new size with quantity
        product.size.push({ size: update.size, quantity: update.quantity });
        stockWasModified = true;
      }
    });

    if (stockWasModified) {
      await product.save();
      logger.debug("Product stock updated in database", { productId: id });
    }

    return product;
  } catch (error) {
    logger.error("Error updating product stock:", error.message);
    throw error;
  }
};