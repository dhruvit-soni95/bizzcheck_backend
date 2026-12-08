// backend/controllers/notificationController.js

import { getMyNotificationStats } from "./notificationExtrasController.js";
import mongoose from "mongoose";

import Notification from "../models/Notification.js";
import User from "../models/User.js";
import ActivityLog from "../models/ActivityLog.js";


/* =========================================================
   HELPERS
========================================================= */

const getAuthUser = (req) => {
  return req.user || req.admin || null;
};

const getAuthUserId = (req) => {
  const user = getAuthUser(req);

  return user?._id || user?.id || null;
};

const getUserRole = (req) => {
  const user = getAuthUser(req);

  return user?.role || user?.userRole || null;
};

const getUserName = (user) => {
  if (!user) return "System";

  return (
    user.name ||
    user.fullName ||
    `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
    user.email ||
    "User"
  );
};

const isAdminRole = (role) => {
  return role === "superadmin" || role === "admin";
};

const isSuperadmin = (role) => {
  // Admins have the same operational powers as SuperAdmin (except user management).
  return role === "superadmin" || role === "admin";
};

const validObjectId = (id) => {
  return mongoose.Types.ObjectId.isValid(id);
};


/* =========================================================
   NOTIFICATION NUMBER
========================================================= */

const generateNotificationNumber = async () => {
  const year = new Date().getFullYear();

  const lastNotification =
    await Notification.findOne({
      notificationNumber:
        new RegExp(
          `^NOT-${year}-`
        ),
    })
      .sort({
        createdAt: -1,
      })
      .select(
        "notificationNumber"
      )
      .lean();

  let nextNumber = 1;

  if (
    lastNotification?.notificationNumber
  ) {
    const match =
      lastNotification.notificationNumber.match(
        new RegExp(
          `^NOT-${year}-(\\d+)$`
        )
      );

    if (match) {
      nextNumber =
        Number(match[1]) + 1;
    }
  }

  return `NOT-${year}-${String(
    nextNumber
  ).padStart(6, "0")}`;
};


/* =========================================================
   ACTIVITY LOG
========================================================= */

const createActivityLog = async ({
  req,
  action,
  description,
  targetType = "Notification",
  targetId = null,
  targetName = null,
  oldValues = null,
  newValues = null,
  status = "success",
  errorMessage = null,
  metadata = {},
}) => {
  try {
    const user = getAuthUser(req);
    const role = getUserRole(req);

    if (!user || !role) {
      return;
    }

    await ActivityLog.create({
      user:
        user._id ||
        user.id,

      userName:
        getUserName(user),

      userEmail:
        user.email,

      userRole:
        role,

      action,

      category:
        "notification",

      description,

      targetType,

      targetId,

      targetName,

      oldValues,

      newValues,

      metadata,

      ipAddress:
        req.headers[
          "x-forwarded-for"
        ]
          ?.split(",")[0]
          ?.trim() ||
        req.ip ||
        null,

      userAgent:
        req.headers[
          "user-agent"
        ] || null,

      method:
        req.method ||
        "OTHER",

      endpoint:
        req.originalUrl ||
        req.url ||
        null,

      status,

      errorMessage,
    });
  } catch (error) {
    console.error(
      "Notification activity log error:",
      error.message
    );
  }
};


/* =========================================================
   POPULATE NOTIFICATION
========================================================= */

const populateNotification = (
  query
) => {
  return query
    .populate({
      path: "recipient",
      select:
        "name firstName lastName email role",
    })
    .populate({
      path: "createdBy",
      select:
        "name firstName lastName email role",
    });
};


/* =========================================================
   CREATE NOTIFICATION
   Admin / Superadmin
========================================================= */

export const createNotification =
  async (req, res) => {
    try {
      const role =
        getUserRole(req);

      const userId =
        getAuthUserId(req);

      if (!isAdminRole(role)) {
        return res.status(403).json({
          success: false,
          message:
            "Only admins and superadmins can create notifications.",
        });
      }

      const {
        recipient,
        recipientId,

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

        expiresAt,

        delivery,

        metadata,
      } = req.body;


      const finalRecipient =
        recipient ||
        recipientId;


      /* -----------------------------------------------------
         VALIDATION
      ----------------------------------------------------- */

      if (!finalRecipient) {
        return res.status(400).json({
          success: false,
          message:
            "Notification recipient is required.",
        });
      }

      if (
        !validObjectId(
          finalRecipient
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid recipient ID.",
        });
      }

      if (!title?.trim()) {
        return res.status(400).json({
          success: false,
          message:
            "Notification title is required.",
        });
      }

      if (!message?.trim()) {
        return res.status(400).json({
          success: false,
          message:
            "Notification message is required.",
        });
      }


      /* -----------------------------------------------------
         RECIPIENT
      ----------------------------------------------------- */

      const recipientUser =
        await User.findOne({
          _id:
            finalRecipient,

          isDeleted:
            false,
        })
          .select(
            "name firstName lastName email role status"
          )
          .lean();

      if (!recipientUser) {
        return res.status(404).json({
          success: false,
          message:
            "Recipient user not found.",
        });
      }


      /* -----------------------------------------------------
         NOTIFICATION NUMBER
      ----------------------------------------------------- */

      const notificationNumber =
        await generateNotificationNumber();


      /* -----------------------------------------------------
         CREATE
      ----------------------------------------------------- */

      const notification =
        await Notification.create({
          notificationNumber,

          recipient:
            recipientUser._id,

          recipientName:
            getUserName(
              recipientUser
            ),

          recipientRole:
            recipientUser.role,

          type:
            type ||
            "system",

          category:
            category ||
            "system",

          priority:
            priority ||
            "normal",

          title:
            title.trim(),

          message:
            message.trim(),

          actionUrl:
            actionUrl ||
            null,

          actionLabel:
            actionLabel ||
            null,

          relatedType:
            relatedType ||
            null,

          relatedId:
            relatedId ||
            null,

          relatedName:
            relatedName ||
            null,

          expiresAt:
            expiresAt
              ? new Date(
                  expiresAt
                )
              : null,

          delivery:
            delivery || {
              inApp: true,
              email: false,
              emailSent: false,
            },

          createdBy:
            userId,

          createdByName:
            getUserName(
              getAuthUser(req)
            ),

          metadata:
            metadata || {},
        });


      await createActivityLog({
        req,

        action:
          "notification_created",

        description:
          `Created notification "${notification.title}" for ${notification.recipientName}.`,

        targetId:
          notification._id,

        targetName:
          notification.title,

        newValues: {
          notificationNumber:
            notification.notificationNumber,

          recipient:
            notification.recipient,

          type:
            notification.type,

          category:
            notification.category,

          priority:
            notification.priority,
        },
      });


      const populatedNotification =
        await populateNotification(
          Notification.findById(
            notification._id
          )
        );


      return res.status(201).json({
        success: true,

        message:
          "Notification created successfully.",

        data:
          populatedNotification,
      });
    } catch (error) {
      console.error(
        "createNotification error:",
        error
      );

      if (
        error.code ===
        11000
      ) {
        return res.status(409).json({
          success: false,
          message:
            "Notification number already exists.",
        });
      }

      return res.status(500).json({
        success: false,
        message:
          "Failed to create notification.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   GET MY NOTIFICATIONS
========================================================= */

export const getMyNotifications =
  async (req, res) => {
    try {
      const userId =
        getAuthUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message:
            "Authentication required.",
        });
      }

      const {
        page = 1,
        limit = 20,

        category,
        type,
        priority,

        isRead,

        search,
      } = req.query;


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


      const query = {
        recipient:
          userId,

        isArchived:
          false,
      };


      if (category) {
        query.category =
          category;
      }

      if (type) {
        query.type =
          type;
      }

      if (priority) {
        query.priority =
          priority;
      }

      if (
        isRead !== undefined
      ) {
        query.isRead =
          isRead ===
          "true";
      }


      if (
        search &&
        search.trim()
      ) {
        query.$or = [
          {
            title: {
              $regex:
                search.trim(),
              $options:
                "i",
            },
          },

          {
            message: {
              $regex:
                search.trim(),
              $options:
                "i",
            },
          },

          {
            relatedName: {
              $regex:
                search.trim(),
              $options:
                "i",
            },
          },
        ];
      }


      /*
       * Hide expired notifications.
       */

      query.$and = [
        {
          $or: [
            {
              expiresAt:
                null,
            },

            {
              expiresAt: {
                $exists:
                  false,
              },
            },

            {
              expiresAt: {
                $gte:
                  new Date(),
              },
            },
          ],
        },
      ];


      const [
        notifications,
        total,
      ] = await Promise.all([
        populateNotification(
          Notification.find(
            query
          )
            .sort({
              isRead: 1,
              createdAt:
                -1,
            })
            .skip(skip)
            .limit(
              limitNumber
            )
        ),

        Notification.countDocuments(
          query
        ),
      ]);


      const stats =
        await getMyNotificationStats(userId);

      return res.status(200).json({
        success: true,
        stats,

        data:
          notifications,

        pagination: {
          page:
            pageNumber,

          limit:
            limitNumber,

          total,

          totalPages:
            Math.ceil(
              total /
                limitNumber
            ),

          hasNextPage:
            pageNumber <
            Math.ceil(
              total /
                limitNumber
            ),

          hasPreviousPage:
            pageNumber >
            1,
        },
      });
    } catch (error) {
      console.error(
        "getMyNotifications error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to fetch notifications.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   GET NOTIFICATION BY ID
========================================================= */

export const getNotificationById =
  async (req, res) => {
    try {
      const userId =
        getAuthUserId(req);

      const role =
        getUserRole(req);

      const { id } =
        req.params;


      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid notification ID.",
        });
      }


      const notification =
        await populateNotification(
          Notification.findById(id)
        );


      if (!notification) {
        return res.status(404).json({
          success: false,
          message:
            "Notification not found.",
        });
      }


      /*
       * Admin can inspect any notification.
       * Regular users can only inspect their own.
       */

      const isOwner =
        notification.recipient &&
        String(
          notification.recipient._id
        ) ===
          String(userId);


      if (
        !isOwner &&
        !isAdminRole(role)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You do not have permission to view this notification.",
        });
      }


      return res.status(200).json({
        success: true,

        data:
          notification,
      });
    } catch (error) {
      console.error(
        "getNotificationById error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to fetch notification.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   MARK AS READ
========================================================= */

export const markAsRead =
  async (req, res) => {
    try {
      const userId =
        getAuthUserId(req);

      const { id } =
        req.params;


      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid notification ID.",
        });
      }


      const notification =
        await Notification.findById(
          id
        );


      if (!notification) {
        return res.status(404).json({
          success: false,
          message:
            "Notification not found.",
        });
      }


      if (
        String(
          notification.recipient
        ) !==
        String(userId)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You can only update your own notifications.",
        });
      }


      notification.isRead =
        true;

      notification.readAt =
        new Date();


      await notification.save();


      await createActivityLog({
        req,

        action:
          "notification_read",

        description:
          `Marked notification "${notification.title}" as read.`,

        targetId:
          notification._id,

        targetName:
          notification.title,
      });


      return res.status(200).json({
        success: true,

        message:
          "Notification marked as read.",

        data:
          notification,
      });
    } catch (error) {
      console.error(
        "markAsRead error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to mark notification as read.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   MARK AS UNREAD
========================================================= */

export const markAsUnread =
  async (req, res) => {
    try {
      const userId =
        getAuthUserId(req);

      const { id } =
        req.params;


      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid notification ID.",
        });
      }


      const notification =
        await Notification.findById(
          id
        );


      if (!notification) {
        return res.status(404).json({
          success: false,
          message:
            "Notification not found.",
        });
      }


      if (
        String(
          notification.recipient
        ) !==
        String(userId)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You can only update your own notifications.",
        });
      }


      notification.isRead =
        false;

      notification.readAt =
        null;


      await notification.save();


      return res.status(200).json({
        success: true,

        message:
          "Notification marked as unread.",

        data:
          notification,
      });
    } catch (error) {
      console.error(
        "markAsUnread error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to mark notification as unread.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   MARK ALL AS READ
========================================================= */

export const markAllAsRead =
  async (req, res) => {
    try {
      const userId =
        getAuthUserId(req);


      if (!userId) {
        return res.status(401).json({
          success: false,
          message:
            "Authentication required.",
        });
      }


      const result =
        await Notification.updateMany(
          {
            recipient:
              userId,

            isRead:
              false,

            isArchived:
              false,
          },

          {
            $set: {
              isRead:
                true,

              readAt:
                new Date(),
            },
          }
        );


      await createActivityLog({
        req,

        action:
          "notifications_marked_all_read",

        description:
          "Marked all notifications as read.",

        metadata: {
          modifiedCount:
            result.modifiedCount,
        },
      });


      return res.status(200).json({
        success: true,

        message:
          "All notifications marked as read.",

        data: {
          modifiedCount:
            result.modifiedCount,
        },
      });
    } catch (error) {
      console.error(
        "markAllAsRead error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to mark notifications as read.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   ARCHIVE NOTIFICATION
========================================================= */

export const archiveNotification =
  async (req, res) => {
    try {
      const userId =
        getAuthUserId(req);

      const { id } =
        req.params;


      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid notification ID.",
        });
      }


      const notification =
        await Notification.findById(
          id
        );


      if (!notification) {
        return res.status(404).json({
          success: false,
          message:
            "Notification not found.",
        });
      }


      if (
        String(
          notification.recipient
        ) !==
        String(userId)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You can only archive your own notifications.",
        });
      }


      notification.isArchived =
        true;

      notification.archivedAt =
        new Date();


      await notification.save();


      await createActivityLog({
        req,

        action:
          "notification_archived",

        description:
          `Archived notification "${notification.title}".`,

        targetId:
          notification._id,

        targetName:
          notification.title,
      });


      return res.status(200).json({
        success: true,

        message:
          "Notification archived successfully.",

        data:
          notification,
      });
    } catch (error) {
      console.error(
        "archiveNotification error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to archive notification.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   UNARCHIVE NOTIFICATION
========================================================= */

export const unarchiveNotification =
  async (req, res) => {
    try {
      const userId =
        getAuthUserId(req);

      const { id } =
        req.params;


      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid notification ID.",
        });
      }


      const notification =
        await Notification.findById(
          id
        );


      if (!notification) {
        return res.status(404).json({
          success: false,
          message:
            "Notification not found.",
        });
      }


      if (
        String(
          notification.recipient
        ) !==
        String(userId)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You can only update your own notifications.",
        });
      }


      notification.isArchived =
        false;

      notification.archivedAt =
        null;


      await notification.save();


      return res.status(200).json({
        success: true,

        message:
          "Notification restored successfully.",

        data:
          notification,
      });
    } catch (error) {
      console.error(
        "unarchiveNotification error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to restore notification.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   DELETE MY NOTIFICATION
========================================================= */

export const deleteMyNotification =
  async (req, res) => {
    try {
      const userId =
        getAuthUserId(req);

      const { id } =
        req.params;


      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid notification ID.",
        });
      }


      const notification =
        await Notification.findById(
          id
        );


      if (!notification) {
        return res.status(404).json({
          success: false,
          message:
            "Notification not found.",
        });
      }


      if (
        String(
          notification.recipient
        ) !==
        String(userId)
      ) {
        return res.status(403).json({
          success: false,
          message:
            "You can only delete your own notifications.",
        });
      }


      await Notification.findByIdAndDelete(
        id
      );


      await createActivityLog({
        req,

        action:
          "notification_deleted",

        description:
          `Deleted notification "${notification.title}".`,

        targetId:
          notification._id,

        targetName:
          notification.title,
      });


      return res.status(200).json({
        success: true,

        message:
          "Notification deleted successfully.",
      });
    } catch (error) {
      console.error(
        "deleteMyNotification error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to delete notification.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   GET UNREAD COUNT
========================================================= */

export const getUnreadCount =
  async (req, res) => {
    try {
      const userId =
        getAuthUserId(req);


      if (!userId) {
        return res.status(401).json({
          success: false,
          message:
            "Authentication required.",
        });
      }


      const count =
        await Notification.countDocuments({
          recipient:
            userId,

          isRead:
            false,

          isArchived:
            false,

          $or: [
            {
              expiresAt:
                null,
            },

            {
              expiresAt: {
                $exists:
                  false,
              },
            },

            {
              expiresAt: {
                $gte:
                  new Date(),
              },
            },
          ],
        });


      return res.status(200).json({
        success: true,

        data: {
          unreadCount:
            count,
        },
      });
    } catch (error) {
      console.error(
        "getUnreadCount error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to fetch unread notification count.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   GET NOTIFICATION STATS
========================================================= */

export const getNotificationStats =
  async (req, res) => {
    try {
      const userId =
        getAuthUserId(req);

      const role =
        getUserRole(req);


      if (!userId) {
        return res.status(401).json({
          success: false,
          message:
            "Authentication required.",
        });
      }


      const query =
        isAdminRole(role)
          ? {}
          : {
              recipient:
                userId,
            };


      const [
        total,
        unread,
        read,
        archived,
        byCategory,
        byPriority,
        byType,
      ] = await Promise.all([
        Notification.countDocuments(
          query
        ),

        Notification.countDocuments({
          ...query,

          isRead:
            false,

          isArchived:
            false,
        }),

        Notification.countDocuments({
          ...query,

          isRead:
            true,

          isArchived:
            false,
        }),

        Notification.countDocuments({
          ...query,

          isArchived:
            true,
        }),

        Notification.aggregate([
          {
            $match:
              query,
          },

          {
            $group: {
              _id:
                "$category",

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
        ]),

        Notification.aggregate([
          {
            $match:
              query,
          },

          {
            $group: {
              _id:
                "$priority",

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
        ]),

        Notification.aggregate([
          {
            $match:
              query,
          },

          {
            $group: {
              _id:
                "$type",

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
        ]),
      ]);


      return res.status(200).json({
        success: true,

        data: {
          total,

          unread,

          read,

          archived,

          byCategory,

          byPriority,

          byType,
        },
      });
    } catch (error) {
      console.error(
        "getNotificationStats error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to fetch notification statistics.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   ADMIN - GET ALL NOTIFICATIONS
========================================================= */

export const getAllNotifications =
  async (req, res) => {
    try {
      const role =
        getUserRole(req);

      if (!isAdminRole(role)) {
        return res.status(403).json({
          success: false,
          message:
            "Only admins and superadmins can view all notifications.",
        });
      }


      const {
        page = 1,
        limit = 20,

        recipient,
        type,
        category,
        priority,

        isRead,
        isArchived,

        search,
      } = req.query;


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


      const query = {};


      if (
        recipient &&
        validObjectId(
          recipient
        )
      ) {
        query.recipient =
          recipient;
      }

      if (type) {
        query.type =
          type;
      }

      if (category) {
        query.category =
          category;
      }

      if (priority) {
        query.priority =
          priority;
      }

      if (
        isRead !== undefined
      ) {
        query.isRead =
          isRead ===
          "true";
      }

      if (
        isArchived !==
        undefined
      ) {
        query.isArchived =
          isArchived ===
          "true";
      }


      if (
        search &&
        search.trim()
      ) {
        query.$or = [
          {
            notificationNumber: {
              $regex:
                search.trim(),
              $options:
                "i",
            },
          },

          {
            recipientName: {
              $regex:
                search.trim(),
              $options:
                "i",
            },
          },

          {
            title: {
              $regex:
                search.trim(),
              $options:
                "i",
            },
          },

          {
            message: {
              $regex:
                search.trim(),
              $options:
                "i",
            },
          },

          {
            relatedName: {
              $regex:
                search.trim(),
              $options:
                "i",
            },
          },
        ];
      }


      const [
        notifications,
        total,
      ] = await Promise.all([
        populateNotification(
          Notification.find(
            query
          )
            .sort({
              createdAt:
                -1,
            })
            .skip(skip)
            .limit(
              limitNumber
            )
        ),

        Notification.countDocuments(
          query
        ),
      ]);


      return res.status(200).json({
        success: true,

        data:
          notifications,

        pagination: {
          page:
            pageNumber,

          limit:
            limitNumber,

          total,

          totalPages:
            Math.ceil(
              total /
                limitNumber
            ),

          hasNextPage:
            pageNumber <
            Math.ceil(
              total /
                limitNumber
            ),

          hasPreviousPage:
            pageNumber >
            1,
        },
      });
    } catch (error) {
      console.error(
        "getAllNotifications error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to fetch all notifications.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   ADMIN - SEND TO MULTIPLE USERS
========================================================= */

export const createBulkNotifications =
  async (req, res) => {
    try {
      const role =
        getUserRole(req);

      const userId =
        getAuthUserId(req);

      if (!isAdminRole(role)) {
        return res.status(403).json({
          success: false,
          message:
            "Only admins and superadmins can create bulk notifications.",
        });
      }


      const {
        recipients,
        userIds,

        roles,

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

        expiresAt,

        metadata,
      } = req.body;


      let recipientIds = [];


      if (
        Array.isArray(
          recipients
        )
      ) {
        recipientIds.push(
          ...recipients
        );
      }


      if (
        Array.isArray(
          userIds
        )
      ) {
        recipientIds.push(
          ...userIds
        );
      }


      /*
       * If roles are supplied,
       * find users belonging to those roles.
       */

      if (
        Array.isArray(
          roles
        ) &&
        roles.length > 0
      ) {
        const roleUsers =
          await User.find({
            role: {
              $in:
                roles,
            },

            status:
              "active",

            isDeleted:
              false,
          })
            .select(
              "_id"
            )
            .lean();

        recipientIds.push(
          ...roleUsers.map(
            (user) =>
              user._id
          )
        );
      }


      /*
       * Remove duplicates.
       */

      recipientIds = [
        ...new Set(
          recipientIds
            .filter(Boolean)
            .map((id) =>
              String(id)
            )
        ),
      ];


      if (
        recipientIds.length ===
        0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "At least one notification recipient is required.",
        });
      }


      if (!title?.trim()) {
        return res.status(400).json({
          success: false,
          message:
            "Notification title is required.",
        });
      }


      if (!message?.trim()) {
        return res.status(400).json({
          success: false,
          message:
            "Notification message is required.",
        });
      }


      /*
       * Validate IDs.
       */

      const invalidIds =
        recipientIds.filter(
          (id) =>
            !validObjectId(id)
        );

      if (
        invalidIds.length > 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "One or more recipient IDs are invalid.",
        });
      }


      const users =
        await User.find({
          _id: {
            $in:
              recipientIds,
          },

          status:
            "active",

          isDeleted:
            false,
        })
          .select(
            "name firstName lastName email role"
          )
          .lean();


      if (
        users.length === 0
      ) {
        return res.status(404).json({
          success: false,
          message:
            "No active recipients were found.",
        });
      }


      /*
       * Create notification documents.
       */

      const notificationDocuments =
        [];


      for (
        const recipientUser of
          users
      ) {
        const notificationNumber =
          await generateNotificationNumber();

        notificationDocuments.push({
          notificationNumber,

          recipient:
            recipientUser._id,

          recipientName:
            getUserName(
              recipientUser
            ),

          recipientRole:
            recipientUser.role,

          type:
            type ||
            "system",

          category:
            category ||
            "system",

          priority:
            priority ||
            "normal",

          title:
            title.trim(),

          message:
            message.trim(),

          actionUrl:
            actionUrl ||
            null,

          actionLabel:
            actionLabel ||
            null,

          relatedType:
            relatedType ||
            null,

          relatedId:
            relatedId ||
            null,

          relatedName:
            relatedName ||
            null,

          expiresAt:
            expiresAt
              ? new Date(
                  expiresAt
                )
              : null,

          createdBy:
            userId,

          createdByName:
            getUserName(
              getAuthUser(req)
            ),

          metadata:
            metadata || {},
        });
      }


      const createdNotifications =
        await Notification.insertMany(
          notificationDocuments
        );


      await createActivityLog({
        req,

        action:
          "bulk_notifications_created",

        description:
          `Created ${createdNotifications.length} notifications.`,

        metadata: {
          recipientCount:
            createdNotifications.length,

          title:
            title.trim(),

          type:
            type ||
            "system",

          category:
            category ||
            "system",
        },
      });


      return res.status(201).json({
        success: true,

        message:
          `${createdNotifications.length} notifications created successfully.`,

        data: {
          count:
            createdNotifications.length,

          notifications:
            createdNotifications,
        },
      });
    } catch (error) {
      console.error(
        "createBulkNotifications error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to create bulk notifications.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   ADMIN - DELETE NOTIFICATION
========================================================= */

export const deleteNotification =
  async (req, res) => {
    try {
      const role =
        getUserRole(req);

      if (!isAdminRole(role)) {
        return res.status(403).json({
          success: false,
          message:
            "Only admins and superadmins can delete notifications.",
        });
      }


      const { id } =
        req.params;


      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid notification ID.",
        });
      }


      const notification =
        await Notification.findById(
          id
        );


      if (!notification) {
        return res.status(404).json({
          success: false,
          message:
            "Notification not found.",
        });
      }


      const notificationData =
        {
          notificationNumber:
            notification.notificationNumber,

          recipientName:
            notification.recipientName,

          title:
            notification.title,

          type:
            notification.type,
        };


      await Notification.findByIdAndDelete(
        id
      );


      await createActivityLog({
        req,

        action:
          "notification_deleted",

        description:
          `Deleted notification "${notificationData.title}".`,

        targetId:
          id,

        targetName:
          notificationData.title,

        oldValues:
          notificationData,
      });


      return res.status(200).json({
        success: true,

        message:
          "Notification deleted successfully.",
      });
    } catch (error) {
      console.error(
        "deleteNotification error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to delete notification.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   ADMIN - MARK NOTIFICATION READ
========================================================= */

export const adminMarkAsRead =
  async (req, res) => {
    try {
      const role =
        getUserRole(req);

      if (!isAdminRole(role)) {
        return res.status(403).json({
          success: false,
          message:
            "Only admins and superadmins can update notifications.",
        });
      }


      const { id } =
        req.params;


      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid notification ID.",
        });
      }


      const notification =
        await Notification.findById(
          id
        );


      if (!notification) {
        return res.status(404).json({
          success: false,
          message:
            "Notification not found.",
        });
      }


      notification.isRead =
        true;

      notification.readAt =
        new Date();


      await notification.save();


      return res.status(200).json({
        success: true,

        message:
          "Notification marked as read.",

        data:
          notification,
      });
    } catch (error) {
      console.error(
        "adminMarkAsRead error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to update notification.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   ADMIN - ARCHIVE NOTIFICATION
========================================================= */

export const adminArchiveNotification =
  async (req, res) => {
    try {
      const role =
        getUserRole(req);

      if (!isAdminRole(role)) {
        return res.status(403).json({
          success: false,
          message:
            "Only admins and superadmins can archive notifications.",
        });
      }


      const { id } =
        req.params;


      if (
        !validObjectId(id)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid notification ID.",
        });
      }


      const notification =
        await Notification.findById(
          id
        );


      if (!notification) {
        return res.status(404).json({
          success: false,
          message:
            "Notification not found.",
        });
      }


      notification.isArchived =
        true;

      notification.archivedAt =
        new Date();


      await notification.save();


      return res.status(200).json({
        success: true,

        message:
          "Notification archived successfully.",

        data:
          notification,
      });
    } catch (error) {
      console.error(
        "adminArchiveNotification error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to archive notification.",
        error:
          error.message,
      });
    }
  };


/* =========================================================
   EXPORT
========================================================= */

export default {
  createNotification,

  getMyNotifications,

  getNotificationById,

  markAsRead,

  markAsUnread,

  markAllAsRead,

  archiveNotification,

  unarchiveNotification,

  deleteMyNotification,

  getUnreadCount,

  getNotificationStats,

  getAllNotifications,

  createBulkNotifications,

  deleteNotification,

  adminMarkAsRead,

  adminArchiveNotification,
};