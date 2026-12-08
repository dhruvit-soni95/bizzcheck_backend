// backend/controllers/invoiceController.js

import mongoose from "mongoose";

import Invoice from "../models/Invoice.js";
import Restaurant from "../models/Restaurant.js";
import Audit from "../models/Audit.js";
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
   INVOICE NUMBER
========================================================= */

const generateInvoiceNumber = async () => {
  const year = new Date().getFullYear();

  const lastInvoice = await Invoice.findOne({
    invoiceNumber: new RegExp(`^INV-${year}-`),
  })
    .sort({
      createdAt: -1,
    })
    .select("invoiceNumber")
    .lean();

  let nextNumber = 1;

  if (lastInvoice?.invoiceNumber) {
    const match = lastInvoice.invoiceNumber.match(
      new RegExp(`^INV-${year}-(\\d+)$`)
    );

    if (match) {
      nextNumber = Number(match[1]) + 1;
    }
  }

  return `INV-${year}-${String(nextNumber).padStart(5, "0")}`;
};


/* =========================================================
   ACTIVITY LOG
========================================================= */

const createActivityLog = async ({
  req,
  action,
  description,
  targetType = "Invoice",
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
      user: user._id || user.id,

      userName: getUserName(user),

      userEmail: user.email,

      userRole: role,

      action,

      category: "invoice",

      description,

      targetType,

      targetId,

      targetName,

      oldValues,

      newValues,

      metadata,

      ipAddress:
        req.headers["x-forwarded-for"]
          ?.split(",")[0]
          ?.trim() ||
        req.ip ||
        null,

      userAgent:
        req.headers["user-agent"] || null,

      method: req.method || "OTHER",

      endpoint:
        req.originalUrl ||
        req.url ||
        null,

      status,

      errorMessage,
    });
  } catch (error) {
    console.error(
      "Invoice activity log error:",
      error.message
    );
  }
};


/* =========================================================
   NOTIFICATION
========================================================= */

const createNotification = async ({
  recipient,
  type,
  title,
  message,
  priority = "normal",
  actionUrl = null,
  actionLabel = null,
  relatedType = "Invoice",
  relatedId = null,
  relatedName = null,
  createdBy = null,
}) => {
  try {
    if (!recipient) {
      return null;
    }

    const recipientUser =
      await User.findById(recipient)
        .select(
          "name firstName lastName email role"
        )
        .lean();

    if (!recipientUser) {
      return null;
    }

    const notificationNumber =
      `NOT-${Date.now()}-${Math.floor(
        Math.random() * 10000
      )}`;

    const notification =
      await Notification.create({
        notificationNumber,

        recipient: recipientUser._id,

        recipientName:
          getUserName(recipientUser),

        recipientRole:
          recipientUser.role,

        type,

        category: "invoice",

        priority,

        title,

        message,

        actionUrl,

        actionLabel,

        relatedType,

        relatedId,

        relatedName,

        createdBy:
          createdBy || null,
      });

    return notification;
  } catch (error) {
    console.error(
      "Invoice notification error:",
      error.message
    );

    return null;
  }
};


/* =========================================================
   POPULATE INVOICE
========================================================= */

const populateInvoice = (query) => {
  return query
    .populate({
      path: "restaurant",
      select:
        "name restaurantName email phone address status",
    })
    .populate({
      path: "audit",
      select:
        "auditNumber status result percentage category categoryName",
    })
    .populate({
      path: "createdBy",
      select:
        "name firstName lastName email role",
    })
    .populate({
      path: "cancelledBy",
      select:
        "name firstName lastName email role",
    });
};


/* =========================================================
   CREATE INVOICE
========================================================= */

export const createInvoice = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);
    const user = getAuthUser(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can create invoices.",
      });
    }

    const {
      restaurantId,
      customerName,
      customerEmail,
      customerPhone,
      billingAddress,

      auditId,

      type,

      items,

      discount,
      discountType,
      discountPercentage,

      cgstPercentage,
      sgstPercentage,
      igstPercentage,

      currency,

      issueDate,
      dueDate,

      notes,
      terms,

      metadata,
    } = req.body;


    /* -----------------------------------------------------
       RESTAURANT
    ----------------------------------------------------- */

    if (!restaurantId) {
      return res.status(400).json({
        success: false,
        message:
          "Restaurant is required.",
      });
    }

    if (!validObjectId(restaurantId)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid restaurant ID.",
      });
    }

    const restaurant =
      await Restaurant.findById(
        restaurantId
      );

    if (!restaurant) {
      return res.status(404).json({
        success: false,
        message:
          "Restaurant not found.",
      });
    }


    /* -----------------------------------------------------
       AUDIT
    ----------------------------------------------------- */

    let audit = null;

    if (auditId) {
      if (!validObjectId(auditId)) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid audit ID.",
        });
      }

      audit = await Audit.findById(
        auditId
      );

      if (!audit) {
        return res.status(404).json({
          success: false,
          message:
            "Audit not found.",
        });
      }

      if (
        audit.restaurant &&
        String(audit.restaurant) !==
          String(restaurantId)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Audit does not belong to the selected restaurant.",
        });
      }
    }


    /* -----------------------------------------------------
       ITEMS
    ----------------------------------------------------- */

    if (
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "At least one invoice item is required.",
      });
    }


    const cleanedItems =
      items.map((item) => ({
        name:
          item.name ||
          "Service",

        description:
          item.description || "",

        quantity:
          Math.max(
            Number(item.quantity || 1),
            1
          ),

        unitPrice:
          Math.max(
            Number(item.unitPrice || 0),
            0
          ),

        category:
          item.category || null,

        referenceId:
          item.referenceId || null,
      }));


    /* -----------------------------------------------------
       CUSTOMER INFORMATION
    ----------------------------------------------------- */

    const finalCustomerName =
      customerName ||
      restaurant.name ||
      restaurant.restaurantName ||
      "";

    const finalCustomerEmail =
      customerEmail ||
      restaurant.email ||
      "";

    const finalCustomerPhone =
      customerPhone ||
      restaurant.phone ||
      "";


    /* -----------------------------------------------------
       INVOICE NUMBER
    ----------------------------------------------------- */

    const invoiceNumber =
      await generateInvoiceNumber();


    /* -----------------------------------------------------
       CREATE
    ----------------------------------------------------- */

    const invoice =
      await Invoice.create({
        invoiceNumber,

        restaurant:
          restaurant._id,

        restaurantName:
          restaurant.name ||
          restaurant.restaurantName ||
          "",

        customerName:
          finalCustomerName,

        customerEmail:
          finalCustomerEmail,

        customerPhone:
          finalCustomerPhone,

        billingAddress:
          billingAddress ||
          restaurant.address ||
          null,

        audit:
          audit?._id || null,

        auditNumber:
          audit?.auditNumber || null,

        type:
          type || "audit",

        items:
          cleanedItems,

        subtotal: 0,

        discount:
          Math.max(
            Number(discount || 0),
            0
          ),

        discountType:
          discountType || "fixed",

        discountPercentage:
          Math.max(
            Number(
              discountPercentage || 0
            ),
            0
          ),

        taxableAmount: 0,

        cgstPercentage:
          Math.max(
            Number(
              cgstPercentage || 0
            ),
            0
          ),

        sgstPercentage:
          Math.max(
            Number(
              sgstPercentage || 0
            ),
            0
          ),

        igstPercentage:
          Math.max(
            Number(
              igstPercentage || 0
            ),
            0
          ),

        totalTax: 0,

        totalAmount: 0,

        amountPaid: 0,

        amountDue: 0,

        currency:
          currency || "INR",

        paymentStatus:
          "unpaid",

        status:
          "draft",

        issueDate:
          issueDate
            ? new Date(issueDate)
            : new Date(),

        dueDate:
          dueDate
            ? new Date(dueDate)
            : null,

        notes,

        terms,

        createdBy:
          userId,

        createdByName:
          getUserName(user),

        createdByRole:
          role,

        metadata:
          metadata || {},
      });


    /*
     * Link invoice to audit.
     */

    if (audit) {
      audit.invoice =
        invoice._id;

      audit.invoiceNumber =
        invoice.invoiceNumber;

      audit.paymentStatus =
        "pending";

      await audit.save();
    }


    /* -----------------------------------------------------
       ACTIVITY
    ----------------------------------------------------- */

    await createActivityLog({
      req,

      action:
        "invoice_created",

      description:
        `Created invoice "${invoice.invoiceNumber}" for "${invoice.restaurantName}".`,

      targetId:
        invoice._id,

      targetName:
        invoice.invoiceNumber,

      newValues: {
        invoiceNumber:
          invoice.invoiceNumber,

        restaurant:
          invoice.restaurantName,

        totalAmount:
          invoice.totalAmount,

        amountDue:
          invoice.amountDue,

        paymentStatus:
          invoice.paymentStatus,
      },
    });


    /* -----------------------------------------------------
       NOTIFY CURRENT CREATOR
       Only if another relevant workflow exists.
    ----------------------------------------------------- */

    if (
      audit?.auditor &&
      String(audit.auditor) !==
        String(userId)
    ) {
      await createNotification({
        recipient:
          audit.auditor,

        type:
          "invoice_created",

        title:
          "Invoice Created",

        message:
          `Invoice ${invoice.invoiceNumber} has been created for ${invoice.restaurantName}.`,

        priority:
          "normal",

        actionUrl:
          `/admin/invoices/${invoice._id}`,

        actionLabel:
          "View Invoice",

        relatedId:
          invoice._id,

        relatedName:
          invoice.invoiceNumber,

        createdBy:
          userId,
      });
    }


    /* -----------------------------------------------------
       RESPONSE
    ----------------------------------------------------- */

    const populatedInvoice =
      await populateInvoice(
        Invoice.findById(
          invoice._id
        )
      );

    return res.status(201).json({
      success: true,

      message:
        "Invoice created successfully.",

      data:
        populatedInvoice,
    });
  } catch (error) {
    console.error(
      "createInvoice error:",
      error
    );

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message:
          "Invoice number already exists.",
        error:
          error.keyValue,
      });
    }

    return res.status(500).json({
      success: false,
      message:
        "Failed to create invoice.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   GET ALL INVOICES
========================================================= */

export const getInvoices = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can view invoices.",
      });
    }

    const {
      page = 1,
      limit = 10,

      search,

      status,
      paymentStatus,
      type,

      restaurantId,
      auditId,

      startDate,
      endDate,

      sortBy = "createdAt",
      sortOrder = "desc",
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


    /* -----------------------------------------------------
       FILTERS
    ----------------------------------------------------- */

    if (status) {
      query.status = status;
    }

    if (paymentStatus) {
      query.paymentStatus =
        paymentStatus;
    }

    if (type) {
      query.type = type;
    }

    if (
      restaurantId &&
      validObjectId(restaurantId)
    ) {
      query.restaurant =
        restaurantId;
    }

    if (
      auditId &&
      validObjectId(auditId)
    ) {
      query.audit =
        auditId;
    }


    /* -----------------------------------------------------
       SEARCH
    ----------------------------------------------------- */

    if (search && search.trim()) {
      query.$or = [
        {
          invoiceNumber: {
            $regex:
              search.trim(),
            $options: "i",
          },
        },

        {
          restaurantName: {
            $regex:
              search.trim(),
            $options: "i",
          },
        },

        {
          customerName: {
            $regex:
              search.trim(),
            $options: "i",
          },
        },

        {
          customerEmail: {
            $regex:
              search.trim(),
            $options: "i",
          },
        },

        {
          auditNumber: {
            $regex:
              search.trim(),
            $options: "i",
          },
        },
      ];
    }


    /* -----------------------------------------------------
       DATE FILTER
    ----------------------------------------------------- */

    if (
      startDate ||
      endDate
    ) {
      query.createdAt = {};

      if (startDate) {
        query.createdAt.$gte =
          new Date(startDate);
      }

      if (endDate) {
        const end =
          new Date(endDate);

        end.setHours(
          23,
          59,
          59,
          999
        );

        query.createdAt.$lte =
          end;
      }
    }


    /* -----------------------------------------------------
       SORT
    ----------------------------------------------------- */

    const allowedSortFields = [
      "createdAt",
      "updatedAt",
      "invoiceNumber",
      "totalAmount",
      "amountPaid",
      "amountDue",
      "issueDate",
      "dueDate",
      "paymentStatus",
      "status",
    ];

    const safeSort =
      allowedSortFields.includes(
        sortBy
      )
        ? sortBy
        : "createdAt";

    const sort = {
      [safeSort]:
        sortOrder === "asc"
          ? 1
          : -1,
    };


    /* -----------------------------------------------------
       QUERY
    ----------------------------------------------------- */

    const [
      invoices,
      total,
    ] = await Promise.all([
      populateInvoice(
        Invoice.find(query)
          .sort(sort)
          .skip(skip)
          .limit(limitNumber)
      ),

      Invoice.countDocuments(
        query
      ),
    ]);


    return res.status(200).json({
      success: true,

      data:
        invoices,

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
          pageNumber > 1,
      },
    });
  } catch (error) {
    console.error(
      "getInvoices error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch invoices.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   GET INVOICE BY ID
========================================================= */

export const getInvoiceById = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can view invoices.",
      });
    }

    const { id } =
      req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid invoice ID.",
      });
    }

    const invoice =
      await populateInvoice(
        Invoice.findById(id)
      );

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message:
          "Invoice not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data:
        invoice,
    });
  } catch (error) {
    console.error(
      "getInvoiceById error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch invoice.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   GET BY INVOICE NUMBER
========================================================= */

export const getInvoiceByNumber = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can view invoices.",
      });
    }

    const { invoiceNumber } =
      req.params;

    if (!invoiceNumber) {
      return res.status(400).json({
        success: false,
        message:
          "Invoice number is required.",
      });
    }

    const invoice =
      await populateInvoice(
        Invoice.findOne({
          invoiceNumber:
            invoiceNumber.trim(),
        })
      );

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message:
          "Invoice not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data:
        invoice,
    });
  } catch (error) {
    console.error(
      "getInvoiceByNumber error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch invoice.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   GET RESTAURANT INVOICES
========================================================= */

export const getRestaurantInvoices = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can view invoices.",
      });
    }

    const {
      restaurantId,
    } = req.params;

    if (
      !validObjectId(
        restaurantId
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid restaurant ID.",
      });
    }

    const restaurant =
      await Restaurant.findById(
        restaurantId
      )
        .select(
          "name restaurantName"
        )
        .lean();

    if (!restaurant) {
      return res.status(404).json({
        success: false,
        message:
          "Restaurant not found.",
      });
    }

    const invoices =
      await populateInvoice(
        Invoice.find({
          restaurant:
            restaurantId,
        }).sort({
          createdAt: -1,
        })
      );

    return res.status(200).json({
      success: true,

      data: invoices,

      restaurant: {
        id:
          restaurant._id,

        name:
          restaurant.name ||
          restaurant.restaurantName,
      },
    });
  } catch (error) {
    console.error(
      "getRestaurantInvoices error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch restaurant invoices.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   GET AUDIT INVOICE
========================================================= */

export const getAuditInvoice = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can view invoices.",
      });
    }

    const {
      auditId,
    } = req.params;

    if (
      !validObjectId(
        auditId
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid audit ID.",
      });
    }

    const invoice =
      await populateInvoice(
        Invoice.findOne({
          audit:
            auditId,
        })
      );

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message:
          "No invoice found for this audit.",
      });
    }

    return res.status(200).json({
      success: true,
      data:
        invoice,
    });
  } catch (error) {
    console.error(
      "getAuditInvoice error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch audit invoice.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   UPDATE INVOICE
========================================================= */

export const updateInvoice = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can update invoices.",
      });
    }

    const { id } =
      req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid invoice ID.",
      });
    }

    const invoice =
      await Invoice.findById(id);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message:
          "Invoice not found.",
      });
    }


    /*
     * Paid invoices should not be freely edited.
     */

    if (
      invoice.paymentStatus ===
        "paid" ||
      invoice.status ===
        "paid"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Paid invoices cannot be edited.",
      });
    }


    const oldValues = {
      customerName:
        invoice.customerName,

      customerEmail:
        invoice.customerEmail,

      customerPhone:
        invoice.customerPhone,

      billingAddress:
        invoice.billingAddress,

      items:
        invoice.items,

      discount:
        invoice.discount,

      discountType:
        invoice.discountType,

      discountPercentage:
        invoice.discountPercentage,

      cgstPercentage:
        invoice.cgstPercentage,

      sgstPercentage:
        invoice.sgstPercentage,

      igstPercentage:
        invoice.igstPercentage,

      issueDate:
        invoice.issueDate,

      dueDate:
        invoice.dueDate,

      notes:
        invoice.notes,

      terms:
        invoice.terms,
    };


    const allowedFields = [
      "customerName",
      "customerEmail",
      "customerPhone",
      "billingAddress",
      "items",
      "discount",
      "discountType",
      "discountPercentage",
      "cgstPercentage",
      "sgstPercentage",
      "igstPercentage",
      "currency",
      "issueDate",
      "dueDate",
      "notes",
      "terms",
      "metadata",
    ];


    for (
      const field of
        allowedFields
    ) {
      if (
        req.body[field] !==
        undefined
      ) {
        invoice[field] =
          req.body[field];
      }
    }


    /*
     * Prevent changing invoice number.
     */

    invoice.updatedBy =
      userId;

    invoice.updatedByName =
      getUserName(
        getAuthUser(req)
      );


    await invoice.save();


    await createActivityLog({
      req,

      action:
        "invoice_updated",

      description:
        `Updated invoice "${invoice.invoiceNumber}".`,

      targetId:
        invoice._id,

      targetName:
        invoice.invoiceNumber,

      oldValues,

      newValues: {
        customerName:
          invoice.customerName,

        customerEmail:
          invoice.customerEmail,

        totalAmount:
          invoice.totalAmount,

        amountDue:
          invoice.amountDue,

        paymentStatus:
          invoice.paymentStatus,
      },
    });


    const populatedInvoice =
      await populateInvoice(
        Invoice.findById(
          invoice._id
        )
      );


    return res.status(200).json({
      success: true,

      message:
        "Invoice updated successfully.",

      data:
        populatedInvoice,
    });
  } catch (error) {
    console.error(
      "updateInvoice error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to update invoice.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   SEND INVOICE
========================================================= */

export const sendInvoice = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can send invoices.",
      });
    }

    const { id } =
      req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid invoice ID.",
      });
    }

    const invoice =
      await Invoice.findById(id);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message:
          "Invoice not found.",
      });
    }


    if (
      invoice.status ===
        "cancelled"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Cancelled invoices cannot be sent.",
      });
    }


    const email =
      req.body.email ||
      invoice.customerEmail;


    if (!email) {
      return res.status(400).json({
        success: false,
        message:
          "Customer email is required before sending the invoice.",
      });
    }


    invoice.status =
      "sent";

    invoice.sentAt =
      new Date();

    invoice.sentToEmail =
      email;

    invoice.updatedBy =
      userId;

    invoice.updatedByName =
      getUserName(
        getAuthUser(req)
      );


    await invoice.save();


    /*
     * At this stage the invoice is marked as sent.
     *
     * Actual email delivery can be connected
     * later through an email provider.
     */


    await createActivityLog({
      req,

      action:
        "invoice_sent",

      description:
        `Invoice "${invoice.invoiceNumber}" was marked as sent to ${email}.`,

      targetId:
        invoice._id,

      targetName:
        invoice.invoiceNumber,

      newValues: {
        status:
          invoice.status,

        sentAt:
          invoice.sentAt,

        sentToEmail:
          invoice.sentToEmail,
      },
    });


    /*
     * Notify creator.
     */

    if (
      invoice.createdBy &&
      String(
        invoice.createdBy
      ) !== String(userId)
    ) {
      await createNotification({
        recipient:
          invoice.createdBy,

        type:
          "invoice_sent",

        title:
          "Invoice Sent",

        message:
          `Invoice ${invoice.invoiceNumber} has been sent to ${email}.`,

        actionUrl:
          `/admin/invoices/${invoice._id}`,

        actionLabel:
          "View Invoice",

        relatedId:
          invoice._id,

        relatedName:
          invoice.invoiceNumber,

        createdBy:
          userId,
      });
    }


    return res.status(200).json({
      success: true,

      message:
        "Invoice marked as sent successfully.",

      data:
        invoice,
    });
  } catch (error) {
    console.error(
      "sendInvoice error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to send invoice.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   MARK INVOICE AS PAID
========================================================= */

export const markInvoiceAsPaid = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can mark invoices as paid.",
      });
    }

    const { id } =
      req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid invoice ID.",
      });
    }

    const invoice =
      await Invoice.findById(id);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message:
          "Invoice not found.",
      });
    }


    if (
      invoice.status ===
        "cancelled"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Cancelled invoices cannot be marked as paid.",
      });
    }


    const amountPaid =
      req.body.amountPaid !==
      undefined
        ? Number(
            req.body.amountPaid
          )
        : Number(
            invoice.totalAmount
          );


    if (
      !Number.isFinite(
        amountPaid
      ) ||
      amountPaid < 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid paid amount.",
      });
    }


    if (
      amountPaid >
      Number(
        invoice.totalAmount
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Paid amount cannot exceed invoice total.",
      });
    }

    // Record the newly received amount as a Payment so it appears on the
    // Payments page; the invoice totals are recalculated from payments.
    const newlyPaid = amountPaid - Number(invoice.amountPaid || 0);
    if (newlyPaid > 0) {
      const payment = await recordInvoicePayment({
        invoice,
        amount: newlyPaid,
        method: req.body.paymentMethod,
        reference: String(req.body.transactionId || req.body.reference || "").trim(),
        note: String(req.body.notes || "").trim(),
        user: req.user,
        role: String(req.user?.role || "").toLowerCase(),
      });
      const fresh = await Invoice.findById(id);
      return res.status(200).json({ success: true, message: "Invoice marked as paid.", data: fresh, invoice: fresh, payment });
    }


    invoice.amountPaid =
      amountPaid;

    invoice.amountDue =
      Math.max(
        Number(
          invoice.totalAmount
        ) -
          amountPaid,
        0
      );


    if (
      amountPaid >=
      Number(
        invoice.totalAmount
      )
    ) {
      invoice.paymentStatus =
        "paid";

      invoice.status =
        "paid";

      invoice.paidDate =
        new Date();

      invoice.lastPaymentAt =
        new Date();
    } else if (
      amountPaid > 0
    ) {
      invoice.paymentStatus =
        "partially_paid";

      invoice.status =
        "issued";

      invoice.lastPaymentAt =
        new Date();
    } else {
      invoice.paymentStatus =
        "unpaid";

      invoice.status =
        "issued";
    }


    invoice.updatedBy =
      userId;

    invoice.updatedByName =
      getUserName(
        getAuthUser(req)
      );


    await invoice.save();


    /*
     * Synchronize audit payment status.
     */

    if (
      invoice.audit
    ) {
      try {
        await Audit.findByIdAndUpdate(
          invoice.audit,
          {
            paymentStatus:
              invoice.paymentStatus ===
              "paid"
                ? "paid"
                : invoice.paymentStatus ===
                  "partially_paid"
                ? "partial"
                : "pending",
          }
        );
      } catch (auditError) {
        console.error(
          "Audit payment status update error:",
          auditError.message
        );
      }
    }


    await createActivityLog({
      req,

      action:
        "invoice_payment_status_updated",

      description:
        `Updated payment status for invoice "${invoice.invoiceNumber}" to "${invoice.paymentStatus}".`,

      targetId:
        invoice._id,

      targetName:
        invoice.invoiceNumber,

      newValues: {
        amountPaid:
          invoice.amountPaid,

        amountDue:
          invoice.amountDue,

        paymentStatus:
          invoice.paymentStatus,

        status:
          invoice.status,
      },
    });


    /*
     * Notify invoice creator.
     */

    if (
      invoice.createdBy &&
      String(
        invoice.createdBy
      ) !== String(userId)
    ) {
      await createNotification({
        recipient:
          invoice.createdBy,

        type:
          "payment_received",

        title:
          "Payment Received",

        message:
          `Payment updated for invoice ${invoice.invoiceNumber}. Amount paid: ${invoice.amountPaid} ${invoice.currency}.`,

        priority:
          "high",

        actionUrl:
          `/admin/invoices/${invoice._id}`,

        actionLabel:
          "View Invoice",

        relatedType:
          "Invoice",

        relatedId:
          invoice._id,

        relatedName:
          invoice.invoiceNumber,

        createdBy:
          userId,
      });
    }


    return res.status(200).json({
      success: true,

      message:
        invoice.paymentStatus ===
        "paid"
          ? "Invoice marked as paid."
          : "Invoice payment updated.",

      data:
        invoice,
    });
  } catch (error) {
    console.error(
      "markInvoiceAsPaid error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to update invoice payment.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   CANCEL INVOICE
========================================================= */

export const cancelInvoice = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);
    const userId = getAuthUserId(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can cancel invoices.",
      });
    }

    const { id } =
      req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid invoice ID.",
      });
    }

    const invoice =
      await Invoice.findById(id);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message:
          "Invoice not found.",
      });
    }


    if (
      invoice.paymentStatus ===
      "paid"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "A fully paid invoice cannot be cancelled.",
      });
    }


    if (
      invoice.status ===
      "cancelled"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Invoice is already cancelled.",
      });
    }


    const reason =
      req.body.reason ||
      req.body.cancellationReason ||
      "Invoice cancelled by administrator.";


    invoice.status =
      "cancelled";

    invoice.paymentStatus =
      "cancelled";

    invoice.cancelledAt =
      new Date();

    invoice.cancelledBy =
      userId;

    invoice.cancellationReason =
      reason;

    invoice.updatedBy =
      userId;

    invoice.updatedByName =
      getUserName(
        getAuthUser(req)
      );


    await invoice.save();


    /*
     * Update linked audit.
     */

    if (
      invoice.audit
    ) {
      try {
        await Audit.findByIdAndUpdate(
          invoice.audit,
          {
            paymentStatus:
              "pending",
          }
        );
      } catch (auditError) {
        console.error(
          "Audit invoice cancellation sync error:",
          auditError.message
        );
      }
    }


    await createActivityLog({
      req,

      action:
        "invoice_cancelled",

      description:
        `Cancelled invoice "${invoice.invoiceNumber}". Reason: ${reason}`,

      targetId:
        invoice._id,

      targetName:
        invoice.invoiceNumber,

      newValues: {
        status:
          invoice.status,

        paymentStatus:
          invoice.paymentStatus,

        cancellationReason:
          reason,
      },
    });


    return res.status(200).json({
      success: true,

      message:
        "Invoice cancelled successfully.",

      data:
        invoice,
    });
  } catch (error) {
    console.error(
      "cancelInvoice error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to cancel invoice.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   REOPEN INVOICE
========================================================= */

export const reopenInvoice = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);

    if (!isSuperadmin(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only superadmin can reopen a cancelled invoice.",
      });
    }

    const { id } =
      req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid invoice ID.",
      });
    }

    const invoice =
      await Invoice.findById(id);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message:
          "Invoice not found.",
      });
    }

    if (
      invoice.status !==
      "cancelled"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Only cancelled invoices can be reopened.",
      });
    }


    invoice.status =
      "issued";

    invoice.paymentStatus =
      invoice.amountPaid > 0
        ? "partially_paid"
        : "unpaid";

    invoice.cancelledAt =
      null;

    invoice.cancelledBy =
      null;

    invoice.cancellationReason =
      null;

    invoice.updatedBy =
      getAuthUserId(req);

    invoice.updatedByName =
      getUserName(
        getAuthUser(req)
      );


    await invoice.save();


    await createActivityLog({
      req,

      action:
        "invoice_reopened",

      description:
        `Reopened invoice "${invoice.invoiceNumber}".`,

      targetId:
        invoice._id,

      targetName:
        invoice.invoiceNumber,

      newValues: {
        status:
          invoice.status,

        paymentStatus:
          invoice.paymentStatus,
      },
    });


    return res.status(200).json({
      success: true,

      message:
        "Invoice reopened successfully.",

      data:
        invoice,
    });
  } catch (error) {
    console.error(
      "reopenInvoice error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to reopen invoice.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   DELETE INVOICE
========================================================= */

export const deleteInvoice = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);

    if (!isSuperadmin(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only superadmin can permanently delete invoices.",
      });
    }

    const { id } =
      req.params;

    if (!validObjectId(id)) {
      return res.status(400).json({
        success: false,
        message:
          "Invalid invoice ID.",
      });
    }

    const invoice =
      await Invoice.findById(id);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message:
          "Invoice not found.",
      });
    }


    if (
      invoice.paymentStatus ===
      "paid"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Paid invoices cannot be permanently deleted.",
      });
    }


    const invoiceData = {
      invoiceNumber:
        invoice.invoiceNumber,

      restaurantName:
        invoice.restaurantName,

      totalAmount:
        invoice.totalAmount,

      amountPaid:
        invoice.amountPaid,

      amountDue:
        invoice.amountDue,
    };


    /*
     * Remove audit invoice reference.
     */

    if (
      invoice.audit
    ) {
      try {
        await Audit.findByIdAndUpdate(
          invoice.audit,
          {
            $unset: {
              invoice: "",
              invoiceNumber: "",
            },
          }
        );
      } catch (auditError) {
        console.error(
          "Audit invoice reference cleanup error:",
          auditError.message
        );
      }
    }


    await Invoice.findByIdAndDelete(
      id
    );


    await createActivityLog({
      req,

      action:
        "invoice_deleted",

      description:
        `Permanently deleted invoice "${invoiceData.invoiceNumber}".`,

      targetId:
        id,

      targetName:
        invoiceData.invoiceNumber,

      oldValues:
        invoiceData,

      newValues:
        null,
    });


    return res.status(200).json({
      success: true,

      message:
        "Invoice deleted permanently.",
    });
  } catch (error) {
    console.error(
      "deleteInvoice error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to delete invoice.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   INVOICE STATISTICS
========================================================= */

export const getInvoiceStats = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can view invoice statistics.",
      });
    }


    const now =
      new Date();

    const startOfDay =
      new Date(now);

    startOfDay.setHours(
      0,
      0,
      0,
      0
    );


    const startOfMonth =
      new Date(
        now.getFullYear(),
        now.getMonth(),
        1
      );


    const startOfYear =
      new Date(
        now.getFullYear(),
        0,
        1
      );


    const [
      overview,
      monthly,
      typeBreakdown,
      paymentBreakdown,
      statusBreakdown,
      overdue,
    ] = await Promise.all([
      Invoice.aggregate([
        {
          $group: {
            _id: null,

            count: {
              $sum: 1,
            },

            totalAmount: {
              $sum: {
                $ifNull: [
                  "$totalAmount",
                  0,
                ],
              },
            },

            amountPaid: {
              $sum: {
                $ifNull: [
                  "$amountPaid",
                  0,
                ],
              },
            },

            amountDue: {
              $sum: {
                $ifNull: [
                  "$amountDue",
                  0,
                ],
              },
            },
          },
        },
      ]),

      Invoice.aggregate([
        {
          $match: {
            createdAt: {
              $gte:
                new Date(
                  now.getFullYear(),
                  now.getMonth() -
                    11,
                  1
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

            totalAmount: {
              $sum: {
                $ifNull: [
                  "$totalAmount",
                  0,
                ],
              },
            },

            amountPaid: {
              $sum: {
                $ifNull: [
                  "$amountPaid",
                  0,
                ],
              },
            },

            amountDue: {
              $sum: {
                $ifNull: [
                  "$amountDue",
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
      ]),

      Invoice.aggregate([
        {
          $group: {
            _id: "$type",

            count: {
              $sum: 1,
            },

            totalAmount: {
              $sum: {
                $ifNull: [
                  "$totalAmount",
                  0,
                ],
              },
            },
          },
        },

        {
          $sort: {
            count: -1,
          },
        },
      ]),

      Invoice.aggregate([
        {
          $group: {
            _id:
              "$paymentStatus",

            count: {
              $sum: 1,
            },

            amount: {
              $sum: {
                $ifNull: [
                  "$totalAmount",
                  0,
                ],
              },
            },
          },
        },

        {
          $sort: {
            count: -1,
          },
        },
      ]),

      Invoice.aggregate([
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
      ]),

      Invoice.aggregate([
        {
          $match: {
            $or: [
              {
                paymentStatus:
                  "overdue",
              },

              {
                dueDate: {
                  $lt:
                    startOfDay,
                },

                paymentStatus: {
                  $in: [
                    "unpaid",
                    "partially_paid",
                  ],
                },
              },
            ],
          },
        },

        {
          $group: {
            _id: null,

            count: {
              $sum: 1,
            },

            amountDue: {
              $sum: {
                $ifNull: [
                  "$amountDue",
                  0,
                ],
              },
            },
          },
        },
      ]),
    ]);


    /*
     * Monthly formatted data.
     */

    const months = [];

    for (
      let i = 11;
      i >= 0;
      i--
    ) {
      const date =
        new Date(
          now.getFullYear(),
          now.getMonth() - i,
          1
        );

      const existing =
        monthly.find(
          (item) =>
            item._id.year ===
              date.getFullYear() &&
            item._id.month ===
              date.getMonth() + 1
        );

      months.push({
        year:
          date.getFullYear(),

        month:
          date.getMonth() + 1,

        label:
          date.toLocaleString(
            "en-US",
            {
              month:
                "short",
              year:
                "numeric",
            }
          ),

        count:
          existing?.count ||
          0,

        totalAmount:
          Number(
            existing?.totalAmount ||
              0
          ),

        amountPaid:
          Number(
            existing?.amountPaid ||
              0
          ),

        amountDue:
          Number(
            existing?.amountDue ||
              0
          ),
      });
    }


    /*
     * Current month.
     */

    const currentMonth =
      await Invoice.aggregate([
        {
          $match: {
            createdAt: {
              $gte:
                startOfMonth,
            },
          },
        },

        {
          $group: {
            _id: null,

            count: {
              $sum: 1,
            },

            totalAmount: {
              $sum: {
                $ifNull: [
                  "$totalAmount",
                  0,
                ],
              },
            },

            amountPaid: {
              $sum: {
                $ifNull: [
                  "$amountPaid",
                  0,
                ],
              },
            },

            amountDue: {
              $sum: {
                $ifNull: [
                  "$amountDue",
                  0,
                ],
              },
            },
          },
        },
      ]);


    /*
     * Current year.
     */

    const currentYear =
      await Invoice.aggregate([
        {
          $match: {
            createdAt: {
              $gte:
                startOfYear,
            },
          },
        },

        {
          $group: {
            _id: null,

            count: {
              $sum: 1,
            },

            totalAmount: {
              $sum: {
                $ifNull: [
                  "$totalAmount",
                  0,
                ],
              },
            },

            amountPaid: {
              $sum: {
                $ifNull: [
                  "$amountPaid",
                  0,
                ],
              },
            },

            amountDue: {
              $sum: {
                $ifNull: [
                  "$amountDue",
                  0,
                ],
              },
            },
          },
        },
      ]);


    return res.status(200).json({
      success: true,

      data: {
        overview: {
          totalInvoices:
            overview[0]?.count ||
            0,

          totalAmount:
            overview[0]?.totalAmount ||
            0,

          amountPaid:
            overview[0]?.amountPaid ||
            0,

          amountDue:
            overview[0]?.amountDue ||
            0,
        },

        today: {
          date:
            startOfDay,

          invoices:
            await Invoice.countDocuments({
              createdAt: {
                $gte:
                  startOfDay,
              },
            }),
        },

        month: {
          invoices:
            currentMonth[0]
              ?.count || 0,

          totalAmount:
            currentMonth[0]
              ?.totalAmount || 0,

          amountPaid:
            currentMonth[0]
              ?.amountPaid || 0,

          amountDue:
            currentMonth[0]
              ?.amountDue || 0,
        },

        year: {
          invoices:
            currentYear[0]
              ?.count || 0,

          totalAmount:
            currentYear[0]
              ?.totalAmount || 0,

          amountPaid:
            currentYear[0]
              ?.amountPaid || 0,

          amountDue:
            currentYear[0]
              ?.amountDue || 0,
        },

        overdue: {
          count:
            overdue[0]?.count ||
            0,

          amountDue:
            overdue[0]?.amountDue ||
            0,
        },

        typeBreakdown,

        paymentBreakdown,

        statusBreakdown,

        monthly: months,
      },
    });
  } catch (error) {
    console.error(
      "getInvoiceStats error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch invoice statistics.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   GET OVERDUE INVOICES
========================================================= */

export const getOverdueInvoices = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can view overdue invoices.",
      });
    }

    const {
      page = 1,
      limit = 20,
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


    const query = {
      $or: [
        {
          paymentStatus:
            "overdue",
        },

        {
          dueDate: {
            $lt:
              new Date(),
          },

          paymentStatus: {
            $in: [
              "unpaid",
              "partially_paid",
            ],
          },
        },
      ],
    };


    const [
      invoices,
      total,
    ] = await Promise.all([
      populateInvoice(
        Invoice.find(query)
          .sort({
            dueDate: 1,
          })
          .skip(
            (pageNumber - 1) *
              limitNumber
          )
          .limit(
            limitNumber
          )
      ),

      Invoice.countDocuments(
        query
      ),
    ]);


    return res.status(200).json({
      success: true,

      data:
        invoices,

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
      },
    });
  } catch (error) {
    console.error(
      "getOverdueInvoices error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch overdue invoices.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   GET RECENT INVOICES
========================================================= */

export const getRecentInvoices = async (
  req,
  res
) => {
  try {
    const role = getUserRole(req);

    if (!isAdminRole(role)) {
      return res.status(403).json({
        success: false,
        message:
          "Only admins and superadmins can view invoices.",
      });
    }

    const limit = Math.min(
      Math.max(
        Number(
          req.query.limit || 10
        ),
        1
      ),
      50
    );


    const invoices =
      await populateInvoice(
        Invoice.find({})
          .sort({
            createdAt: -1,
          })
          .limit(limit)
      );


    return res.status(200).json({
      success: true,

      data:
        invoices,
    });
  } catch (error) {
    console.error(
      "getRecentInvoices error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to fetch recent invoices.",
      error:
        error.message,
    });
  }
};


/* =========================================================
   EXPORT
========================================================= */

export default {
  createInvoice,

  getInvoices,

  getInvoiceById,

  getInvoiceByNumber,

  getRestaurantInvoices,

  getAuditInvoice,

  updateInvoice,

  sendInvoice,

  markInvoiceAsPaid,

  cancelInvoice,

  reopenInvoice,

  deleteInvoice,

  getInvoiceStats,

  getOverdueInvoices,

  getRecentInvoices,
};