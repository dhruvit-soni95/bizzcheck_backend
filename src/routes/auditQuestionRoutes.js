import express from "express";

import {
    getAuditQuestions,
    getAuditQuestionById,
    createAuditQuestion,
    updateAuditQuestion,
    deleteAuditQuestion,
    restoreAuditQuestion,
    toggleAuditQuestionStatus,
    getQuestionsByCategory,
    reorderAuditQuestions,
    getAuditQuestionStats,
} from "../controllers/auditQuestionController.js";

import { protect, authorize } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

// IMPORTANT: specific routes before /:id
router.get("/stats", authorize("superadmin", "admin"), getAuditQuestionStats);
router.get("/category/:categoryId", authorize("superadmin", "admin", "auditor"), getQuestionsByCategory);

router.patch("/reorder", authorize("superadmin", "admin"), reorderAuditQuestions);

router.get("/", authorize("superadmin", "admin", "auditor"), getAuditQuestions);
router.post("/", authorize("superadmin", "admin"), createAuditQuestion);

router.get("/:id", authorize("superadmin", "admin", "auditor"), getAuditQuestionById);
router.put("/:id", authorize("superadmin", "admin"), updateAuditQuestion);
router.delete("/:id", authorize("superadmin", "admin"), deleteAuditQuestion);

router.patch("/:id/restore", authorize("superadmin", "admin"), restoreAuditQuestion);
router.patch("/:id/status", authorize("superadmin", "admin"), toggleAuditQuestionStatus);

export default router;