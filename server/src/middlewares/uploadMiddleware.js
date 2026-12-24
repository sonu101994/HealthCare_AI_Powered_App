/**
    --File Upload Middleware
    --Multer configuration for secure file uploads
 */

import multer from 'multer';
import path from 'path';
import createError from 'http-errors';
 
// Allowed file types for different upload types
const PROFILE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DOCUMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

// File size limits
const PROFILE_IMAGE_SIZE = 2 * 1024 * 1024; // 2MB
const DOCUMENT_SIZE = 5 * 1024 * 1024; // 5MB

/**
    --Multer memory storage configuration
    --Files are stored in memory and uploaded to Cloudinary
 */
const memoryStorage = multer.memoryStorage();

/**
    --File filter function
    --Validates file type and size
    --@param {Object} req - Express request
    --@param {Object} file - Multer file object
    --@param {Function} cb - Callback function
 */
const fileFilter = (req, file, cb) => {
  const mimetype = file.mimetype;
  const uploadType = req.query.type || req.body.uploadType || 'profile';

  // Check file type based on upload type
  if (uploadType === 'certificate' || uploadType === 'document') {
    if (!DOCUMENT_TYPES.includes(mimetype)) {
      return cb(
        createError(400, 'Invalid file type. Only PDF, JPEG, and PNG files are allowed.'),
        false
      );
    }
  } else {
    if (!PROFILE_IMAGE_TYPES.includes(mimetype)) {
      return cb(
        createError(400, 'Invalid file type. Only JPEG, PNG, and WebP images are allowed.'),
        false
      );
    }
  }

  cb(null, true);
};

/**
  --Multer configuration for profile images
 */
const profileImageUpload = multer({
  storage: memoryStorage,
  fileFilter: fileFilter,
  limits: {
    fileSize: PROFILE_IMAGE_SIZE,
    files: 1,
  },
});

/**
 --Multer configuration for documents/certificates
 */
const documentUpload = multer({
  storage: memoryStorage,
  fileFilter: fileFilter,
  limits: {
    fileSize: DOCUMENT_SIZE,
    files: 5, // Allow multiple certificate uploads
  },
});

/**
 -- Single profile image upload middleware
 */
export const uploadProfileImage = profileImageUpload.single('avatar');

/**
 --Multiple profile image upload middleware
 */
export const uploadMultipleProfileImages = profileImageUpload.fields([
  { name: 'avatar', maxCount: 1 },
]);

/**
 --Document upload middleware (for certificates)
 */
export const uploadDocuments = documentUpload.array('documents');

/**
 --Single document upload middleware
 */
export const uploadSingleDocument = documentUpload.single('document');

/**
 --Error handling middleware for file uploads
 */
export const handleMulterError = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        status: 'error',
        message: 'File size is too large.',
      });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        status: 'error',
        message: 'Too many files.',
      });
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        status: 'error',
        message: 'Unexpected file field.',
      });
    }
  }

  if (err) {
    return next(err);
  }

  next();
};