// backend/src/middleware/errorMiddleware.js

/*
|--------------------------------------------------------------------------
| NOT FOUND HANDLER
|--------------------------------------------------------------------------
|
| Handles requests where no API route matches.
|
*/

export const notFound = (req, res, next) => {
  const error = new Error(
    `Route not found: ${req.method} ${req.originalUrl}`
  );

  error.statusCode = 404;

  next(error);
};

/*
|--------------------------------------------------------------------------
| GLOBAL ERROR HANDLER
|--------------------------------------------------------------------------
|
| Handles all errors passed through next(error).
|
*/

export const errorHandler = (
  error,
  req,
  res,
  next
) => {
  console.error("");
  console.error("========================================");
  console.error("             API ERROR");
  console.error("========================================");

  console.error(
    "Method:",
    req.method
  );

  console.error(
    "URL:",
    req.originalUrl
  );

  console.error(
    "User:",
    req.user
      ? {
          id: req.user._id,
          email: req.user.email,
          role: req.user.role,
        }
      : "Unauthenticated"
  );

  console.error(
    "Error:",
    error
  );

  console.error("========================================");
  console.error("");

  /*
  |--------------------------------------------------------------------------
  | CORS ERROR
  |--------------------------------------------------------------------------
  */

  if (
    error.message &&
    error.message.startsWith(
      "CORS policy blocked"
    )
  ) {
    return res.status(403).json({
      success: false,
      message:
        "CORS policy blocked this request.",
    });
  }

  /*
  |--------------------------------------------------------------------------
  | JWT ERRORS
  |--------------------------------------------------------------------------
  */

  if (
    error.name === "JsonWebTokenError"
  ) {
    return res.status(401).json({
      success: false,
      message:
        "Invalid authentication token.",
    });
  }

  if (
    error.name === "TokenExpiredError"
  ) {
    return res.status(401).json({
      success: false,
      message:
        "Your authentication token has expired. Please log in again.",
    });
  }

  /*
  |--------------------------------------------------------------------------
  | EXPRESS JSON PARSING ERROR
  |--------------------------------------------------------------------------
  */

  if (
    error instanceof SyntaxError &&
    error.status === 400 &&
    error.type === "entity.parse.failed"
  ) {
    return res.status(400).json({
      success: false,
      message:
        "Invalid JSON request body.",
    });
  }

  /*
  |--------------------------------------------------------------------------
  | PAYLOAD TOO LARGE
  |--------------------------------------------------------------------------
  */

  if (
    error.type === "entity.too.large"
  ) {
    return res.status(413).json({
      success: false,
      message:
        "Request payload is too large.",
    });
  }

  /*
  |--------------------------------------------------------------------------
  | MONGOOSE VALIDATION ERROR
  |--------------------------------------------------------------------------
  */

  if (
    error.name === "ValidationError"
  ) {
    const messages = Object.values(
      error.errors || {}
    ).map(
      (item) => item.message
    );

    return res.status(400).json({
      success: false,
      message:
        messages.length > 0
          ? messages.join(", ")
          : "Validation failed.",
      errors: error.errors,
    });
  }

  /*
  |--------------------------------------------------------------------------
  | MONGOOSE CAST ERROR
  |--------------------------------------------------------------------------
  |
  | Usually happens when an invalid MongoDB ObjectId
  | is passed in a URL.
  |
  */

  if (
    error.name === "CastError"
  ) {
    return res.status(400).json({
      success: false,
      message:
        `Invalid ${error.path || "ID"} value.`,
    });
  }

  /*
  |--------------------------------------------------------------------------
  | MONGOOSE DUPLICATE KEY ERROR
  |--------------------------------------------------------------------------
  */

  if (
    error.code === 11000
  ) {
    const duplicateFields =
      Object.keys(
        error.keyPattern || {}
      );

    const duplicateField =
      duplicateFields[0];

    let message =
      "A record with the same information already exists.";

    if (duplicateField) {
      message =
        `${duplicateField} already exists.`;
    }

    return res.status(409).json({
      success: false,
      message,
      field: duplicateField || null,
    });
  }

  /*
  |--------------------------------------------------------------------------
  | MONGOOSE DOCUMENT NOT FOUND
  |--------------------------------------------------------------------------
  */

  if (
    error.name === "DocumentNotFoundError"
  ) {
    return res.status(404).json({
      success: false,
      message:
        "The requested record was not found.",
    });
  }

  /*
  |--------------------------------------------------------------------------
  | VALIDATION / BUSINESS ERROR
  |--------------------------------------------------------------------------
  |
  | Controllers can create errors like:
  |
  | const error = new Error("Restaurant not found");
  | error.statusCode = 404;
  | next(error);
  |
  */

  const statusCode =
    error.statusCode ||
    error.status ||
    500;

  /*
  |--------------------------------------------------------------------------
  | SAFE MESSAGE
  |--------------------------------------------------------------------------
  */

  const isProduction =
    process.env.NODE_ENV ===
    "production";

  const message =
    isProduction &&
    statusCode >= 500
      ? "Something went wrong on the server."
      : error.message ||
        "Internal server error.";

  /*
  |--------------------------------------------------------------------------
  | RESPONSE
  |--------------------------------------------------------------------------
  */

  const response = {
    success: false,
    message,
  };

  /*
  |--------------------------------------------------------------------------
  | DEVELOPMENT DETAILS
  |--------------------------------------------------------------------------
  |
  | Don't expose stack traces in production.
  |
  */

  if (!isProduction) {
    response.error = {
      name: error.name,
      stack: error.stack,
    };
  }

  /*
  |--------------------------------------------------------------------------
  | VALIDATION DETAILS
  |--------------------------------------------------------------------------
  */

  if (
    error.errors &&
    error.name === "ValidationError"
  ) {
    response.errors = error.errors;
  }

  /*
  |--------------------------------------------------------------------------
  | CUSTOM ERROR CODE
  |--------------------------------------------------------------------------
  */

  if (error.code && error.code !== 11000) {
    response.code = error.code;
  }

  return res.status(statusCode).json(
    response
  );
};

/*
|--------------------------------------------------------------------------
| ASYNC ERROR WRAPPER
|--------------------------------------------------------------------------
|
| Express 4 does not automatically catch rejected
| promises from async route handlers.
|
| Use:
|
| router.get(
|   "/",
|   asyncHandler(controller)
| );
|
*/

export const asyncHandler = (
 controller
) => {
  return (req, res, next) => {
    Promise.resolve(
      controller(req, res, next)
    ).catch(next);
  };
};

/*
|--------------------------------------------------------------------------
| DEFAULT EXPORT
|--------------------------------------------------------------------------
*/

export default errorHandler;