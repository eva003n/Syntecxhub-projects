// Loaded with --import before any test file, so these are in place before
// src/config/env.js reads the environment. Real environment variables win
// over .env files, so tests never depend on a developer's local .env.
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret";
process.env.JWT_EXPIRES_IN = "1h";
process.env.DATABASE_URL = "mongodb://127.0.0.1:1/never-used-in-tests";
