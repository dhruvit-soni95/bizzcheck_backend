// backend/controllers/dashboardController.js

import mongoose from "mongoose";

import User from "../models/User.js";
import Restaurant from "../models/Restaurant.js";
import Audit from "../models/Audit.js";
import AuditAssignment from "../models/AuditAssignment.js";
import Invoice from "../models/Invoice.js";
import Payment from "../models/Payment.js";
import Certificate from "../models/Certificate.js";
import Course from "../models/Course.js";
import CorrectiveAction from "../models/CorrectiveAction.js";
import ContactMessage from "../models/ContactMessage.js";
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


/* =========================================================
   DATE HELPERS
========================================================= */

const getStartOfDay = (date = new Date()) => {
  const value = new Date(date);

  value.setHours(0, 0, 0, 0);

  return value;
};

const getEndOfDay = (date = new Date()) => {
  const value = new Date(date);

  value.setHours(23, 59, 59, 999);

  return value;
};

const getStartOfMonth = (date = new Date()) => {
  const value = new Date(date);

  return new Date(
    value.getFullYear(),
    value.getMonth(),
    1,
    0,
    0,
    0,
    0
  );
};

const getStartOfYear = (date = new Date()) => {
  const value = new Date(date);

  return new Date(
    value.getFullYear(),
    0,
    1,
    0,
    0,
    0,
    0
  );
};


/* =========================================================
   MONTH RANGE
========================================================= */

const getLast12Months = () => {
  const months = [];
  const now = new Date();

  for (let i = 11; i >= 0; i -= 1) {
    const date = new Date(
      now.getFullYear(),
      now.getMonth() - i,
      1
    );

    months.push({
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      label: date.toLocaleString("en-US", {
        month: "short",
        year: "numeric",
      }),
    });
  }

  return months;
};


/* =========================================================
   SAFE NUMBER
========================================================= */

const safeNumber = (value) => {
  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
};


/* =========================================================
   MAIN DASHBOARD
========================================================= */

export const getDashboard = async (req, res) => {
  try {
    const user = getAuthUser(req);
    const userId = getAuthUserId(req);
    const role = getUserRole(req);

    if (!user || !role) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    /*
     * =====================================================
     * AUDITOR DASHBOARD
     * =====================================================
     */

    if (role === "auditor") {
      return await getAuditorDashboard(req, res);
    }

    /*
     * =====================================================
     * ADMIN / SUPERADMIN DASHBOARD
     * =====================================================
     */

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access dashboard.",
      });
    }

    const todayStart = getStartOfDay();
    const todayEnd = getEndOfDay();

    const monthStart = getStartOfMonth();

    const yearStart = getStartOfYear();

    /*
     * -----------------------------------------------------
     * BASIC COUNTS
     * -----------------------------------------------------
     */

    const [
      totalUsers,
      totalAdmins,
      totalAuditors,
      totalRestaurants,
      totalAudits,
      totalAssignments,
      totalInvoices,
      totalPayments,
      totalCertificates,
      totalCourses,
      totalCorrectiveActions,
      totalContactMessages,

      activeRestaurants,

      pendingAudits,
      assignedAudits,
      inProgressAudits,
      submittedAudits,
      approvedAudits,
      completedAudits,
      rejectedAudits,

      pendingAssignments,
      activeAssignments,

      unpaidInvoices,
      overdueInvoices,
      paidInvoices,

      activeCertificates,
      expiringCertificates,

      openCorrectiveActions,
      overdueCorrectiveActions,

      unreadMessages,

      unreadNotifications,

      todayAudits,
      monthAudits,
      yearAudits,

      monthInvoices,
      yearInvoices,

      monthPayments,
      yearPayments,
    ] = await Promise.all([
      User.countDocuments({
        isDeleted: false,
      }),

      User.countDocuments({
        role: "admin",
        isDeleted: false,
      }),

      User.countDocuments({
        role: "auditor",
        isDeleted: false,
      }),

      Restaurant.countDocuments(),

      Audit.countDocuments(),

      AuditAssignment.countDocuments(),

      Invoice.countDocuments(),

      Payment.countDocuments(),

      Certificate.countDocuments(),

      Course.countDocuments(),

      CorrectiveAction.countDocuments(),

      ContactMessage.countDocuments(),

      Restaurant.countDocuments({
        status: {
          $nin: ["inactive", "deleted"],
        },
      }),

      Audit.countDocuments({
        status: "pending",
      }),

      Audit.countDocuments({
        status: "assigned",
      }),

      Audit.countDocuments({
        status: "in_progress",
      }),

      Audit.countDocuments({
        status: "submitted",
      }),

      Audit.countDocuments({
        status: "approved",
      }),

      Audit.countDocuments({
        status: "completed",
      }),

      Audit.countDocuments({
        status: "rejected",
      }),

      AuditAssignment.countDocuments({
        status: {
          $in: ["assigned", "accepted"],
        },
      }),

      AuditAssignment.countDocuments({
        status: {
          $in: [
            "accepted",
            "in_progress",
          ],
        },
      }),

      Invoice.countDocuments({
        paymentStatus: {
          $in: ["unpaid", "partially_paid"],
        },
      }),

      Invoice.countDocuments({
        $or: [
          {
            paymentStatus: "overdue",
          },
          {
            dueDate: {
              $lt: todayStart,
            },
            paymentStatus: {
              $in: [
                "unpaid",
                "partially_paid",
              ],
            },
          },
        ],
      }),

      Invoice.countDocuments({
        paymentStatus: "paid",
      }),

      Certificate.countDocuments({
        status: {
          $in: ["issued", "active"],
        },
      }),

      Certificate.countDocuments({
        status: {
          $in: ["issued", "active"],
        },
        validUntil: {
          $gte: todayStart,
          $lte: new Date(
            Date.now() + 30 * 24 * 60 * 60 * 1000
          ),
        },
      }),

      CorrectiveAction.countDocuments({
        status: {
          $in: [
            "open",
            "assigned",
            "in_progress",
            "submitted",
            "under_review",
          ],
        },
      }),

      CorrectiveAction.countDocuments({
        status: {
          $nin: [
            "closed",
            "cancelled",
            "verified",
          ],
        },
        dueDate: {
          $lt: todayStart,
        },
      }),

      ContactMessage.countDocuments({
        status: {
          $in: ["new", "read"],
        },
      }),

      Notification.countDocuments({
        recipient: userId,
        isRead: false,
        isArchived: false,
      }),

      Audit.countDocuments({
        createdAt: {
          $gte: todayStart,
          $lte: todayEnd,
        },
      }),

      Audit.countDocuments({
        createdAt: {
          $gte: monthStart,
        },
      }),

      Audit.countDocuments({
        createdAt: {
          $gte: yearStart,
        },
      }),

      Invoice.countDocuments({
        createdAt: {
          $gte: monthStart,
        },
      }),

      Invoice.countDocuments({
        createdAt: {
          $gte: yearStart,
        },
      }),

      Payment.countDocuments({
        createdAt: {
          $gte: monthStart,
        },
      }),

      Payment.countDocuments({
        createdAt: {
          $gte: yearStart,
        },
      }),
    ]);


    /*
     * -----------------------------------------------------
     * REVENUE
     * -----------------------------------------------------
     */

    const [
      invoiceFinancials,
      monthInvoiceFinancials,
      yearInvoiceFinancials,
      paymentFinancials,
      monthPaymentFinancials,
      yearPaymentFinancials,
    ] = await Promise.all([
      Invoice.aggregate([
        {
          $group: {
            _id: null,

            totalAmount: {
              $sum: {
                $ifNull: ["$totalAmount", 0],
              },
            },

            amountPaid: {
              $sum: {
                $ifNull: ["$amountPaid", 0],
              },
            },

            amountDue: {
              $sum: {
                $ifNull: ["$amountDue", 0],
              },
            },
          },
        },
      ]),

      Invoice.aggregate([
        {
          $match: {
            createdAt: {
              $gte: monthStart,
            },
          },
        },
        {
          $group: {
            _id: null,

            totalAmount: {
              $sum: {
                $ifNull: ["$totalAmount", 0],
              },
            },

            amountPaid: {
              $sum: {
                $ifNull: ["$amountPaid", 0],
              },
            },

            amountDue: {
              $sum: {
                $ifNull: ["$amountDue", 0],
              },
            },
          },
        },
      ]),

      Invoice.aggregate([
        {
          $match: {
            createdAt: {
              $gte: yearStart,
            },
          },
        },
        {
          $group: {
            _id: null,

            totalAmount: {
              $sum: {
                $ifNull: ["$totalAmount", 0],
              },
            },

            amountPaid: {
              $sum: {
                $ifNull: ["$amountPaid", 0],
              },
            },

            amountDue: {
              $sum: {
                $ifNull: ["$amountDue", 0],
              },
            },
          },
        },
      ]),

      Payment.aggregate([
        {
          $match: {
            status: {
              $nin: [
                "failed",
                "cancelled",
                "refunded",
              ],
            },
          },
        },
        {
          $group: {
            _id: null,

            totalReceived: {
              $sum: {
                $ifNull: ["$amount", 0],
              },
            },
          },
        },
      ]),

      Payment.aggregate([
        {
          $match: {
            createdAt: {
              $gte: monthStart,
            },
            status: {
              $nin: [
                "failed",
                "cancelled",
                "refunded",
              ],
            },
          },
        },
        {
          $group: {
            _id: null,

            totalReceived: {
              $sum: {
                $ifNull: ["$amount", 0],
              },
            },
          },
        },
      ]),

      Payment.aggregate([
        {
          $match: {
            createdAt: {
              $gte: yearStart,
            },
            status: {
              $nin: [
                "failed",
                "cancelled",
                "refunded",
              ],
            },
          },
        },
        {
          $group: {
            _id: null,

            totalReceived: {
              $sum: {
                $ifNull: ["$amount", 0],
              },
            },
          },
        },
      ]),
    ]);


    /*
     * -----------------------------------------------------
     * AUDIT STATUS BREAKDOWN
     * -----------------------------------------------------
     */

    const auditStatusStats = await Audit.aggregate([
      {
        $group: {
          _id: "$status",
          count: {
            $sum: 1,
          },
        },
      },
      {
        $sort: {
          count: -1,
        },
      },
    ]);


    /*
     * -----------------------------------------------------
     * AUDIT RESULT BREAKDOWN
     * -----------------------------------------------------
     */

    const auditResultStats = await Audit.aggregate([
      {
        $group: {
          _id: "$result",
          count: {
            $sum: 1,
          },
        },
      },
      {
        $sort: {
          count: -1,
        },
      },
    ]);


    /*
     * -----------------------------------------------------
     * RESTAURANT BREAKDOWN
     * -----------------------------------------------------
     */

    const restaurantStats = await Restaurant.aggregate([
      {
        $group: {
          _id: "$status",
          count: {
            $sum: 1,
          },
        },
      },
      {
        $sort: {
          count: -1,
        },
      },
    ]);


    /*
     * -----------------------------------------------------
     * ASSIGNMENT BREAKDOWN
     * -----------------------------------------------------
     */

    const assignmentStats = await AuditAssignment.aggregate([
      {
        $group: {
          _id: "$status",
          count: {
            $sum: 1,
          },
        },
      },
      {
        $sort: {
          count: -1,
        },
      },
    ]);


    /*
     * -----------------------------------------------------
     * MONTHLY AUDITS
     * -----------------------------------------------------
     */

    const monthlyAuditsRaw = await Audit.aggregate([
      {
        $match: {
          createdAt: {
            $gte: new Date(
              new Date().getFullYear(),
              new Date().getMonth() - 11,
              1
            ),
          },
        },
      },

      {
        $group: {
          _id: {
            year: {
              $year: "$createdAt",
            },
            month: {
              $month: "$createdAt",
            },
          },

          total: {
            $sum: 1,
          },

          completed: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    ["completed", "approved"],
                  ],
                },
                1,
                0,
              ],
            },
          },

          passed: {
            $sum: {
              $cond: [
                {
                  $eq: ["$result", "pass"],
                },
                1,
                0,
              ],
            },
          },

          failed: {
            $sum: {
              $cond: [
                {
                  $eq: ["$result", "fail"],
                },
                1,
                0,
              ],
            },
          },
        },
      },

      {
        $sort: {
          "_id.year": 1,
          "_id.month": 1,
        },
      },
    ]);


    /*
     * -----------------------------------------------------
     * MONTHLY INVOICES
     * -----------------------------------------------------
     */

    const monthlyInvoicesRaw = await Invoice.aggregate([
      {
        $match: {
          createdAt: {
            $gte: new Date(
              new Date().getFullYear(),
              new Date().getMonth() - 11,
              1
            ),
          },
        },
      },

      {
        $group: {
          _id: {
            year: {
              $year: "$createdAt",
            },
            month: {
              $month: "$createdAt",
            },
          },

          invoices: {
            $sum: 1,
          },

          totalAmount: {
            $sum: {
              $ifNull: ["$totalAmount", 0],
            },
          },

          amountPaid: {
            $sum: {
              $ifNull: ["$amountPaid", 0],
            },
          },

          amountDue: {
            $sum: {
              $ifNull: ["$amountDue", 0],
            },
          },
        },
      },

      {
        $sort: {
          "_id.year": 1,
          "_id.month": 1,
        },
      },
    ]);


    /*
     * -----------------------------------------------------
     * MONTHLY PAYMENTS
     * -----------------------------------------------------
     */

    const monthlyPaymentsRaw = await Payment.aggregate([
      {
        $match: {
          createdAt: {
            $gte: new Date(
              new Date().getFullYear(),
              new Date().getMonth() - 11,
              1
            ),
          },

          status: {
            $nin: [
              "failed",
              "cancelled",
              "refunded",
            ],
          },
        },
      },

      {
        $group: {
          _id: {
            year: {
              $year: "$createdAt",
            },
            month: {
              $month: "$createdAt",
            },
          },

          payments: {
            $sum: 1,
          },

          amount: {
            $sum: {
              $ifNull: ["$amount", 0],
            },
          },
        },
      },

      {
        $sort: {
          "_id.year": 1,
          "_id.month": 1,
        },
      },
    ]);


    /*
     * -----------------------------------------------------
     * MONTHLY RESTAURANTS
     * -----------------------------------------------------
     */

    const monthlyRestaurantsRaw = await Restaurant.aggregate([
      {
        $match: {
          createdAt: {
            $gte: new Date(
              new Date().getFullYear(),
              new Date().getMonth() - 11,
              1
            ),
          },
        },
      },

      {
        $group: {
          _id: {
            year: {
              $year: "$createdAt",
            },
            month: {
              $month: "$createdAt",
            },
          },

          count: {
            $sum: 1,
          },
        },
      },

      {
        $sort: {
          "_id.year": 1,
          "_id.month": 1,
        },
      },
    ]);


    /*
     * -----------------------------------------------------
     * MONTHLY USERS
     * -----------------------------------------------------
     */

    const monthlyUsersRaw = await User.aggregate([
      {
        $match: {
          createdAt: {
            $gte: new Date(
              new Date().getFullYear(),
              new Date().getMonth() - 11,
              1
            ),
          },

          isDeleted: false,
        },
      },

      {
        $group: {
          _id: {
            year: {
              $year: "$createdAt",
            },
            month: {
              $month: "$createdAt",
            },
          },

          count: {
            $sum: 1,
          },
        },
      },

      {
        $sort: {
          "_id.year": 1,
          "_id.month": 1,
        },
      },
    ]);


    /*
     * -----------------------------------------------------
     * TOP AUDITORS
     * -----------------------------------------------------
     */

    const topAuditors = await Audit.aggregate([
      {
        $match: {
          auditor: {
            $ne: null,
          },
        },
      },

      {
        $group: {
          _id: "$auditor",

          auditorName: {
            $first: "$auditorName",
          },

          auditorEmail: {
            $first: "$auditorEmail",
          },

          totalAudits: {
            $sum: 1,
          },

          completedAudits: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    ["completed", "approved"],
                  ],
                },
                1,
                0,
              ],
            },
          },

          passedAudits: {
            $sum: {
              $cond: [
                {
                  $eq: ["$result", "pass"],
                },
                1,
                0,
              ],
            },
          },

          failedAudits: {
            $sum: {
              $cond: [
                {
                  $eq: ["$result", "fail"],
                },
                1,
                0,
              ],
            },
          },

          averagePercentage: {
            $avg: "$percentage",
          },
        },
      },

      {
        $sort: {
          completedAudits: -1,
          totalAudits: -1,
        },
      },

      {
        $limit: 10,
      },
    ]);


    /*
     * -----------------------------------------------------
     * TOP RESTAURANTS
     * -----------------------------------------------------
     */

    const topRestaurants = await Audit.aggregate([
      {
        $match: {
          restaurant: {
            $ne: null,
          },
        },
      },

      {
        $group: {
          _id: "$restaurant",

          restaurantName: {
            $first: "$restaurantName",
          },

          totalAudits: {
            $sum: 1,
          },

          completedAudits: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    ["completed", "approved"],
                  ],
                },
                1,
                0,
              ],
            },
          },

          averageScore: {
            $avg: "$percentage",
          },

          passedAudits: {
            $sum: {
              $cond: [
                {
                  $eq: ["$result", "pass"],
                },
                1,
                0,
              ],
            },
          },
        },
      },

      {
        $sort: {
          totalAudits: -1,
        },
      },

      {
        $limit: 10,
      },
    ]);


    /*
     * -----------------------------------------------------
     * RECENT AUDITS
     * -----------------------------------------------------
     */

    const recentAudits = await Audit.find({})
      .populate(
        "restaurant",
        "name restaurantName email phone address"
      )
      .populate(
        "auditor",
        "name firstName lastName email"
      )
      .populate(
        "category",
        "name code type"
      )
      .sort({
        createdAt: -1,
      })
      .limit(10)
      .lean();


    /*
     * -----------------------------------------------------
     * RECENT RESTAURANTS
     * -----------------------------------------------------
     */

    const recentRestaurants = await Restaurant.find({})
      .sort({
        createdAt: -1,
      })
      .limit(10)
      .lean();


    /*
     * -----------------------------------------------------
     * RECENT PAYMENTS
     * -----------------------------------------------------
     */

    const recentPayments = await Payment.find({})
      .populate(
        "restaurant",
        "name restaurantName"
      )
      .populate(
        "createdBy",
        "name firstName lastName email"
      )
      .sort({
        createdAt: -1,
      })
      .limit(10)
      .lean();


    /*
     * -----------------------------------------------------
     * RECENT INVOICES
     * -----------------------------------------------------
     */

    const recentInvoices = await Invoice.find({})
      .populate(
        "restaurant",
        "name restaurantName email"
      )
      .sort({
        createdAt: -1,
      })
      .limit(10)
      .lean();


    /*
     * -----------------------------------------------------
     * RECENT CERTIFICATES
     * -----------------------------------------------------
     */

    const recentCertificates = await Certificate.find({})
      .populate(
        "restaurant",
        "name restaurantName"
      )
      .populate(
        "audit",
        "auditNumber status result percentage"
      )
      .sort({
        createdAt: -1,
      })
      .limit(10)
      .lean();


    /*
     * -----------------------------------------------------
     * RECENT CONTACT MESSAGES
     * -----------------------------------------------------
     */

    const recentMessages = await ContactMessage.find({})
      .sort({
        createdAt: -1,
      })
      .limit(10)
      .lean();


    /*
     * -----------------------------------------------------
     * RECENT ACTIVITY
     * -----------------------------------------------------
     */

    const recentActivity = await ActivityLog.find({})
      .populate(
        "user",
        "name firstName lastName email role"
      )
      .sort({
        createdAt: -1,
      })
      .limit(15)
      .lean();


    /*
     * -----------------------------------------------------
     * UNREAD NOTIFICATIONS
     * -----------------------------------------------------
     */

    const notifications = await Notification.find({
      recipient: userId,
      isRead: false,
      isArchived: false,
    })
      .sort({
        createdAt: -1,
      })
      .limit(10)
      .lean();


    /*
     * -----------------------------------------------------
     * FORMAT MONTHLY DATA
     * -----------------------------------------------------
     */

    const months = getLast12Months();

    const findMonthly = (items, year, month) => {
      return (
        items.find(
          (item) =>
            item._id.year === year &&
            item._id.month === month
        ) || null
      );
    };

    const monthly = months.map((month) => {
      const audit = findMonthly(
        monthlyAuditsRaw,
        month.year,
        month.month
      );

      const invoice = findMonthly(
        monthlyInvoicesRaw,
        month.year,
        month.month
      );

      const payment = findMonthly(
        monthlyPaymentsRaw,
        month.year,
        month.month
      );

      const restaurant = findMonthly(
        monthlyRestaurantsRaw,
        month.year,
        month.month
      );

      const users = findMonthly(
        monthlyUsersRaw,
        month.year,
        month.month
      );

      return {
        year: month.year,
        month: month.month,
        label: month.label,

        audits: {
          total: audit?.total || 0,
          completed: audit?.completed || 0,
          passed: audit?.passed || 0,
          failed: audit?.failed || 0,
        },

        invoices: {
          count: invoice?.invoices || 0,
          totalAmount: safeNumber(
            invoice?.totalAmount
          ),
          amountPaid: safeNumber(
            invoice?.amountPaid
          ),
          amountDue: safeNumber(
            invoice?.amountDue
          ),
        },

        payments: {
          count: payment?.payments || 0,
          amount: safeNumber(
            payment?.amount
          ),
        },

        restaurants: restaurant?.count || 0,

        users: users?.count || 0,
      };
    });


    /*
     * -----------------------------------------------------
     * AUDIT COMPLETION RATE
     * -----------------------------------------------------
     */

    const completedAuditTotal =
      completedAudits + approvedAudits;

    const auditCompletionRate =
      totalAudits > 0
        ? Number(
            (
              (completedAuditTotal / totalAudits) *
              100
            ).toFixed(2)
          )
        : 0;


    /*
     * -----------------------------------------------------
     * AUDIT PASS RATE
     * -----------------------------------------------------
     */

    const passedAuditCount = await Audit.countDocuments({
      result: "pass",
    });

    const evaluatedAuditCount = await Audit.countDocuments({
      result: {
        $in: ["pass", "fail", "conditional"],
      },
    });

    const auditPassRate =
      evaluatedAuditCount > 0
        ? Number(
            (
              (passedAuditCount /
                evaluatedAuditCount) *
              100
            ).toFixed(2)
          )
        : 0;


    /*
     * -----------------------------------------------------
     * AVERAGE AUDIT SCORE
     * -----------------------------------------------------
     */

    const averageAuditResult =
      await Audit.aggregate([
        {
          $match: {
            percentage: {
              $ne: null,
            },
          },
        },
        {
          $group: {
            _id: null,
            averagePercentage: {
              $avg: "$percentage",
            },
          },
        },
      ]);

    const averageAuditScore = Number(
      (
        averageAuditResult[0]?.averagePercentage || 0
      ).toFixed(2)
    );


    /*
     * -----------------------------------------------------
     * FINAL RESPONSE
     * -----------------------------------------------------
     */

    return res.status(200).json({
      success: true,

      data: {
        user: {
          id: userId,
          name: getUserName(user),
          email: user.email,
          role,
        },

        overview: {
          users: totalUsers,
          admins: totalAdmins,
          auditors: totalAuditors,

          restaurants: totalRestaurants,
          activeRestaurants,

          audits: totalAudits,
          assignments: totalAssignments,

          invoices: totalInvoices,
          payments: totalPayments,

          certificates: totalCertificates,

          courses: totalCourses,

          correctiveActions:
            totalCorrectiveActions,

          contactMessages:
            totalContactMessages,
        },

        audits: {
          total: totalAudits,

          pending: pendingAudits,
          assigned: assignedAudits,
          inProgress: inProgressAudits,
          submitted: submittedAudits,
          approved: approvedAudits,
          completed: completedAudits,
          rejected: rejectedAudits,

          today: todayAudits,
          thisMonth: monthAudits,
          thisYear: yearAudits,

          completionRate:
            auditCompletionRate,

          passRate: auditPassRate,

          averageScore:
            averageAuditScore,

          statusBreakdown:
            auditStatusStats,

          resultBreakdown:
            auditResultStats,
        },

        assignments: {
          total: totalAssignments,

          pending: pendingAssignments,

          active: activeAssignments,

          statusBreakdown:
            assignmentStats,
        },

        finance: {
          invoices: {
            total: totalInvoices,
            unpaid: unpaidInvoices,
            overdue: overdueInvoices,
            paid: paidInvoices,

            thisMonth: monthInvoices,
            thisYear: yearInvoices,

            totalAmount: safeNumber(
              invoiceFinancials[0]?.totalAmount
            ),

            amountPaid: safeNumber(
              invoiceFinancials[0]?.amountPaid
            ),

            amountDue: safeNumber(
              invoiceFinancials[0]?.amountDue
            ),

            thisMonthAmount:
              safeNumber(
                monthInvoiceFinancials[0]
                  ?.totalAmount
              ),

            thisMonthPaid:
              safeNumber(
                monthInvoiceFinancials[0]
                  ?.amountPaid
              ),

            thisMonthDue:
              safeNumber(
                monthInvoiceFinancials[0]
                  ?.amountDue
              ),

            thisYearAmount:
              safeNumber(
                yearInvoiceFinancials[0]
                  ?.totalAmount
              ),

            thisYearPaid:
              safeNumber(
                yearInvoiceFinancials[0]
                  ?.amountPaid
              ),

            thisYearDue:
              safeNumber(
                yearInvoiceFinancials[0]
                  ?.amountDue
              ),
          },

          payments: {
            total: totalPayments,

            thisMonth: monthPayments,

            thisYear: yearPayments,

            totalReceived:
              safeNumber(
                paymentFinancials[0]
                  ?.totalReceived
              ),

            thisMonthReceived:
              safeNumber(
                monthPaymentFinancials[0]
                  ?.totalReceived
              ),

            thisYearReceived:
              safeNumber(
                yearPaymentFinancials[0]
                  ?.totalReceived
              ),
          },
        },

        certificates: {
          total: totalCertificates,

          active: activeCertificates,

          expiringWithin30Days:
            expiringCertificates,
        },

        correctiveActions: {
          total: totalCorrectiveActions,

          open: openCorrectiveActions,

          overdue: overdueCorrectiveActions,
        },

        courses: {
          total: totalCourses,
        },

        messages: {
          total: totalContactMessages,

          unread: unreadMessages,
        },

        notifications: {
          unread: unreadNotifications,
        },

        restaurants: {
          total: totalRestaurants,

          active: activeRestaurants,

          statusBreakdown:
            restaurantStats,
        },

        monthly,

        topAuditors,

        topRestaurants,

        recent: {
          audits: recentAudits,
          restaurants: recentRestaurants,
          payments: recentPayments,
          invoices: recentInvoices,
          certificates: recentCertificates,
          messages: recentMessages,
          activity: recentActivity,
        },

        notifications,
      },
    });
  } catch (error) {
    console.error("getDashboard error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load dashboard.",
      error: error.message,
    });
  }
};


/* =========================================================
   AUDITOR DASHBOARD
========================================================= */

export const getAuditorDashboard = async (req, res) => {
  try {
    const user = getAuthUser(req);
    const userId = getAuthUserId(req);
    const role = getUserRole(req);

    if (!user || role !== "auditor") {
      return res.status(403).json({
        success: false,
        message: "Only auditors can access this dashboard.",
      });
    }

    const todayStart = getStartOfDay();
    const todayEnd = getEndOfDay();

    /*
     * -----------------------------------------------------
     * ASSIGNMENT COUNTS
     * -----------------------------------------------------
     */

    const [
      totalAssignments,
      assignedAssignments,
      acceptedAssignments,
      inProgressAssignments,
      submittedAssignments,
      completedAssignments,
      rejectedAssignments,

      totalAudits,
      pendingAudits,
      activeAudits,
      submittedAudits,
      completedAudits,

      totalCorrectiveActions,
      openCorrectiveActions,
      overdueCorrectiveActions,

      todayAssignments,

      unreadNotifications,
    ] = await Promise.all([
      AuditAssignment.countDocuments({
        auditor: userId,
      }),

      AuditAssignment.countDocuments({
        auditor: userId,
        status: "assigned",
      }),

      AuditAssignment.countDocuments({
        auditor: userId,
        status: "accepted",
      }),

      AuditAssignment.countDocuments({
        auditor: userId,
        status: "in_progress",
      }),

      AuditAssignment.countDocuments({
        auditor: userId,
        status: "submitted",
      }),

      AuditAssignment.countDocuments({
        auditor: userId,
        status: "completed",
      }),

      AuditAssignment.countDocuments({
        auditor: userId,
        status: "rejected",
      }),

      Audit.countDocuments({
        auditor: userId,
      }),

      Audit.countDocuments({
        auditor: userId,
        status: {
          $in: ["pending", "assigned"],
        },
      }),

      Audit.countDocuments({
        auditor: userId,
        status: "in_progress",
      }),

      Audit.countDocuments({
        auditor: userId,
        status: "submitted",
      }),

      Audit.countDocuments({
        auditor: userId,
        status: {
          $in: ["completed", "approved"],
        },
      }),

      CorrectiveAction.countDocuments({
        assignedTo: userId,
      }),

      CorrectiveAction.countDocuments({
        assignedTo: userId,
        status: {
          $in: [
            "open",
            "assigned",
            "in_progress",
            "submitted",
            "under_review",
          ],
        },
      }),

      CorrectiveAction.countDocuments({
        assignedTo: userId,
        status: {
          $nin: [
            "closed",
            "cancelled",
            "verified",
          ],
        },
        dueDate: {
          $lt: todayStart,
        },
      }),

      AuditAssignment.countDocuments({
        auditor: userId,
        startDate: {
          $gte: todayStart,
          $lte: todayEnd,
        },
      }),

      Notification.countDocuments({
        recipient: userId,
        isRead: false,
        isArchived: false,
      }),
    ]);


    /*
     * -----------------------------------------------------
     * MY AUDITS
     * -----------------------------------------------------
     */

    const myAudits = await Audit.find({
      auditor: userId,
    })
      .populate(
        "restaurant",
        "name restaurantName email phone address"
      )
      .populate(
        "category",
        "name code type"
      )
      .sort({
        createdAt: -1,
      })
      .limit(10)
      .lean();


    /*
     * -----------------------------------------------------
     * MY ASSIGNMENTS
     * -----------------------------------------------------
     */

    const myAssignments = await AuditAssignment.find({
      auditor: userId,
    })
      .populate(
        "audit",
        "auditNumber status result percentage scheduledDate"
      )
      .populate(
        "restaurant",
        "name restaurantName email phone address"
      )
      .sort({
        dueDate: 1,
        createdAt: -1,
      })
      .limit(10)
      .lean();


    /*
     * -----------------------------------------------------
     * UPCOMING ASSIGNMENTS
     * -----------------------------------------------------
     */

    const upcomingAssignments =
      await AuditAssignment.find({
        auditor: userId,

        status: {
          $in: [
            "assigned",
            "accepted",
            "in_progress",
          ],
        },

        dueDate: {
          $gte: todayStart,
        },
      })
        .populate(
          "audit",
          "auditNumber status result percentage"
        )
        .populate(
          "restaurant",
          "name restaurantName address"
        )
        .sort({
          dueDate: 1,
        })
        .limit(10)
        .lean();


    /*
     * -----------------------------------------------------
     * AUDITOR AUDIT RESULTS
     * -----------------------------------------------------
     */

    const resultBreakdown =
      await Audit.aggregate([
        {
          $match: {
            auditor: new mongoose.Types.ObjectId(
              userId
            ),
          },
        },

        {
          $group: {
            _id: "$result",

            count: {
              $sum: 1,
            },
          },
        },

        {
          $sort: {
            count: -1,
          },
        },
      ]);


    /*
     * -----------------------------------------------------
     * AUDITOR AVERAGE SCORE
     * -----------------------------------------------------
     */

    const averageScore =
      await Audit.aggregate([
        {
          $match: {
            auditor: new mongoose.Types.ObjectId(
              userId
            ),

            percentage: {
              $ne: null,
            },
          },
        },

        {
          $group: {
            _id: null,

            averagePercentage: {
              $avg: "$percentage",
            },
          },
        },
      ]);


    /*
     * -----------------------------------------------------
     * AUDITOR MONTHLY PERFORMANCE
     * -----------------------------------------------------
     */

    const monthlyRaw =
      await Audit.aggregate([
        {
          $match: {
            auditor: new mongoose.Types.ObjectId(
              userId
            ),

            createdAt: {
              $gte: new Date(
                new Date().getFullYear(),
                new Date().getMonth() - 11,
                1
              ),
            },
          },
        },

        {
          $group: {
            _id: {
              year: {
                $year: "$createdAt",
              },

              month: {
                $month: "$createdAt",
              },
            },

            total: {
              $sum: 1,
            },

            completed: {
              $sum: {
                $cond: [
                  {
                    $in: [
                      "$status",
                      [
                        "completed",
                        "approved",
                      ],
                    ],
                  },
                  1,
                  0,
                ],
              },
            },

            passed: {
              $sum: {
                $cond: [
                  {
                    $eq: [
                      "$result",
                      "pass",
                    ],
                  },
                  1,
                  0,
                ],
              },
            },

            failed: {
              $sum: {
                $cond: [
                  {
                    $eq: [
                      "$result",
                      "fail",
                    ],
                  },
                  1,
                  0,
                ],
              },
            },

            averageScore: {
              $avg: "$percentage",
            },
          },
        },

        {
          $sort: {
            "_id.year": 1,
            "_id.month": 1,
          },
        },
      ]);


    const months = getLast12Months();

    const monthly = months.map((month) => {
      const item = monthlyRaw.find(
        (entry) =>
          entry._id.year === month.year &&
          entry._id.month === month.month
      );

      return {
        year: month.year,
        month: month.month,
        label: month.label,

        total: item?.total || 0,

        completed:
          item?.completed || 0,

        passed:
          item?.passed || 0,

        failed:
          item?.failed || 0,

        averageScore: Number(
          (
            item?.averageScore || 0
          ).toFixed(2)
        ),
      };
    });


    /*
     * -----------------------------------------------------
     * NOTIFICATIONS
     * -----------------------------------------------------
     */

    const notifications =
      await Notification.find({
        recipient: userId,
        isRead: false,
        isArchived: false,
      })
        .sort({
          createdAt: -1,
        })
        .limit(10)
        .lean();


    /*
     * -----------------------------------------------------
     * FINAL AUDITOR RESPONSE
     * -----------------------------------------------------
     */

    return res.status(200).json({
      success: true,

      data: {
        user: {
          id: userId,
          name: getUserName(user),
          email: user.email,
          role,
        },

        overview: {
          totalAssignments,

          assignedAssignments,

          acceptedAssignments,

          inProgressAssignments,

          submittedAssignments,

          completedAssignments,

          rejectedAssignments,

          totalAudits,

          pendingAudits,

          activeAudits,

          submittedAudits,

          completedAudits,

          todayAssignments,
        },

        correctiveActions: {
          total: totalCorrectiveActions,

          open: openCorrectiveActions,

          overdue:
            overdueCorrectiveActions,
        },

        performance: {
          averageScore: Number(
            (
              averageScore[0]
                ?.averagePercentage || 0
            ).toFixed(2)
          ),

          resultBreakdown,
        },

        assignments: {
          recent: myAssignments,

          upcoming:
            upcomingAssignments,
        },

        audits: myAudits,

        monthly,

        notifications: {
          unread: unreadNotifications,

          items: notifications,
        },
      },
    });
  } catch (error) {
    console.error(
      "getAuditorDashboard error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to load auditor dashboard.",
      error: error.message,
    });
  }
};


/* =========================================================
   DASHBOARD SUMMARY
   Lightweight endpoint for dashboard cards
========================================================= */

export const getDashboardSummary = async (
  req,
  res
) => {
  try {
    const user = getAuthUser(req);
    const userId = getAuthUserId(req);
    const role = getUserRole(req);

    if (!user || !role) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    /*
     * =====================================================
     * AUDITOR SUMMARY
     * =====================================================
     */

    if (role === "auditor") {
      const [
        assignments,
        activeAssignments,
        completedAssignments,
        pendingAudits,
        inProgressAudits,
        correctiveActions,
        notifications,
      ] = await Promise.all([
        AuditAssignment.countDocuments({
          auditor: userId,
        }),

        AuditAssignment.countDocuments({
          auditor: userId,
          status: {
            $in: [
              "accepted",
              "in_progress",
            ],
          },
        }),

        AuditAssignment.countDocuments({
          auditor: userId,
          status: "completed",
        }),

        Audit.countDocuments({
          auditor: userId,
          status: {
            $in: [
              "pending",
              "assigned",
            ],
          },
        }),

        Audit.countDocuments({
          auditor: userId,
          status: "in_progress",
        }),

        CorrectiveAction.countDocuments({
          assignedTo: userId,
          status: {
            $in: [
              "open",
              "assigned",
              "in_progress",
              "submitted",
              "under_review",
            ],
          },
        }),

        Notification.countDocuments({
          recipient: userId,
          isRead: false,
          isArchived: false,
        }),
      ]);

      return res.status(200).json({
        success: true,

        data: {
          role,

          assignments,
          activeAssignments,
          completedAssignments,

          pendingAudits,
          inProgressAudits,

          correctiveActions,

          unreadNotifications:
            notifications,
        },
      });
    }


    /*
     * =====================================================
     * ADMIN / SUPERADMIN SUMMARY
     * =====================================================
     */

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message: "Dashboard access denied.",
      });
    }

    const [
      restaurants,
      audits,
      activeAudits,
      completedAudits,
      invoices,
      unpaidInvoices,
      overdueInvoices,
      certificates,
      courses,
      auditors,
      correctiveActions,
      messages,
      notifications,
    ] = await Promise.all([
      Restaurant.countDocuments(),

      Audit.countDocuments(),

      Audit.countDocuments({
        status: {
          $in: [
            "assigned",
            "accepted",
            "in_progress",
            "submitted",
          ],
        },
      }),

      Audit.countDocuments({
        status: {
          $in: [
            "completed",
            "approved",
          ],
        },
      }),

      Invoice.countDocuments(),

      Invoice.countDocuments({
        paymentStatus: {
          $in: [
            "unpaid",
            "partially_paid",
          ],
        },
      }),

      Invoice.countDocuments({
        $or: [
          {
            paymentStatus: "overdue",
          },
          {
            dueDate: {
              $lt: new Date(),
            },

            paymentStatus: {
              $in: [
                "unpaid",
                "partially_paid",
              ],
            },
          },
        ],
      }),

      Certificate.countDocuments(),

      Course.countDocuments(),

      User.countDocuments({
        role: "auditor",
        isDeleted: false,
      }),

      CorrectiveAction.countDocuments({
        status: {
          $in: [
            "open",
            "assigned",
            "in_progress",
            "submitted",
            "under_review",
          ],
        },
      }),

      ContactMessage.countDocuments({
        status: {
          $in: [
            "new",
            "read",
          ],
        },
      }),

      Notification.countDocuments({
        recipient: userId,
        isRead: false,
        isArchived: false,
      }),
    ]);

    return res.status(200).json({
      success: true,

      data: {
        role,

        restaurants,

        audits,

        activeAudits,

        completedAudits,

        invoices,

        unpaidInvoices,

        overdueInvoices,

        certificates,

        courses,

        auditors,

        correctiveActions,

        unreadMessages:
          messages,

        unreadNotifications:
          notifications,
      },
    });
  } catch (error) {
    console.error(
      "getDashboardSummary error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to load dashboard summary.",
      error: error.message,
    });
  }
};


/* =========================================================
   RECENT ACTIVITY
========================================================= */

export const getRecentDashboardActivity = async (
  req,
  res
) => {
  try {
    const user = getAuthUser(req);
    const role = getUserRole(req);

    if (!user || !role) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can access dashboard activity.",
      });
    }

    const limit = Math.min(
      Math.max(Number(req.query.limit || 20), 1),
      100
    );

    const activity = await ActivityLog.find({})
      .populate(
        "user",
        "name firstName lastName email role"
      )
      .sort({
        createdAt: -1,
      })
      .limit(limit)
      .lean();

    return res.status(200).json({
      success: true,

      data: activity,
    });
  } catch (error) {
    console.error(
      "getRecentDashboardActivity error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch dashboard activity.",
      error: error.message,
    });
  }
};


/* =========================================================
   EXPORT
========================================================= */

export default {
  getDashboard,
  getAuditorDashboard,
  getDashboardSummary,
  getRecentDashboardActivity,
};