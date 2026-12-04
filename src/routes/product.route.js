import { Router } from "express";
import {
  createProduct,
  deleteProduct,
  getProduct,
  getProducts,
  updateProduct,
} from "../controllers/product.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { idSchema } from "../lib/schema.js";
import {
  listProductsSchema,
  patchProductSchema,
  productSchema,
  replaceProductSchema,
} from "../lib/product.schema.js";

const router = Router();

// reading products is public; changing them requires a valid token
router.get("/", validate(listProductsSchema), getProducts);
router.get("/:id", validate(idSchema), getProduct);
router.post("/", requireAuth, validate(productSchema), createProduct);
router.put("/:id", requireAuth, validate(replaceProductSchema), updateProduct);
router.patch("/:id", requireAuth, validate(patchProductSchema), updateProduct);
router.delete("/:id", requireAuth, validate(idSchema), deleteProduct);

export default router;
