
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import path from "path";
import { fileURLToPath } from "url";

import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import auditorRoutes from "./routes/auditorRoutes.js";
import restaurantRoutes from "./routes/restaurantRoutes.js";
import auditRoutes from "./routes/auditRoutes.js";
import assignmentRoutes from "./routes/assignmentRoutes.js";
import auditQuestionRoutes from "./routes/auditQuestionRoutes.js";
import certificateRoutes from "./routes/certificateRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import invoiceRoutes from "./routes/invoiceRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import contactRoutes from "./routes/contactRoutes.js";
import serviceRoutes from "./routes/serviceRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import auditReportRoutes from "./routes/auditReportRoutes.js";
import auditRequestRoutes from "./routes/auditRequestRoutes.js";
import auditCategoryRoutes from "./routes/auditCategoryRoutes.js";

import courseRoutes from "./routes/courseRoutes.js";
import coursePaymentRoutes from "./routes/coursePaymentRoutes.js";
import courseLearningRoutes from "./routes/courseLearningRoutes.js";
import courseCertificateRoutes from "./routes/courseCertificateRoutes.js";

const app = express();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsPath = path.resolve(__dirname, "../uploads");

app.set("trust proxy", 1);

app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: "cross-origin",
    },
  })
);

const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }

      const normalizedOrigin = origin.replace(/\/$/, "");

      if (allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }

      return callback(new Error(`CORS policy blocked origin: ${origin}`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "Range",
    ],
    exposedHeaders: [
      "Accept-Ranges",
      "Content-Length",
      "Content-Range",
      "Content-Type",
    ],
  })
);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

app.use(cookieParser());

// Express 5 leaves req.body undefined when no body was sent (e.g. GET).
// Several controllers read req.body.x directly, so always provide an object.
app.use((req, res, next) => {
  if (req.body === undefined || req.body === null) req.body = {};
  next();
});

if (process.env.NODE_ENV !== "test") {
  app.use(morgan("dev"));
}

/*
 * Course videos are private.
 * They must be accessed through authenticated course-learning routes.
 * Do not expose uploads/courses through express.static.
 */
app.use("/uploads/courses", (req, res) => {
  return res.status(403).json({
    success: false,
    message: "Course videos must be accessed through the course player.",
  });
});

/*
 * Public static uploads for existing application features.
 * Keep course videos outside this public static access.
 */
app.use(
  "/uploads",
  express.static(uploadsPath, {
    index: false,
    redirect: false,
    maxAge: process.env.NODE_ENV === "production" ? "1d" : 0,
    setHeaders: (res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
    },
  })
);

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Bizzcheck API is running.",
    environment: process.env.NODE_ENV || "development",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to Bizzcheck API.",
    version: "1.0.0",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/auditors", auditorRoutes);
app.use("/api/restaurants", restaurantRoutes);
app.use("/api/audits", auditRoutes);

app.use("/api/courses", courseRoutes);
app.use("/api/course-payments", coursePaymentRoutes);
app.use("/api/course-learning", courseLearningRoutes);
app.use("/api/course-certificates", courseCertificateRoutes);

app.use("/api/audit-categories", auditCategoryRoutes);
app.use("/api/audit-questions", auditQuestionRoutes);
app.use("/api/assignments", assignmentRoutes);
app.use("/api/certificates", certificateRoutes);
app.use("/api/reports", auditReportRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/services", serviceRoutes);
app.use("/api/audit-requests", auditRequestRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

app.use((error, req, res, next) => {
  console.error("\n========================================");
  console.error("              API ERROR");
  console.error("========================================");
  console.error(error);
  console.error("========================================\n");

  if (res.headersSent) {
    return next(error);
  }

  if (error.message?.startsWith("CORS policy blocked")) {
    return res.status(403).json({
      success: false,
      message: "CORS policy blocked this request.",
    });
  }

  if (
    error instanceof SyntaxError &&
    error.status === 400 &&
    error.type === "entity.parse.failed"
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON request body.",
    });
  }

  if (error.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Request payload is too large.",
    });
  }

  if (error.name === "MulterError") {
    let message = "File upload failed.";

    if (error.code === "LIMIT_FILE_SIZE") {
      message = "Uploaded file is too large.";
    }

    if (error.code === "LIMIT_FILE_COUNT") {
      message = "Too many files uploaded.";
    }

    if (error.code === "LIMIT_UNEXPECTED_FILE") {
      message = "Unexpected file field.";
    }

    return res.status(400).json({
      success: false,
      message,
    });
  }

  if (error.name === "ValidationError") {
    const messages = Object.values(error.errors || {}).map(
      (item) => item.message
    );

    return res.status(400).json({
      success: false,
      message: messages.join(", ") || "Validation failed.",
    });
  }

  if (error.name === "CastError") {
    return res.status(400).json({
      success: false,
      message: `Invalid value for ${error.path}.`,
    });
  }

  if (error.code === 11000) {
    const duplicateField = Object.keys(error.keyPattern || {})[0];

    return res.status(409).json({
      success: false,
      message: duplicateField
        ? `${duplicateField} already exists.`
        : "A record with the same information already exists.",
    });
  }

  if (
    error.name === "JsonWebTokenError" ||
    error.name === "TokenExpiredError"
  ) {
    return res.status(401).json({
      success: false,
      code: error.name === "TokenExpiredError" ? "TOKEN_EXPIRED" : "INVALID_TOKEN",
      message: error.name === "TokenExpiredError" ? "Your session has expired. Please log in again." : "Invalid authentication token.",
    });
  }

  const statusCode = error.statusCode || error.status || 500;

  return res.status(statusCode).json({
    success: false,
    message:
      process.env.NODE_ENV === "production"
        ? "Something went wrong on the server."
        : error.message || "Internal server error.",
  });
});

export default app;










































// import express from "express";
// import cors from "cors";
// import helmet from "helmet";
// import morgan from "morgan";
// import cookieParser from "cookie-parser";
// import path from "path";
// import { fileURLToPath } from "url";

// // ============================================================
// // ROUTES
// // ============================================================

// import authRoutes from "./routes/authRoutes.js";
// import userRoutes from "./routes/userRoutes.js";
// import auditorRoutes from "./routes/auditorRoutes.js";
// import restaurantRoutes from "./routes/restaurantRoutes.js";
// import auditRoutes from "./routes/auditRoutes.js";
// import assignmentRoutes from "./routes/assignmentRoutes.js";
// import auditQuestionRoutes from "./routes/auditQuestionRoutes.js";
// import certificateRoutes from "./routes/certificateRoutes.js";
// import reportRoutes from "./routes/reportRoutes.js";
// import invoiceRoutes from "./routes/invoiceRoutes.js";
// import notificationRoutes from "./routes/notificationRoutes.js";
// import contactRoutes from "./routes/contactRoutes.js";
// // import courseRoutes from "./routes/courseRoutes.js";
// import serviceRoutes from "./routes/serviceRoutes.js";
// import dashboardRoutes from "./routes/dashboardRoutes.js";
// import auditRequestRoutes from "./routes/auditRequestRoutes.js";
// import auditCategoryRoutes from "./routes/auditCategoryRoutes.js";


// import courseRoutes from "./routes/courseRoutes.js";
// import coursePaymentRoutes from "./routes/coursePaymentRoutes.js";
// import courseLearningRoutes from "./routes/courseLearningRoutes.js";
// import courseCertificateRoutes from "./routes/courseCertificateRoutes.js";

// // ============================================================
// // APP
// // ============================================================

// const app = express();

// // ============================================================
// // DIRECTORY PATH
// // ============================================================

// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);
// const uploadsPath = path.resolve(__dirname, "../uploads");

// // ============================================================
// // TRUST PROXY
// // ============================================================

// app.set("trust proxy", 1);

// // ============================================================
// // SECURITY
// // ============================================================

// app.use(helmet({
//     crossOriginResourcePolicy: {
//         policy: "cross-origin",
//     },
// }));

// // ============================================================
// // CORS
// // ============================================================

// const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
//     .split(",")
//     .map((origin) => origin.trim())
//     .filter(Boolean);

// app.use(cors({
//     origin: (origin, callback) => {
//         if (!origin) return callback(null, true);

//         if (allowedOrigins.includes(origin)) {
//             return callback(null, true);
//         }

//         return callback(new Error(`CORS policy blocked origin: ${origin}`));
//     },
//     credentials: true,
//     methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
//     allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
// }));

// // ============================================================
// // BODY PARSERS
// // ============================================================

// app.use(express.json({ limit: "10mb" }));
// app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// // ============================================================
// // COOKIES
// // ============================================================

// app.use(cookieParser());

// // ============================================================
// // LOGGING
// // ============================================================

// if (process.env.NODE_ENV !== "test") app.use(morgan("dev"));

// // ============================================================
// // STATIC UPLOAD FILES
// // ============================================================

// app.use("/uploads", express.static(uploadsPath, {
//     index: false,
//     redirect: false,
//     maxAge: process.env.NODE_ENV === "production" ? "1d" : 0,
// }));

// // ============================================================
// // HEALTH CHECK
// // ============================================================

// app.get("/health", (req, res) => {
//     res.status(200).json({
//         success: true,
//         message: "BizzCheck API is running.",
//         environment: process.env.NODE_ENV || "development",
//         timestamp: new Date().toISOString(),
//     });
// });

// // ============================================================
// // API ROOT
// // ============================================================

// app.get("/api", (req, res) => {
//     res.status(200).json({
//         success: true,
//         message: "Welcome to BizzCheck API.",
//         version: "1.0.0",
//     });
// });

// // ============================================================
// // AUTH ROUTES
// // ============================================================

// app.use("/api/auth", authRoutes);

// // ============================================================
// // USER ROUTES
// // ============================================================

// app.use("/api/users", userRoutes);

// // ============================================================
// // DASHBOARD ROUTES
// // ============================================================

// app.use("/api/dashboard", dashboardRoutes);

// // ============================================================
// // AUDITOR ROUTES
// // ============================================================

// app.use("/api/auditors", auditorRoutes);

// // ============================================================
// // RESTAURANT ROUTES
// // ============================================================

// app.use("/api/restaurants", restaurantRoutes);

// // ============================================================
// // AUDIT ROUTES
// // ============================================================

// app.use("/api/audits", auditRoutes);


// app.use("/api/courses", courseRoutes);
// app.use("/api/course-payments", coursePaymentRoutes);
// app.use("/api/course-learning", courseLearningRoutes);
// app.use("/api/course-certificates", courseCertificateRoutes);

// app.use(
//   "/api/audit-categories",
//   auditCategoryRoutes
// );

// // ============================================================
// // AUDIT QUESTION ROUTES
// // ============================================================

// app.use("/api/audit-questions", auditQuestionRoutes);

// // ============================================================
// // ASSIGNMENT ROUTES
// // ============================================================

// app.use("/api/assignments", assignmentRoutes);

// // ============================================================
// // CERTIFICATE ROUTES
// // ============================================================

// app.use("/api/certificates", certificateRoutes);

// // ============================================================
// // REPORT ROUTES
// // ============================================================

// app.use("/api/reports", reportRoutes);

// // ============================================================
// // INVOICE ROUTES
// // ============================================================

// app.use("/api/invoices", invoiceRoutes);

// // ============================================================
// // NOTIFICATION ROUTES
// // ============================================================

// app.use("/api/notifications", notificationRoutes);

// // ============================================================
// // CONTACT ROUTES
// // ============================================================

// app.use("/api/contact", contactRoutes);

// // ============================================================
// // COURSE ROUTES
// // ============================================================

// // app.use("/api/courses", courseRoutes);

// // ============================================================
// // SERVICE ROUTES
// // ============================================================

// app.use("/api/services", serviceRoutes);

// // ============================================================
// // AUDIT REQUEST ROUTES
// // ============================================================

// app.use("/api/audit-requests", auditRequestRoutes);

// // ============================================================
// // 404 HANDLER
// // ============================================================

// app.use((req, res) => {
//     res.status(404).json({
//         success: false,
//         message: `Route not found: ${req.method} ${req.originalUrl}`,
//     });
// });

// // ============================================================
// // GLOBAL ERROR HANDLER
// // ============================================================

// app.use((error, req, res, next) => {
//     console.error("\n========================================");
//     console.error("              API ERROR");
//     console.error("========================================");
//     console.error(error);
//     console.error("========================================\n");

//     // CORS
//     if (error.message?.startsWith("CORS policy blocked")) {
//         return res.status(403).json({
//             success: false,
//             message: "CORS policy blocked this request.",
//         });
//     }

//     // JSON parsing
//     if (
//         error instanceof SyntaxError &&
//         error.status === 400 &&
//         error.type === "entity.parse.failed"
//     ) {
//         return res.status(400).json({
//             success: false,
//             message: "Invalid JSON request body.",
//         });
//     }

//     // Payload too large
//     if (error.type === "entity.too.large") {
//         return res.status(413).json({
//             success: false,
//             message: "Request payload is too large.",
//         });
//     }

//     // Multer
//     if (error.name === "MulterError") {
//         let message = "File upload failed.";

//         if (error.code === "LIMIT_FILE_SIZE") {
//             message = "Uploaded file is too large.";
//         }

//         if (error.code === "LIMIT_FILE_COUNT") {
//             message = "Too many files uploaded.";
//         }

//         if (error.code === "LIMIT_UNEXPECTED_FILE") {
//             message = "Unexpected file field.";
//         }

//         return res.status(400).json({
//             success: false,
//             message,
//         });
//     }

//     // Mongoose validation
//     if (error.name === "ValidationError") {
//         const messages = Object.values(error.errors || {}).map(
//             (item) => item.message
//         );

//         return res.status(400).json({
//             success: false,
//             message: messages.join(", ") || "Validation failed.",
//         });
//     }

//     // Mongoose CastError
//     if (error.name === "CastError") {
//         return res.status(400).json({
//             success: false,
//             message: `Invalid value for ${error.path}.`,
//         });
//     }

//     // Duplicate key
//     if (error.code === 11000) {
//         const duplicateField = Object.keys(error.keyPattern || {})[0];

//         return res.status(409).json({
//             success: false,
//             message: duplicateField
//                 ? `${duplicateField} already exists.`
//                 : "A record with the same information already exists.",
//         });
//     }

//     // JWT
//     if (error.name === "JsonWebTokenError") {
//         return res.status(401).json({
//             success: false,
//             message: "Invalid authentication token.",
//         });
//     }

//     if (error.name === "TokenExpiredError") {
//         return res.status(401).json({
//             success: false,
//             message: "Authentication token has expired.",
//         });
//     }

//     // Default
//     const statusCode = error.statusCode || error.status || 500;

//     return res.status(statusCode).json({
//         success: false,
//         message:
//             process.env.NODE_ENV === "production"
//                 ? "Something went wrong on the server."
//                 : error.message || "Internal server error.",
//     });
// });

// // ============================================================
// // EXPORT
// // ============================================================

// export default app;