import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";
import path from "path";

import productRoutes from "./routes/product.routes.js";
import errorHandler from "./middleware/errorHandler.js";
import { logger } from "./utils/logger.js";
import { checkDBHealth } from "./config/db.js";
import { checkRedisHealth } from "./config/redis.js";
import { checkRabbitMQHealth } from "./config/rabbitmq.js";
import { checkKafkaHealth, getKafkaStatus } from "./config/kafka.js";
import paths from "./utils/paths.js";

const createApp = () => {
  const app = express();

  // Trust proxy for deployment behind load balancers
  app.set("trust proxy", 1);

  // Core Middleware
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ limit: "10mb", extended: true }));
  app.use(cookieParser());
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(compression());
  app.use("/uploads", express.static(path.join(paths.getProjectRoot(), "uploads")));
  const corsOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map(s => s.trim()).filter(Boolean)
    : ["http://localhost:5173", "http://localhost:5174"];

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (corsOrigins.includes(origin) || corsOrigins.includes("*")) return callback(null, true);
        if (process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          return callback(null, true);
        }
        callback(new Error("Not allowed by CORS"));
      },
      credentials: true,
    })
  );

  // Request logging middleware
  app.use((req, res, next) => {
    const start = Date.now();
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    res.on("finish", () => {
      const duration = Date.now() - start;
      logger.debug(`${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`);
    });
    next();
  });

  // Health check endpoint
  app.get("/health", async (req, res, next) => {
    try {
      const mongoHealth = checkDBHealth();
      const redisHealth = await checkRedisHealth();
      const rabbitMQHealth = await checkRabbitMQHealth();
      const kafkaHealth = await checkKafkaHealth();

      const deps = [mongoHealth, redisHealth, rabbitMQHealth, kafkaHealth];
      const overallStatus = deps.every(d => d.status === "healthy") ? "healthy" : "degraded";

      res.status(overallStatus === "healthy" ? 200 : 503).json({
        status: overallStatus,
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        services: {
          mongodb: mongoHealth,
          redis: redisHealth,
          rabbitmq: rabbitMQHealth,
          kafka: { status: kafkaHealth.status, message: kafkaHealth.message, ...getKafkaStatus() },
        },
      });
    } catch (error) {
      next(error);
    }
  });

  // API Routes
  app.use("/api/products", productRoutes);

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({ success: false, message: "Route not found", path: req.path });
  });

  // Error handler (must be last)
  app.use(errorHandler);
  return app;
};

export default createApp;