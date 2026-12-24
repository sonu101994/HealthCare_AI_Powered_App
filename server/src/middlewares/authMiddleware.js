/*
    --Authentication Middleware
    --JWT-based authentication with token refresh support
 */
import jwt from "jsonwebtoken";
import User from "../models/User";
import createError from "http-errors";

/*
    -- Protect routes - requires valid JWT token
    -- @param {Object} req - Express request object
    -- @param {Object} res - Express response object
    -- @param {Function} next - Express next function
 */
export const protect = async (req, res, next) => {
    try {
        let token;

        // Check for token in cookies (preferred for security)
        if (req.cookies && req.cookies.jwt) {
            token = req.cookies.jwt;
        }
        // Check for token in Authorization header
        else if (
            req.headers.authorization &&
            req.headers.authorization.startsWith('Bearer')
        ) {
            token = req.headers.authorization.split(' ')[1];
        }

        if (!token) {
            return next(
                createError(401, 'You are not logged in! Please login to access this resource.')
            );
        }

        // Verify token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // Check if user still exists
        const currentUser = await User.findById(decoded.id).select('+password');
        if (!currentUser) {
            return next(
                createError(401, 'The user belonging to this token no longer exists.')
            );
        }

        // Check if user is active
        if (!currentUser.isActive) {
            return next(createError(401, 'Your account has been deactivated. Please contact support.'));
        }

        // Grant access to protected route
        req.user = currentUser;
        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError') {
            return next(createError(401, 'Invalid token. Please login again.'));
        }
        if (error.name === 'TokenExpiredError') {
            return next(createError(401, 'Your token has expired. Please login again.'));
        }
        next(error);
    }
};

/**
    --Role-based access control middleware
    --@param {...String} roles - Array of allowed roles
    --@returns {Function} Middleware function
 */
export const restrictTo = (...roles) => {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return next(
                createError(403, 'You do not have permission to perform this action.')
            );
        }
        next();
    };
};

/**
    --Optional authentication - allows access with or without token
    --Useful for public routes that can show personalized content if logged in
    --@param {Object} req - Express request object
    --@param {Object} res - Express response object
    --@param {Function} next - Express next function
 */
export const optProtect = async (req, res, next) => {
    try {
        let token;

        // Check for token in cookies
        if (req.cookies && req.cookies.jwt) {
            token = req.cookies.jwt;
        }
        // Check for token in Authorization header
        else if (
            req.headers.authorization &&
            req.headers.authorization.startsWith('Bearer')
        ) {
            token = req.headers.authorization.split(' ')[1];
        }

        if (token) {
            // Verify token
            const decoded = jwt.verify(token, process.env.JWT_SECRET);

            // Check if user still exists
            const currentUser = await User.findById(decoded.id);
            if (currentUser && currentUser.isActive) {
                req.user = currentUser;
            }
        }

        next();
    } catch (error) {
        next();
    }
};

/**
    --Verify email middleware - user must have verified email
 */
export const verifyEmail = (req, res, next) => {
    if (!req.user.isEmailVerified) {
        return next(createError(401, 'Please verify your email address first.'));
    }
    next();
};