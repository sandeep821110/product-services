import Joi from "joi";

export const productSchema = Joi.object({
  name: Joi.string().required(),
  price: Joi.number().required(),

  size: Joi.array().items( // Keeping 'size' (singular) to match Mongoose model and controller parsing
    Joi.object({
      size: Joi.string().required(),
      quantity: Joi.number().min(0).required()
    })
  ).min(1).required(), // Added min(1).required()

  productCode: Joi.string().allow("").max(50),
  brand: Joi.string().allow("").max(100),

  category: Joi.string().required(),
  subCategory: Joi.string().required(),

  description: Joi.string().allow(""),

  discount: Joi.number().min(0).max(100),

  images: Joi.array().items(Joi.string()).optional().default([])
});

export const productUpdateSchema = Joi.object({
  name: Joi.string(),
  price: Joi.number(),

  size: Joi.array().items(
    Joi.object({
      size: Joi.string().required(),
      quantity: Joi.number().min(0).required()
    })
  ).min(1),

  productCode: Joi.string().allow("").max(50),
  brand: Joi.string().allow("").max(100),

  category: Joi.string(),
  subCategory: Joi.string(),

  description: Joi.string().allow(""),

  discount: Joi.number().min(0).max(100),

  images: Joi.array().items(Joi.string())
});

export const validate = (schema) => (req, res, next) => {
  const { error } = schema.validate(req.body, { allowUnknown: true });
  if (error) {
    return res.status(400).json({ message: error.details[0].message });
  }
  next();
};