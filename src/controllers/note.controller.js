import { Note } from "../models/note.model.js";
import { asyncHandler } from "../utils/asynchandler.js";
import { ApiError } from "../utils/error.js";

// Every query is scoped to req.user, so a user can never read or change
// someone else's note. A note owned by another user gets the same 404 as one
// that doesn't exist, so ids can't be probed.
const notFound = () => new ApiError(404, "Note not found");

const ownedLive = (req, id) => ({ _id: id, owner: req.user._id, deletedAt: null });
const ownedTrashed = (req, id) => ({ _id: id, owner: req.user._id, deletedAt: { $ne: null } });

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const paginate = async (filter, { page, limit }) => {
  const [notes, total] = await Promise.all([
    Note.find(filter)
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Note.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limit);
  return {
    data: notes,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
};

export const createNote = asyncHandler(async (req, res) => {
  const note = await Note.create({ ...req.validated, owner: req.user._id });
  return res.status(201).json({ data: note });
});

// GET /notes: the signed-in user's notes (not deleted)
export const getNotes = asyncHandler(async (req, res) => {
  const { archived, tag, q, page, limit } = req.validated;

  const filter = { owner: req.user._id, deletedAt: null };
  if (archived !== "all") filter.isArchived = archived === "true";
  if (tag) filter.tags = tag;
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ title: rx }, { content: rx }];
  }

  return res.status(200).json(await paginate(filter, { page, limit }));
});

// GET /notes/trash: the signed-in user's soft-deleted notes
export const getTrash = asyncHandler(async (req, res) => {
  const filter = { owner: req.user._id, deletedAt: { $ne: null } };
  return res.status(200).json(await paginate(filter, req.validated));
});

// GET /notes/:id: one note, with its owner populated
export const getNote = asyncHandler(async (req, res) => {
  const note = await Note.findOne(ownedLive(req, req.validated.id)).populate(
    "owner",
    "username email profilePicture",
  );
  if (!note) throw notFound();

  return res.status(200).json({ data: note });
});

export const updateNote = asyncHandler(async (req, res) => {
  const { id, ...updates } = req.validated;

  const note = await Note.findOneAndUpdate(ownedLive(req, id), updates, {
    returnDocument: "after",
    runValidators: true,
  });
  if (!note) throw notFound();

  return res.status(200).json({ data: note });
});

const setArchived = (isArchived) =>
  asyncHandler(async (req, res) => {
    const note = await Note.findOneAndUpdate(
      ownedLive(req, req.validated.id),
      { isArchived, archivedAt: isArchived ? new Date() : null },
      { returnDocument: "after" },
    );
    if (!note) throw notFound();

    return res.status(200).json({ data: note });
  });

export const archiveNote = setArchived(true);
export const unarchiveNote = setArchived(false);

// DELETE /notes/:id: soft delete (moves the note to the trash)
export const deleteNote = asyncHandler(async (req, res) => {
  const note = await Note.findOneAndUpdate(ownedLive(req, req.validated.id), {
    deletedAt: new Date(),
  });
  if (!note) throw notFound();

  return res.status(204).end();
});

// POST /notes/:id/restore: take a note back out of the trash
export const restoreNote = asyncHandler(async (req, res) => {
  const note = await Note.findOneAndUpdate(
    ownedTrashed(req, req.validated.id),
    { deletedAt: null },
    { returnDocument: "after" },
  );
  if (!note) throw notFound();

  return res.status(200).json({ data: note });
});

// DELETE /notes/:id/permanent: remove a trashed note for good
export const destroyNote = asyncHandler(async (req, res) => {
  const note = await Note.findOneAndDelete(ownedTrashed(req, req.validated.id));
  if (!note) throw notFound();

  return res.status(204).end();
});
