import os from "os";
import cluster from "cluster";
import { logger } from "./src/utils/logger.js";
/**
 * Cluster mode for load balancing across multiple CPU cores
 * Each worker process handles requests independently with automatic load balancing
 */
if (cluster.isPrimary && process.env.CLUSTER_MODE === "true") {
  const numWorkers = process.env.WORKERS || os.cpus().length;

  logger.info(`Starting cluster with ${numWorkers} workers...`);

  // Fork worker processes
  for (let i = 0; i < numWorkers; i++) {
    cluster.fork();
  }

  // Handle worker exit and restart
  cluster.on("exit", (worker, code, signal) => {
    if (code !== 0 && !worker.exitedAfterDisconnect) {
      logger.warn(`Worker ${worker.process.pid} died (${signal || code}). Restarting...`);
      cluster.fork();
    } else {
      logger.info(`Worker ${worker.process.pid} exited gracefully`);
    }
  });

  // Handle cluster exit
  process.on("SIGTERM", () => {
    logger.info("SIGTERM received. Shutting down cluster...");
    for (const id in cluster.workers) {
      cluster.workers[id].kill();
    }
    process.exit(0);
  });

  process.on("SIGINT", () => {
    logger.info("SIGINT received. Shutting down cluster...");
    for (const id in cluster.workers) {
      cluster.workers[id].kill();
    }
    process.exit(0);
  });
} else {
  // Worker process: Start the application
  import('./src/index.js');
}
