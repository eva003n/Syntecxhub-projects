import { Router } from "express"
import { me, signIn, signUp } from "../controllers/auth.controller.js"
import { validate } from "../middleware/validate.middleware.js"
import { requireAuth } from "../middleware/auth.middleware.js"
import { signInSchema, signUpSchema } from "../lib/schema.js"

const router = Router()

router.post("/sign-up", validate(signUpSchema), signUp);
router.post("/sign-in", validate(signInSchema), signIn);
router.get("/me", requireAuth, me);

export default router;
