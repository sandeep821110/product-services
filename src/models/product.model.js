import mongoose from "mongoose";

const sizeSchema = new mongoose.Schema({
  size: { type: String, required: true, trim: true },
  quantity: { type: Number, required: true, min: 0, default: 0 }
}, { _id: false });

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
      index: true,
      minlength: [3, "Product name must be at least 3 characters"],
      maxlength: [100, "Product name must not exceed 100 characters"],
    },

    description: {
      type: String,
      trim: true,
      maxlength: [1000, "Description must not exceed 1000 characters"],
    },

    size: {
      type: [sizeSchema],
      default: [],
    },

    price: {
      type: Number,
      required: [true, "Price is required"],
      min: [0, "Price cannot be negative"],
      validate: {
        validator: function (v) {
          return v > 0;
        },
        message: "Price must be greater than 0",
      },
    },

    discount: {
      type: Number,
      default: 0,
      min: [0, "Discount cannot be negative"],
      max: [100, "Discount cannot exceed 100"],
      validate: {
        validator: function (v) {
          return v >= 0 && v <= 100;
        },
        message: "Discount must be between 0 and 100",
      },
    },

    discountPrice: {
      type: Number,
      min: [0, "Discount price cannot be negative"],
    },

    category: {
      type: String,
      required: [true, "Category is required"],
      index: true,
      trim: true,
      minlength: [2, "Category must be at least 2 characters"],
    },

    subCategory: {
      type: String,
      required: [true, "Sub-category is required"],
      index: true,
      trim: true,
      minlength: [2, "Sub-category must be at least 2 characters"],
    },

    rating: {
      type: Number,
      default: 0,
      min: [0, "Rating cannot be negative"],
      max: [5, "Rating cannot exceed 5"],
    },

    images: {
      type: [String],
      validate: {
        validator: function (v) {
          return Array.isArray(v) && v.length <= 20;
        },
        message: "Maximum 20 images allowed",
      },
    },

   

    productCode: {
      type: String,
      trim: true,
      index: true,
    },

    brand: {
      type: String,
      trim: true,
      maxlength: [100, "Brand must not exceed 100 characters"],
    },

    bestseller: {
      type: Boolean,
      default: false,
      index: true,
    },

    isShown: {
      type: Boolean,
      default: true,
      index: true,
    },

    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },

    pincodes: {
      type: [String],
      default: [],
      validate: {
        validator: function (v) {
          return v.every(p => /^\d{6}$/.test(p));
        },
        message: "Each pincode must be a 6-digit number",
      },
    },

    pincodeDiscount: {
      type: Map,
      of: {
        type: Number,
        min: 0,
        max: 100,
      },
      default: new Map(),
    },
  },
  {
    timestamps: true,
    collection: "products",
    minimize: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

/**
 * Virtual property to calculate the total stock quantity across all sizes.
 */
productSchema.virtual("totalStock").get(function () {
  if (this.size && this.size.length > 0) {
    return this.size.reduce((total, sizeItem) => total + sizeItem.quantity, 0);
  }
  return 0;
});

/**
 * Pre-save hook to calculate discountPrice
 * Runs before .create() or .save()
 */
productSchema.pre("save", function (next) {
  if (this.isModified("price") || this.isModified("discount")) {
    const price = Number(this.price);
    const discountVal = Number(this.discount) || 0;
    this.discountPrice =
      discountVal > 0
        ? Math.round(price - (price * discountVal) / 100)
        : price;
  }
  next();
});



/**
 * Index for common queries
 */
productSchema.index({ name: "text", description: "text" });

export default mongoose.model("Product", productSchema);