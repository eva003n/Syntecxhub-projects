import z from "zod";
import { AUDIT_ACTIONS, RESOURCE_TYPES } from "../models/auditLog.model.js";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid id");

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

// An ISO date or date-time. With `endOfDay`, a bare date such as
// "2026-01-31" means the end of that day, so `to` includes the whole day.
const dateParam = (endOfDay = false) =>
  z
    .string()
    .trim()
    .refine((s) => !Number.isNaN(Date.parse(s)), "Invalid date")
    .transform((s) => {
      const date = new Date(s);
      return endOfDay && DATE_ONLY.test(s) ? new Date(date.getTime() + DAY_MS - 1) : date;
    });

// GET /audit-logs (query strings, so numbers are coerced)
//   actor:  who did it
//   target: the user or product it was done to
//   user:   either of the two
//   action: one action, or several separated by commas
export const listAuditLogsSchema = z
  .object({
    actor: objectId.optional(),
    target: objectId.optional(),
    user: objectId.optional(),
    action: z
      .string()
      .transform((s) => s.split(",").map((a) => a.trim()).filter(Boolean))
      .pipe(z.array(z.enum(AUDIT_ACTIONS)).min(1))
      .optional(),
    resourceType: z.enum(Object.keys(RESOURCE_TYPES)).optional(),
    from: dateParam().optional(),
    to: dateParam(true).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    message: "from cannot be later than to",
    path: ["from"],
  });
