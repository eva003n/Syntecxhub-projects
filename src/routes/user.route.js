import {Router} from 'express'
import { createUsers, deleteUsers, getUsers, updateUsers, getUser } from '../controllers/user.controller.js';
import { validate } from '../middleware/validate.middleware.js';
import { idSchema, patchUserSchema, replaceUserSchema, userSchema } from '../lib/schema.js';

const router = Router();

router.post("/", validate(userSchema),  createUsers);
router.get("/",  getUsers);
router.get("/:id", validate(idSchema), getUser);
router.put("/:id", validate(replaceUserSchema), updateUsers);
router.patch("/:id", validate(patchUserSchema), updateUsers);
router.delete("/:id", validate(idSchema), deleteUsers);

export default router;
