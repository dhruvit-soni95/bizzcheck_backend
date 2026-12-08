// ============================================================
// AUDIT EVIDENCE CONTROLLER
// backend/src/controllers/auditEvidenceController.js
// ============================================================

import fs from "fs";
import path from "path";
import crypto from "crypto";
import mongoose from "mongoose";

import Audit from "../models/Audit.js";
import AuditEvidence from "../models/AuditEvidence.js";
import Restaurant from "../models/Restaurant.js";

// ============================================================
// CONFIG
// ============================================================

const UPLOAD_ROOT = path.join(
  process.cwd(),
  "uploads",
  "audit-evidence"
);

const MAX_FILE_SIZE = 25 * 1024 * 1024;

// ============================================================
// HELPERS
// ============================================================

const ensureUploadDirectory = () => {
  if (!fs.existsSync(UPLOAD_ROOT)) {
    fs.mkdirSync(UPLOAD_ROOT, {
      recursive: true,
    });
  }
};

// ------------------------------------------------------------
// ERROR MESSAGE
// ------------------------------------------------------------

const getErrorMessage = (error, fallback = "Something went wrong.") => {
  return (
    error?.response?.data?.message ||
    error?.message ||
    fallback
  );
};

// ------------------------------------------------------------
// USER ROLE
// ------------------------------------------------------------

const getUserRole = (req) => {
  return (
    req.user?.role ||
    req.user?.userRole ||
    req.user?.type ||
    ""
  ).toLowerCase();
};

// ------------------------------------------------------------
// USER ID
// ------------------------------------------------------------

const getUserId = (req) => {
  return (
    req.user?._id ||
    req.user?.id ||
    req.user?.userId ||
    null
  );
};

// ------------------------------------------------------------
// USER NAME
// ------------------------------------------------------------

const getUserName = (req) => {
  return (
    req.user?.name ||
    req.user?.fullName ||
    req.user?.username ||
    [req.user?.firstName, req.user?.lastName]
      .filter(Boolean)
      .join(" ") ||
    req.user?.email ||
    ""
  );
};

// ------------------------------------------------------------
// SAFE OBJECT ID
// ------------------------------------------------------------

const isValidObjectId = (value) => {
  return mongoose.Types.ObjectId.isValid(value);
};

// ------------------------------------------------------------
// FILE TYPE
// ------------------------------------------------------------

const getEvidenceType = (file) => {
  const mimeType = (file?.mimetype || "").toLowerCase();

  if (mimeType.startsWith("image/")) {
    return "image";
  }

  if (mimeType.startsWith("video/")) {
    return "video";
  }

  if (mimeType.startsWith("audio/")) {
    return "audio";
  }

  if (mimeType === "application/pdf") {
    return "pdf";
  }

  if (
    mimeType.includes("word") ||
    mimeType.includes("excel") ||
    mimeType.includes("spreadsheet") ||
    mimeType.includes("document") ||
    mimeType === "text/plain"
  ) {
    return "document";
  }

  return "other";
};

// ------------------------------------------------------------
// FILE EXTENSION
// ------------------------------------------------------------

const getFileExtension = (fileName = "") => {
  return path
    .extname(fileName)
    .replace(".", "")
    .toLowerCase();
};

// ------------------------------------------------------------
// SAFE FILE NAME
// ------------------------------------------------------------

const sanitizeFileName = (fileName = "") => {
  return fileName
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_");
};

// ------------------------------------------------------------
// FILE HASH
// ------------------------------------------------------------

const calculateFileHash = (filePath) => {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");

    const stream = fs.createReadStream(filePath);

    stream.on("data", (chunk) => {
      hash.update(chunk);
    });

    stream.on("end", () => {
      resolve(hash.digest("hex"));
    });

    stream.on("error", reject);
  });
};

// ------------------------------------------------------------
// RESTAURANT NAME
// ------------------------------------------------------------

const getRestaurantName = (restaurant) => {
  if (!restaurant) {
    return "";
  }

  return (
    restaurant.restaurantName ||
    restaurant.name ||
    restaurant.businessName ||
    restaurant.brandName ||
    ""
  );
};

// ------------------------------------------------------------
// CATEGORY
// ------------------------------------------------------------

const normalizeCategory = (category) => {
  const allowedCategories = [
    "general",
    "food_safety",
    "hygiene",
    "equipment",
    "documentation",
  ];

  if (!category) {
    return "general";
  }

  return allowedCategories.includes(category)
    ? category
    : "general";
};

// ------------------------------------------------------------
// EVIDENCE NUMBER
// ------------------------------------------------------------

const generateEvidenceNumber = async () => {
  const year = new Date().getFullYear();

  const prefix = `EVD-${year}-`;

  const lastEvidence = await AuditEvidence.findOne({
    evidenceNumber: {
      $regex: `^${prefix}`,
    },
  })
    .sort({
      createdAt: -1,
    })
    .select("evidenceNumber")
    .lean();

  let nextNumber = 1;

  if (lastEvidence?.evidenceNumber) {
    const parts = lastEvidence.evidenceNumber.split("-");

    const lastNumber = Number(
      parts[parts.length - 1]
    );

    if (Number.isFinite(lastNumber)) {
      nextNumber = lastNumber + 1;
    }
  }

  return `${prefix}${String(nextNumber).padStart(6, "0")}`;
};

// ------------------------------------------------------------
// SERIALIZE EVIDENCE
// ------------------------------------------------------------

const serializeEvidence = (evidence, req) => {
  if (!evidence) {
    return null;
  }

  const item =
    typeof evidence.toObject === "function"
      ? evidence.toObject()
      : evidence;

  let url = item.fileUrl || "";

  /*
  |--------------------------------------------------------------------------
  | LOCAL FILE URL
  |--------------------------------------------------------------------------
  */

  if (
    url &&
    !url.startsWith("http://") &&
    !url.startsWith("https://")
  ) {
    const protocol =
      req.protocol || "http";

    const host =
      req.get("host") || "localhost:5000";

    if (!url.startsWith("/")) {
      url = `/${url}`;
    }

    url = `${protocol}://${host}${url}`;
  }

  /*
  |--------------------------------------------------------------------------
  | THUMBNAIL
  |--------------------------------------------------------------------------
  */

  let thumbnailUrl =
    item.thumbnailUrl || "";

  if (
    thumbnailUrl &&
    !thumbnailUrl.startsWith("http://") &&
    !thumbnailUrl.startsWith("https://")
  ) {
    const protocol =
      req.protocol || "http";

    const host =
      req.get("host") || "localhost:5000";

    if (!thumbnailUrl.startsWith("/")) {
      thumbnailUrl = `/${thumbnailUrl}`;
    }

    thumbnailUrl = `${protocol}://${host}${thumbnailUrl}`;
  }

  return {
    ...item,

    id: item._id?.toString?.() || item.id,

    _id: item._id?.toString?.() || item.id,

    name:
      item.originalFileName ||
      item.fileName ||
      item.title ||
      "Evidence",

    url,

    thumbnailUrl,

    size: item.fileSize || 0,

    type: item.mimeType || "",

    category:
      item.category || "general",

    remarks:
      item.remarks || "",

    uploadedAt:
      item.uploadedAt ||
      item.createdAt,
  };
};

// ------------------------------------------------------------
// AUTHORIZATION
// ------------------------------------------------------------

const canAccessAudit = async (
  audit,
  req
) => {
  const role = getUserRole(req);

  const userId = getUserId(req);

  /*
  |--------------------------------------------------------------------------
  | SUPERADMIN / ADMIN
  |--------------------------------------------------------------------------
  */

  if (
    role === "superadmin" ||
    role === "admin"
  ) {
    return true;
  }

  /*
  |--------------------------------------------------------------------------
  | AUDITOR
  |--------------------------------------------------------------------------
  */

  if (role === "auditor") {
    if (!userId) {
      return false;
    }

    if (!audit?.auditor) {
      return false;
    }

    return (
      audit.auditor.toString() ===
      userId.toString()
    );
  }

  return false;
};

// ============================================================
// GET AUDIT EVIDENCE
// GET /api/audits/:id/evidence
// ============================================================

export const getAuditEvidence = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid audit ID.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | FIND AUDIT
    |--------------------------------------------------------------------------
    */

    const audit = await Audit.findById(id)
      .populate(
        "restaurant",
        "restaurantName name businessName brandName address businessAddress city state pincode"
      )
      .lean();

    if (!audit) {
      return res.status(404).json({
        success: false,
        message: "Audit not found.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | AUTHORIZATION
    |--------------------------------------------------------------------------
    */

    const allowed = await canAccessAudit(
      audit,
      req
    );

    if (!allowed) {
      return res.status(403).json({
        success: false,
        message:
          "You do not have permission to access this audit evidence.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | QUERY
    |--------------------------------------------------------------------------
    */

    const evidence = await AuditEvidence.find({
      audit: id,

      /*
      | Do not display soft deleted evidence.
      */
      status: {
        $ne: "deleted",
      },
    })
      .sort({
        createdAt: -1,
      })
      .lean();

    /*
    |--------------------------------------------------------------------------
    | RESPONSE
    |--------------------------------------------------------------------------
    */

    return res.status(200).json({
      success: true,

      audit: {
        _id: audit._id,
        auditNumber:
          audit.auditNumber || "",
        restaurant:
          audit.restaurant || null,
        title:
          audit.title || "",
        auditType:
          audit.auditType ||
          audit.type ||
          "",
        startDate:
          audit.startDate || null,
        dueDate:
          audit.dueDate || null,
        durationDays:
          audit.durationDays || null,
        status:
          audit.status || "",
      },

      evidence: evidence.map((item) =>
        serializeEvidence(item, req)
      ),

      count: evidence.length,
    });
  } catch (error) {
    console.error(
      "getAuditEvidence error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: getErrorMessage(
        error,
        "Failed to load audit evidence."
      ),
    });
  }
};

// ============================================================
// UPLOAD AUDIT EVIDENCE
// POST /api/audits/:id/evidence
// ============================================================

export const uploadAuditEvidence = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid audit ID.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | FIND AUDIT
    |--------------------------------------------------------------------------
    */

    const audit = await Audit.findById(id)
      .populate(
        "restaurant",
        "restaurantName name businessName brandName address businessAddress city state pincode"
      );

    if (!audit) {
      return res.status(404).json({
        success: false,
        message: "Audit not found.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | AUTHORIZATION
    |--------------------------------------------------------------------------
    */

    const allowed = await canAccessAudit(
      audit,
      req
    );

    if (!allowed) {
      return res.status(403).json({
        success: false,
        message:
          "You do not have permission to upload evidence for this audit.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | FILES
    |--------------------------------------------------------------------------
    */

    const files = Array.isArray(req.files)
      ? req.files
      : req.file
      ? [req.file]
      : [];

    if (!files.length) {
      return res.status(400).json({
        success: false,
        message:
          "Please select at least one evidence file.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | CATEGORY
    |--------------------------------------------------------------------------
    */

    const category = normalizeCategory(
      req.body?.category
    );

    /*
    |--------------------------------------------------------------------------
    | USER
    |--------------------------------------------------------------------------
    */

    const uploadedBy = getUserId(req);

    if (!uploadedBy) {
      return res.status(401).json({
        success: false,
        message:
          "Authenticated user information is missing.",
      });
    }

    const uploadedByRole =
      getUserRole(req);

    const uploadedByName =
      getUserName(req);

    /*
    |--------------------------------------------------------------------------
    | UPLOAD DIRECTORY
    |--------------------------------------------------------------------------
    */

    ensureUploadDirectory();

    /*
    |--------------------------------------------------------------------------
    | AUDIT DIRECTORY
    |--------------------------------------------------------------------------
    */

    const auditDirectory = path.join(
      UPLOAD_ROOT,
      id.toString()
    );

    if (!fs.existsSync(auditDirectory)) {
      fs.mkdirSync(auditDirectory, {
        recursive: true,
      });
    }

    /*
    |--------------------------------------------------------------------------
    | RESTAURANT
    |--------------------------------------------------------------------------
    */

    const restaurant =
      audit.restaurant;

    const restaurantId =
      restaurant?._id ||
      audit.restaurant;

    const restaurantName =
      getRestaurantName(
        restaurant
      );

    /*
    |--------------------------------------------------------------------------
    | CREATE EVIDENCE
    |--------------------------------------------------------------------------
    */

    const createdEvidence = [];

    for (const file of files) {
      /*
      |--------------------------------------------------------------------------
      | FILE SIZE VALIDATION
      |--------------------------------------------------------------------------
      */

      const fileSize =
        Number(file.size) || 0;

      if (fileSize > MAX_FILE_SIZE) {
        /*
        | Remove uploaded file if it already
        | exists on disk.
        */

        if (
          file.path &&
          fs.existsSync(file.path)
        ) {
          fs.unlinkSync(file.path);
        }

        continue;
      }

      /*
      |--------------------------------------------------------------------------
      | ORIGINAL FILE NAME
      |--------------------------------------------------------------------------
      */

      const originalFileName =
        file.originalname ||
        file.filename ||
        "evidence";

      /*
      |--------------------------------------------------------------------------
      | SAFE FILE NAME
      |--------------------------------------------------------------------------
      */

      const extension =
        getFileExtension(
          originalFileName
        );

      const generatedFileName =
        `${Date.now()}-${crypto
          .randomBytes(6)
          .toString("hex")}${
          extension
            ? `.${extension}`
            : ""
        }`;

      /*
      |--------------------------------------------------------------------------
      | TARGET PATH
      |--------------------------------------------------------------------------
      */

      const targetPath = path.join(
        auditDirectory,
        generatedFileName
      );

      /*
      |--------------------------------------------------------------------------
      | MOVE FILE
      |--------------------------------------------------------------------------
      */

      if (
        file.path &&
        fs.existsSync(file.path)
      ) {
        fs.renameSync(
          file.path,
          targetPath
        );
      } else if (
        file.buffer
      ) {
        fs.writeFileSync(
          targetPath,
          file.buffer
        );
      } else {
        /*
        | Multer memory/disk storage should
        | provide either path or buffer.
        */

        continue;
      }

      /*
      |--------------------------------------------------------------------------
      | FILE HASH
      |--------------------------------------------------------------------------
      */

      let fileHash = "";

      try {
        fileHash =
          await calculateFileHash(
            targetPath
          );
      } catch (hashError) {
        console.warn(
          "Unable to calculate evidence hash:",
          hashError
        );
      }

      /*
      |--------------------------------------------------------------------------
      | FILE TYPE
      |--------------------------------------------------------------------------
      */

      const evidenceType =
        getEvidenceType(file);

      /*
      |--------------------------------------------------------------------------
      | FILE URL
      |--------------------------------------------------------------------------
      */

      const relativeUrl =
        `/uploads/audit-evidence/${id}/${generatedFileName}`;

      /*
      |--------------------------------------------------------------------------
      | EVIDENCE NUMBER
      |--------------------------------------------------------------------------
      */

      const evidenceNumber =
        await generateEvidenceNumber();

      /*
      |--------------------------------------------------------------------------
      | CREATE DOCUMENT
      |--------------------------------------------------------------------------
      */

      const evidence =
        await AuditEvidence.create({
          evidenceNumber,

          audit: audit._id,

          auditNumber:
            audit.auditNumber || "",

          restaurant:
            restaurantId,

          restaurantName,

          question:
            req.body?.question || null,

          questionText:
            req.body?.questionText || "",

          category,

          categoryName:
            category
              .replace(/_/g, " ")
              .replace(/\b\w/g, (char) =>
                char.toUpperCase()
              ),

          type: evidenceType,

          title:
            req.body?.title ||
            originalFileName,

          description:
            req.body?.description || "",

          originalFileName,

          fileName:
            generatedFileName,

          mimeType:
            file.mimetype || "",

          fileSize,

          fileExtension:
            extension,

          storageProvider:
            "local",

          fileUrl:
            relativeUrl,

          storagePath:
            targetPath,

          publicId:
            "",

          thumbnailUrl:
            "",

          thumbnailPublicId:
            "",

          uploadedBy,

          uploadedByName,

          uploadedByRole,

          uploadedAt:
            new Date(),

          status:
            "uploaded",

          isVerified:
            false,

          remarks:
            req.body?.remarks || "",

          notes:
            req.body?.notes || "",

          capturedAt:
            req.body?.capturedAt
              ? new Date(
                  req.body.capturedAt
                )
              : null,

          location: {
            latitude:
              req.body?.latitude
                ? Number(
                    req.body.latitude
                  )
                : null,

            longitude:
              req.body?.longitude
                ? Number(
                    req.body.longitude
                  )
                : null,

            accuracy:
              req.body?.accuracy
                ? Number(
                    req.body.accuracy
                  )
                : null,
          },

          device:
            req.body?.device || "",

          userAgent:
            req.headers?.["user-agent"] ||
            "",

          fileHash,

          metadata: {
            uploadedFrom:
              "auditor_evidence",

            ipAddress:
              req.ip || "",

            category,
          },
        });

      createdEvidence.push(
        serializeEvidence(
          evidence,
          req
        )
      );
    }

    /*
    |--------------------------------------------------------------------------
    | NO FILES CREATED
    |--------------------------------------------------------------------------
    */

    if (!createdEvidence.length) {
      return res.status(400).json({
        success: false,
        message:
          "No valid evidence files were uploaded.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | RESPONSE
    |--------------------------------------------------------------------------
    */

    return res.status(201).json({
      success: true,

      message: `${createdEvidence.length} evidence file${
        createdEvidence.length > 1
          ? "s"
          : ""
      } uploaded successfully.`,

      evidence:
        createdEvidence,

      data:
        createdEvidence,
    });
  } catch (error) {
    console.error(
      "uploadAuditEvidence error:",
      error
    );

    /*
    |--------------------------------------------------------------------------
    | CLEANUP TEMP FILE
    |--------------------------------------------------------------------------
    */

    try {
      if (Array.isArray(req.files)) {
        for (const file of req.files) {
          if (
            file.path &&
            fs.existsSync(file.path)
          ) {
            fs.unlinkSync(
              file.path
            );
          }
        }
      }
    } catch (cleanupError) {
      console.warn(
        "Evidence cleanup failed:",
        cleanupError
      );
    }

    /*
    |--------------------------------------------------------------------------
    | RESPONSE
    |--------------------------------------------------------------------------
    */

    return res.status(500).json({
      success: false,
      message: getErrorMessage(
        error,
        "Failed to upload audit evidence."
      ),
    });
  }
};

// ============================================================
// UPDATE EVIDENCE
// PATCH /api/audits/:id/evidence/:evidenceId
// ============================================================

export const updateAuditEvidence = async (
  req,
  res
) => {
  try {
    const {
      id,
      evidenceId,
    } = req.params;

    if (
      !isValidObjectId(id) ||
      !isValidObjectId(evidenceId)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid audit or evidence ID.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | FIND AUDIT
    |--------------------------------------------------------------------------
    */

    const audit = await Audit.findById(
      id
    );

    if (!audit) {
      return res.status(404).json({
        success: false,
        message: "Audit not found.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | AUTHORIZATION
    |--------------------------------------------------------------------------
    */

    const allowed = await canAccessAudit(
      audit,
      req
    );

    if (!allowed) {
      return res.status(403).json({
        success: false,
        message:
          "You do not have permission to update evidence for this audit.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | FIND EVIDENCE
    |--------------------------------------------------------------------------
    */

    const evidence =
      await AuditEvidence.findOne({
        _id: evidenceId,
        audit: id,
      });

    if (!evidence) {
      return res.status(404).json({
        success: false,
        message: "Evidence not found.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | UPDATE REMARKS
    |--------------------------------------------------------------------------
    */

    if (
      Object.prototype.hasOwnProperty.call(
        req.body,
        "remarks"
      )
    ) {
      evidence.remarks =
        req.body.remarks || "";
    }

    /*
    |--------------------------------------------------------------------------
    | UPDATE NOTES
    |--------------------------------------------------------------------------
    */

    if (
      Object.prototype.hasOwnProperty.call(
        req.body,
        "notes"
      )
    ) {
      evidence.notes =
        req.body.notes || "";
    }

    /*
    |--------------------------------------------------------------------------
    | UPDATE DESCRIPTION
    |--------------------------------------------------------------------------
    */

    if (
      Object.prototype.hasOwnProperty.call(
        req.body,
        "description"
      )
    ) {
      evidence.description =
        req.body.description || "";
    }

    /*
    |--------------------------------------------------------------------------
    | UPDATE TITLE
    |--------------------------------------------------------------------------
    */

    if (
      Object.prototype.hasOwnProperty.call(
        req.body,
        "title"
      )
    ) {
      evidence.title =
        req.body.title || "";
    }

    await evidence.save();

    return res.status(200).json({
      success: true,
      message:
        "Evidence updated successfully.",
      evidence:
        serializeEvidence(
          evidence,
          req
        ),
      data:
        serializeEvidence(
          evidence,
          req
        ),
    });
  } catch (error) {
    console.error(
      "updateAuditEvidence error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: getErrorMessage(
        error,
        "Failed to update evidence."
      ),
    });
  }
};

// ============================================================
// DELETE EVIDENCE
// DELETE /api/audits/:id/evidence/:evidenceId
// ============================================================

export const deleteAuditEvidence = async (
  req,
  res
) => {
  try {
    const {
      id,
      evidenceId,
    } = req.params;

    if (
      !isValidObjectId(id) ||
      !isValidObjectId(evidenceId)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid audit or evidence ID.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | FIND AUDIT
    |--------------------------------------------------------------------------
    */

    const audit = await Audit.findById(
      id
    );

    if (!audit) {
      return res.status(404).json({
        success: false,
        message: "Audit not found.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | AUTHORIZATION
    |--------------------------------------------------------------------------
    */

    const allowed = await canAccessAudit(
      audit,
      req
    );

    if (!allowed) {
      return res.status(403).json({
        success: false,
        message:
          "You do not have permission to delete evidence for this audit.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | FIND EVIDENCE
    |--------------------------------------------------------------------------
    */

    const evidence =
      await AuditEvidence.findOne({
        _id: evidenceId,
        audit: id,
      });

    if (!evidence) {
      return res.status(404).json({
        success: false,
        message: "Evidence not found.",
      });
    }

    /*
    |--------------------------------------------------------------------------
    | DELETE PHYSICAL FILE
    |--------------------------------------------------------------------------
    */

    if (
      evidence.storageProvider ===
        "local" &&
      evidence.storagePath &&
      fs.existsSync(
        evidence.storagePath
      )
    ) {
      try {
        fs.unlinkSync(
          evidence.storagePath
        );
      } catch (fileError) {
        console.warn(
          "Could not delete evidence file:",
          fileError
        );
      }
    }

    /*
    |--------------------------------------------------------------------------
    | SOFT DELETE
    |--------------------------------------------------------------------------
    |
    | We keep the database record for audit history.
    |
    */

    evidence.status =
      "deleted";

    evidence.fileUrl =
      "";

    evidence.storagePath =
      "";

    evidence.publicId =
      "";

    evidence.thumbnailUrl =
      "";

    evidence.thumbnailPublicId =
      "";

    await evidence.save();

    /*
    |--------------------------------------------------------------------------
    | RESPONSE
    |--------------------------------------------------------------------------
    */

    return res.status(200).json({
      success: true,
      message:
        "Evidence deleted successfully.",
    });
  } catch (error) {
    console.error(
      "deleteAuditEvidence error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: getErrorMessage(
        error,
        "Failed to delete evidence."
      ),
    });
  }
};

// ============================================================
// VERIFY EVIDENCE
// Optional
// PATCH /api/audits/:id/evidence/:evidenceId/verify
// ============================================================

export const verifyAuditEvidence = async (
  req,
  res
) => {
  try {
    const {
      id,
      evidenceId,
    } = req.params;

    if (
      !isValidObjectId(id) ||
      !isValidObjectId(evidenceId)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid audit or evidence ID.",
      });
    }

    const role =
      getUserRole(req);

    /*
    |--------------------------------------------------------------------------
    | ONLY ADMIN / SUPERADMIN
    |--------------------------------------------------------------------------
    */

    if (
      role !== "admin" &&
      role !== "superadmin"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Only admin or superadmin can verify evidence.",
      });
    }

    const evidence =
      await AuditEvidence.findOne({
        _id: evidenceId,
        audit: id,
      });

    if (!evidence) {
      return res.status(404).json({
        success: false,
        message: "Evidence not found.",
      });
    }

    const verified =
      req.body?.verified !== false;

    evidence.isVerified =
      verified;

    evidence.status =
      verified
        ? "verified"
        : "uploaded";

    evidence.verifiedBy =
      verified
        ? getUserId(req)
        : null;

    evidence.verifiedByName =
      verified
        ? getUserName(req)
        : "";

    evidence.verifiedAt =
      verified
        ? new Date()
        : null;

    evidence.verificationNotes =
      req.body?.verificationNotes ||
      "";

    await evidence.save();

    return res.status(200).json({
      success: true,
      message: verified
        ? "Evidence verified successfully."
        : "Evidence verification removed.",
      evidence:
        serializeEvidence(
          evidence,
          req
        ),
    });
  } catch (error) {
    console.error(
      "verifyAuditEvidence error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: getErrorMessage(
        error,
        "Failed to verify evidence."
      ),
    });
  }
};