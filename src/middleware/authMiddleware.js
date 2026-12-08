// backend/src/middleware/authMiddleware.js

import jwt from "jsonwebtoken";

import User from "../models/User.js";

/*
|--------------------------------------------------------------------------
| PROTECT
|--------------------------------------------------------------------------
| 
| Verifies the JWT token and loads the authenticated user.
|
| Expected header:
|
| Authorization: Bearer <token>
|
*/

export const protect = async (req, res, next) => {
  try {
    let token = null;

    /*
     * Get Authorization header
     */
    const authHeader =
      req.headers.authorization;

    if (
      authHeader &&
      authHeader.startsWith("Bearer ")
    ) {
      token = authHeader.split(" ")[1];
    }

    /*
     * Optional cookie support
     *
     * This allows the middleware to work if you later
     * decide to store the JWT in an HTTP-only cookie.
     */
    if (
      !token &&
      req.cookies &&
      req.cookies.token
    ) {
      token = req.cookies.token;
    }

    /*
     * No token
     */
    if (!token) {
      return res.status(401).json({
        success: false,
        message:
          "Authentication required. Please log in.",
        code: "AUTH_REQUIRED",
      });
    }

    /*
     * Verify JWT
     */
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    /*
     * Support different JWT payload formats
     */
    const userId =
      decoded.id ||
      decoded._id ||
      decoded.userId;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message:
          "Invalid authentication token.",
        code: "INVALID_TOKEN",
      });
    }

    /*
     * Get current user from database
     *
     * We intentionally fetch the user every request instead
     * of trusting the role stored inside the JWT.
     *
     * This means if an admin is changed to auditor,
     * blocked, or deactivated, the new status takes effect
     * without waiting for the old token to expire.
     */
    const user = await User.findOne({
      _id: userId,
      isDeleted: {
        $ne: true,
      },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message:
          "User account no longer exists.",
        code: "USER_NOT_FOUND",
      });
    }

    /*
     * Account status
     */
    if (user.status === "inactive") {
      return res.status(403).json({
        success: false,
        message:
          "Your account is inactive. Please contact an administrator.",
        code: "ACCOUNT_INACTIVE",
      });
    }

    if (user.status === "blocked") {
      return res.status(403).json({
        success: false,
        message:
          "Your account has been blocked. Please contact an administrator.",
        code: "ACCOUNT_BLOCKED",
      });
    }

    /*
     * Validate role
     */
    const allowedRoles = [
      "superadmin",
      "admin",
      "auditor",
      "user",
    ];

    const normalizedRole = String(
      user.role || user.userRole || ""
    ).trim().toLowerCase();

    if (!allowedRoles.includes(normalizedRole)) {
      return res.status(403).json({
        success: false,
        message:
          "Your account does not have a valid system role.",
      });
    }

    /*
     * Attach authenticated user
     */
    req.user = user;

    /*
     * Attach auth information
     *
     * Useful for controllers and activity logging.
     */
    req.auth = {
      userId: user._id,
      role: normalizedRole,
      email: user.email,
      name: user.name,
    };

    next();
  } catch (error) {
    console.error(
      "Authentication middleware error:",
      error
    );

    /*
     * Expired token
     */
    if (
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({
        success: false,
        message:
          "Your session has expired. Please log in again.",
        code: "TOKEN_EXPIRED",
      });
    }

    /*
     * Invalid token
     */
    if (
      error.name === "JsonWebTokenError"
    ) {
      return res.status(401).json({
        success: false,
        message:
          "Invalid authentication token. Please log in again.",
        code: "INVALID_TOKEN",
      });
    }

    /*
     * Default authentication error
     */
    return res.status(401).json({
      success: false,
      message:
        "Authentication failed. Please log in again.",
        code: "INVALID_TOKEN",
    });
  }
};

/*
|--------------------------------------------------------------------------
| OPTIONAL PROTECT
|--------------------------------------------------------------------------
|
| Authentication is attempted if a token exists.
| If no token exists, the request continues normally.
|
| Useful for public pages where the response can change
| depending on whether a user is logged in.
|
*/



export const optionalProtect = async (req, res, next) => {
  try {
    let token = null;

    const authHeader = req.headers.authorization;

    if (authHeader?.startsWith("Bearer ")) {
      token = authHeader.split(" ")[1];
    }

    if (!token && req.cookies?.token) {
      token = req.cookies.token;
    }

    if (!token) {
      req.user = null;
      req.auth = null;
      return next();
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const userId = decoded.id || decoded._id || decoded.userId;

    if (!userId) {
      req.user = null;
      req.auth = null;
      return next();
    }

    const user = await User.findOne({
      _id: userId,
      isDeleted: { $ne: true },
    });

    if (
      !user ||
      user.status === "inactive" ||
      user.status === "blocked"
    ) {
      req.user = null;
      req.auth = null;
      return next();
    }

    const allowedRoles = ["superadmin", "admin", "auditor", "user"];

    const normalizedRole = String(
      user.role || user.userRole || ""
    ).trim().toLowerCase();

    if (!allowedRoles.includes(normalizedRole)) {
      req.user = null;
      req.auth = null;
      return next();
    }

    req.user = user;

    req.auth = {
      userId: user._id,
      role: normalizedRole,
      email: user.email,
      name: user.name,
    };

    return next();
  } catch (error) {
    req.user = null;
    req.auth = null;
    return next();
  }
};



// export const optionalProtect = async (
//   req,
//   res,
//   next
// ) => {
//   try {
//     let token = null;

//     /*
//      * Authorization header
//      */
//     const authHeader =
//       req.headers.authorization;

//     if (
//       authHeader &&
//       authHeader.startsWith("Bearer ")
//     ) {
//       token = authHeader.split(" ")[1];
//     }

//     /*
//      * Cookie fallback
//      */
//     if (
//       !token &&
//       req.cookies &&
//       req.cookies.token
//     ) {
//       token = req.cookies.token;
//     }

//     /*
//      * No token
//      *
//      * Continue as a public request.
//      */
//     if (!token) {
//       req.user = null;
//       req.auth = null;

//       return next();
//     }

//     /*
//      * Verify token
//      */
//     const decoded = jwt.verify(
//       token,
//       process.env.JWT_SECRET
//     );

//     const userId =
//       decoded.id ||
//       decoded._id ||
//       decoded.userId;

//     if (!userId) {
//       req.user = null;
//       req.auth = null;

//       return next();
//     }

//     /*
//      * Load current user
//      */
//     const user = await User.findOne({
//       _id: userId,
//       isDeleted: {
//         $ne: true,
//       },
//     });

//     /*
//      * If user doesn't exist or is inactive/blocked,
//      * treat request as unauthenticated.
//      */
//     if (
//       !user ||
//       user.status === "inactive" ||
//       user.status === "blocked"
//     ) {
//       req.user = null;
//       req.auth = null;

//       return next();
//     }

//     /*
//      * Validate role
//      */
//     const allowedRoles = [
//       "superadmin",
//       "admin",
//       "auditor",
//     ];

//     if (
//       !allowedRoles.includes(user.role)
//     ) {
//       req.user = null;
//       req.auth = null;

//       return next();
//     }

//     /*
//      * Attach user
//      */
//     req.user = user;

//     req.auth = {
//       userId: user._id,
//       role: normalizedRole,
//       email: user.email,
//       name: user.name,
//     };

//     next();
//   } catch (error) {
//     /*
//      * Optional authentication should never block
//      * a public request because of an invalid token.
//      */
//     req.user = null;
//     req.auth = null;

//     next();
//   }
// };



/*
|--------------------------------------------------------------------------
| AUTHORIZE
|--------------------------------------------------------------------------
|
| Restricts access to specific user roles.
|
| Usage:
|
| router.get("/", protect, authorize("superadmin", "admin"), controller);
|
*/

export const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required. Please log in.",
        code: "AUTH_REQUIRED",
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to perform this action.",
      });
    }

    next();
  };
};

export default protect;