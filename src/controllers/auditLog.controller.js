import { AUDIT_ACTIONS, AuditLog } from "../models/auditLog.model.js";
import { asyncHandler } from "../utils/asynchandler.js";
import { ApiError } from "../utils/error.js";
import { paginate } from "../utils/paginate.js";

const ACTOR_FIELDS = "username email role";

// GET /audit-logs: newest first, filtered by user, action, resource and date
export const getAuditLogs = asyncHandler(async (req, res) => {
  const { actor, target, user, action, resourceType, from, to, page, limit } = req.validated;

  const filter = {};
  if (actor) filter.actor = actor;
  if (target) filter.resourceId = target;
  if (user) filter.$or = [{ actor: user }, { resourceId: user }];
  if (action) filter.action = { $in: action };
  if (resourceType) filter.resourceType = resourceType;
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lte = to;
  }

  const result = await paginate(AuditLog, filter, { page, limit }, {
    query: (find) => find.populate("actor", ACTOR_FIELDS),
  });

  return res.status(200).json(result);
});

// GET /audit-logs/actions: every action that can appear in the log
export const getAuditActions = (req, res) => {
  return res.status(200).json({ data: AUDIT_ACTIONS });
};

// GET /audit-logs/:id: one entry, with the actor and the original record.
// `resource` is null when the record has since been deleted.
export const getAuditLog = asyncHandler(async (req, res) => {
  const entry = await AuditLog.findById(req.validated.id)
    .populate("actor", ACTOR_FIELDS)
    .populate("resource");
  if (!entry) throw new ApiError(404, "Audit log entry not found");

  const data = entry.toJSON();
  data.resource = data.resource ?? null;

  return res.status(200).json({ data });
});
