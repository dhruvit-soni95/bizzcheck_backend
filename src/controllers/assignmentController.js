import mongoose from "mongoose";

import AuditAssignment from "../models/AuditAssignment.js";
import Audit from "../models/Audit.js";
import Restaurant from "../models/Restaurant.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import ActivityLog from "../models/ActivityLog.js";

// ================================================================
// HELPERS
// ================================================================

const generateAssignmentNumber = async () => {
  const year = new Date().getFullYear();

  const lastAssignment = await AuditAssignment.findOne({
    assignmentNumber: new RegExp(
      `^ASN-${year}-`
    ),
  })
    .sort({ createdAt: -1 })
    .select("assignmentNumber");

  let nextNumber = 1;

  if (lastAssignment?.assignmentNumber) {
    const parts =
      lastAssignment.assignmentNumber.split("-");

    const lastNumber = parseInt(
      parts[parts.length - 1],
      10
    );

    if (!Number.isNaN(lastNumber)) {
      nextNumber = lastNumber + 1;
    }
  }

  return `ASN-${year}-${String(nextNumber).padStart(
    5,
    "0"
  )}`;
};

const getUserName = (user) => {
  if (!user) return "";

  return (
    user.name ||
    user.fullName ||
    `${user.firstName || ""} ${
      user.lastName || ""
    }`.trim() ||
    user.email ||
    ""
  );
};

const getUserRole = (user) => {
  return user?.role || user?.userRole || "";
};

const isAdminRole = (role) => {
  return (
    role === "admin" ||
    role === "superadmin"
  );
};

const isSuperadmin = (role) => {
  // Admins have the same operational powers as SuperAdmin (except user management).
  return role === "superadmin" || role === "admin";
};

const getAuthUser = (req) => {
  return req.user || req.admin || null;
};

const getAuthUserId = (req) => {
  const user = getAuthUser(req);

  return (
    user?._id ||
    user?.id ||
    user?.userId ||
    null
  );
};

const createNotification = async ({
  recipient,
  type,
  category = "assignment",
  priority = "normal",
  title,
  message,
  actionUrl,
  actionLabel,
  relatedType = "AuditAssignment",
  relatedId,
  relatedName,
  createdBy,
}) => {
  try {
    if (!recipient) return null;

    const recipientUser =
      await User.findById(recipient).select(
        "name fullName firstName lastName email role"
      );

    if (!recipientUser) return null;

    const recipientName =
      getUserName(recipientUser);

    const createdByUser = createdBy
      ? await User.findById(createdBy).select(
          "name fullName firstName lastName"
        )
      : null;

    const createdByName =
      getUserName(createdByUser);

    const notificationNumber = `NOT-${Date.now()}-${Math.floor(
      Math.random() * 10000
    )}`;

    const notification =
      await Notification.create({
        notificationNumber,
        recipient: recipientUser._id,
        recipientName,
        recipientRole: getUserRole(
          recipientUser
        ),
        type,
        category,
        priority,
        title,
        message,
        actionUrl,
        actionLabel,
        relatedType,
        relatedId,
        relatedName,
        isRead: false,
        createdBy,
        createdByName,
      });

    return notification;
  } catch (error) {
    console.error(
      "Notification creation error:",
      error.message
    );

    return null;
  }
};

const createActivityLog = async ({
  req,
  action,
  category = "assignment",
  description,
  targetType = "Assignment",
  targetId,
  targetName,
  oldValues,
  newValues,
  status = "success",
}) => {
  try {
    const user = getAuthUser(req);

    if (!user) return;

    await ActivityLog.create({
      user:
        user._id ||
        user.id ||
        user.userId,

      userName: getUserName(user),

      userEmail: user.email,

      userRole: getUserRole(user),

      action,

      category,

      description,

      targetType,

      targetId,

      targetName,

      oldValues,

      newValues,

      ipAddress:
        req.ip ||
        req.headers?.["x-forwarded-for"] ||
        "",

      userAgent:
        req.headers?.["user-agent"] || "",

      method: req.method,

      endpoint: req.originalUrl,

      status,
    });
  } catch (error) {
    console.error(
      "Activity log error:",
      error.message
    );
  }
};

const populateAssignment = (query) => {
  return query
    .populate(
      "audit",
      "auditNumber status auditType category categoryName"
    )
    .populate(
      "restaurant",
      "restaurantNumber name email phone address status"
    )
    .populate(
      "auditor",
      "name fullName firstName lastName email role"
    )
    .populate(
      "assignedBy",
      "name fullName firstName lastName email role"
    );
};

// ================================================================
// CREATE ASSIGNMENT
// ================================================================

export const createAssignment = async (
  req,
  res
) => {
  try {
    const user = getAuthUser(req);
    const userId = getAuthUserId(req);
    const userRole = getUserRole(user);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!isAdminRole(userRole)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admin or superadmin can assign audits.",
      });
    }

    const {
      auditId,
      auditorId,
      startDate,
      dueDate,
      instructions,
      priority = "normal",
      adminNotes,
    } = req.body;

    if (
      !auditId ||
      !auditorId ||
      !startDate ||
      !dueDate
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Audit, auditor, start date and due date are required.",
      });
    }

    if (
      !mongoose.Types.ObjectId.isValid(
        auditId
      ) ||
      !mongoose.Types.ObjectId.isValid(
        auditorId
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid audit or auditor ID.",
      });
    }

    const audit = await Audit.findById(auditId);

    if (!audit) {
      return res.status(404).json({
        success: false,
        message: "Audit not found.",
      });
    }

    const auditor = await User.findById(
      auditorId
    );

    if (!auditor) {
      return res.status(404).json({
        success: false,
        message: "Auditor not found.",
      });
    }

    if (getUserRole(auditor) !== "auditor") {
      return res.status(400).json({
        success: false,
        message:
          "Selected user is not an auditor.",
      });
    }

    const restaurant =
      await Restaurant.findById(
        audit.restaurant
      );

    if (!restaurant) {
      return res.status(404).json({
        success: false,
        message:
          "Restaurant associated with this audit was not found.",
      });
    }

    const start = new Date(startDate);
    const due = new Date(dueDate);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(due.getTime())
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid assignment dates.",
      });
    }

    if (due <= start) {
      return res.status(400).json({
        success: false,
        message:
          "Due date must be after the start date.",
      });
    }

    // ------------------------------------------------------------
    // Prevent duplicate active assignment
    // ------------------------------------------------------------

    const existingAssignment =
      await AuditAssignment.findOne({
        audit: audit._id,
        status: {
          $in: [
            "assigned",
            "accepted",
            "in_progress",
          ],
        },
      });

    if (existingAssignment) {
      return res.status(409).json({
        success: false,
        message:
          "This audit already has an active assignment.",
        assignment:
          existingAssignment,
      });
    }

    const assignmentNumber =
      await generateAssignmentNumber();

    const assignment =
      await AuditAssignment.create({
        assignmentNumber,

        audit: audit._id,
        auditNumber: audit.auditNumber,

        restaurant: restaurant._id,
        restaurantName: restaurant.name,

        auditor: auditor._id,
        auditorName: getUserName(auditor),
        auditorEmail: auditor.email,

        assignedBy: userId,
        assignedByName: getUserName(user),
        assignedByRole: userRole,

        status: "assigned",

        assignedAt: new Date(),

        startDate: start,
        dueDate: due,

        instructions:
          instructions || "",

        priority,

        adminNotes:
          adminNotes || "",

        completionPercentage: 0,

        reminderSent: false,
      });

    // ------------------------------------------------------------
    // Update audit
    // ------------------------------------------------------------

    audit.auditor = auditor._id;
    audit.auditorName =
      getUserName(auditor);
    audit.auditorEmail =
      auditor.email;

    audit.assignedAt = new Date();
    audit.assignmentStartDate = start;
    audit.assignmentDueDate = due;
    audit.status = "assigned";

    await audit.save();

    // ------------------------------------------------------------
    // Update restaurant
    // ------------------------------------------------------------

    restaurant.auditStatus = "assigned";

    if (
      restaurant.status === "prospect" ||
      restaurant.status === "active"
    ) {
      restaurant.status =
        "audit_in_progress";
    }

    await restaurant.save();

    // ------------------------------------------------------------
    // Notification
    // ------------------------------------------------------------

    await createNotification({
      recipient: auditor._id,
      type: "audit_assigned",
      category: "assignment",
      priority,
      title: "New Audit Assigned",
      message: `You have been assigned audit ${audit.auditNumber} for ${restaurant.name}.`,
      actionUrl: `/auditor/audits/${audit._id}`,
      actionLabel: "View Audit",
      relatedType: "AuditAssignment",
      relatedId: assignment._id,
      relatedName:
        assignment.assignmentNumber,
      createdBy: userId,
    });

    // ------------------------------------------------------------
    // Activity Log
    // ------------------------------------------------------------

    await createActivityLog({
      req,
      action: "create_assignment",
      description: `Audit ${audit.auditNumber} assigned to ${getUserName(
        auditor
      )}.`,
      targetId: assignment._id,
      targetName:
        assignment.assignmentNumber,
      newValues: {
        auditId: audit._id,
        auditorId: auditor._id,
        startDate: start,
        dueDate: due,
        priority,
      },
    });

    const populatedAssignment =
      await populateAssignment(
        AuditAssignment.findById(
          assignment._id
        )
      );

    return res.status(201).json({
      success: true,
      message:
        "Audit assigned successfully.",
      assignment:
        populatedAssignment,
    });
  } catch (error) {
    console.error(
      "Create assignment error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to create audit assignment.",
      error: error.message,
    });
  }
};

// ================================================================
// GET ALL ASSIGNMENTS
// ================================================================

export const getAssignments = async (
  req,
  res
) => {
  try {
    const user = getAuthUser(req);
    const userRole = getUserRole(user);

    if (!isAdminRole(userRole)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admin or superadmin can view all assignments.",
      });
    }

    const {
      page = 1,
      limit = 20,
      status,
      priority,
      auditorId,
      restaurantId,
      auditId,
      search,
      fromDate,
      toDate,
    } = req.query;

    const pageNumber = Math.max(
      1,
      parseInt(page, 10) || 1
    );

    const limitNumber = Math.min(
      100,
      Math.max(
        1,
        parseInt(limit, 10) || 20
      )
    );

    const filter = {};

    if (status) {
      filter.status = status;
    }

    if (priority) {
      filter.priority = priority;
    }

    if (auditorId) {
      filter.auditor = auditorId;
    }

    if (restaurantId) {
      filter.restaurant = restaurantId;
    }

    if (auditId) {
      filter.audit = auditId;
    }

    if (fromDate || toDate) {
      filter.createdAt = {};

      if (fromDate) {
        filter.createdAt.$gte =
          new Date(fromDate);
      }

      if (toDate) {
        const endDate =
          new Date(toDate);

        endDate.setHours(
          23,
          59,
          59,
          999
        );

        filter.createdAt.$lte =
          endDate;
      }
    }

    if (search) {
      filter.$or = [
        {
          assignmentNumber: {
            $regex: search,
            $options: "i",
          },
        },
        {
          auditNumber: {
            $regex: search,
            $options: "i",
          },
        },
        {
          restaurantName: {
            $regex: search,
            $options: "i",
          },
        },
        {
          auditorName: {
            $regex: search,
            $options: "i",
          },
        },
      ];
    }

    const skip =
      (pageNumber - 1) *
      limitNumber;

    const [
      assignments,
      total,
    ] = await Promise.all([
      populateAssignment(
        AuditAssignment.find(filter)
          .sort({
            createdAt: -1,
          })
          .skip(skip)
          .limit(limitNumber)
      ),

      AuditAssignment.countDocuments(
        filter
      ),
    ]);

    return res.status(200).json({
      success: true,
      assignments,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(
          total / limitNumber
        ),
      },
    });
  } catch (error) {
    console.error(
      "Get assignments error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch assignments.",
      error: error.message,
    });
  }
};

// ================================================================
// GET MY ASSIGNMENTS - AUDITOR
// ================================================================

export const getMyAssignments = async (
  req,
  res
) => {
  try {
    const userId =
      getAuthUserId(req);

    const user = getAuthUser(req);
    const userRole = getUserRole(user);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (userRole !== "auditor") {
      return res.status(403).json({
        success: false,
        message:
          "Only auditors can access their assignments.",
      });
    }

    const {
      page = 1,
      limit = 20,
      status,
      priority,
      search,
    } = req.query;

    const pageNumber = Math.max(
      1,
      parseInt(page, 10) || 1
    );

    const limitNumber = Math.min(
      100,
      Math.max(
        1,
        parseInt(limit, 10) || 20
      )
    );

    const filter = {
      auditor: userId,
    };

    if (status) {
      filter.status = status;
    }

    if (priority) {
      filter.priority = priority;
    }

    if (search) {
      filter.$or = [
        {
          assignmentNumber: {
            $regex: search,
            $options: "i",
          },
        },
        {
          auditNumber: {
            $regex: search,
            $options: "i",
          },
        },
        {
          restaurantName: {
            $regex: search,
            $options: "i",
          },
        },
      ];
    }

    const skip =
      (pageNumber - 1) *
      limitNumber;

    const [
      assignments,
      total,
    ] = await Promise.all([
      populateAssignment(
        AuditAssignment.find(filter)
          .sort({
            dueDate: 1,
            createdAt: -1,
          })
          .skip(skip)
          .limit(limitNumber)
      ),

      AuditAssignment.countDocuments(
        filter
      ),
    ]);

    return res.status(200).json({
      success: true,
      assignments,
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(
          total / limitNumber
        ),
      },
    });
  } catch (error) {
    console.error(
      "Get my assignments error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch your assignments.",
      error: error.message,
    });
  }
};

// ================================================================
// GET ASSIGNMENT BY ID
// ================================================================

export const getAssignmentById = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    if (
      !mongoose.Types.ObjectId.isValid(id)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid assignment ID.",
      });
    }

    const assignment =
      await populateAssignment(
        AuditAssignment.findById(id)
      );

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    const user = getAuthUser(req);
    const userId =
      getAuthUserId(req);
    const role = getUserRole(user);

    if (
      role === "auditor" &&
      assignment.auditor?._id?.toString() !==
        userId?.toString()
    ) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to view this assignment.",
      });
    }

    return res.status(200).json({
      success: true,
      assignment,
    });
  } catch (error) {
    console.error(
      "Get assignment error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch assignment.",
      error: error.message,
    });
  }
};

// ================================================================
// ACCEPT ASSIGNMENT
// ================================================================

export const acceptAssignment = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const userId =
      getAuthUserId(req);

    const user = getAuthUser(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (
      getUserRole(user) !== "auditor"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Only auditors can accept assignments.",
      });
    }

    const assignment =
      await AuditAssignment.findById(id);

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    if (
      assignment.auditor.toString() !==
      userId.toString()
    ) {
      return res.status(403).json({
        success: false,
        message:
          "This assignment is not assigned to you.",
      });
    }

    if (
      assignment.status !== "assigned"
    ) {
      return res.status(400).json({
        success: false,
        message:
          `Assignment cannot be accepted from "${assignment.status}" status.`,
      });
    }

    assignment.status = "accepted";
    assignment.acceptedAt =
      new Date();

    await assignment.save();

    const audit =
      await Audit.findById(
        assignment.audit
      );

    if (audit) {
      audit.status = "accepted";
      await audit.save();
    }

    await createNotification({
      recipient: assignment.assignedBy,
      type: "audit_accepted",
      category: "assignment",
      title: "Audit Assignment Accepted",
      message: `${getUserName(
        user
      )} accepted assignment ${assignment.assignmentNumber}.`,
      actionUrl: `/admin/assignments/${assignment._id}`,
      actionLabel: "View Assignment",
      relatedType: "AuditAssignment",
      relatedId: assignment._id,
      relatedName:
        assignment.assignmentNumber,
      createdBy: userId,
    });

    await createActivityLog({
      req,
      action: "accept_assignment",
      description: `Assignment ${assignment.assignmentNumber} accepted.`,
      targetId: assignment._id,
      targetName:
        assignment.assignmentNumber,
    });

    const populated =
      await populateAssignment(
        AuditAssignment.findById(id)
      );

    return res.status(200).json({
      success: true,
      message:
        "Assignment accepted successfully.",
      assignment: populated,
    });
  } catch (error) {
    console.error(
      "Accept assignment error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to accept assignment.",
      error: error.message,
    });
  }
};

// ================================================================
// REJECT ASSIGNMENT
// ================================================================

export const rejectAssignment = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const {
      rejectionReason,
    } = req.body;

    const userId =
      getAuthUserId(req);

    const user = getAuthUser(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (
      getUserRole(user) !== "auditor"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Only auditors can reject assignments.",
      });
    }

    if (!rejectionReason?.trim()) {
      return res.status(400).json({
        success: false,
        message:
          "Rejection reason is required.",
      });
    }

    const assignment =
      await AuditAssignment.findById(id);

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    if (
      assignment.auditor.toString() !==
      userId.toString()
    ) {
      return res.status(403).json({
        success: false,
        message:
          "This assignment is not assigned to you.",
      });
    }

    if (
      ![
        "assigned",
        "accepted",
      ].includes(assignment.status)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "This assignment can no longer be rejected.",
      });
    }

    assignment.status = "rejected";
    assignment.rejectedAt =
      new Date();
    assignment.rejectionReason =
      rejectionReason.trim();

    await assignment.save();

    const audit =
      await Audit.findById(
        assignment.audit
      );

    if (audit) {
      audit.status = "rejected";
      audit.rejectionReason =
        rejectionReason.trim();

      await audit.save();
    }

    await createNotification({
      recipient: assignment.assignedBy,
      type: "audit_rejected",
      category: "assignment",
      priority: "high",
      title: "Audit Assignment Rejected",
      message: `${getUserName(
        user
      )} rejected assignment ${assignment.assignmentNumber}.`,
      actionUrl: `/admin/assignments/${assignment._id}`,
      actionLabel: "Review Assignment",
      relatedType: "AuditAssignment",
      relatedId: assignment._id,
      relatedName:
        assignment.assignmentNumber,
      createdBy: userId,
    });

    await createActivityLog({
      req,
      action: "reject_assignment",
      description: `Assignment ${assignment.assignmentNumber} rejected.`,
      targetId: assignment._id,
      targetName:
        assignment.assignmentNumber,
      newValues: {
        rejectionReason:
          rejectionReason.trim(),
      },
    });

    return res.status(200).json({
      success: true,
      message:
        "Assignment rejected successfully.",
      assignment,
    });
  } catch (error) {
    console.error(
      "Reject assignment error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to reject assignment.",
      error: error.message,
    });
  }
};

// ================================================================
// START ASSIGNMENT
// ================================================================

export const startAssignment = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const userId =
      getAuthUserId(req);

    const user = getAuthUser(req);

    if (
      !userId ||
      getUserRole(user) !== "auditor"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Only the assigned auditor can start this assignment.",
      });
    }

    const assignment =
      await AuditAssignment.findById(id);

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    if (
      assignment.auditor.toString() !==
      userId.toString()
    ) {
      return res.status(403).json({
        success: false,
        message:
          "This assignment is not assigned to you.",
      });
    }

    if (
      ![
        "assigned",
        "accepted",
      ].includes(assignment.status)
    ) {
      return res.status(400).json({
        success: false,
        message:
          `Assignment cannot be started from "${assignment.status}" status.`,
      });
    }

    assignment.status =
      "in_progress";

    assignment.startedAt =
      new Date();

    assignment.completionPercentage =
      Math.max(
        assignment.completionPercentage || 0,
        1
      );

    await assignment.save();

    const audit =
      await Audit.findById(
        assignment.audit
      );

    if (audit) {
      audit.status =
        "in_progress";

      audit.startedAt =
        new Date();

      await audit.save();
    }

    const restaurant =
      await Restaurant.findById(
        assignment.restaurant
      );

    if (restaurant) {
      restaurant.auditStatus =
        "in_progress";

      restaurant.status =
        "audit_in_progress";

      await restaurant.save();
    }

    await createNotification({
      recipient: assignment.assignedBy,
      type: "audit_started",
      category: "audit",
      title: "Audit Started",
      message: `Audit ${assignment.auditNumber} has been started by ${getUserName(
        user
      )}.`,
      actionUrl: `/admin/audits/${assignment.audit}`,
      actionLabel: "View Audit",
      relatedType: "AuditAssignment",
      relatedId: assignment._id,
      relatedName:
        assignment.assignmentNumber,
      createdBy: userId,
    });

    await createActivityLog({
      req,
      action: "start_assignment",
      description: `Assignment ${assignment.assignmentNumber} started.`,
      targetId: assignment._id,
      targetName:
        assignment.assignmentNumber,
    });

    return res.status(200).json({
      success: true,
      message:
        "Assignment started successfully.",
      assignment,
    });
  } catch (error) {
    console.error(
      "Start assignment error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to start assignment.",
      error: error.message,
    });
  }
};

// ================================================================
// SUBMIT ASSIGNMENT
// ================================================================

export const submitAssignment = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const {
      auditorNotes,
      completionPercentage = 100,
    } = req.body;

    const userId =
      getAuthUserId(req);

    const user = getAuthUser(req);

    if (
      !userId ||
      getUserRole(user) !== "auditor"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Only the assigned auditor can submit this assignment.",
      });
    }

    const assignment =
      await AuditAssignment.findById(id);

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    if (
      assignment.auditor.toString() !==
      userId.toString()
    ) {
      return res.status(403).json({
        success: false,
        message:
          "This assignment is not assigned to you.",
      });
    }

    if (
      ![
        "in_progress",
        "accepted",
      ].includes(assignment.status)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Only an active assignment can be submitted.",
      });
    }

    assignment.status =
      "submitted";

    assignment.submittedAt =
      new Date();

    assignment.completionPercentage =
      Math.min(
        100,
        Math.max(
          0,
          Number(completionPercentage) ||
            100
        )
      );

    if (auditorNotes !== undefined) {
      assignment.auditorNotes =
        auditorNotes;
    }

    await assignment.save();

    const audit =
      await Audit.findById(
        assignment.audit
      );

    if (audit) {
      audit.status =
        "submitted";

      audit.completedAt =
        new Date();

      if (auditorNotes !== undefined) {
        audit.auditorNotes =
          auditorNotes;
      }

      await audit.save();
    }

    await createNotification({
      recipient: assignment.assignedBy,
      type: "audit_submitted",
      category: "audit",
      priority: "high",
      title: "Audit Submitted",
      message: `Audit ${assignment.auditNumber} has been submitted for review.`,
      actionUrl: `/admin/audits/${assignment.audit}`,
      actionLabel: "Review Audit",
      relatedType: "AuditAssignment",
      relatedId: assignment._id,
      relatedName:
        assignment.assignmentNumber,
      createdBy: userId,
    });

    await createActivityLog({
      req,
      action: "submit_assignment",
      description: `Assignment ${assignment.assignmentNumber} submitted for review.`,
      targetId: assignment._id,
      targetName:
        assignment.assignmentNumber,
      newValues: {
        completionPercentage:
          assignment.completionPercentage,
      },
    });

    return res.status(200).json({
      success: true,
      message:
        "Assignment submitted successfully.",
      assignment,
    });
  } catch (error) {
    console.error(
      "Submit assignment error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to submit assignment.",
      error: error.message,
    });
  }
};

// ================================================================
// COMPLETE ASSIGNMENT
// ================================================================

export const completeAssignment = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const {
      adminNotes,
    } = req.body;

    const userId =
      getAuthUserId(req);

    const user = getAuthUser(req);
    const role = getUserRole(user);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admin or superadmin can complete assignments.",
      });
    }

    const assignment =
      await AuditAssignment.findById(id);

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    if (
      ![
        "submitted",
        "in_progress",
      ].includes(assignment.status)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Only submitted or active assignments can be completed.",
      });
    }

    assignment.status =
      "completed";

    assignment.completedAt =
      new Date();

    assignment.completionPercentage =
      100;

    if (adminNotes !== undefined) {
      assignment.adminNotes =
        adminNotes;
    }

    await assignment.save();

    const audit =
      await Audit.findById(
        assignment.audit
      );

    if (audit) {
      audit.status =
        "completed";

      audit.completedAt =
        new Date();

      await audit.save();
    }

    const restaurant =
      await Restaurant.findById(
        assignment.restaurant
      );

    if (restaurant) {
      restaurant.auditStatus =
        "completed";

      restaurant.lastAudit =
        assignment.audit;

      restaurant.lastAuditDate =
        new Date();

      restaurant.totalAudits =
        (restaurant.totalAudits || 0) + 1;

      restaurant.completedAudits =
        (restaurant.completedAudits || 0) + 1;

      await restaurant.save();
    }

    await createNotification({
      recipient: assignment.auditor,
      type: "audit_completed",
      category: "audit",
      title: "Audit Completed",
      message: `Audit ${assignment.auditNumber} has been marked as completed.`,
      actionUrl: `/auditor/audits/${assignment.audit}`,
      actionLabel: "View Audit",
      relatedType: "AuditAssignment",
      relatedId: assignment._id,
      relatedName:
        assignment.assignmentNumber,
      createdBy: userId,
    });

    await createActivityLog({
      req,
      action: "complete_assignment",
      description: `Assignment ${assignment.assignmentNumber} completed.`,
      targetId: assignment._id,
      targetName:
        assignment.assignmentNumber,
    });

    return res.status(200).json({
      success: true,
      message:
        "Assignment completed successfully.",
      assignment,
    });
  } catch (error) {
    console.error(
      "Complete assignment error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to complete assignment.",
      error: error.message,
    });
  }
};

// ================================================================
// CANCEL ASSIGNMENT
// ================================================================

export const cancelAssignment = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const {
      cancellationReason,
    } = req.body;

    const userId =
      getAuthUserId(req);

    const user = getAuthUser(req);
    const role = getUserRole(user);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admin or superadmin can cancel assignments.",
      });
    }

    if (!cancellationReason?.trim()) {
      return res.status(400).json({
        success: false,
        message:
          "Cancellation reason is required.",
      });
    }

    const assignment =
      await AuditAssignment.findById(id);

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    if (
      [
        "completed",
        "cancelled",
      ].includes(assignment.status)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "This assignment cannot be cancelled.",
      });
    }

    assignment.status =
      "cancelled";

    assignment.cancelledAt =
      new Date();

    assignment.cancellationReason =
      cancellationReason.trim();

    await assignment.save();

    const audit =
      await Audit.findById(
        assignment.audit
      );

    if (audit) {
      audit.status =
        "cancelled";

      audit.cancellationReason =
        cancellationReason.trim();

      await audit.save();
    }

    await createNotification({
      recipient: assignment.auditor,
      type: "system",
      category: "assignment",
      priority: "high",
      title: "Audit Assignment Cancelled",
      message: `Assignment ${assignment.assignmentNumber} has been cancelled.`,
      actionUrl: `/auditor/audits`,
      actionLabel: "View Audits",
      relatedType: "AuditAssignment",
      relatedId: assignment._id,
      relatedName:
        assignment.assignmentNumber,
      createdBy: userId,
    });

    await createActivityLog({
      req,
      action: "cancel_assignment",
      description: `Assignment ${assignment.assignmentNumber} cancelled.`,
      targetId: assignment._id,
      targetName:
        assignment.assignmentNumber,
      newValues: {
        cancellationReason:
          cancellationReason.trim(),
      },
    });

    return res.status(200).json({
      success: true,
      message:
        "Assignment cancelled successfully.",
      assignment,
    });
  } catch (error) {
    console.error(
      "Cancel assignment error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to cancel assignment.",
      error: error.message,
    });
  }
};

// ================================================================
// UPDATE ASSIGNMENT
// ================================================================

export const updateAssignment = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const user = getAuthUser(req);
    const userId =
      getAuthUserId(req);
    const role = getUserRole(user);

    if (
      !userId ||
      !isAdminRole(role)
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Only admin or superadmin can update assignments.",
      });
    }

    const assignment =
      await AuditAssignment.findById(id);

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    const oldValues = {
      startDate:
        assignment.startDate,
      dueDate:
        assignment.dueDate,
      priority:
        assignment.priority,
      instructions:
        assignment.instructions,
      adminNotes:
        assignment.adminNotes,
    };

    const {
      startDate,
      dueDate,
      priority,
      instructions,
      adminNotes,
    } = req.body;

    if (startDate) {
      const newStart =
        new Date(startDate);

      if (
        Number.isNaN(
          newStart.getTime()
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid start date.",
        });
      }

      assignment.startDate =
        newStart;
    }

    if (dueDate) {
      const newDue =
        new Date(dueDate);

      if (
        Number.isNaN(
          newDue.getTime()
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid due date.",
        });
      }

      assignment.dueDate =
        newDue;
    }

    if (
      assignment.startDate &&
      assignment.dueDate &&
      assignment.dueDate <=
        assignment.startDate
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Due date must be after start date.",
      });
    }

    if (priority) {
      assignment.priority =
        priority;
    }

    if (
      instructions !== undefined
    ) {
      assignment.instructions =
        instructions;
    }

    if (
      adminNotes !== undefined
    ) {
      assignment.adminNotes =
        adminNotes;
    }

    await assignment.save();

    // Keep Audit dates synchronized.
    const audit =
      await Audit.findById(
        assignment.audit
      );

    if (audit) {
      audit.assignmentStartDate =
        assignment.startDate;

      audit.assignmentDueDate =
        assignment.dueDate;

      await audit.save();
    }

    await createActivityLog({
      req,
      action: "update_assignment",
      description: `Assignment ${assignment.assignmentNumber} updated.`,
      targetId: assignment._id,
      targetName:
        assignment.assignmentNumber,
      oldValues,
      newValues: {
        startDate:
          assignment.startDate,
        dueDate:
          assignment.dueDate,
        priority:
          assignment.priority,
        instructions:
          assignment.instructions,
        adminNotes:
          assignment.adminNotes,
      },
    });

    const populated =
      await populateAssignment(
        AuditAssignment.findById(id)
      );

    return res.status(200).json({
      success: true,
      message:
        "Assignment updated successfully.",
      assignment: populated,
    });
  } catch (error) {
    console.error(
      "Update assignment error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to update assignment.",
      error: error.message,
    });
  }
};

// ================================================================
// REASSIGN AUDITOR
// ================================================================

export const reassignAuditor = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const {
      auditorId,
      startDate,
      dueDate,
      instructions,
    } = req.body;

    const user = getAuthUser(req);
    const userId =
      getAuthUserId(req);
    const role = getUserRole(user);

    if (
      !userId ||
      !isAdminRole(role)
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Only admin or superadmin can reassign auditors.",
      });
    }

    if (
      !auditorId ||
      !mongoose.Types.ObjectId.isValid(
        auditorId
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Valid auditor ID is required.",
      });
    }

    const assignment =
      await AuditAssignment.findById(id);

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: "Assignment not found.",
      });
    }

    const auditor =
      await User.findById(
        auditorId
      );

    if (!auditor) {
      return res.status(404).json({
        success: false,
        message: "Auditor not found.",
      });
    }

    if (
      getUserRole(auditor) !== "auditor"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Selected user is not an auditor.",
      });
    }

    const oldAuditor =
      assignment.auditor;

    assignment.auditor =
      auditor._id;

    assignment.auditorName =
      getUserName(auditor);

    assignment.auditorEmail =
      auditor.email;

    assignment.assignedAt =
      new Date();

    assignment.status =
      "assigned";

    assignment.acceptedAt =
      undefined;

    assignment.startedAt =
      undefined;

    assignment.submittedAt =
      undefined;

    assignment.completedAt =
      undefined;

    assignment.rejectedAt =
      undefined;

    assignment.rejectionReason =
      undefined;

    assignment.completionPercentage =
      0;

    if (startDate) {
      assignment.startDate =
        new Date(startDate);
    }

    if (dueDate) {
      assignment.dueDate =
        new Date(dueDate);
    }

    if (instructions !== undefined) {
      assignment.instructions =
        instructions;
    }

    await assignment.save();

    const audit =
      await Audit.findById(
        assignment.audit
      );

    if (audit) {
      audit.auditor =
        auditor._id;

      audit.auditorName =
        getUserName(auditor);

      audit.auditorEmail =
        auditor.email;

      audit.assignedAt =
        new Date();

      audit.assignmentStartDate =
        assignment.startDate;

      audit.assignmentDueDate =
        assignment.dueDate;

      audit.status =
        "assigned";

      await audit.save();
    }

    // Notify new auditor.
    await createNotification({
      recipient: auditor._id,
      type: "audit_assigned",
      category: "assignment",
      priority:
        assignment.priority,
      title: "Audit Reassigned",
      message: `Audit ${assignment.auditNumber} has been assigned to you.`,
      actionUrl: `/auditor/audits/${assignment.audit}`,
      actionLabel: "View Audit",
      relatedType: "AuditAssignment",
      relatedId: assignment._id,
      relatedName:
        assignment.assignmentNumber,
      createdBy: userId,
    });

    // Notify previous auditor.
    if (
      oldAuditor &&
      oldAuditor.toString() !==
        auditor._id.toString()
    ) {
      await createNotification({
        recipient: oldAuditor,
        type: "system",
        category: "assignment",
        priority: "normal",
        title: "Audit Reassigned",
        message: `Audit ${assignment.auditNumber} has been reassigned to another auditor.`,
        actionUrl: `/auditor/audits`,
        actionLabel: "View Audits",
        relatedType: "AuditAssignment",
        relatedId: assignment._id,
        relatedName:
          assignment.assignmentNumber,
        createdBy: userId,
      });
    }

    await createActivityLog({
      req,
      action: "reassign_auditor",
      description: `Assignment ${assignment.assignmentNumber} reassigned to ${getUserName(
        auditor
      )}.`,
      targetId: assignment._id,
      targetName:
        assignment.assignmentNumber,
      newValues: {
        auditorId:
          auditor._id,
        auditorName:
          getUserName(auditor),
      },
    });

    const populated =
      await populateAssignment(
        AuditAssignment.findById(id)
      );

    return res.status(200).json({
      success: true,
      message:
        "Auditor reassigned successfully.",
      assignment: populated,
    });
  } catch (error) {
    console.error(
      "Reassign auditor error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to reassign auditor.",
      error: error.message,
    });
  }
};

// ================================================================
// UPDATE COMPLETION PERCENTAGE
// ================================================================

export const updateCompletionPercentage =
  async (req, res) => {
    try {
      const { id } = req.params;

      const {
        completionPercentage,
      } = req.body;

      const userId =
        getAuthUserId(req);

      const user = getAuthUser(req);

      if (
        !userId ||
        getUserRole(user) !== "auditor"
      ) {
        return res.status(403).json({
          success: false,
          message:
            "Only the assigned auditor can update progress.",
        });
      }

      const percentage = Number(
        completionPercentage
      );

      if (
        Number.isNaN(percentage) ||
        percentage < 0 ||
        percentage > 100
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Completion percentage must be between 0 and 100.",
        });
      }

      const assignment =
        await AuditAssignment.findById(
          id
        );

      if (!assignment) {
        return res.status(404).json({
          success: false,
          message:
            "Assignment not found.",
        });
      }

      if (
        assignment.auditor.toString() !==
        userId.toString()
      ) {
        return res.status(403).json({
          success: false,
          message:
            "This assignment is not assigned to you.",
        });
      }

      assignment.completionPercentage =
        percentage;

      await assignment.save();

      return res.status(200).json({
        success: true,
        message:
          "Assignment progress updated.",
        completionPercentage:
          assignment.completionPercentage,
      });
    } catch (error) {
      console.error(
        "Update completion error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to update assignment progress.",
        error: error.message,
      });
    }
  };

// ================================================================
// DELETE ASSIGNMENT
// ================================================================

export const deleteAssignment = async (
  req,
  res
) => {
  try {
    const { id } = req.params;

    const user = getAuthUser(req);
    const userId =
      getAuthUserId(req);
    const role = getUserRole(user);

    if (
      !userId ||
      !isSuperadmin(role)
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Only superadmin can delete assignments.",
      });
    }

    const assignment =
      await AuditAssignment.findById(id);

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message:
          "Assignment not found.",
      });
    }

    if (
      [
        "in_progress",
        "submitted",
        "completed",
      ].includes(assignment.status)
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Active or completed assignments should be cancelled instead of deleted.",
      });
    }

    await AuditAssignment.findByIdAndDelete(
      id
    );

    await createActivityLog({
      req,
      action: "delete_assignment",
      description: `Assignment ${assignment.assignmentNumber} deleted.`,
      targetId: assignment._id,
      targetName:
        assignment.assignmentNumber,
      oldValues: assignment.toObject(),
    });

    return res.status(200).json({
      success: true,
      message:
        "Assignment deleted successfully.",
    });
  } catch (error) {
    console.error(
      "Delete assignment error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to delete assignment.",
      error: error.message,
    });
  }
};

// ================================================================
// ASSIGNMENT STATISTICS
// ================================================================

export const getAssignmentStats = async (
  req,
  res
) => {
  try {
    const user = getAuthUser(req);
    const userId =
      getAuthUserId(req);
    const role = getUserRole(user);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const filter = {};

    if (role === "auditor") {
      filter.auditor = userId;
    } else if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message: "Unauthorized.",
      });
    }

    const [
      total,
      assigned,
      accepted,
      inProgress,
      submitted,
      completed,
      rejected,
      cancelled,
      overdue,
    ] = await Promise.all([
      AuditAssignment.countDocuments(
        filter
      ),

      AuditAssignment.countDocuments({
        ...filter,
        status: "assigned",
      }),

      AuditAssignment.countDocuments({
        ...filter,
        status: "accepted",
      }),

      AuditAssignment.countDocuments({
        ...filter,
        status: "in_progress",
      }),

      AuditAssignment.countDocuments({
        ...filter,
        status: "submitted",
      }),

      AuditAssignment.countDocuments({
        ...filter,
        status: "completed",
      }),

      AuditAssignment.countDocuments({
        ...filter,
        status: "rejected",
      }),

      AuditAssignment.countDocuments({
        ...filter,
        status: "cancelled",
      }),

      AuditAssignment.countDocuments({
        ...filter,
        dueDate: {
          $lt: new Date(),
        },
        status: {
          $nin: [
            "completed",
            "cancelled",
            "rejected",
          ],
        },
      }),
    ]);

    return res.status(200).json({
      success: true,
      stats: {
        total,
        assigned,
        accepted,
        inProgress,
        submitted,
        completed,
        rejected,
        cancelled,
        overdue,
      },
    });
  } catch (error) {
    console.error(
      "Assignment stats error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch assignment statistics.",
      error: error.message,
    });
  }
};

// ================================================================
// EXPORT DEFAULT
// ================================================================

export default {
  createAssignment,
  getAssignments,
  getMyAssignments,
  getAssignmentById,
  acceptAssignment,
  rejectAssignment,
  startAssignment,
  submitAssignment,
  completeAssignment,
  cancelAssignment,
  updateAssignment,
  reassignAuditor,
  updateCompletionPercentage,
  deleteAssignment,
  getAssignmentStats,
};