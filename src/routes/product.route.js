import { Router } from "express";
import {
  createProduct,
  deleteProduct,
  getProduct,
  getProducts,
  updateProduct,
} from "../controllers/product.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth, requireRole } from "../middleware/auth.middleware.js";
import { idSchema } from "../lib/schema.js";
import {
  listProductsSchema,
  patchProductSchema,
  productSchema,
  replaceProductSchema,
} from "../lib/product.schema.js";

const router = Router();

// reading products is public; changing them is admin-only
router.get("/", validate(listProductsSchema), getProducts);
router.get("/:id", validate(idSchema), getProduct);
router.post("/", requireAuth, requireRole("admin"), validate(productSchema), createProduct);
router.put("/:id", requireAuth, requireRole("admin"), validate(replaceProductSchema), updateProduct);
router.patch("/:id", requireAuth, requireRole("admin"), validate(patchProductSchema), updateProduct);
router.delete("/:id", requireAuth, requireRole("admin"), validate(idSchema), deleteProduct);

export default router;
