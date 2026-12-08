import express from "express";

import {
  createAuditRequest,
  getAuditRequests,
  getAuditRequestById,
  updateAuditRequest,
  assignAuditRequest,
  addContactHistory,
  deleteAuditRequest,
  getAuditRequestStats,
} from "../controllers/auditRequestController.js";

import { protect } from "../middleware/authMiddleware.js";

import {
  adminOrSuperAdmin,
} from "../middleware/roleMiddleware.js";

import upload from "../middleware/uploadMiddleware.js";

const router = express.Router();

/*
|--------------------------------------------------------------------------
| PUBLIC
|--------------------------------------------------------------------------
|
| POST /api/audit-requests
|
| Customer submits an audit request without login.
|
| Supports:
|
| - Form fields
| - Multiple uploaded documents
| - documentTypes[]
|
| The frontend should send files using:
|
|   documents
|
|--------------------------------------------------------------------------
*/

router.post(
  "/",
  upload.fields([
    {
      name: "documents",
      maxCount: 10,
    },
  ]),
  createAuditRequest
);

/*
|--------------------------------------------------------------------------
| PROTECTED ADMIN / SUPERADMIN ROUTES
|--------------------------------------------------------------------------
|
| Everything below this point requires:
|
| 1. Valid JWT
| 2. Active User
| 3. Admin or SuperAdmin role
|
|--------------------------------------------------------------------------
*/

router.use(protect);

router.use(
  adminOrSuperAdmin
);

/*
|--------------------------------------------------------------------------
| STATISTICS
|--------------------------------------------------------------------------
|
| GET /api/audit-requests/stats
|
| IMPORTANT:
| Keep this before /:id.
|
|--------------------------------------------------------------------------
*/

router.get(
  "/stats",
  getAuditRequestStats
);

/*
|--------------------------------------------------------------------------
| LIST ALL AUDIT REQUESTS
|--------------------------------------------------------------------------
|
| GET /api/audit-requests
|
| Supports:
|
| ?page=1
| ?limit=20
| ?status=new
| ?priority=high
| ?businessType=restaurant
| ?search=ABC
| ?sort=newest
|
|--------------------------------------------------------------------------
*/

router.get(
  "/",
  getAuditRequests
);

/*
|--------------------------------------------------------------------------
| GET SINGLE AUDIT REQUEST
|--------------------------------------------------------------------------
|
| GET /api/audit-requests/:id
|
|--------------------------------------------------------------------------
*/

router.get(
  "/:id",
  getAuditRequestById
);

/*
|--------------------------------------------------------------------------
| UPDATE AUDIT REQUEST
|--------------------------------------------------------------------------
|
| PUT /api/audit-requests/:id
|
| Can update:
|
| - status
| - priority
| - adminNotes
| - rejectionReason
| - cancellationReason
|
|--------------------------------------------------------------------------
*/

router.put(
  "/:id",
  updateAuditRequest
);

/*
|--------------------------------------------------------------------------
| ASSIGN AUDIT REQUEST
|--------------------------------------------------------------------------
|
| PUT /api/audit-requests/:id/assign
|
| Assigns the request to an Admin or SuperAdmin.
|
|--------------------------------------------------------------------------
*/

router.put(
  "/:id/assign",
  assignAuditRequest
);

/*
|--------------------------------------------------------------------------
| ADD CONTACT HISTORY
|--------------------------------------------------------------------------
|
| POST /api/audit-requests/:id/contact
|
| Example:
|
| {
|   "type": "call",
|   "note": "Spoke with restaurant owner. They requested a quotation."
| }
|
|--------------------------------------------------------------------------
*/

router.post(
  "/:id/contact",
  addContactHistory
);

/*
|--------------------------------------------------------------------------
| DELETE AUDIT REQUEST
|--------------------------------------------------------------------------
|
| DELETE /api/audit-requests/:id
|
|--------------------------------------------------------------------------
*/

router.delete(
  "/:id",
  deleteAuditRequest
);

/*
|--------------------------------------------------------------------------
| EXPORT
|--------------------------------------------------------------------------
*/

export default router;