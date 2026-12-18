import express from "express";

export const app = express();

app.use(express.json())

// routes
import userRouter from "./routes/user.route.js";
import authRouter from "./routes/auth.route.js";

import productRouter from "./routes/product.route.js";
import noteRouter from "./routes/note.route.js";
import auditLogRouter from "./routes/auditLog.route.js";
import { notFound } from "./middleware/404.middleware.js";
import { errorHandler } from "./middleware/error.middleware.js";

app.use("/api/v1/auth", authRouter)
app.use("/api/v1/users", userRouter)
app.use("/api/v1/products", productRouter)
app.use("/api/v1/notes", noteRouter)
app.use("/api/v1/audit-logs", auditLogRouter)
app.all('/{*splat}', notFound)
app.use(errorHandler);
