import { Router } from "express";
import {
  createProduct,
  deleteProduct,
  getProduct,
  getProducts,
  updateProduct,
} from "../controllers/product.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { idSchema } from "../lib/schema.js";
import {
  listProductsSchema,
  patchProductSchema,
  productSchema,
  replaceProductSchema,
} from "../lib/product.schema.js";

const router = Router();

router.post("/", validate(productSchema), createProduct);
router.get("/", validate(listProductsSchema), getProducts);
router.get("/:id", validate(idSchema), getProduct);
router.put("/:id", validate(replaceProductSchema), updateProduct);
router.patch("/:id", validate(patchProductSchema), updateProduct);
router.delete("/:id", validate(idSchema), deleteProduct);

export default router;
