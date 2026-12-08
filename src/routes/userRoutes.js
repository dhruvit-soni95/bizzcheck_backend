import express from "express";

import {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
  resetUserPassword,
} from "../controllers/userController.js";

import { protect } from "../middleware/authMiddleware.js";

import {
  adminOrSuperAdmin,
  superadminOnly,
} from "../middleware/roleMiddleware.js";

const router = express.Router();

/*
|--------------------------------------------------------------------------
| USER MANAGEMENT
|--------------------------------------------------------------------------
| SuperAdmin: full user management (create / update / delete / password).
| Admin:      read-only (needed to pick auditors when assigning audits).
| Auditor / User: no access.
|--------------------------------------------------------------------------
*/

router.get("/", protect, adminOrSuperAdmin, getUsers);
router.get("/:id", protect, adminOrSuperAdmin, getUserById);

router.post("/", protect, superadminOnly, createUser);
router.put("/:id", protect, superadminOnly, updateUser);
router.patch("/:id/password", protect, superadminOnly, resetUserPassword);
router.delete("/:id", protect, superadminOnly, deleteUser);

export default router;
