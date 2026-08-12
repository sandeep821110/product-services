import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

// Mock Redis globally to prevent real TCP connections during tests
jest.mock("./src/config/redis.js", () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
    smembers: jest.fn(),
    sadd: jest.fn(),
    flushdb: jest.fn(),
    quit: jest.fn(),
  },
}));

jest.mock("./src/config/rabbitmq.js", () => ({
  connectRabbitMQ: jest.fn(),
  closeRabbitMQ: jest.fn(),
  publishEvent: jest.fn(),
}));

jest.mock("./src/config/kafka.js", () => ({
  connectKafka: jest.fn().mockResolvedValue(true),
  closeKafka: jest.fn().mockResolvedValue(true),
  publishProductEvent: jest.fn().mockResolvedValue(true),
  isKafkaConnected: jest.fn(() => true),
  getKafkaStatus: jest.fn(() => ({})),
  checkKafkaHealth: jest.fn(async () => ({ status: "healthy" })),
}));

jest.mock("./src/config/cloudinary.js", () => ({
  __esModule: true,
  default: {
    config: jest.fn(),
    uploader: {
      upload: jest.fn(),
    },
  },
}));

import redis from "./src/config/redis.js";

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const mongoUri = mongoServer.getUri();
  await mongoose.connect(mongoUri);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
  await redis.quit(); // Close redis connection to allow Jest to exit gracefully
});

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }

  // Clear Redis cache to ensure test isolation
  await redis.flushdb();
});