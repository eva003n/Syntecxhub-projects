import jwt from "jsonwebtoken"
import { JWT_SECRET } from "../config/env.js"
import { User } from "../models/user.model.js"
import { asyncHandler } from "../utils/asynchandler.js"
import { ApiError } from "../utils/error.js"

// Requires "Authorization: Bearer <token>". On success sets req.user (the
// user record) and req.auth (the verified token payload: sub and role).
export const requireAuth = asyncHandler(async (req, res, next) => {
    const header = req.headers.authorization ?? ""
    const [scheme, token] = header.split(" ")

    if (scheme !== "Bearer" || !token) {
        throw new ApiError(401, "Authentication required")
    }

    let payload
    try {
        payload = jwt.verify(token, JWT_SECRET)
    } catch (err) {
        if (err.name === "TokenExpiredError") {
            throw new ApiError(401, "Token expired")
        }
        throw new ApiError(401, "Invalid token")
    }

    // Make sure the user still exists and is active
    const user = await User.findById(payload.sub)
    if (!user) {
        throw new ApiError(401, "Invalid token")
    }
    if (!user.isActive) {
        throw new ApiError(403, "Account is disabled")
    }

    // The role in the token must still be the user's role. Otherwise a
    // demoted admin could keep using an old token until it expires.
    if (payload.role !== user.role) {
        throw new ApiError(401, "Your role has changed. Sign in again")
    }

    req.user = user
    req.auth = { sub: payload.sub, role: payload.role }
    next()
})

// Use after requireAuth. Lets the request through only if the role in the
// JWT is one of the given roles. requireAuth has already checked that this
// role is still the user's current one.
export const requireRole = (...roles) => (req, res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
        return next(new ApiError(403, "You do not have permission to do this"))
    }
    next()
}
