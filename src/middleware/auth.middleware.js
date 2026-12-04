import jwt from "jsonwebtoken"
import { JWT_SECRET } from "../config/env.js"
import { User } from "../models/user.model.js"
import { asyncHandler } from "../utils/asynchandler.js"
import { ApiError } from "../utils/error.js"

// Requires "Authorization: Bearer <token>". Sets req.user on success.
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
    if (!user || !user.isActive) {
        throw new ApiError(401, "Invalid token")
    }

    req.user = user
    next()
})

// Use after requireAuth. Lets the request through only if req.user has one
// of the given roles.
export const requireRole = (...roles) => (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
        return next(new ApiError(403, "You do not have permission to do this"))
    }
    next()
}
