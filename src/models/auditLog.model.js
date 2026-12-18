import { model, Schema } from "mongoose";

// Every action that is written to the audit log
export const AUDIT_ACTIONS = [
  "user.create",
  "user.update",
  "user.delete",
  "user.block",
  "user.unblock",
  "user.promote",
  "user.demote",
  "user.profile_update",
  "product.create",
  "product.update",
  "product.delete",
];

// resourceType -> Mongoose model name and API path, so a log entry can be
// linked back to the record it is about
export const RESOURCE_TYPES = {
  user: { model: "Users", path: "users" },
  product: { model: "Products", path: "products" },
};

const changeSchema = new Schema(
  {
    field: { type: String, required: true },
    from: Schema.Types.Mixed,
    to: Schema.Types.Mixed,
  },
  { _id: false },
);

const auditLogSchema = new Schema(
  {
    // Who: the signed-in user who did it. The username and role are copied in
    // so the entry still makes sense after that user is changed or deleted.
    actor: {
      type: Schema.Types.ObjectId,
      ref: "Users",
      required: true,
    },
    actorUsername: String,
    actorRole: String,

    // What
    action: {
      type: String,
      enum: AUDIT_ACTIONS,
      required: true,
    },
    resourceType: {
      type: String,
      enum: Object.keys(RESOURCE_TYPES),
      required: true,
    },
    resourceId: {
      type: Schema.Types.ObjectId,
      required: true,
      // populate("resource") loads the original record, if it still exists
    },
    // Fields that changed, with their old and new values
    changes: {
      type: [changeSchema],
      default: undefined,
    },
    // Anything else worth keeping, e.g. a block reason or a deleted record's
    // last state
    metadata: Schema.Types.Mixed,

    // Where from
    ip: String,
    userAgent: String,
  },
  {
    // When: createdAt. Log entries are never edited, so no updatedAt.
    timestamps: { createdAt: true, updatedAt: false },
  },
);

auditLogSchema.virtual("resource", {
  ref: (doc) => RESOURCE_TYPES[doc.resourceType]?.model,
  localField: "resourceId",
  foreignField: "_id",
  justOne: true,
});

auditLogSchema.virtual("resourceUrl").get(function () {
  const type = RESOURCE_TYPES[this.resourceType];
  return type ? `/api/v1/${type.path}/${this.resourceId}` : null;
});

// One index per common filter, each newest first
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ resourceType: 1, resourceId: 1, createdAt: -1 });

auditLogSchema.set("toJSON", {
  virtuals: true,
  transform: function (doc, log) {
    log = { ...log, id: log._id };
    delete log._id;
    delete log.__v;
    return log;
  },
});

export const AuditLog = model("AuditLogs", auditLogSchema);
