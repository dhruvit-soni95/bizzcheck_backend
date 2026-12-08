// backend/src/middleware/validationMiddleware.js

/*
|--------------------------------------------------------------------------
| VALIDATION MIDDLEWARE
|--------------------------------------------------------------------------
|
| This middleware provides reusable validation helpers for:
|
| - request body
| - query parameters
| - route parameters
| - required fields
| - email
| - phone
| - MongoDB ObjectId
| - pagination
| - dates
| - enums
| - strings
| - numbers
|
|--------------------------------------------------------------------------
*/

/*
|--------------------------------------------------------------------------
| CREATE VALIDATION ERROR
|--------------------------------------------------------------------------
*/

export const createValidationError = (
  message,
  errors = []
) => {
  const error = new Error(
    message || "Validation failed."
  );

  error.statusCode = 400;
  error.name = "ValidationError";

  error.errors = errors;

  return error;
};

/*
|--------------------------------------------------------------------------
| VALIDATE REQUEST
|--------------------------------------------------------------------------
|
| Example:
|
| router.post(
|   "/",
|   validateBody({
|     email: {
|       required: true,
|       type: "email",
|     },
|   }),
|   controller
| );
|
*/

export const validateRequest = (
  validator
) => {
  return async (
    req,
    res,
    next
  ) => {
    try {
      if (
        typeof validator !==
        "function"
      ) {
        return res.status(500).json({
          success: false,
          message:
            "Validation configuration error.",
        });
      }

      const result =
        await validator({
          body: req.body,
          query: req.query,
          params: req.params,
          headers: req.headers,
          user: req.user,
          request: req,
        });

      /*
       * Validator returned errors
       */
      if (
        result &&
        result.success === false
      ) {
        return res.status(400).json({
          success: false,
          message:
            result.message ||
            "Validation failed.",
          errors:
            result.errors || [],
        });
      }

      /*
       * Validator returned transformed data
       */
      if (
        result &&
        result.data
      ) {
        if (
          result.data.body
        ) {
          req.body =
            result.data.body;
        }

        if (
          result.data.query
        ) {
          req.query =
            result.data.query;
        }

        if (
          result.data.params
        ) {
          req.params =
            result.data.params;
        }
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

/*
|--------------------------------------------------------------------------
| VALIDATE BODY
|--------------------------------------------------------------------------
*/

export const validateBody = (
  rules
) => {
  return (
    req,
    res,
    next
  ) => {
    const errors =
      validateObject(
        req.body || {},
        rules
      );

    if (
      errors.length > 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Request validation failed.",
        errors,
      });
    }

    next();
  };
};

/*
|--------------------------------------------------------------------------
| VALIDATE QUERY
|--------------------------------------------------------------------------
*/

export const validateQuery = (
  rules
) => {
  return (
    req,
    res,
    next
  ) => {
    const errors =
      validateObject(
        req.query || {},
        rules
      );

    if (
      errors.length > 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Query validation failed.",
        errors,
      });
    }

    next();
  };
};

/*
|--------------------------------------------------------------------------
| VALIDATE PARAMS
|--------------------------------------------------------------------------
*/

export const validateParams = (
  rules
) => {
  return (
    req,
    res,
    next
  ) => {
    const errors =
      validateObject(
        req.params || {},
        rules
      );

    if (
      errors.length > 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Parameter validation failed.",
        errors,
      });
    }

    next();
  };
};

/*
|--------------------------------------------------------------------------
| VALIDATE OBJECT
|--------------------------------------------------------------------------
*/

export const validateObject = (
  data,
  rules
) => {
  const errors = [];

  if (
    !data ||
    typeof data !==
      "object"
  ) {
    return [
      {
        field: "_root",
        message:
          "Invalid request data.",
      },
    ];
  }

  Object.entries(
    rules || {}
  ).forEach(
    ([
      field,
      rule,
    ]) => {
      const value =
        data[field];

      const fieldErrors =
        validateField(
          field,
          value,
          rule,
          data
        );

      errors.push(
        ...fieldErrors
      );
    }
  );

  return errors;
};

/*
|--------------------------------------------------------------------------
| VALIDATE FIELD
|--------------------------------------------------------------------------
*/

export const validateField = (
  field,
  value,
  rule = {},
  data = {}
) => {
  const errors = [];

  /*
   * Required
   */
  if (
    rule.required &&
    isEmpty(value)
  ) {
    errors.push({
      field,
      message:
        rule.requiredMessage ||
        `${field} is required.`,
    });

    return errors;
  }

  /*
   * Optional empty field
   */
  if (
    isEmpty(value) &&
    !rule.required
  ) {
    return errors;
  }

  /*
   * Type
   */
  if (
    rule.type
  ) {
    const typeError =
      validateType(
        field,
        value,
        rule.type
      );

    if (typeError) {
      errors.push(
        typeError
      );

      return errors;
    }
  }

  /*
   * String
   */
  if (
    typeof value ===
    "string"
  ) {
    const trimmed =
      value.trim();

    /*
     * Minimum length
     */
    if (
      rule.minLength !==
        undefined &&
      trimmed.length <
        rule.minLength
    ) {
      errors.push({
        field,
        message:
          rule.minLengthMessage ||
          `${field} must be at least ${rule.minLength} characters.`,
      });
    }

    /*
     * Maximum length
     */
    if (
      rule.maxLength !==
        undefined &&
      trimmed.length >
        rule.maxLength
    ) {
      errors.push({
        field,
        message:
          rule.maxLengthMessage ||
          `${field} must not exceed ${rule.maxLength} characters.`,
      });
    }

    /*
     * Pattern
     */
    if (
      rule.pattern &&
      !rule.pattern.test(
        trimmed
      )
    ) {
      errors.push({
        field,
        message:
          rule.patternMessage ||
          `${field} has an invalid format.`,
      });
    }
  }

  /*
   * Number
   */
  if (
    typeof value ===
    "number"
  ) {
    if (
      rule.min !==
        undefined &&
      value < rule.min
    ) {
      errors.push({
        field,
        message:
          rule.minMessage ||
          `${field} must be at least ${rule.min}.`,
      });
    }

    if (
      rule.max !==
        undefined &&
      value > rule.max
    ) {
      errors.push({
        field,
        message:
          rule.maxMessage ||
          `${field} must not exceed ${rule.max}.`,
      });
    }
  }

  /*
   * Array
   */
  if (
    Array.isArray(value)
  ) {
    if (
      rule.minItems !==
        undefined &&
      value.length <
        rule.minItems
    ) {
      errors.push({
        field,
        message:
          rule.minItemsMessage ||
          `${field} must contain at least ${rule.minItems} item(s).`,
      });
    }

    if (
      rule.maxItems !==
        undefined &&
      value.length >
        rule.maxItems
    ) {
      errors.push({
        field,
        message:
          rule.maxItemsMessage ||
          `${field} must contain no more than ${rule.maxItems} item(s).`,
      });
    }
  }

  /*
   * Enum
   */
  if (
    rule.enum &&
    Array.isArray(
      rule.enum
    )
  ) {
    if (
      !rule.enum.includes(
        value
      )
    ) {
      errors.push({
        field,
        message:
          rule.enumMessage ||
          `${field} must be one of: ${rule.enum.join(", ")}.`,
      });
    }
  }

  /*
   * Custom validation
   */
  if (
    typeof rule.validate ===
    "function"
  ) {
    const result =
      rule.validate(
        value,
        data
      );

    if (
      result !== true
    ) {
      errors.push({
        field,
        message:
          typeof result ===
          "string"
            ? result
            : rule.validateMessage ||
              `${field} is invalid.`,
      });
    }
  }

  return errors;
};

/*
|--------------------------------------------------------------------------
| TYPE VALIDATION
|--------------------------------------------------------------------------
*/

export const validateType = (
  field,
  value,
  type
) => {
  switch (type) {
    case "string":
      if (
        typeof value !==
        "string"
      ) {
        return {
          field,
          message:
            `${field} must be a string.`,
        };
      }
      break;

    case "number":
      if (
        typeof value !==
          "number" ||
        Number.isNaN(value)
      ) {
        return {
          field,
          message:
            `${field} must be a valid number.`,
        };
      }
      break;

    case "integer":
      if (
        !Number.isInteger(
          value
        )
      ) {
        return {
          field,
          message:
            `${field} must be an integer.`,
        };
      }
      break;

    case "boolean":
      if (
        typeof value !==
        "boolean"
      ) {
        return {
          field,
          message:
            `${field} must be true or false.`,
        };
      }
      break;

    case "array":
      if (
        !Array.isArray(value)
      ) {
        return {
          field,
          message:
            `${field} must be an array.`,
        };
      }
      break;

    case "object":
      if (
        typeof value !==
          "object" ||
        value === null ||
        Array.isArray(value)
      ) {
        return {
          field,
          message:
            `${field} must be an object.`,
        };
      }
      break;

    case "email":
      if (
        !isValidEmail(value)
      ) {
        return {
          field,
          message:
            "Please provide a valid email address.",
        };
      }
      break;

    case "phone":
      if (
        !isValidPhone(value)
      ) {
        return {
          field,
          message:
            "Please provide a valid phone number.",
        };
      }
      break;

    case "objectId":
      if (
        !isValidObjectId(
          value
        )
      ) {
        return {
          field,
          message:
            `${field} must be a valid ID.`,
        };
      }
      break;

    case "date":
      if (
        !isValidDate(value)
      ) {
        return {
          field,
          message:
            `${field} must be a valid date.`,
        };
      }
      break;

    case "url":
      if (
        !isValidUrl(value)
      ) {
        return {
          field,
          message:
            `${field} must be a valid URL.`,
        };
      }
      break;

    default:
      return null;
  }

  return null;
};

/*
|--------------------------------------------------------------------------
| REQUIRED FIELDS
|--------------------------------------------------------------------------
*/

export const requireFields = (
  fields
) => {
  return (
    req,
    res,
    next
  ) => {
    const errors = [];

    fields.forEach(
      (field) => {
        if (
          isEmpty(
            req.body?.[
              field
            ]
          )
        ) {
          errors.push({
            field,
            message:
              `${field} is required.`,
          });
        }
      }
    );

    if (
      errors.length > 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Required fields are missing.",
        errors,
      });
    }

    next();
  };
};

/*
|--------------------------------------------------------------------------
| EMAIL VALIDATION
|--------------------------------------------------------------------------
*/

export const validateEmail =
  (
    field = "email"
  ) => {
    return (
      req,
      res,
      next
    ) => {
      const value =
        req.body?.[
          field
        ];

      if (
        !isValidEmail(value)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Please provide a valid email address.",
          field,
        });
      }

      next();
    };
  };

/*
|--------------------------------------------------------------------------
| PHONE VALIDATION
|--------------------------------------------------------------------------
*/

export const validatePhone =
  (
    field = "phone"
  ) => {
    return (
      req,
      res,
      next
    ) => {
      const value =
        req.body?.[
          field
        ];

      if (
        !isValidPhone(value)
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Please provide a valid phone number.",
          field,
        });
      }

      next();
    };
  };

/*
|--------------------------------------------------------------------------
| OBJECT ID VALIDATION
|--------------------------------------------------------------------------
*/

export const validateObjectIdParam =
  (
    paramName = "id"
  ) => {
    return (
      req,
      res,
      next
    ) => {
      const value =
        req.params?.[
          paramName
        ];

      if (
        !isValidObjectId(value)
      ) {
        return res.status(400).json({
          success: false,
          message:
            `Invalid ${paramName}.`,
          field:
            paramName,
        });
      }

      next();
    };
  };

/*
|--------------------------------------------------------------------------
| ENUM VALIDATION
|--------------------------------------------------------------------------
*/

export const validateEnum = (
  field,
  values,
  location = "body"
) => {
  return (
    req,
    res,
    next
  ) => {
    const source =
      req[
        location
      ] || {};

    const value =
      source[field];

    if (
      !values.includes(
        value
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          `${field} must be one of: ${values.join(", ")}.`,
        field,
        allowedValues:
          values,
      });
    }

    next();
  };
};

/*
|--------------------------------------------------------------------------
| PAGINATION VALIDATION
|--------------------------------------------------------------------------
|
| Adds normalized pagination values:
|
| req.pagination = {
|   page,
|   limit,
|   skip
| }
|
*/

export const validatePagination = (
  options = {}
) => {
  const defaultPage =
    options.defaultPage ||
    1;

  const defaultLimit =
    options.defaultLimit ||
    20;

  const maxLimit =
    options.maxLimit ||
    100;

  return (
    req,
    res,
    next
  ) => {
    let page = parseInt(
      req.query?.page,
      10
    );

    let limit = parseInt(
      req.query?.limit,
      10
    );

    if (
      Number.isNaN(page) ||
      page < 1
    ) {
      page =
        defaultPage;
    }

    if (
      Number.isNaN(limit) ||
      limit < 1
    ) {
      limit =
        defaultLimit;
    }

    if (
      limit > maxLimit
    ) {
      limit =
        maxLimit;
    }

    req.pagination = {
      page,
      limit,
      skip:
        (page - 1) *
        limit,
    };

    next();
  };
};

/*
|--------------------------------------------------------------------------
| DATE RANGE VALIDATION
|--------------------------------------------------------------------------
*/

export const validateDateRange = (
  startField = "startDate",
  endField = "endDate"
) => {
  return (
    req,
    res,
    next
  ) => {
    const start =
      req.query?.[
        startField
      ] ||
      req.body?.[
        startField
      ];

    const end =
      req.query?.[
        endField
      ] ||
      req.body?.[
        endField
      ];

    if (
      start &&
      !isValidDate(start)
    ) {
      return res.status(400).json({
        success: false,
        message:
          `${startField} must be a valid date.`,
      });
    }

    if (
      end &&
      !isValidDate(end)
    ) {
      return res.status(400).json({
        success: false,
        message:
          `${endField} must be a valid date.`,
      });
    }

    if (
      start &&
      end
    ) {
      const startDate =
        new Date(start);

      const endDate =
        new Date(end);

      if (
        startDate >
        endDate
      ) {
        return res.status(400).json({
          success: false,
          message:
            `${startField} cannot be after ${endField}.`,
        });
      }
    }

    next();
  };
};

/*
|--------------------------------------------------------------------------
| SANITIZE STRING
|--------------------------------------------------------------------------
*/

export const sanitizeString =
  (
    field,
    location = "body"
  ) => {
    return (
      req,
      res,
      next
    ) => {
      const source =
        req[
          location
        ];

      if (
        source &&
        typeof source[
          field
        ] === "string"
      ) {
        source[field] =
          source[field]
            .trim()
            .replace(
              /\s+/g,
              " "
            );
      }

      next();
    };
  };

/*
|--------------------------------------------------------------------------
| SANITIZE EMAIL
|--------------------------------------------------------------------------
*/

export const sanitizeEmail =
  (
    field = "email"
  ) => {
    return (
      req,
      res,
      next
    ) => {
      if (
        req.body &&
        typeof req.body[
          field
        ] === "string"
      ) {
        req.body[field] =
          req.body[field]
            .trim()
            .toLowerCase();
      }

      next();
    };
  };

/*
|--------------------------------------------------------------------------
| VALIDATION HELPERS
|--------------------------------------------------------------------------
*/

export const isEmpty = (
  value
) => {
  if (
    value === null ||
    value === undefined
  ) {
    return true;
  }

  if (
    typeof value ===
    "string"
  ) {
    return (
      value.trim()
        .length === 0
    );
  }

  if (
    Array.isArray(value)
  ) {
    return (
      value.length === 0
    );
  }

  return false;
};

export const isValidEmail = (
  value
) => {
  if (
    typeof value !==
    "string"
  ) {
    return false;
  }

  const email =
    value.trim();

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    email
  );
};

export const isValidPhone = (
  value
) => {
  if (
    typeof value !==
    "string" &&
    typeof value !==
    "number"
  ) {
    return false;
  }

  const phone =
    String(value)
      .replace(
        /[\s()-]/g,
        ""
      );

  /*
   * Supports international numbers.
   *
   * Examples:
   * +919876543210
   * 919876543210
   * 9876543210
   */
  return /^\+?[0-9]{7,15}$/.test(
    phone
  );
};

export const isValidObjectId = (
  value
) => {
  if (
    typeof value !==
    "string"
  ) {
    return false;
  }

  return /^[a-fA-F0-9]{24}$/.test(
    value
  );
};

export const isValidDate = (
  value
) => {
  if (
    value instanceof Date
  ) {
    return !Number.isNaN(
      value.getTime()
    );
  }

  if (
    typeof value !==
    "string" &&
    typeof value !==
    "number"
  ) {
    return false;
  }

  const date =
    new Date(value);

  return !Number.isNaN(
    date.getTime()
  );
};

export const isValidUrl = (
  value
) => {
  if (
    typeof value !==
    "string"
  ) {
    return false;
  }

  try {
    const url =
      new URL(value);

    return [
      "http:",
      "https:",
    ].includes(
      url.protocol
    );
  } catch {
    return false;
  }
};

/*
|--------------------------------------------------------------------------
| PASSWORD VALIDATION
|--------------------------------------------------------------------------
|
| Recommended for BizzCheck users:
|
| - Minimum 8 characters
| - At least one uppercase
| - At least one lowercase
| - At least one number
|
*/

export const isStrongPassword = (
  password
) => {
  if (
    typeof password !==
    "string"
  ) {
    return false;
  }

  if (
    password.length < 8
  ) {
    return false;
  }

  if (
    !/[A-Z]/.test(
      password
    )
  ) {
    return false;
  }

  if (
    !/[a-z]/.test(
      password
    )
  ) {
    return false;
  }

  if (
    !/[0-9]/.test(
      password
    )
  ) {
    return false;
  }

  return true;
};

export const validatePassword =
  (
    field = "password"
  ) => {
    return (
      req,
      res,
      next
    ) => {
      const password =
        req.body?.[
          field
        ];

      if (
        !isStrongPassword(
          password
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Password must contain at least 8 characters, one uppercase letter, one lowercase letter, and one number.",
          field,
        });
      }

      next();
    };
  };

/*
|--------------------------------------------------------------------------
| CONFIRM PASSWORD
|--------------------------------------------------------------------------
*/

export const validatePasswordConfirmation =
  (
    passwordField = "password",
    confirmationField = "confirmPassword"
  ) => {
    return (
      req,
      res,
      next
    ) => {
      const password =
        req.body?.[
          passwordField
        ];

      const confirmation =
        req.body?.[
          confirmationField
        ];

      if (
        password !==
        confirmation
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Passwords do not match.",
        });
      }

      next();
    };
  };

/*
|--------------------------------------------------------------------------
| EXPORT DEFAULT
|--------------------------------------------------------------------------
*/

export default {
  validateRequest,
  validateBody,
  validateQuery,
  validateParams,
  validateObject,
  validateField,
  validateType,
  requireFields,
  validateEmail,
  validatePhone,
  validateObjectIdParam,
  validateEnum,
  validatePagination,
  validateDateRange,
  sanitizeString,
  sanitizeEmail,
  validatePassword,
  validatePasswordConfirmation,
  createValidationError,
  isEmpty,
  isValidEmail,
  isValidPhone,
  isValidObjectId,
  isValidDate,
  isValidUrl,
  isStrongPassword,
};