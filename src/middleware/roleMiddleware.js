// backend/src/middleware/roleMiddleware.js

/*
|--------------------------------------------------------------------------
| ROLE MIDDLEWARE
|--------------------------------------------------------------------------
|
| Available roles:
|
| - superadmin
| - admin
| - auditor
|
|--------------------------------------------------------------------------
*/

/*
|--------------------------------------------------------------------------
| AUTHORIZE
|--------------------------------------------------------------------------
|
| Usage:
|
| authorize("superadmin", "admin")
|
*/

export const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    try {
      /*
       * Authentication must happen first.
       */
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message:
            "Authentication required. Please log in.",
        });
      }

      /*
       * Make sure user has a role.
       */
      const currentRole = String(
        req.user.role || req.user.userRole || req.auth?.role || ""
      ).trim().toLowerCase();

      if (!currentRole) {
        return res.status(403).json({
          success: false,
          message:
            "Your account does not have a valid role.",
        });
      }

      /*
       * Make sure middleware was configured
       * with at least one role.
       */
      if (
        !Array.isArray(allowedRoles) ||
        allowedRoles.length === 0
      ) {
        console.error(
          "authorize() was called without allowed roles."
        );

        return res.status(500).json({
          success: false,
          message:
            "Authorization configuration error.",
        });
      }

      /*
       * Check role.
       */
      const normalizedAllowedRoles = allowedRoles.map((role) =>
        String(role).trim().toLowerCase()
      );

      if (!normalizedAllowedRoles.includes(currentRole)) {
        return res.status(403).json({
          success: false,
          message:
            "You do not have permission to access this resource.",
        });
      }

      next();
    } catch (error) {
      console.error(
        "Role middleware error:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Authorization failed.",
      });
    }
  };
};

/*
|--------------------------------------------------------------------------
| SUPERADMIN ONLY
|--------------------------------------------------------------------------
*/

export const superadminOnly = (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message:
          "Authentication required. Please log in.",
      });
    }

    if (
      req.user.role !==
      "superadmin"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Superadmin access required.",
      });
    }

    next();
  } catch (error) {
    console.error(
      "Superadmin middleware error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Authorization failed.",
    });
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN OR SUPERADMIN
|--------------------------------------------------------------------------
|
| This is the middleware your existing userRoutes.js
| is currently expecting.
|
*/

export const adminOrSuperAdmin = (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message:
          "Authentication required. Please log in.",
      });
    }

    if (
      ![
        "superadmin",
        "admin",
      ].includes(
        req.user.role
      )
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Administrator access required.",
      });
    }

    next();
  } catch (error) {
    console.error(
      "Admin authorization error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Authorization failed.",
    });
  }
};

/*
|--------------------------------------------------------------------------
| ADMIN ONLY
|--------------------------------------------------------------------------
|
| Same access level as adminOrSuperAdmin.
| Kept as a separate helper so both naming styles
| can be used throughout the project.
|
*/

export const adminOnly = (
  req,
  res,
  next
) => {
  return adminOrSuperAdmin(
    req,
    res,
    next
  );
};

/*
|--------------------------------------------------------------------------
| AUDITOR ONLY
|--------------------------------------------------------------------------
*/

export const auditorOnly = (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message:
          "Authentication required. Please log in.",
      });
    }

    if (
      req.user.role !==
      "auditor"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Auditor access required.",
      });
    }

    next();
  } catch (error) {
    console.error(
      "Auditor middleware error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Authorization failed.",
    });
  }
};

/*
|--------------------------------------------------------------------------
| STAFF ONLY
|--------------------------------------------------------------------------
|
| Allows all authenticated BizzCheck staff:
|
| - superadmin
| - admin
| - auditor
|
*/

export const staffOnly = (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message:
          "Authentication required. Please log in.",
      });
    }

    if (
      ![
        "superadmin",
        "admin",
        "auditor",
      ].includes(
        req.user.role
      )
    ) {
      return res.status(403).json({
        success: false,
        message:
          "Staff access required.",
      });
    }

    next();
  } catch (error) {
    console.error(
      "Staff middleware error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Authorization failed.",
    });
  }
};

/*
|--------------------------------------------------------------------------
| ROLE CHECK HELPERS
|--------------------------------------------------------------------------
*/

/*
 * Is Superadmin?
 */
export const isSuperadmin = (
  req
) => {
  return Boolean(
    req.user &&
      req.user.role ===
        "superadmin"
  );
};

/*
 * Is Admin or Superadmin?
 */
export const isAdmin = (
  req
) => {
  return Boolean(
    req.user &&
      [
        "superadmin",
        "admin",
      ].includes(
        req.user.role
      )
  );
};

/*
 * Is Auditor?
 */
export const isAuditor = (
  req
) => {
  return Boolean(
    req.user &&
      req.user.role ===
        "auditor"
  );
};

/*
 * Is any BizzCheck staff?
 */
export const isStaff = (
  req
) => {
  return Boolean(
    req.user &&
      [
        "superadmin",
        "admin",
        "auditor",
      ].includes(
        req.user.role
      )
  );
};

/*
|--------------------------------------------------------------------------
| DEFAULT EXPORT
|--------------------------------------------------------------------------
*/

export default authorize;
