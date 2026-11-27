import { mongoose } from "mongoose";
import { DATABASE_URL } from "./env.js";
import { error } from "node:console";

export async function connectDb() {
  try {
    await mongoose.connect(DATABASE_URL);
    console.log("Database connected")
  } catch (e) {
    console.error(`Database connection error: ${e.message}`);
  }
}
