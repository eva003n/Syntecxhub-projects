import {config} from "dotenv"

// NODE_ENV may itself be set in .env, so read that file first without applying it
const base = config({ path: ".env", processEnv: {}, quiet: true }).parsed ?? {};
const nodeEnv = process.env.NODE_ENV || base.NODE_ENV;

// The first value found wins: real environment variables, then
// .env.<NODE_ENV>, then .env
config({
  path: nodeEnv ? [`.env.${nodeEnv}`, ".env"] : ".env",
});

export const { PORT, NODE_ENV, BASE_URL, DATABASE_URL } = process.env;

export const JWT_SECRET = process.env.JWT_SECRET;
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "1h";

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not set. Add it to your .env file.");
}
