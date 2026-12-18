import { AuditLog } from "../models/auditLog.model.js";
import { logger } from "./logger.js";

const log = logger();

// Never copied into a log entry
const HIDDEN_FIELDS = new Set(["password"]);

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The fields in `updates` whose value differs from `before`, as
// [{ field, from, to }]. `before` is a plain object or a Mongoose document.
export const diff = (before, updates) => {
  const old = typeof before?.toObject === "function" ? before.toObject() : before ?? {};

  return Object.entries(updates)
    .filter(([field, to]) => !HIDDEN_FIELDS.has(field) && to !== undefined && !same(old[field], to))
    .map(([field, to]) => ({ field, from: old[field] ?? null, to }));
};

// A record's state with secrets removed, for keeping in a log entry
export const snapshot = (doc) => {
  const data = typeof doc?.toJSON === "function" ? doc.toJSON() : { ...doc };
  for (const field of HIDDEN_FIELDS) delete data[field];
  delete data.notes;
  return data;
};

// Writes one audit log entry for the signed-in user (req.user).
// Logging must never break the action it records, so failures are only
// reported to the server log.
export const recordAudit = async (req, { action, resourceType, resourceId, changes, metadata }) => {
  try {
    await AuditLog.create({
      actor: req.user._id,
      actorUsername: req.user.username,
      actorRole: req.user.role,
      action,
      resourceType,
      resourceId,
      changes: changes?.length ? changes : undefined,
      metadata,
      ip: req.ip,
      userAgent: req.get("user-agent"),
    });
  } catch (err) {
    log.error({ err, action, resourceType, resourceId }, "Failed to write audit log");
  }
};
