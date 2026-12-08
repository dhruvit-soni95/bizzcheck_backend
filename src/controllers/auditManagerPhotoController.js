// backend/src/controllers/auditManagerPhotoController.js
//
// Photo of the manager / person in charge on duty during the visit.
// The assigned auditor takes it before submitting; it is printed on the
// audit report and submission is refused without it.
//
//   POST   /api/audits/:id/manager-photo   multipart field "photo" (auditor)
//   DELETE /api/audits/:id/manager-photo   (auditor, before submission)

import fs from "fs";
import path from "path";
import mongoose from "mongoose";

import Audit from "../models/Audit.js";

const EDITABLE_STATUSES = ["assigned", "accepted", "scheduled", "in_progress", "rejected"];
const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");

const authUserId = (req) => String(req.user?._id || req.user?.id || "");

const removeStoredFile = (photo) => {
  const fileName = path.basename(String(photo?.fileName || ""));
  if (!fileName) return;
  const full = path.resolve(UPLOAD_ROOT, "audits", fileName);
  if (!full.startsWith(UPLOAD_ROOT + path.sep)) return;
  fs.promises.unlink(full).catch(() => {});
};

const publicPhoto = (photo) =>
  photo?.fileName
    ? {
        url: photo.fileUrl,
        fileUrl: photo.fileUrl,
        originalName: photo.originalName || "",
        mimeType: photo.mimeType || "",
        fileSize: photo.fileSize || 0,
        uploadedAt: photo.uploadedAt || null,
      }
    : null;

// Loads the audit and checks that the caller is its auditor and that it can still change.
const loadEditableAudit = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ success: false, message: "Invalid audit ID." });
    return null;
  }
  const audit = await Audit.findById(id);
  if (!audit) {
    res.status(404).json({ success: false, message: "Audit not found." });
    return null;
  }
  if (String(audit.auditor || "") !== authUserId(req)) {
    res.status(403).json({ success: false, message: "This audit is not assigned to you." });
    return null;
  }
  if (!EDITABLE_STATUSES.includes(audit.status)) {
    res.status(400).json({ success: false, message: "The manager photo can only be changed before the audit is submitted." });
    return null;
  }
  return audit;
};

export const uploadManagerPhoto = async (req, res) => {
  try {
    const audit = await loadEditableAudit(req, res);
    if (!audit) {
      if (req.file?.path) fs.promises.unlink(req.file.path).catch(() => {});
      return undefined;
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Take or choose a photo of the manager on duty." });
    }

    const previous = audit.metadata?.managerPhoto;
    const photo = {
      fileName: req.file.filename,
      fileUrl: `/uploads/audits/${req.file.filename}`,
      originalName: req.file.originalname || "",
      mimeType: req.file.mimetype || "",
      fileSize: req.file.size || 0,
      uploadedAt: new Date(),
      uploadedBy: req.user?._id || null,
    };

    audit.metadata = { ...(audit.metadata || {}), managerPhoto: photo };
    audit.markModified("metadata");
    await audit.save();

    if (previous?.fileName && previous.fileName !== photo.fileName) removeStoredFile(previous);

    return res.status(200).json({ success: true, message: "Manager photo saved.", data: publicPhoto(photo) });
  } catch (error) {
    console.error("uploadManagerPhoto error:", error);
    if (req.file?.path) fs.promises.unlink(req.file.path).catch(() => {});
    return res.status(500).json({ success: false, message: "Failed to save the manager photo." });
  }
};

export const deleteManagerPhoto = async (req, res) => {
  try {
    const audit = await loadEditableAudit(req, res);
    if (!audit) return undefined;
    const previous = audit.metadata?.managerPhoto;
    if (previous) {
      const meta = { ...(audit.metadata || {}) };
      delete meta.managerPhoto;
      audit.metadata = meta;
      audit.markModified("metadata");
      await audit.save();
      removeStoredFile(previous);
    }
    return res.status(200).json({ success: true, message: "Manager photo removed.", data: null });
  } catch (error) {
    console.error("deleteManagerPhoto error:", error);
    return res.status(500).json({ success: false, message: "Failed to remove the manager photo." });
  }
};

export { publicPhoto as serializeManagerPhoto };
