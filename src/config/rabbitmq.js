import amqp from "amqplib";
import { logger } from "../utils/logger.js";

let channel;
let connection;
let isConnected = false;

/**
 * Connects to RabbitMQ and asserts the required queue
 * @throws {Error} If connection fails
 */
export const connectRabbitMQ = async () => {
  try {
    connection = await amqp.connect(process.env.RABBITMQ_URL, {
      connectionTimeout: 10000,
      socketProperties: { noDelay: true },
    });

    channel = await connection.createChannel();

    // Declare queue with durability options
    await channel.assertQueue("productQueue", {
      durable: true,
      maxLength: 10000, // Prevent unbounded queue growth
    });

    logger.info("RabbitMQ connected and queue asserted");
    isConnected = true;

    // Error handlers
    connection.on("error", (err) => {
      logger.error("RabbitMQ connection error:", err.message);
      isConnected = false;
    });

    connection.on("close", () => {
      logger.warn("RabbitMQ connection closed");
      isConnected = false;
    });

    return { channel, connection };
  } catch (err) {
    logger.error("Failed to connect to RabbitMQ:", err.message);
    logger.warn("Continuing without RabbitMQ — events will not be published");
    channel = null;
    connection = null;
    isConnected = false;
    return { channel: null, connection: null };
  }
};

/**
 * Publishes an event to the product queue
 * @param {Object} data - The event data to publish
 * @returns {Promise<boolean>} True if published successfully, false otherwise
 */
export const publishEvent = async (data) => {
  if (!channel) {
    logger.error("RabbitMQ channel not available - cannot publish event");
    return false;
  }

  try {
    const published = channel.sendToQueue(
      "productQueue",
      Buffer.from(JSON.stringify(data)),
      { persistent: true } // Ensure message survives broker restart
    );

    if (!published) {
      logger.warn("Message not published - queue full or closed");
      return false;
    }

    logger.debug("Event published to RabbitMQ", { type: data.type });
    return true;
  } catch (err) {
    logger.error("Error publishing event to RabbitMQ:", err.message);
    return false;
  }
};

/**
 * Closes RabbitMQ connections gracefully
 */
export const closeRabbitMQ = async () => {
  try {
    if (channel) {
      await channel.close();
      logger.info("RabbitMQ channel closed");
    }
    if (connection) {
      await connection.close();
      logger.info("RabbitMQ connection closed");
    }
  } catch (err) {
    logger.error("Error closing RabbitMQ connection:", err.message);
  }
};

export const isRabbitMQConnected = () => isConnected;

export const getRabbitMQStatus = () => ({
  connected: isConnected,
  hasChannel: channel !== null,
});

export const checkRabbitMQHealth = async () => {
  if (!isConnected || !channel) {
    return { status: "disconnected", message: "RabbitMQ not connected" };
  }
  try {
    const healthQueue = `health-check-${Date.now()}`;
    await channel.assertQueue(healthQueue, { exclusive: true });
    await channel.deleteQueue(healthQueue);
    return { status: "healthy", message: "RabbitMQ is operational" };
  } catch (error) {
    return { status: "unhealthy", message: error.message };
  }
};