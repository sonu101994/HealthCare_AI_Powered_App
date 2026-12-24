/*
    --Authentication Controller--
    --Handles user registration, login, password reset, and profile management--
 */
import User from '../models/User.js';
import Doctor from '../models/Doctor.js';
import { sendVerificationEmail, sendPasswordResetEmail, sendRegistrationConfirmation } from '../services/emailService.js';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import createError from 'http-errors';

/**
 * Generate JWT token
 * @param {ObjectId} userId - User ID
 * @returns {string} JWT token
 */
const createToken = (id) => {
    return jwt.sign({ id }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    });
};

/**
 * Create and send token
 */
const createSendToken = async (id, statusCode, req, res) => {
    const token = createToken(id);

    // Set cookie
    const cookieOptions = {
        expires: new Date(
            Date.now() + process.env.JWT_COOKIE_EXPIRES_IN * 24 * 60 * 60 * 1000
        ),
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
    };

    res.cookie('jwt', token, cookieOptions);

    // Remove password from output
    const user = await User.findById(id).select('-password');

    res.status(statusCode).json({
        status: 'success',
        token,
        data: {
            user,
        },
    });
};

/**
    -- @desc    Register a new user
    -- @route   POST /api/auth/register
    -- @access  Public
 */
export const register = async (req, res, next) => {
    try {
        const { name, email, password, role, phone } = req.body;

        // Validate role
        if (!['patient', 'doctor'].includes(role)) {
            return next(createError(400, 'Invalid role. Only patient or doctor allowed.'));
        }

        // Check if user already exists
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return next(createError(409, 'User already exists with this email.'));
        }

        // Create user
        const user = await User.create({
            name,
            email,
            password,
            role,
            phone,
        });

        // Generate email verification token
        const verificationToken = user.generateVerificationToken();
        await user.save();

        // Send verification email
        await sendVerificationEmail(user, verificationToken);

        // Send registration confirmation
        await sendRegistrationConfirmation(user);

        res.status(201).json({
            status: 'success',
            message: 'User registered successfully. Please check your email for verification.',
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Login user
 * @route   POST /api/auth/login
 * @access  Public
 */
export const login = async (req, res, next) => {
    try {
        const { email, password } = req.body;

        // Check if email and password exist
        if (!email || !password) {
            return next(createError(400, 'Please provide email and password'));
        }

        // Check if user exists && password is correct
        const user = await User.findOne({ email }).select('+password');
        if (!user || !(await user.matchPassword(password))) {
            return next(createError(401, 'Incorrect email or password'));
        }

        // Check if password has been reset
        if (user.passwordResetToken && user.passwordResetExpires) {
            if (user.passwordResetExpires < Date.now()) {
                return next(createError(401, 'Password reset token has expired. Please reset your password again.'));
            }
        }

        // Create and send token
        await createSendToken(user._id, 200, req, res);
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Logout user
 * @route   POST /api/auth/logout
 * @access  Protected
 */
export const logout = (req, res) => {
    res.cookie('jwt', 'expired', {
        expires: new Date(Date.now() + 10 * 1000),
        httpOnly: true,
    });

    res.status(200).json({ status: 'success' });
};

/**
 * @desc    Verify email
 * @route   GET /api/auth/verify-email/:token
 * @access  Public
 */
export const verifyEmail = async (req, res, next) => {
    try {
        // Hash token
        const hashedToken = crypto
            .createHash('sha256')
            .update(req.params.token)
            .digest('hex');

        // Find user and token
        const user = await User.findOne({
            emailVerificationToken: hashedToken,
            emailVerificationExpires: { $gt: Date.now() },
        });

        if (!user) {
            return next(createError(400, 'Token is invalid or has expired.'));
        }

        // Update user
        user.isEmailVerified = true;
        user.emailVerificationToken = undefined;
        user.emailVerificationExpires = undefined;

        await user.save();

        res.status(200).json({
            status: 'success',
            message: 'Email verified successfully! You can now login.',
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Forgot password
 * @route   POST /api/auth/forgot-password
 * @access  Public
 */
export const forgotPassword = async (req, res, next) => {
    try {
        const { email } = req.body;

        if (!email) {
            return next(createError(400, 'Please provide an email address'));
        }

        const user = await User.findOne({ email });
        if (!user) {
            return next(createError(404, 'There is no user with this email.'));
        }

        // Generate password reset token
        const resetToken = user.generatePasswordResetToken();
        await user.save({ validateBeforeSave: false });

        // Send email
        await sendPasswordResetEmail(user, resetToken);

        res.status(200).json({
            status: 'success',
            message: 'Password reset email sent! Check your email.',
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Reset password
 * @route   PATCH /api/auth/reset-password/:token
 * @access  Public
 */
export const resetPassword = async (req, res, next) => {
    try {
        // Hash token
        const hashedToken = crypto
            .createHash('sha256')
            .update(req.params.token)
            .digest('hex');

        // Find user and token
        const user = await User.findOne({
            passwordResetToken: hashedToken,
            passwordResetExpires: { $gt: Date.now() },
        });

        if (!user) {
            return next(createError(400, 'Token is invalid or has expired.'));
        }

        // Update password
        user.password = req.body.password;
        user.passwordResetToken = undefined;
        user.passwordResetExpires = undefined;

        await user.save();

        // Login user
        await createSendToken(user._id, 200, req, res);
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Update password (requires current password)
 * @route   PATCH /api/v1/auth/update-password
 * @access  Protected
 */
export const updatePassword = async (req, res, next) => {
    try {
        const { currentPassword, newPassword, confirmNewPassword } = req.body;

        // Validate inputs
        if (!currentPassword || !newPassword || !confirmNewPassword) {
            return next(createError(400, 'Please provide all required fields.'));
        }

        if (newPassword !== confirmNewPassword) {
            return next(createError(400, 'New password and confirmation do not match.'));
        }

        // Get user with password
        const user = await User.findById(req.user._id).select('+password');
        if (!user) {
            return next(createError(404, 'User not found.'));
        }

        // Check current password
        if (!(await user.matchPassword(currentPassword))) {
            return next(createError(401, 'Incorrect current password.'));
        }

        // Update password
        user.password = newPassword;
        await user.save();

        res.status(200).json({
            status: 'success',
            message: 'Password updated successfully.',
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Get user profile
 * @route   GET /api/auth/me
 * @access  Protected
 */
export const getProfile = async (req, res, next) => {
    try {
        const user = await User.findById(req.user._id).select('-password');

        // Get doctor profile if user is doctor
        let doctorProfile = null;
        if (user.role === 'doctor') {
            doctorProfile = await Doctor.findOne({ user: user._id });
        }

        res.status(200).json({
            status: 'success',
            data: {
                user,
                doctorProfile,
            },
        });
    } catch (error) {
        next(error);
    }
};

/**
 * @desc    Update user profile
 * @route   PATCH /api/auth/me
 * @access  Protected
 */
export const updateProfile = async (req, res, next) => {
    try {
        const { name, email, phone, address } = req.body;

        // Validate email if being updated
        if (email && req.body.email !== req.user.email) {
            const existingUser = await User.findOne({ email });
            if (existingUser) {
                return next(createError(400, 'Email already in use.'));
            }
        }

        // Update user
        const user = await User.findByIdAndUpdate(
            req.user._id,
            { name, email, phone, address },
            {
                new: true,
                runValidators: true,
            }
        ).select('-password');

        res.status(200).json({
            status: 'success',
            data: {
                user,
            },
        });
    } catch (error) {
        next(error);
    }
};