import z from "zod";
import { idSchema } from "./schema.js";

const productFields = {
  name: z.string().trim().min(1, "Name is required"),
  price: z.number().nonnegative("Price must be 0 or more"),
  description: z.string().optional(),
  category: z.string().trim().toLowerCase().min(1, "Category is required"),
};

// POST: full product
export const productSchema = z.object(productFields);

// PUT: full replacement, plus the id from the URL
export const replaceProductSchema = productSchema.extend(idSchema.shape);

// PATCH: any subset of fields, plus the id from the URL
export const patchProductSchema = productSchema.partial().extend(idSchema.shape);

// GET /: filters + pagination (query strings, so numbers are coerced)
export const listProductsSchema = z
  .object({
    category: z.string().trim().toLowerCase().optional(),
    minPrice: z.coerce.number().nonnegative().optional(),
    maxPrice: z.coerce.number().nonnegative().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  })
  .refine(
    ({ minPrice, maxPrice }) =>
      minPrice === undefined || maxPrice === undefined || minPrice <= maxPrice,
    { message: "minPrice cannot be greater than maxPrice", path: ["minPrice"] },
  );
