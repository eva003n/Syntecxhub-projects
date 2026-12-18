import { Note } from "../models/note.model.js"
import { User } from "../models/user.model.js"
import { asyncHandler } from "../utils/asynchandler.js"
import { ApiError } from "../utils/error.js"
import { paginate } from "../utils/paginate.js"
import { diff, recordAudit, snapshot } from "../lib/audit.js"

const notFound = () => new ApiError(404, "User does not exist")

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

const isSelf = (req, id) => req.user._id.equals(id)

// An admin must not lock themselves out: no blocking, demoting or deleting
// their own account. This also means there is always at least one admin.
const forbidSelf = (req, id, what) => {
    if (isSelf(req, id)) {
        throw new ApiError(403, `You cannot ${what} your own account`)
    }
}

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
    const changes = diff(req.user, req.validated)

    const updatedUser = await User.findByIdAndUpdate(req.user.id, req.validated, {
        returnDocument: "after",
        runValidators: true,
    })

    if (changes.length) {
        await recordAudit(req, {
            action: "user.profile_update",
            resourceType: "user",
            resourceId: updatedUser._id,
            changes,
        })
    }

    return res.status(200).json({ data: updatedUser })
})

// --- Admin: manage any user ---

export const createUsers = asyncHandler(async (req, res) => {
    const { email, username } = req.validated
    const existing = await User.findOne({ $or: [{ email }, { username }] })

    if (existing) {
        const field = existing.email === email ? "email" : "username"
        throw new ApiError(409, `A user with that ${field} already exists`)
    }

    // password is hashed by the model's pre-save hook
    const newUser = await User.create(req.validated)

    await recordAudit(req, {
        action: "user.create",
        resourceType: "user",
        resourceId: newUser._id,
        metadata: { user: snapshot(newUser) },
    })

    return res.status(201).json({ data: newUser })
})

// PUT and PATCH /users/:id
export const updateUsers = asyncHandler(async (req, res) => {
    const { id, ...updates } = req.validated

    const before = await User.findById(id)
    if (!before) throw notFound()

    // Same rule as the dedicated endpoints: an admin can't block or demote
    // themselves through a general update either
    if (isSelf(req, id)) {
        if (updates.role !== undefined && updates.role !== before.role) {
            throw new ApiError(403, "You cannot change your own role")
        }
        if (updates.isActive === false) {
            throw new ApiError(403, "You cannot block your own account")
        }
    }

    // Keep the block details in step when isActive is changed here
    if (updates.isActive === false && before.isActive) {
        updates.blockedAt = new Date()
    } else if (updates.isActive === true && !before.isActive) {
        updates.blockedAt = null
        updates.blockedReason = null
    }

    const changes = diff(before, updates)

    const updatedUser = await User.findByIdAndUpdate(id, updates, {
        returnDocument: "after",
        runValidators: true,
    })
    if (!updatedUser) throw notFound()

    if (changes.length) {
        await recordAudit(req, {
            action: "user.update",
            resourceType: "user",
            resourceId: updatedUser._id,
            changes,
            metadata: { method: req.method },
        })
    }

    return res.status(200).json({ data: updatedUser })
})

export const getUser = asyncHandler(async (req, res) => {
    const query = User.findById(req.validated.id)
    if (req.validated.include === "notes") query.populate("notes")
    const user = await query

    if (!user) throw notFound()

    return res.status(200).json({ data: user })
})

// GET /users: filter by role, isActive and a search on username/email
export const getUsers = asyncHandler(async (req, res) => {
    const { role, isActive, q, page, limit } = req.validated

    const filter = {}
    if (role) filter.role = role
    if (isActive !== undefined) filter.isActive = isActive
    if (q) {
        const rx = new RegExp(escapeRegex(q), "i")
        filter.$or = [{ username: rx }, { email: rx }]
    }

    return res.status(200).json(await paginate(User, filter, { page, limit }))
})

export const deleteUsers = asyncHandler(async (req, res) => {
    const { id } = req.validated
    forbidSelf(req, id, "delete")

    const user = await User.findById(id)
    if (!user) throw notFound()

    // Notes go first (trashed ones included): if this fails the user still
    // exists, so the request can simply be retried
    const { deletedCount } = await Note.deleteMany({ owner: id })
    await User.findByIdAndDelete(id)

    await recordAudit(req, {
        action: "user.delete",
        resourceType: "user",
        resourceId: user._id,
        // The record is gone, so keep its last state in the log
        metadata: { user: snapshot(user), notesDeleted: deletedCount },
    })

    return res.status(204).end()
})

// Applies one admin action (block, promote...) to a user and logs it.
// `check` throws if the action makes no sense for this user;
// `updates` returns the fields to change.
const adminAction = ({ action, verb, check, updates, metadata }) =>
    asyncHandler(async (req, res) => {
        const { id } = req.validated
        forbidSelf(req, id, verb)

        const before = await User.findById(id)
        if (!before) throw notFound()
        check(before)

        const fields = updates(req)
        const changes = diff(before, fields)

        const user = await User.findByIdAndUpdate(id, fields, {
            returnDocument: "after",
            runValidators: true,
        })

        await recordAudit(req, {
            action,
            resourceType: "user",
            resourceId: user._id,
            changes,
            metadata: metadata?.(req),
        })

        return res.status(200).json({ data: user })
    })

// PATCH /users/:id/block: the user can no longer sign in, and their existing
// tokens stop working
export const blockUser = adminAction({
    action: "user.block",
    verb: "block",
    check: (user) => {
        if (!user.isActive) throw new ApiError(409, "User is already blocked")
    },
    updates: (req) => ({
        isActive: false,
        blockedAt: new Date(),
        blockedReason: req.validated.reason ?? null,
    }),
    metadata: (req) => (req.validated.reason ? { reason: req.validated.reason } : undefined),
})

// PATCH /users/:id/unblock
export const unblockUser = adminAction({
    action: "user.unblock",
    verb: "unblock",
    check: (user) => {
        if (user.isActive) throw new ApiError(409, "User is not blocked")
    },
    updates: () => ({ isActive: true, blockedAt: null, blockedReason: null }),
})

// PATCH /users/:id/promote: make the user an admin
export const promoteUser = adminAction({
    action: "user.promote",
    verb: "promote",
    check: (user) => {
        if (user.role === "admin") throw new ApiError(409, "User is already an admin")
    },
    updates: () => ({ role: "admin" }),
})

// PATCH /users/:id/demote: make an admin a normal user again
export const demoteUser = adminAction({
    action: "user.demote",
    verb: "demote",
    check: (user) => {
        if (user.role !== "admin") throw new ApiError(409, "User is not an admin")
    },
    updates: () => ({ role: "user" }),
})
