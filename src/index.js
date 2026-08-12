import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";

import { connectDB, closeDB } from "./config/db.js";
import { connectRabbitMQ, closeRabbitMQ } from "./config/rabbitmq.js";
import { connectKafka, closeKafka } from "./config/kafka.js";
import redis from "./config/redis.js";
import Product from "./models/product.model.js";
import { logger } from "./utils/logger.js";
import createApp from "./app.js";

// Load environment variables
dotenv.config();

// Validate required environment variables
const requiredEnvVars = [
  "MONGO_URI",
  "RABBITMQ_URL",
  "NODE_ENV",
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET"];
const missingEnvVars = requiredEnvVars.filter((envVar) => !process.env[envVar]);
if (missingEnvVars.length > 0) {
  logger.error(`Missing required environment variables: ${missingEnvVars.join(", ")}`);
  process.exit(1);
}

const startServer = async () => {
  try {
    // Connect to external services
    logger.info("Connecting to external services...");
    await connectDB();
    await connectRabbitMQ();
    connectKafka();
    logger.info("All external services connected successfully");

    // Seed the database with one product if it's empty
    const productCount = await Product.countDocuments();
    if (productCount === 0) {
      logger.info("No products found. Seeding database with a sample product...");
      try {
        await Product.create({
          name: "Whey Protein Isolate",
          description: "High-quality, fast-absorbing whey protein isolate for muscle recovery and growth.",
          price: 49.99,
          discount: 10,
          category: "Protein",
          subCategory: "Whey",
          size: [
            { size: "1kg", quantity: 50 },
            { size: "2.5kg", quantity: 25 },
          ],
          images: ["https://res.cloudinary.com/demo/image/upload/sample.jpg"],
          bestseller: true,
        });
        logger.info("Sample product created successfully.");
      } catch (error) {
        logger.error("Failed to seed database with sample product:", error.message);
      }
    }

    const app = createApp();

    const PORT = process.env.PORT || 5001;

    const server = app.listen(PORT, () => {
      logger.info(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
    });

    server.timeout = 120000;
    server.headersTimeout = 125000;

    // Graceful Shutdown Handler
    const gracefulShutdown = async (signal) => {
      logger.info(`${signal} received. Starting graceful shutdown...`);
      server.close(async () => {
        logger.info("HTTP server closed");
        try {
          await closeDB();
          await closeRabbitMQ();
          await closeKafka();
          await redis.quit();
          logger.info("All connections closed successfully");
          process.exit(0);
        } catch (err) {
          logger.error("Error during graceful shutdown:", err.message);
          process.exit(1);
        }
      });

      // Force exit after 30 seconds
      setTimeout(() => {
        logger.error("Forced shutdown - timeout exceeded");
        process.exit(1);
      }, 30000);
    };

    process.on("SIGINT", () => gracefulShutdown("SIGINT"));
    process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
    process.on("unhandledRejection", (reason) => {
      logger.error("Unhandled promise rejection:", reason);
    });
    process.on("uncaughtException", (err) => {
      logger.error("Uncaught exception:", err);
      gracefulShutdown("uncaughtException");
    });
  } catch (err) {
    logger.error("Failed to start server:", err.message);
    process.exit(1);
  }
};

startServer();