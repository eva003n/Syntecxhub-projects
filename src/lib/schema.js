import z from 'zod'

// Field rules shared by every user schema (no defaults here, so PATCH
// never silently resets fields the client didn't send).
const userFields = {
  username: z.string(),
  email: z.string(),
  phoneNumber: z.string().optional(),
  role: z.string().optional(),
  isActive: z.boolean().optional(),
  profilePicture: z.string().optional(),
};

export const idSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid id"),
})

// POST: full user, with defaults applied
export const userSchema = z.object({
  ...userFields,
  role: userFields.role.default("user"),
  isActive: userFields.isActive.default(true),
});

// PUT: full replacement of the user, plus the id from the URL
export const replaceUserSchema = userSchema.extend(idSchema.shape);

// PATCH: any subset of fields, plus the id from the URL
export const patchUserSchema = z
  .object(userFields)
  .partial()
  .extend(idSchema.shape);
