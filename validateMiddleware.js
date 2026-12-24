/**
 --Validation Middleware
 --Input validation using Joi/Zod-style validation patterns
 */
import createError from 'http-errors';

/**
 --Validation middleware factory
 --Validates request body against a schema
 --@param {Object} schema - Validation schema with custom validation logic
 --@returns {Function} Express middleware
 */
export const validate = (schema) => {
  return (req, res, next) => {
    const errors = [];

    // Validate each field based on schema rules
    if (schema.body) {
      Object.keys(schema.body).forEach((field) => {
        const rules = schema.body[field];
        const value = req.body[field];

        // Required validation
        if (rules.required && (value === undefined || value === null || value === '')) {
          errors.push(`${field} is required`);
        }

        // Skip further validation if value is not provided and not required
        if (value === undefined || value === null || value === '') {
          return;
        }

        // String validation
        if (rules.type === 'string') {
          if (typeof value !== 'string') {
            errors.push(`${field} must be a string`);
          } else {
            if (rules.minlength && value.length < rules.minlength) {
              errors.push(`${field} must be at least ${rules.minlength} characters`);
            }
            if (rules.maxlength && value.length > rules.maxlength) {
              errors.push(`${field} cannot exceed ${rules.maxlength} characters`);
            }
            if (rules.email && !/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})?$/.test(value)) {
              errors.push(`${field} must be a valid email`);
            }
            if (rules.match && !rules.match.test(value)) {
              errors.push(`${field} format is invalid`);
            }
            if (rules.enum && !rules.enum.includes(value)) {
              errors.push(`${field} must be one of: ${rules.enum.join(', ')}`);
            }
          }
        }

        // Number validation
        if (rules.type === 'number') {
          if (typeof value !== 'number' || isNaN(value)) {
            errors.push(`${field} must be a number`);
          } else {
            if (rules.min !== undefined && value < rules.min) {
              errors.push(`${field} must be at least ${rules.min}`);
            }
            if (rules.max !== undefined && value > rules.max) {
              errors.push(`${field} cannot exceed ${rules.max}`);
            }
          }
        }

        // Enum validation
        if (rules.enum && typeof value === 'string' && !rules.enum.includes(value)) {
          errors.push(`${field} must be one of: ${rules.enum.join(', ')}`);
        }
      });
    }

    // Validate query parameters
    if (schema.query) {
      Object.keys(schema.query).forEach((field) => {
        const rules = schema.query[field];
        const value = req.query[field];

        if (rules.required && !value) {
          errors.push(`${field} query parameter is required`);
        }
      });
    }

    // Validate params
    if (schema.params) {
      Object.keys(schema.params).forEach((field) => {
        const rules = schema.params[field];
        const value = req.params[field];

        if (rules.required && !value) {
          errors.push(`${field} param is required`);
        }
      });
    }

    // Return errors if any
    if (errors.length > 0) {
      return next(createError(400, 'Validation Error:', { errors }));
    }

    next();
  };
};

/**
 -- Password strength validator
 -- Checks for minimum password requirements
 -- @param {string} password - Password to validate
 -- @returns {Object} Validation result with errors
 */
export const validatePasswordStrength = (password) => {
  const errors = [];

  if (!password || password.length < 8) {
    errors.push('Password must be at least 8 characters long');
  }
  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  }
  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  }
  if (!/\d/.test(password)) {
    errors.push('Password must contain at least one number');
  }
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    errors.push('Password must contain at least one special character');
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
};

/**
 -- Sanitize input helper
 -- Removes potentially dangerous characters from input
 -- @param {string} input - Input string to sanitize
 -- @returns {string} Sanitized string
 */
export const sanitizeInput = (input) => {
  if (typeof input !== 'string') return input;
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+="[^"]*"/gi, '');
};