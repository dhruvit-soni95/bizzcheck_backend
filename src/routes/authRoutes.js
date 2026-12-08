// backend/src/routes/authRoutes.js

import express from "express";

import {
  login,
  getMe,
  logout,
  changePassword,
  forgotPassword,
  resetPassword,
  updateProfile,
  register,
} from "../controllers/authController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";

const router = express.Router();

/* =========================================================
   PUBLIC AUTH ROUTES
========================================================= */

// Login
// Works for:
// - Superadmin
// - Admin
// - Auditor
router.post(
  "/login",
  login
);

// Public learner registration (role "user" only)
router.post(
  "/register",
  register
);

// Forgot password
router.post(
  "/forgot-password",
  forgotPassword
);

// Reset password
router.post(
  "/reset-password",
  resetPassword
);

/* =========================================================
   PROTECTED AUTH ROUTES
========================================================= */

router.use(protect);

/* =========================================================
   CURRENT USER
========================================================= */

// Get logged-in user
router.get(
  "/me",
  getMe
);

/* =========================================================
   LOGOUT
========================================================= */

// Logout
router.post(
  "/logout",
  logout
);

/* =========================================================
   PASSWORD
========================================================= */

// Change password
router.post(
  "/change-password",
  changePassword
);

/* =========================================================
   PROFILE
========================================================= */

// Update logged-in user's profile
router.put(
  "/profile",
  updateProfile
);

export default router;