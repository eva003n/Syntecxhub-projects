import { Router } from "express";
import { getAuditActions, getAuditLog, getAuditLogs } from "../controllers/auditLog.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { idSchema } from "../lib/schema.js";
import { listAuditLogsSchema } from "../lib/auditLog.schema.js";

const router = Router();

// The audit log is read-only and admin-only. Entries are written by the
// controllers that perform the actions, never through this API.
router.use(requireAuth, requireRole("admin"));

router.get("/", validate(listAuditLogsSchema), getAuditLogs);
// before "/:id", or "actions" would be matched as an id
router.get("/actions", getAuditActions);
router.get("/:id", validate(idSchema), getAuditLog);

export default router;
