// Backend/src/controllers/contactController.js

import mongoose from "mongoose";

import ContactMessage from "../models/ContactMessage.js";
import User from "../models/User.js";
import Notification from "../models/Notification.js";
import ActivityLog from "../models/ActivityLog.js";

/* =========================================================
   HELPERS
========================================================= */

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

const getUserRole = (req) => {
  const user = getAuthUser(req);

  return String(
    user?.role ||
      user?.userRole ||
      user?.type ||
      ""
  ).toLowerCase();
};

const getUserName = (user) => {
  if (!user) return "User";

  if (user.fullName) {
    return user.fullName;
  }

  if (user.name) {
    return user.name;
  }

  const fullName =
    `${user.firstName || ""} ${
      user.lastName || ""
    }`.trim();

  return (
    fullName ||
    user.email ||
    "User"
  );
};

const isAdminRole = (req) => {
  return [
    "admin",
    "superadmin",
  ].includes(
    getUserRole(req)
  );
};

const isSuperAdmin = (req) => {
  return (
    ["superadmin", "admin"].includes(getUserRole(req))
  );
};

const validObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(
    id
  );
};

const sendError = (
  res,
  status,
  message
) => {
  return res.status(status).json({
    success: false,
    message,
  });
};

const sendSuccess = (
  res,
  data = {},
  status = 200
) => {
  return res.status(status).json({
    success: true,
    ...data,
  });
};

/* =========================================================
   MESSAGE NUMBER
========================================================= */

const generateMessageNumber =
  async () => {
    const year =
      new Date().getFullYear();

    for (
      let attempt = 0;
      attempt < 10;
      attempt++
    ) {
      const random =
        Math.floor(
          100000 +
            Math.random() *
              900000
        );

      const number =
        `MSG-${year}-${random}`;

      const exists =
        await ContactMessage.exists({
          messageNumber: number,
        });

      if (!exists) {
        return number;
      }
    }

    return `MSG-${year}-${Date.now()}`;
  };

/* =========================================================
   ACTIVITY LOG
========================================================= */

const createActivityLog = async ({
  req,
  action,
  description,
  targetType = "ContactMessage",
  targetId = null,
  targetName = "",
  oldValues = null,
  newValues = null,
  status = "success",
  errorMessage = "",
}) => {
  try {
    const user =
      getAuthUser(req);

    await ActivityLog.create({
      user:
        getAuthUserId(req),

      userName:
        getUserName(user),

      userEmail:
        user?.email || "",

      userRole:
        getUserRole(req) ||
        "admin",

      action,

      category:
        "contact",

      description,

      targetType,
      targetId,
      targetName,

      oldValues,
      newValues,

      ipAddress:
        req.ip ||
        req.headers?.[
          "x-forwarded-for"
        ] ||
        "",

      userAgent:
        req.headers?.[
          "user-agent"
        ] || "",

      method:
        req.method,

      endpoint:
        req.originalUrl,

      status,
      errorMessage,
    });
  } catch (error) {
    console.error(
      "Contact activity log error:",
      error.message
    );
  }
};

/* =========================================================
   NOTIFICATION
========================================================= */

const createNotification =
  async ({
    recipient,
    recipientName,
    recipientRole,
    type = "contact_message",
    title,
    message,
    actionUrl = "",
    actionLabel = "",
    priority = "normal",
    relatedId = null,
    relatedName = "",
    createdBy = null,
    createdByName = "",
  }) => {
    try {
      if (!recipient) {
        return null;
      }

      const notificationNumber =
        `NOT-${Date.now()}-${Math.floor(
          Math.random() * 1000
        )}`;

      return await Notification.create({
        notificationNumber,

        recipient,

        recipientName:
          recipientName ||
          "User",

        recipientRole:
          recipientRole ||
          "admin",

        type,

        category:
          "contact",

        priority,

        title,
        message,

        actionUrl,
        actionLabel,

        relatedType:
          "ContactMessage",

        relatedId,
        relatedName,

        createdBy,
        createdByName,
      });
    } catch (error) {
      console.error(
        "Contact notification error:",
        error.message
      );

      return null;
    }
  };

/* =========================================================
   CREATE CONTACT MESSAGE
   PUBLIC
========================================================= */

export const createContactMessage =
  async (req, res) => {
    try {
      const {
        name,
        email,
        phone = "",
        company = "",
        subject,
        message,
        inquiryType = "general",
        priority = "normal",
        source = "website",
        pageUrl = "",
      } = req.body;

      /* -----------------------------------------------------
         VALIDATION
      ----------------------------------------------------- */

      if (!name?.trim()) {
        return sendError(
          res,
          400,
          "Name is required."
        );
      }

      if (!email?.trim()) {
        return sendError(
          res,
          400,
          "Email is required."
        );
      }

      if (!subject?.trim()) {
        return sendError(
          res,
          400,
          "Subject is required."
        );
      }

      if (!message?.trim()) {
        return sendError(
          res,
          400,
          "Message is required."
        );
      }

      const normalizedEmail =
        email
          .trim()
          .toLowerCase();

      const emailRegex =
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (
        !emailRegex.test(
          normalizedEmail
        )
      ) {
        return sendError(
          res,
          400,
          "Please enter a valid email address."
        );
      }

      const allowedInquiryTypes = [
        "general",
        "audit",
        "restaurant",
        "certificate",
        "pricing",
        "course",
        "partnership",
        "support",
        "careers",
        "other",
      ];

      if (
        !allowedInquiryTypes.includes(
          inquiryType
        )
      ) {
        return sendError(
          res,
          400,
          "Invalid inquiry type."
        );
      }

      const allowedPriorities = [
        "low",
        "normal",
        "high",
        "urgent",
      ];

      if (
        !allowedPriorities.includes(
          priority
        )
      ) {
        return sendError(
          res,
          400,
          "Invalid priority."
        );
      }

      /* -----------------------------------------------------
         CREATE MESSAGE
      ----------------------------------------------------- */

      const messageNumber =
        await generateMessageNumber();

      const contactMessage =
        await ContactMessage.create({
          messageNumber,

          name:
            name.trim(),

          email:
            normalizedEmail,

          phone:
            phone?.trim() || "",

          company:
            company?.trim() || "",

          subject:
            subject.trim(),

          message:
            message.trim(),

          inquiryType,

          status:
            "new",

          priority,

          source,

          pageUrl,

          ipAddress:
            req.ip ||
            req.headers?.[
              "x-forwarded-for"
            ] ||
            "",

          userAgent:
            req.headers?.[
              "user-agent"
            ] || "",

          user:
            req.user?._id ||
            null,

          isSpam:
            false,
        });

      /* -----------------------------------------------------
         FIND ADMIN USERS
      ----------------------------------------------------- */

      const admins =
        await User.find({
          role: {
            $in: [
              "superadmin",
              "admin",
            ],
          },

          status:
            "active",

          isDeleted:
            false,
        }).select(
          "firstName lastName email role notificationPreferences"
        );

      /* -----------------------------------------------------
         NOTIFY ADMINS
      ----------------------------------------------------- */

      for (
        const admin of admins
      ) {
        const preferences =
          admin.notificationPreferences;

        if (
          preferences &&
          preferences.systemNotifications ===
            false
        ) {
          continue;
        }

        await createNotification({
          recipient:
            admin._id,

          recipientName:
            getUserName(
              admin
            ),

          recipientRole:
            admin.role,

          type:
            "contact_message",

          title:
            "New Contact Message",

          message:
            `${contactMessage.name} sent a new ${contactMessage.inquiryType} enquiry: ${contactMessage.subject}`,

          actionUrl:
            `/admin/contact/${contactMessage._id}`,

          actionLabel:
            "View Message",

          priority,

          relatedId:
            contactMessage._id,

          relatedName:
            contactMessage.messageNumber,

          createdBy:
            null,

          createdByName:
            "Website",
        });
      }

      return sendSuccess(
        res,
        {
          message:
            "Your message has been sent successfully. Our team will contact you soon.",

          messageNumber:
            contactMessage.messageNumber,
        },
        201
      );
    } catch (error) {
      console.error(
        "createContactMessage:",
        error
      );

      if (
        error.name ===
        "ValidationError"
      ) {
        const messages =
          Object.values(
            error.errors
          ).map(
            (item) =>
              item.message
          );

        return sendError(
          res,
          400,
          messages.join(", ")
        );
      }

      return sendError(
        res,
        500,
        "Unable to send your message. Please try again later."
      );
    }
  };

/* =========================================================
   GET CONTACT MESSAGES
========================================================= */

export const getContactMessages =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can access contact messages."
        );
      }

      const {
        page = 1,
        limit = 10,
        status,
        priority,
        inquiryType,
        assignedTo,
        search,
        fromDate,
        toDate,
        unreadOnly,
      } = req.query;

      const filter = {};

      /* -----------------------------------------------------
         STATUS
      ----------------------------------------------------- */

      if (status) {
        filter.status =
          status;
      }

      /* -----------------------------------------------------
         PRIORITY
      ----------------------------------------------------- */

      if (priority) {
        filter.priority =
          priority;
      }

      /* -----------------------------------------------------
         INQUIRY TYPE
      ----------------------------------------------------- */

      if (inquiryType) {
        filter.inquiryType =
          inquiryType;
      }

      /* -----------------------------------------------------
         ASSIGNED USER
      ----------------------------------------------------- */

      if (
        assignedTo &&
        validObjectId(
          assignedTo
        )
      ) {
        filter.assignedTo =
          assignedTo;
      }

      /* -----------------------------------------------------
         SEARCH
      ----------------------------------------------------- */

      if (search) {
        filter.$or = [
          {
            messageNumber: {
              $regex:
                search,
              $options:
                "i",
            },
          },
          {
            name: {
              $regex:
                search,
              $options:
                "i",
            },
          },
          {
            email: {
              $regex:
                search,
              $options:
                "i",
            },
          },
          {
            company: {
              $regex:
                search,
              $options:
                "i",
            },
          },
          {
            subject: {
              $regex:
                search,
              $options:
                "i",
            },
          },
          {
            message: {
              $regex:
                search,
              $options:
                "i",
            },
          },
        ];
      }

      /* -----------------------------------------------------
         DATE FILTER
      ----------------------------------------------------- */

      if (
        fromDate ||
        toDate
      ) {
        filter.createdAt =
          {};

        if (fromDate) {
          filter.createdAt.$gte =
            new Date(
              fromDate
            );
        }

        if (toDate) {
          const endDate =
            new Date(
              toDate
            );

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

      /* -----------------------------------------------------
         UNREAD
      ----------------------------------------------------- */

      if (
        String(
          unreadOnly
        ) === "true"
      ) {
        filter.status =
          "new";
      }

      const pageNumber =
        Math.max(
          Number(page),
          1
        );

      const limitNumber =
        Math.min(
          Math.max(
            Number(limit),
            1
          ),
          100
        );

      const skip =
        (pageNumber - 1) *
        limitNumber;

      const [
        messages,
        total,
      ] = await Promise.all([
        ContactMessage.find(
          filter
        )
          .sort({
            createdAt:
              -1,
          })
          .skip(skip)
          .limit(
            limitNumber
          )
          .populate({
            path:
              "assignedTo",
            select:
              "firstName lastName email role",
          })
          .populate({
            path:
              "readBy",
            select:
              "firstName lastName email role",
          })
          .populate({
            path:
              "user",
            select:
              "firstName lastName email role",
          }),

        ContactMessage.countDocuments(
          filter
        ),
      ]);

      return sendSuccess(
        res,
        {
          messages,

          pagination: {
            page:
              pageNumber,
            limit:
              limitNumber,
            total,
            pages:
              Math.ceil(
                total /
                  limitNumber
              ),
          },
        }
      );
    } catch (error) {
      console.error(
        "getContactMessages:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to fetch contact messages."
      );
    }
  };

/* =========================================================
   GET CONTACT MESSAGE BY ID
========================================================= */

export const getContactMessageById =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can access contact messages."
        );
      }

      const {
        id,
      } = req.params;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid contact message ID."
        );
      }

      const contactMessage =
        await ContactMessage.findById(
          id
        )
          .populate({
            path:
              "assignedTo",
            select:
              "firstName lastName email phone role",
          })
          .populate({
            path:
              "readBy",
            select:
              "firstName lastName email role",
          })
          .populate({
            path:
              "user",
            select:
              "firstName lastName email role",
          })
          .populate({
            path:
              "reply.repliedBy",
            select:
              "firstName lastName email role",
          });

      if (!contactMessage) {
        return sendError(
          res,
          404,
          "Contact message not found."
        );
      }

      return sendSuccess(
        res,
        {
          contactMessage,
        }
      );
    } catch (error) {
      console.error(
        "getContactMessageById:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to fetch contact message."
      );
    }
  };

/* =========================================================
   MARK AS READ
========================================================= */

export const markAsRead =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can update contact messages."
        );
      }

      const {
        id,
      } = req.params;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid contact message ID."
        );
      }

      const contactMessage =
        await ContactMessage.findById(
          id
        );

      if (!contactMessage) {
        return sendError(
          res,
          404,
          "Contact message not found."
        );
      }

      const oldStatus =
        contactMessage.status;

      contactMessage.status =
        contactMessage.status ===
        "new"
          ? "read"
          : contactMessage.status;

      contactMessage.readAt =
        contactMessage.readAt ||
        new Date();

      contactMessage.readBy =
        getAuthUserId(req);

      contactMessage.readByName =
        getUserName(
          getAuthUser(req)
        );

      await contactMessage.save();

      await createActivityLog({
        req,
        action:
          "CONTACT_MESSAGE_READ",
        description:
          `Contact message ${contactMessage.messageNumber} was marked as read.`,
        targetId:
          contactMessage._id,
        targetName:
          contactMessage.messageNumber,
        oldValues: {
          status:
            oldStatus,
        },
        newValues: {
          status:
            contactMessage.status,
        },
      });

      return sendSuccess(
        res,
        {
          message:
            "Contact message marked as read.",
          contactMessage,
        }
      );
    } catch (error) {
      console.error(
        "markAsRead:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to mark message as read."
      );
    }
  };

/* =========================================================
   UPDATE STATUS
========================================================= */

export const updateContactStatus =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can update contact messages."
        );
      }

      const {
        id,
      } = req.params;

      const {
        status,
      } = req.body;

      const allowedStatuses = [
        "new",
        "read",
        "in_progress",
        "replied",
        "closed",
        "spam",
      ];

      if (
        !allowedStatuses.includes(
          status
        )
      ) {
        return sendError(
          res,
          400,
          "Invalid contact message status."
        );
      }

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid contact message ID."
        );
      }

      const contactMessage =
        await ContactMessage.findById(
          id
        );

      if (!contactMessage) {
        return sendError(
          res,
          404,
          "Contact message not found."
        );
      }

      const oldStatus =
        contactMessage.status;

      contactMessage.status =
        status;

      if (
        status !== "new" &&
        !contactMessage.readAt
      ) {
        contactMessage.readAt =
          new Date();

        contactMessage.readBy =
          getAuthUserId(req);

        contactMessage.readByName =
          getUserName(
            getAuthUser(req)
          );
      }

      if (
        status === "spam"
      ) {
        contactMessage.isSpam =
          true;
      }

      if (
        status !== "spam" &&
        contactMessage.isSpam
      ) {
        contactMessage.isSpam =
          false;
      }

      await contactMessage.save();

      await createActivityLog({
        req,
        action:
          "CONTACT_MESSAGE_STATUS_UPDATED",
        description:
          `Contact message ${contactMessage.messageNumber} status changed from ${oldStatus} to ${status}.`,
        targetId:
          contactMessage._id,
        targetName:
          contactMessage.messageNumber,
        oldValues: {
          status:
            oldStatus,
        },
        newValues: {
          status,
        },
      });

      return sendSuccess(
        res,
        {
          message:
            "Contact message status updated successfully.",
          contactMessage,
        }
      );
    } catch (error) {
      console.error(
        "updateContactStatus:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to update contact message status."
      );
    }
  };

/* =========================================================
   UPDATE PRIORITY
========================================================= */

export const updateContactPriority =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can update contact messages."
        );
      }

      const {
        id,
      } = req.params;

      const {
        priority,
      } = req.body;

      const allowedPriorities = [
        "low",
        "normal",
        "high",
        "urgent",
      ];

      if (
        !allowedPriorities.includes(
          priority
        )
      ) {
        return sendError(
          res,
          400,
          "Invalid priority."
        );
      }

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid contact message ID."
        );
      }

      const contactMessage =
        await ContactMessage.findById(
          id
        );

      if (!contactMessage) {
        return sendError(
          res,
          404,
          "Contact message not found."
        );
      }

      const oldPriority =
        contactMessage.priority;

      contactMessage.priority =
        priority;

      await contactMessage.save();

      await createActivityLog({
        req,
        action:
          "CONTACT_MESSAGE_PRIORITY_UPDATED",
        description:
          `Contact message ${contactMessage.messageNumber} priority changed from ${oldPriority} to ${priority}.`,
        targetId:
          contactMessage._id,
        targetName:
          contactMessage.messageNumber,
        oldValues: {
          priority:
            oldPriority,
        },
        newValues: {
          priority,
        },
      });

      return sendSuccess(
        res,
        {
          message:
            "Contact message priority updated.",
          contactMessage,
        }
      );
    } catch (error) {
      console.error(
        "updateContactPriority:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to update priority."
      );
    }
  };

/* =========================================================
   ASSIGN CONTACT MESSAGE
========================================================= */

export const assignContactMessage =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can assign contact messages."
        );
      }

      const {
        id,
      } = req.params;

      const {
        assignedTo,
      } = req.body;

      if (
        !assignedTo ||
        !validObjectId(
          assignedTo
        )
      ) {
        return sendError(
          res,
          400,
          "Valid assignedTo user ID is required."
        );
      }

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid contact message ID."
        );
      }

      const contactMessage =
        await ContactMessage.findById(
          id
        );

      if (!contactMessage) {
        return sendError(
          res,
          404,
          "Contact message not found."
        );
      }

      const assignee =
        await User.findOne({
          _id: assignedTo,
          role: {
            $in: [
              "admin",
              "superadmin",
            ],
          },
          status:
            "active",
          isDeleted:
            false,
        });

      if (!assignee) {
        return sendError(
          res,
          404,
          "Active admin user not found."
        );
      }

      const oldAssignedTo =
        contactMessage.assignedTo;

      contactMessage.assignedTo =
        assignee._id;

      contactMessage.assignedToName =
        getUserName(
          assignee
        );

      contactMessage.assignedAt =
        new Date();

      if (
        contactMessage.status ===
        "new"
      ) {
        contactMessage.status =
          "in_progress";
      }

      await contactMessage.save();

      await createActivityLog({
        req,
        action:
          "CONTACT_MESSAGE_ASSIGNED",
        description:
          `Contact message ${contactMessage.messageNumber} was assigned to ${getUserName(
            assignee
          )}.`,
        targetId:
          contactMessage._id,
        targetName:
          contactMessage.messageNumber,
        oldValues: {
          assignedTo:
            oldAssignedTo,
        },
        newValues: {
          assignedTo:
            assignee._id,
          assignedToName:
            getUserName(
              assignee
            ),
        },
      });

      await createNotification({
        recipient:
          assignee._id,

        recipientName:
          getUserName(
            assignee
          ),

        recipientRole:
          assignee.role,

        type:
          "contact_message_assigned",

        title:
          "Contact Message Assigned",

        message:
          `Contact message ${contactMessage.messageNumber} has been assigned to you.`,

        actionUrl:
          `/admin/contact/${contactMessage._id}`,

        actionLabel:
          "View Message",

        priority:
          contactMessage.priority,

        relatedId:
          contactMessage._id,

        relatedName:
          contactMessage.messageNumber,

        createdBy:
          getAuthUserId(req),

        createdByName:
          getUserName(
            getAuthUser(req)
          ),
      });

      return sendSuccess(
        res,
        {
          message:
            "Contact message assigned successfully.",
          contactMessage,
        }
      );
    } catch (error) {
      console.error(
        "assignContactMessage:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to assign contact message."
      );
    }
  };

/* =========================================================
   REPLY TO CONTACT MESSAGE
========================================================= */

export const replyToContactMessage =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can reply to contact messages."
        );
      }

      const {
        id,
      } = req.params;

      const {
        message,
        emailSent = false,
      } = req.body;

      if (!message?.trim()) {
        return sendError(
          res,
          400,
          "Reply message is required."
        );
      }

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid contact message ID."
        );
      }

      const contactMessage =
        await ContactMessage.findById(
          id
        );

      if (!contactMessage) {
        return sendError(
          res,
          404,
          "Contact message not found."
        );
      }

      const user =
        getAuthUser(req);

      contactMessage.reply = {
        message:
          message.trim(),

        repliedBy:
          getAuthUserId(req),

        repliedByName:
          getUserName(
            user
          ),

        repliedAt:
          new Date(),

        emailSent:
          Boolean(
            emailSent
          ),

        emailSentAt:
          emailSent
            ? new Date()
            : null,
      };

      contactMessage.status =
        "replied";

      if (
        !contactMessage.readAt
      ) {
        contactMessage.readAt =
          new Date();

        contactMessage.readBy =
          getAuthUserId(req);

        contactMessage.readByName =
          getUserName(
            user
          );
      }

      await contactMessage.save();

      await createActivityLog({
        req,
        action:
          "CONTACT_MESSAGE_REPLIED",
        description:
          `Contact message ${contactMessage.messageNumber} was replied to.`,
        targetId:
          contactMessage._id,
        targetName:
          contactMessage.messageNumber,
        newValues: {
          emailSent:
            Boolean(
              emailSent
            ),
        },
      });

      /*
       * Email integration can be added later.
       *
       * contactMessage.email contains
       * the customer's email address.
       */

      return sendSuccess(
        res,
        {
          message:
            "Reply saved successfully.",

          contactMessage,

          emailSent:
            Boolean(
              emailSent
            ),
        }
      );
    } catch (error) {
      console.error(
        "replyToContactMessage:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to reply to contact message."
      );
    }
  };

/* =========================================================
   ADD INTERNAL NOTES
========================================================= */

export const updateInternalNotes =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can update internal notes."
        );
      }

      const {
        id,
      } = req.params;

      const {
        internalNotes,
      } = req.body;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid contact message ID."
        );
      }

      const contactMessage =
        await ContactMessage.findById(
          id
        );

      if (!contactMessage) {
        return sendError(
          res,
          404,
          "Contact message not found."
        );
      }

      const oldNotes =
        contactMessage.internalNotes;

      contactMessage.internalNotes =
        internalNotes || "";

      await contactMessage.save();

      await createActivityLog({
        req,
        action:
          "CONTACT_INTERNAL_NOTES_UPDATED",
        description:
          `Internal notes updated for contact message ${contactMessage.messageNumber}.`,
        targetId:
          contactMessage._id,
        targetName:
          contactMessage.messageNumber,
        oldValues: {
          internalNotes:
            oldNotes,
        },
        newValues: {
          internalNotes:
            contactMessage.internalNotes,
        },
      });

      return sendSuccess(
        res,
        {
          message:
            "Internal notes updated successfully.",
          contactMessage,
        }
      );
    } catch (error) {
      console.error(
        "updateInternalNotes:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to update internal notes."
      );
    }
  };

/* =========================================================
   SET FOLLOW-UP
========================================================= */

export const setFollowUp =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can set follow-ups."
        );
      }

      const {
        id,
      } = req.params;

      const {
        followUpRequired,
        followUpDate,
        followUpNotes = "",
      } = req.body;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid contact message ID."
        );
      }

      if (
        followUpRequired &&
        !followUpDate
      ) {
        return sendError(
          res,
          400,
          "Follow-up date is required."
        );
      }

      const contactMessage =
        await ContactMessage.findById(
          id
        );

      if (!contactMessage) {
        return sendError(
          res,
          404,
          "Contact message not found."
        );
      }

      contactMessage.followUpRequired =
        Boolean(
          followUpRequired
        );

      contactMessage.followUpDate =
        followUpRequired
          ? new Date(
              followUpDate
            )
          : null;

      contactMessage.followUpNotes =
        followUpNotes;

      await contactMessage.save();

      await createActivityLog({
        req,
        action:
          "CONTACT_FOLLOWUP_UPDATED",
        description:
          `Follow-up settings updated for contact message ${contactMessage.messageNumber}.`,
        targetId:
          contactMessage._id,
        targetName:
          contactMessage.messageNumber,
        newValues: {
          followUpRequired:
            Boolean(
              followUpRequired
            ),
          followUpDate:
            contactMessage.followUpDate,
          followUpNotes,
        },
      });

      return sendSuccess(
        res,
        {
          message:
            "Follow-up updated successfully.",
          contactMessage,
        }
      );
    } catch (error) {
      console.error(
        "setFollowUp:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to update follow-up."
      );
    }
  };

/* =========================================================
   MARK AS SPAM
========================================================= */

export const markAsSpam =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can mark messages as spam."
        );
      }

      const {
        id,
      } = req.params;

      const {
        spamReason = "",
      } = req.body;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid contact message ID."
        );
      }

      const contactMessage =
        await ContactMessage.findById(
          id
        );

      if (!contactMessage) {
        return sendError(
          res,
          404,
          "Contact message not found."
        );
      }

      contactMessage.isSpam =
        true;

      contactMessage.spamReason =
        spamReason;

      contactMessage.status =
        "spam";

      await contactMessage.save();

      await createActivityLog({
        req,
        action:
          "CONTACT_MESSAGE_MARKED_SPAM",
        description:
          `Contact message ${contactMessage.messageNumber} was marked as spam.`,
        targetId:
          contactMessage._id,
        targetName:
          contactMessage.messageNumber,
        newValues: {
          spamReason,
        },
      });

      return sendSuccess(
        res,
        {
          message:
            "Contact message marked as spam.",
          contactMessage,
        }
      );
    } catch (error) {
      console.error(
        "markAsSpam:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to mark contact message as spam."
      );
    }
  };

/* =========================================================
   REMOVE FROM SPAM
========================================================= */

export const removeFromSpam =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can update spam messages."
        );
      }

      const {
        id,
      } = req.params;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid contact message ID."
        );
      }

      const contactMessage =
        await ContactMessage.findById(
          id
        );

      if (!contactMessage) {
        return sendError(
          res,
          404,
          "Contact message not found."
        );
      }

      contactMessage.isSpam =
        false;

      contactMessage.spamReason =
        "";

      contactMessage.status =
        "read";

      await contactMessage.save();

      await createActivityLog({
        req,
        action:
          "CONTACT_MESSAGE_REMOVED_FROM_SPAM",
        description:
          `Contact message ${contactMessage.messageNumber} was removed from spam.`,
        targetId:
          contactMessage._id,
        targetName:
          contactMessage.messageNumber,
      });

      return sendSuccess(
        res,
        {
          message:
            "Contact message removed from spam.",
          contactMessage,
        }
      );
    } catch (error) {
      console.error(
        "removeFromSpam:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to remove contact message from spam."
      );
    }
  };

/* =========================================================
   CLOSE MESSAGE
========================================================= */

export const closeContactMessage =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can close contact messages."
        );
      }

      const {
        id,
      } = req.params;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid contact message ID."
        );
      }

      const contactMessage =
        await ContactMessage.findById(
          id
        );

      if (!contactMessage) {
        return sendError(
          res,
          404,
          "Contact message not found."
        );
      }

      contactMessage.status =
        "closed";

      if (
        !contactMessage.readAt
      ) {
        contactMessage.readAt =
          new Date();

        contactMessage.readBy =
          getAuthUserId(req);

        contactMessage.readByName =
          getUserName(
            getAuthUser(req)
          );
      }

      await contactMessage.save();

      await createActivityLog({
        req,
        action:
          "CONTACT_MESSAGE_CLOSED",
        description:
          `Contact message ${contactMessage.messageNumber} was closed.`,
        targetId:
          contactMessage._id,
        targetName:
          contactMessage.messageNumber,
      });

      return sendSuccess(
        res,
        {
          message:
            "Contact message closed successfully.",
          contactMessage,
        }
      );
    } catch (error) {
      console.error(
        "closeContactMessage:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to close contact message."
      );
    }
  };

/* =========================================================
   GET CONTACT STATISTICS
========================================================= */

export const getContactStats =
  async (req, res) => {
    try {
      if (!isAdminRole(req)) {
        return sendError(
          res,
          403,
          "Only admin and superadmin can access contact statistics."
        );
      }

      const [
        total,
        newCount,
        readCount,
        inProgressCount,
        repliedCount,
        closedCount,
        spamCount,
        urgentCount,
        highPriorityCount,
        followUpCount,
      ] = await Promise.all([
        ContactMessage.countDocuments(),

        ContactMessage.countDocuments({
          status:
            "new",
        }),

        ContactMessage.countDocuments({
          status:
            "read",
        }),

        ContactMessage.countDocuments({
          status:
            "in_progress",
        }),

        ContactMessage.countDocuments({
          status:
            "replied",
        }),

        ContactMessage.countDocuments({
          status:
            "closed",
        }),

        ContactMessage.countDocuments({
          status:
            "spam",
        }),

        ContactMessage.countDocuments({
          priority:
            "urgent",
          status: {
            $nin: [
              "closed",
              "spam",
            ],
          },
        }),

        ContactMessage.countDocuments({
          priority:
            "high",
          status: {
            $nin: [
              "closed",
              "spam",
            ],
          },
        }),

        ContactMessage.countDocuments({
          followUpRequired:
            true,
        }),
      ]);

      const inquiryTypeStats =
        await ContactMessage.aggregate([
          {
            $group: {
              _id:
                "$inquiryType",
              count: {
                $sum: 1,
              },
            },
          },
          {
            $sort: {
              count:
                -1,
            },
          },
        ]);

      const monthlyStats =
        await ContactMessage.aggregate([
          {
            $match: {
              createdAt: {
                $gte:
                  new Date(
                    new Date().setMonth(
                      new Date().getMonth() -
                        11
                    )
                  ),
              },
            },
          },
          {
            $group: {
              _id: {
                year: {
                  $year:
                    "$createdAt",
                },
                month: {
                  $month:
                    "$createdAt",
                },
              },
              count: {
                $sum: 1,
              },
            },
          },
          {
            $sort: {
              "_id.year":
                1,
              "_id.month":
                1,
            },
          },
        ]);

      return sendSuccess(
        res,
        {
          stats: {
            total,

            status: {
              new:
                newCount,
              read:
                readCount,
              inProgress:
                inProgressCount,
              replied:
                repliedCount,
              closed:
                closedCount,
              spam:
                spamCount,
            },

            priority: {
              urgent:
                urgentCount,
              high:
                highPriorityCount,
            },

            followUp:
              followUpCount,
          },

          inquiryTypeStats,

          monthlyStats,
        }
      );
    } catch (error) {
      console.error(
        "getContactStats:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to fetch contact statistics."
      );
    }
  };

/* =========================================================
   DELETE CONTACT MESSAGE
========================================================= */

export const deleteContactMessage =
  async (req, res) => {
    try {
      /*
       * Permanent deletion is
       * SuperAdmin only.
       */
      if (!isSuperAdmin(req)) {
        return sendError(
          res,
          403,
          "Only superadmin can permanently delete contact messages."
        );
      }

      const {
        id,
      } = req.params;

      if (!validObjectId(id)) {
        return sendError(
          res,
          400,
          "Invalid contact message ID."
        );
      }

      const contactMessage =
        await ContactMessage.findById(
          id
        );

      if (!contactMessage) {
        return sendError(
          res,
          404,
          "Contact message not found."
        );
      }

      const messageNumber =
        contactMessage.messageNumber;

      await ContactMessage.deleteOne({
        _id: id,
      });

      await createActivityLog({
        req,
        action:
          "CONTACT_MESSAGE_DELETED",
        description:
          `Contact message ${messageNumber} was permanently deleted.`,
        targetId:
          id,
        targetName:
          messageNumber,
      });

      return sendSuccess(
        res,
        {
          message:
            "Contact message deleted successfully.",
        }
      );
    } catch (error) {
      console.error(
        "deleteContactMessage:",
        error
      );

      return sendError(
        res,
        500,
        "Failed to delete contact message."
      );
    }
  };

/* =========================================================
   EXPORT
========================================================= */

export default {
  createContactMessage,

  getContactMessages,
  getContactMessageById,

  markAsRead,

  updateContactStatus,
  updateContactPriority,

  assignContactMessage,

  replyToContactMessage,

  updateInternalNotes,

  setFollowUp,

  markAsSpam,
  removeFromSpam,

  closeContactMessage,

  getContactStats,

  deleteContactMessage,
};