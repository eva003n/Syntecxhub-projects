import { Router } from "express";
import {
  archiveNote,
  createNote,
  deleteNote,
  destroyNote,
  getNote,
  getNotes,
  getTrash,
  restoreNote,
  unarchiveNote,
  updateNote,
} from "../controllers/note.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { idSchema } from "../lib/schema.js";
import {
  listNotesSchema,
  listTrashSchema,
  noteSchema,
  patchNoteSchema,
  replaceNoteSchema,
} from "../lib/note.schema.js";

const router = Router();

// Notes are private: every route needs a token, and controllers only ever
// touch the signed-in user's own notes.
router.use(requireAuth);

router.get("/", validate(listNotesSchema), getNotes);
router.post("/", validate(noteSchema), createNote);
// before "/:id", or "trash" would be matched as an id
router.get("/trash", validate(listTrashSchema), getTrash);

router.get("/:id", validate(idSchema), getNote);
router.put("/:id", validate(replaceNoteSchema), updateNote);
router.patch("/:id", validate(patchNoteSchema), updateNote);
router.delete("/:id", validate(idSchema), deleteNote);

router.patch("/:id/archive", validate(idSchema), archiveNote);
router.patch("/:id/unarchive", validate(idSchema), unarchiveNote);
router.post("/:id/restore", validate(idSchema), restoreNote);
router.delete("/:id/permanent", validate(idSchema), destroyNote);

export default router;
