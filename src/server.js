import { createServer } from "http";
import { app } from "./app.js";
import { PORT, BASE_URL } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { connectDb } from "./config/db.js";

const port = PORT || 3000;
const baseUrl = BASE_URL;

const server = createServer(app);

server.listen(port, () => {
  connectDb();
  console.log(`Server started at ${baseUrl}:${port}`);
});
