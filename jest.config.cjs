module.exports = {
  testEnvironment: "node",
  transform: {
    "^.+\\.js$": "babel-jest",
  },
  setupFilesAfterEnv: ["<rootDir>/setup.js"],
  testTimeout: 30000, // Increased timeout for database setup
  coveragePathIgnorePatterns: [
    "/node_modules/",
    "/src/config/",
    "/src/utils/logger.js",
    "/src/app.js",
    "/src/index.js",
    "/cluster.js",
  ],
  collectCoverage: true,
  coverageReporters: ["json", "lcov", "text", "clover"],
  clearMocks: true,
  testMatch: ["<rootDir>/*.test.js"],
  coverageThreshold: {
    global: {
      branches: 60,
      functions: 60,
      lines: 70,
      statements: 70,
    },
  },
};
