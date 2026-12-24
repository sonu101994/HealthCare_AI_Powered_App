/*
    -- Error Handling Middleware
    -- Centralized error handling for all routes
 */
import createError from 'http-errors';

/*
    -- 404 Not Found handler
 */
export const notFound = (req, res, next) => {
  next(createError(404, `Can't find ${req.originalUrl} on this server.`));
};

/*
    -- Global error handler
    -- Handles all errors in a consistent format
 */
export const errorHandler = (err, req, res, next) => {
  // Set default values
  err.statusCode = err.statusCode || 500;
  err.status = err.status || 'error';

  // Log error in development
  if (process.env.NODE_ENV === 'development') {
    console.error('ERROR 💥', err);
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    const value = err.keyValue[field];
    err = createError(
      409,
      `Duplicate field value: ${field} '${value}' already exists.`
    );
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map(val => val.message);
    err = createError(400, 'Validation Error:', { errors: messages });
  }

  // Mongoose cast error
  if (err.name === 'CastError') {
    const field = err.path;
    const value = err.value;
    err = createError(400, `Invalid ${field}: ${value}`);
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    err = createError(401, 'Invalid token. Please login again.');
  }

  if (err.name === 'TokenExpiredError') {
    err = createError(401, 'Token expired. Please login again.');
  }

  // Send error response
  res.status(err.statusCode).json({
    status: err.status,
    message: err.message,
    // Include errors array if validation errors
    ...(err.errors && { errors: err.errors }),
  });
};

/*
    -- Async wrapper for catching async errors
    -- Wrap async route handlers to avoid try-catch blocks
    -- @param {Function} fn - Async route handler function
    -- @returns {Function} Wrapped function
 */
export const catchAsync = (fn) => {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
};

/**
    -- General error handler for file uploads
 */
export const handleUploadError = (err, req, res, next) => {
  if (err instanceof createError.HttpError) {
    return next(err);
  }

  if (err.code === 'LIMIT_FILE_SIZE') {
    return next(createError(400, 'File size is too large.'));
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return next(createError(400, 'Unexpected file field.'));
  }

  if (err.mimetype) {
    return next(createError(400, `Invalid file type: ${err.mimetype}`));
  }

  next(err);
};