import Joi from "joi";

/**
 * Validation schema for creating a product
 */
const productCreateSchema = Joi.object({
  name: Joi.string().trim().required().min(3).max(100).messages({
    "string.empty": "Product name is required",
    "string.min": "Product name must be at least 3 characters",
    "string.max": "Product name must not exceed 100 characters",
  }),
  description: Joi.string().trim().max(1000).allow(""),
  productCode: Joi.string().trim().allow("").max(50),
  brand: Joi.string().trim().allow("").max(100),
  price: Joi.number().required().positive().messages({
    "number.positive": "Price must be greater than 0",
  }),
  discount: Joi.number().default(0).min(0).max(100).messages({
    "number.min": "Discount must be at least 0",
    "number.max": "Discount must not exceed 100",
  }),
  category: Joi.string().trim().required().min(2).max(50).messages({
    "string.empty": "Category is required",
  }),
  subCategory: Joi.string().trim().required().min(2).max(50).messages({
    "string.empty": "Sub-category is required",
  }),
  size: Joi.array()
    .items(
      Joi.object({
        size: Joi.string().trim().required(),
        quantity: Joi.number().integer().min(0).required(),
      })
    )
    .default([]),
  rating: Joi.number().default(0).min(0).max(5).messages({
    "number.max": "Rating must not exceed 5",
  }),
  images: Joi.array().items(Joi.string()).default([]),
  bestseller: Joi.boolean().default(false),
  isShown: Joi.boolean().default(true),
  pincodes: Joi.array().items(Joi.string().regex(/^\d{6}$/)).default([]),
}).custom((value, helpers) => {
  if (value.price && value.discount !== undefined) {
    value.discountPrice = Math.round(value.price - (value.price * value.discount) / 100);
  }
  return value;
});

/**
 * Validation schema for updating a product
 */
const productUpdateSchema = Joi.object({
  name: Joi.string().trim().min(3).max(100),
  description: Joi.string().trim().max(1000).allow(""),
  productCode: Joi.string().trim().allow("").max(50),
  brand: Joi.string().trim().allow("").max(100),
  price: Joi.number().positive(),
  discount: Joi.number().min(0).max(100),
  category: Joi.string().trim().min(2).max(50),
  subCategory: Joi.string().trim().min(2).max(50),
  size: Joi.array().items(
    Joi.object({
      size: Joi.string().trim().required(),
      quantity: Joi.number().integer().min(0).required(),
    })
  ),
  rating: Joi.number().min(0).max(5),
  images: Joi.array().items(Joi.string()),
  bestseller: Joi.boolean(),
  isShown: Joi.boolean(),
  pincodes: Joi.array().items(Joi.string().regex(/^\d{6}$/)),
}).custom((value, helpers) => {
  if (value.price && value.discount !== undefined) {
    value.discountPrice = Math.round(value.price - (value.price * value.discount) / 100);
  }
  return value;
}).min(1);

/**
 * Validates product creation data
 * @param {Object} data - The product data to validate
 * @returns {Object} { error, value } - Validation result
 */
export function validateProductCreate(data) {
  return productCreateSchema.validate(data, {
    abortEarly: false,
    stripUnknown: true,
  });
}

/**
 * Validates product update data
 * @param {Object} data - The product data to validate
 * @returns {Object} { error, value } - Validation result
 */
export function validateProductUpdate(data) {
  return productUpdateSchema.validate(data, {
    abortEarly: false,
    stripUnknown: true,
  });
}
