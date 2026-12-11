import { model, Schema } from "mongoose";

const noteSchema = new Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    content: {
      type: String,
      default: "",
    },
    tags: {
      type: [String],
      default: [],
    },
    // Every note belongs to exactly one user
    owner: {
      type: Schema.Types.ObjectId,
      ref: "Users",
      required: true,
      index: true,
    },
    // Archived notes are kept but hidden from the default list
    isArchived: {
      type: Boolean,
      default: false,
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    // Soft delete: set instead of removing the document, so it can be restored
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// The common query: one user's live notes, newest first
noteSchema.index({ owner: 1, deletedAt: 1, isArchived: 1, updatedAt: -1 });

noteSchema.set("toJSON", {
  transform: function (doc, note) {
    note = {
      ...note,
      id: note._id,
    };
    delete note._id;
    delete note.__v;
    return note;
  },
});

export const Note = model("Notes", noteSchema);
