import {Router} from 'express'
import {
  blockUser,
  createUsers,
  deleteUsers,
  demoteUser,
  getMe,
  getMeWithNotes,
  getUser,
  getUsers,
  promoteUser,
  unblockUser,
  updateMe,
  updateUsers,
} from '../controllers/user.controller.js';
import { validate } from '../middleware/validate.middleware.js';
import { requireAuth, requireRole } from '../middleware/auth.middleware.js';
import {
  blockUserSchema,
  getUserSchema,
  idSchema,
  listUsersSchema,
  patchUserSchema,
  replaceUserSchema,
  updateProfileSchema,
  userSchema,
} from '../lib/schema.js';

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
router.get("/", validate(listUsersSchema), getUsers);
router.get("/:id", validate(getUserSchema), getUser);
router.put("/:id", validate(replaceUserSchema), updateUsers);
router.patch("/:id", validate(patchUserSchema), updateUsers);
router.delete("/:id", validate(idSchema), deleteUsers);

router.patch("/:id/block", validate(blockUserSchema), blockUser);
router.patch("/:id/unblock", validate(idSchema), unblockUser);
router.patch("/:id/promote", validate(idSchema), promoteUser);
router.patch("/:id/demote", validate(idSchema), demoteUser);

export default router;
