import mongoose from "mongoose";
import { logger } from "../utils/logger.js";
import dotenv from "dotenv";
dotenv.config();



export const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
    });

    logger.info("MongoDB connected successfully", {
      host: conn.connection.host,
      db: conn.connection.name,
    });

    // Connection event handlers
    mongoose.connection.on("disconnected", () => {
      logger.warn("MongoDB disconnected unexpectedly");
    });

    mongoose.connection.on("error", (err) => {
      logger.error("MongoDB connection error:", err.message);
    });

    return conn;
  } catch (err) {
    logger.error("Failed to connect to MongoDB:", err.message);
    process.exit(1);
  }
};

export const closeDB = async () => {
  try {
    await mongoose.connection.close();
    logger.info("MongoDB connection closed gracefully");
  } catch (err) {
    logger.error("Error closing MongoDB connection:", err.message);
  }
};

export const checkDBHealth = () => {
  const state = mongoose.connection.readyState;
  const stateMap = { 0: "disconnected", 1: "connected", 2: "connecting", 3: "disconnecting" };
  const status = state === 1 ? "healthy" : "unhealthy";
  return { status, message: `MongoDB is ${stateMap[state] || "unknown"}` };
};