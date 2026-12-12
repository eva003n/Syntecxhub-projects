import { Note } from "../models/note.model.js"
import { User } from "../models/user.model.js"
import { asyncHandler } from "../utils/asynchandler.js"

// --- Self-service: the signed-in user's own profile ---

export const getMe = asyncHandler(async (req, res) => {
    return res.status(200).json({ data: req.user })
})

// The signed-in user with all their notes (soft-deleted ones excluded),
// filled in by Mongoose populate through the User "notes" virtual
export const getMeWithNotes = asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id).populate("notes")
    return res.status(200).json({ data: user })
})

export const updateMe = asyncHandler(async (req, res) => {
    const updatedUser = await User.findByIdAndUpdate(req.user.id, req.validated, {
        returnDocument: "after",
        runValidators: true,
    })

    return res.status(200).json({ data: updatedUser })
})

// --- Admin: manage any user ---

export const createUsers = asyncHandler(async (req, res, next) => {
    const { email, username } = req.validated
    const existing = await User.findOne({ $or: [{ email }, { username }] })

    if (existing) {
        const field = existing.email === email ? "email" : "username"
        return res.status(409).json({ error: `A user with that ${field} already exists` })
    }

    // password is hashed by the model's pre-save hook
    const newUser = await User.create(req.validated)
    return res.status(201).json({data: newUser})
})
export const updateUsers = asyncHandler(async(req, res, next) => {
    const { id, ...updates } = req.validated

    const updatedUser = await User.findByIdAndUpdate(id, updates, {
        returnDocument: "after",
        runValidators: true,
    })

    if(!updatedUser) {
        return res.status(404).json({error: "User does not exists"})
    }

    return res.status(200).json({data: updatedUser})
})
export const getUser = asyncHandler(async(req, res, next) => {
    const query = User.findById(req.validated.id)
    if (req.validated.include === "notes") query.populate("notes")
    const user = await query

    if(!user) {
        return res.status(404).json({error: "User does not exists"})
    }

    return res.status(200).json({data: user})
})

export const getUsers = asyncHandler(async(req, res, next) => {
    const users = await User.find()

    return res.status(200).json({data: users})
})


export const deleteUsers = asyncHandler(async (req, res, next) => {
    const { id } = req.validated

    // Notes go first (trashed ones included): if this fails the user still
    // exists, so the request can simply be retried
    await Note.deleteMany({ owner: id })
    const user = await User.findByIdAndDelete(id)

    if(!user) {
        return res.status(404).json({
            error: "User does not exists"
        })
    }

    return res.status(204).end()
})
