import { logger } from "../utils/logger.js";

/**
 * Helper to safely parse a JSON string.
 * @param {string} str - The string to parse.
 * @returns {object|null} The parsed object or null if parsing fails.
 */
const parseJsonString = (str) => {
  try {
    return JSON.parse(str);
  } catch (e) {
    return null;
  }
};

/**
 * Middleware to parse stringified fields from multipart/form-data requests.
 * It specifically handles the 'size' and 'images' fields.
 */
export const parseMultipartData = (req, res, next) => {
  // Handle 'sizeQuantity' (from frontend) → map to 'size' (backend model)
  const rawSize = req.body.size || req.body.sizeQuantity;
  if (rawSize && typeof rawSize === "string") {
    req.body.size = parseJsonString(rawSize) || [];
  } else if (rawSize && Array.isArray(rawSize)) {
    req.body.size = rawSize;
  } else {
    delete req.body.size;
  }
  delete req.body.sizeQuantity;

  // Handle 'pincodes' field
  const rawPincodes = req.body.pincodes;
  if (rawPincodes) {
    if (typeof rawPincodes === 'string') {
      try {
        const parsed = JSON.parse(rawPincodes);
        req.body.pincodes = Array.isArray(parsed) ? parsed : rawPincodes.split(',').map(s => s.trim()).filter(Boolean);
      } catch {
        req.body.pincodes = rawPincodes.split(',').map(s => s.trim()).filter(Boolean);
      }
    } else if (Array.isArray(rawPincodes)) {
      req.body.pincodes = rawPincodes;
    }
  }

  // Handle 'images' field: combine uploaded files with existing image URLs
  let allImages = [];
  if (req.files && req.files.length > 0) {
    allImages = req.files.map((file) => {
      if (file.path && file.path.startsWith("http")) {
        return file.path;
      }
      if (file.filename) {
        return `/uploads/${file.filename}`;
      }
      return file.path;
    });
  }
  if (req.body.images) {
    if (typeof req.body.images === "string") {
      const parsedImages = parseJsonString(req.body.images);
      allImages = allImages.concat(Array.isArray(parsedImages) ? parsedImages : req.body.images.split(',').map(s => s.trim()).filter(Boolean));
    } else if (Array.isArray(req.body.images)) {
      allImages = allImages.concat(req.body.images);
    }
  }
  req.body.images = allImages;

  next();
};