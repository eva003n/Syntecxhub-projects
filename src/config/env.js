import {config} from "dotenv"

config({
    path: ".env"
});

config({
  path: `.env.${process.env.NODE_ENV}`,
});

export const { PORT, NODE_ENV, BASE_URL, DATABASE_URL } = process.env;

export const JWT_SECRET = process.env.JWT_SECRET;
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "1h";

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not set. Add it to your .env file.");
}
