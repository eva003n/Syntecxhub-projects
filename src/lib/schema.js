import z from 'zod'
import { ROLES } from './roles.js'

// Shared rules so sign-up, profile edits and admin edits agree
const username = z.string().trim().min(3).max(30)
  .regex(/^[a-zA-Z0-9_]+$/, "Username may only contain letters, numbers and _");
const email = z.string().trim().toLowerCase().pipe(z.email());
const password = z.string().min(8, "Password must be at least 8 characters").max(72);

// Field rules shared by every admin user schema (no defaults here, so PATCH
// never silently resets fields the client didn't send).
const userFields = {
  username,
  email,
  phoneNumber: z.string().optional(),
  role: z.enum(ROLES).optional(),
  isActive: z.boolean().optional(),
  profilePicture: z.string().optional(),
};

export const idSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid id"),
})

// Admin GET /users: filters + pagination (query strings, so numbers are coerced)
export const listUsersSchema = z.object({
  role: z.enum(ROLES).optional(),
  isActive: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  q: z.string().trim().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

// Admin PATCH /users/:id/block; the reason is optional
export const blockUserSchema = idSchema.extend({
  reason: z.string().trim().min(1).max(500).optional(),
});

// Admin GET /users/:id; ?include=notes populates the user's notes
export const getUserSchema = idSchema.extend({
  include: z.enum(["notes"]).optional(),
});

// Admin POST: full user, with defaults applied. Needs a password so the
// account can actually sign in.
export const userSchema = z.object({
  ...userFields,
  password,
  role: userFields.role.default("user"),
  isActive: userFields.isActive.default(true),
});

// Admin PUT: full replacement of the user (password is not replaced here),
// plus the id from the URL
export const replaceUserSchema = userSchema.omit({ password: true }).extend(idSchema.shape);

// PATCH: any subset of fields, plus the id from the URL
export const patchUserSchema = z
  .object(userFields)
  .partial()
  .extend(idSchema.shape);


// Self-registration. role/isActive are deliberately absent: users can't
// pick their own role.
export const signUpSchema = z.object({ username, email, password });

// PATCH /users/me: the profile fields a user may change on their own
// account. No role, isActive or password.
export const updateProfileSchema = z
  .object({
    username,
    email,
    phoneNumber: z.string().trim(),
    profilePicture: z.string().trim(),
  })
  .partial()
  .strict();

// "identifier" is either the email or the username
export const signInSchema = z.object({
  identifier: z.string().trim().min(1),
  password: z.string().min(1),
});
