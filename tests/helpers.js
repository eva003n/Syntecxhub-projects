import { after, afterEach, before } from "node:test";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";

import { app } from "../src/app.js";
import { User } from "../src/models/user.model.js";

export const api = () => request(app);

// Starts an in-memory MongoDB for the test file, empties it after every
// test, and shuts it down at the end.
export const useTestDb = () => {
  let mongod;

  before(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    // Build unique indexes now, so duplicate-key tests are reliable
    await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  });

  afterEach(async () => {
    const collections = await mongoose.connection.db.collections();
    await Promise.all(collections.map((c) => c.deleteMany({})));
  });

  after(async () => {
    await mongoose.disconnect();
    await mongod?.stop();
  });
};

export const DEFAULT_PASSWORD = "password123";

// The model hashes with 12 rounds, which is slow in pure JS. Test users are
// inserted with a cheap hash instead; comparePassword works with any cost.
const cheapHash = bcrypt.hashSync(DEFAULT_PASSWORD, 4);

export const tokenFor = (user, overrides = {}, options = { expiresIn: "1h" }) =>
  jwt.sign({ sub: String(user._id), role: user.role, ...overrides }, process.env.JWT_SECRET, options);

let counter = 0;

// Inserts a user straight into the database and returns it with a token
export const createUser = async (fields = {}) => {
  counter += 1;
  const { insertedId } = await User.collection.insertOne({
    username: `user_${counter}`,
    email: `user${counter}@example.com`,
    password: cheapHash,
    role: "user",
    isActive: true,
    blockedAt: null,
    blockedReason: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...fields,
  });
  const user = await User.findById(insertedId);
  return { user, token: tokenFor(user) };
};

export const createAdmin = (fields = {}) => createUser({ role: "admin", ...fields });

export const bearer = (token) => ({ Authorization: `Bearer ${token}` });

export const missingId = () => new mongoose.Types.ObjectId().toString();
