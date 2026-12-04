import jwt from "jsonwebtoken";
import { User } from "../models/user.model.js";
import { asyncHandler } from "../utils/asynchandler.js";
import { ApiError } from "../utils/error.js";
import { JWT_EXPIRES_IN, JWT_SECRET } from "../config/env.js";

const signToken = (user) =>
    jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

export const signUp = asyncHandler(async (req, res) => {
    const { username, email, password } = req.validated;

    const existing = await User.findOne({ $or: [{ email }, { username }] });
    if (existing) {
        const field = existing.email === email ? "email" : "username";
        throw new ApiError(409, `A user with that ${field} already exists`);
    }

    // password is hashed by the model's pre-save hook
    const user = await User.create({ username, email, password });

    return res.status(201).json({ data: user, token: signToken(user) });
});

export const signIn = asyncHandler(async (req, res) => {
    const { identifier, password } = req.validated;

    const user = await User.findOne({
        $or: [{ email: identifier.toLowerCase() }, { username: identifier }],
    }).select("+password");

    // Same message for unknown user and wrong password, so attackers
    // can't find out which accounts exist.
    if (!user || !(await user.comparePassword(password))) {
        throw new ApiError(401, "Invalid credentials");
    }

    if (!user.isActive) {
        throw new ApiError(403, "Account is disabled");
    }

    return res.status(200).json({ data: user, token: signToken(user) });
});

export const me = asyncHandler(async (req, res) => {
    return res.status(200).json({ data: req.user });
});
