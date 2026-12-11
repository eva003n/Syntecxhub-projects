import {Router} from 'express'
import { createUsers, deleteUsers, getUsers, updateUsers, getUser, getMe, getMeWithNotes, updateMe } from '../controllers/user.controller.js';
import { validate } from '../middleware/validate.middleware.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import { getUserSchema, idSchema, patchUserSchema, replaceUserSchema, updateProfileSchema, userSchema } from '../lib/schema.js';

const router = Router();

// every /users route requires a valid token
router.use(requireAuth);

// Self-service profile. Accounts are created with POST /auth/sign-up; these
// routes only read and edit the signed-in user's own profile. They must be
// registered before "/:id", or "me" would be matched as an id.
router.get("/me", getMe);
router.get("/me/notes", getMeWithNotes);
router.patch("/me", validate(updateProfileSchema), updateMe);

// Admin-only user management
router.use(requireRole("admin"));

router.post("/", validate(userSchema),  createUsers);
router.get("/",  getUsers);
router.get("/:id", validate(getUserSchema), getUser);
router.put("/:id", validate(replaceUserSchema), updateUsers);
router.patch("/:id", validate(patchUserSchema), updateUsers);
router.delete("/:id", validate(idSchema), deleteUsers);

export default router;
