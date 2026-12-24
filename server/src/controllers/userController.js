/**
 --User Controller
 --Handles user profile management and updates
 */
import { User, Doctor } from '../models';
import { cloudinary } from '../config/cloudinary';
import createError from 'http-errors';

/**
 -- @desc    Get user profile
 -- @route   GET /api/users/:id
 -- @access  Private
 */
export const getUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select('-password');

    if (!user) {
      return next(createError(404, 'User not found.'));
    }

    let doctorProfile = null;
    if (user.role === 'doctor') {
      doctorProfile = await Doctor.findOne({ user: user._id });
    }

    res.status(200).json({
      status: 'success',
      data: { user, doctorProfile },
    });
  } catch (error) {
    next(error);
  }
};

/**
 -- @desc    Update user profile with avatar upload
 -- @route   PUT /api/users/:id
 -- @access  Private
 */
export const updateUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return next(createError(404, 'User not found.'));
    }

    // Check authorization
    if (user._id.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return next(createError(403, 'Not authorized to update this user.'));
    }

    // Handle avatar upload if provided
    if (req.file) {
      // Upload to Cloudinary
      const cloudinaryResult = await cloudinary.uploader.upload(req.file.buffer, {
        folder: 'healthcare_app/avatars',
        public_id: `avatar_${req.params.id}_${Date.now()}`,
        resource_type: 'image',
      });

      user.avatar = cloudinaryResult.secure_url;
    }

    // Update other fields
    const updateFields = ['name', 'phone', 'address'];
    updateFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        user[field] = req.body[field];
      }
    });

    await user.save();

    res.status(200).json({
      status: 'success',
      data: { user: user.select('-password') },
    });
  } catch (error) {
    next(error);
  }
};

/**
 -- @desc    Update doctor profile
 -- @route   PUT /api/doctors/:id
 -- @access  Private (Doctor only)
 */
export const updateDoctor = async (req, res, next) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });

    if (!doctor) {
      return next(createError(404, 'Doctor profile not found.'));
    }

    // Update fields
    const updateFields = [
      'bio',
      'clinicName',
      'clinicAddress',
      'consultationModes',
      'consultationFee',
      'experience',
    ];

    updateFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        doctor[field] = req.body[field];
      }
    });

    await doctor.save();

    res.status(200).json({
      status: 'success',
      data: { doctor },
    });
  } catch (error) {
    next(error);
  }
};

/**
 --@desc    Delete user account
 --@route   DELETE /api/v1/users/:id
 --@access  Private
 */
export const deleteUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return next(createError(404, 'User not found.'));
    }

    // Only allow self-deletion or admin
    if (user._id.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return next(createError(403, 'Not authorized to delete this user.'));
    }

    // Soft delete - deactivate account
    user.isActive = false;
    await user.save();

    res.status(200).json({
      status: 'success',
      message: 'Account deactivated successfully.',
    });
  } catch (error) {
    next(error);
  }
};