import {config} from "dotenv"

config({
    path: ".env"
});

config({
  path: `.env.${process.env.NODE_ENV}`,
});

export const { PORT, NODE_ENV, BASE_URL, DATABASE_URL } = process.env;