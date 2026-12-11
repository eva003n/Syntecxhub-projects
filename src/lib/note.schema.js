import z from "zod";
import { idSchema } from "./schema.js";

// owner, isArchived and deletedAt are deliberately absent: the owner comes
// from the token, and archive/delete have their own endpoints.
const noteFields = {
  title: z.string().trim().min(1, "Title is required").max(200),
  content: z.string().optional(),
  tags: z.array(z.string().trim().toLowerCase().min(1)).max(20).optional(),
};

// POST: new note
export const noteSchema = z.object(noteFields);

// PUT: full replacement, plus the id from the URL
export const replaceNoteSchema = noteSchema.extend(idSchema.shape);

// PATCH: any subset of fields, plus the id from the URL
export const patchNoteSchema = noteSchema.partial().extend(idSchema.shape);

// GET /notes: filters + pagination (query strings, so numbers are coerced)
//   archived: "false" (default) = active only, "true" = archived only, "all" = both
export const listNotesSchema = z.object({
  archived: z.enum(["true", "false", "all"]).default("false"),
  tag: z.string().trim().toLowerCase().optional(),
  q: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

// GET /notes/trash: pagination only
export const listTrashSchema = listNotesSchema.pick({ page: true, limit: true });
