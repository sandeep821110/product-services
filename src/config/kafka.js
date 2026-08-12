import { Kafka, logLevel } from "kafkajs";
import { logger } from "../utils/logger.js";

const PRODUCT_EVENTS_TOPIC = process.env.KAFKA_PRODUCT_TOPIC || "product-events";
const CLIENT_ID = "product-services";

let kafka;
let producer;
let isConnected = false;
let connecting = null;

const getBrokers = () => {
  const brokers = (process.env.KAFKA_BROKERS || "localhost:9092")
    .split(",")
    .map((b) => b.trim())
    .filter(Boolean);
  return brokers;
};

const getKafka = () => {
  if (!kafka) {
    kafka = new Kafka({
      clientId: CLIENT_ID,
      brokers: getBrokers(),
      logLevel: logLevel.WARN,
      connectionTimeout: 10000,
      retry: { retries: 3 },
    });
  }
  return kafka;
};

/**
 * Connects the Kafka producer (lazy, non-blocking).
 * Fails gracefully so the service keeps running without Kafka.
 */
export const connectKafka = async () => {
  if (isConnected) return true;
  if (connecting) return connecting;

  connecting = (async () => {
    try {
      const client = getKafka();
      producer = client.producer({ allowAutoTopicCreation: true });
      await producer.connect();
      isConnected = true;
      logger.info("Kafka producer connected");
    } catch (err) {
      isConnected = false;
      producer = null;
      logger.error("Failed to connect to Kafka:", err.message);
      logger.warn("Continuing without Kafka — product events will not be streamed");
    } finally {
      connecting = null;
    }
    return isConnected;
  })();

  return connecting;
};

/**
 * Publishes an event to the product-events topic.
 * Fire-and-forget: never throws; returns false if Kafka is unavailable.
 */
export const publishProductEvent = async (event) => {
  try {
    await connectKafka();
    if (!isConnected || !producer) return false;

    await producer.send({
      topic: PRODUCT_EVENTS_TOPIC,
      messages: [{ value: JSON.stringify(event) }],
    });
    logger.debug("Product event published to Kafka", { type: event.type, id: event.productId || event.id });
    return true;
  } catch (err) {
    logger.error("Error publishing product event to Kafka:", err.message);
    return false;
  }
};

export const isKafkaConnected = () => isConnected;

export const getKafkaStatus = () => ({
  connected: isConnected,
  hasProducer: producer !== null,
  brokers: getBrokers(),
  topic: PRODUCT_EVENTS_TOPIC,
});

export const checkKafkaHealth = async () => {
  if (!isConnected) {
    return { status: "disconnected", message: "Kafka not connected" };
  }
  try {
    const admin = getKafka().admin();
    await admin.connect();
    const metadata = await admin.fetchTopicMetadata({ topics: [PRODUCT_EVENTS_TOPIC] });
    await admin.disconnect();
    return { status: "healthy", message: `Topic "${PRODUCT_EVENTS_TOPIC}" available`, topic: metadata?.topics?.[0]?.name };
  } catch (error) {
    return { status: "unhealthy", message: error.message };
  }
};

export const closeKafka = async () => {
  try {
    if (producer) {
      await producer.disconnect();
      producer = null;
      isConnected = false;
      logger.info("Kafka producer disconnected");
    }
  } catch (err) {
    logger.error("Error closing Kafka producer:", err.message);
  }
};
