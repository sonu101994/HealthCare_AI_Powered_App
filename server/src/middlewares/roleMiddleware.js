/*
    -- Role Middleware
    -- Role-based access control for different user types
 */
import createError from 'http-errors';
import Doctor from '../models/Doctor.js';


/*
    --Middleware for patient-only routes
 */
export const isPatient = (req, res, next) => {
  if (req.user.role !== 'patient') {
    return next(createError(403, 'This route is only accessible to patients.'));
  }
  next();
};

/*
    --Middleware for doctor-only routes
 */
export const isDoctor = (req, res, next) => {
  if (req.user.role !== 'doctor') {
    return next(createError(403, 'This route is only accessible to doctors.'));
  }
  next();
};

/**
    --Middleware for admin-only routes
 */
export const isAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return next(createError(403, 'This route is only accessible to administrators.'));
  }
  next();
};

/*
    --Middleware for verified doctor routes
    --Ensures doctor is verified and active
 */

export const isVerifiedDoctor = async (req, res, next) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });

    if (!doctor) {
      return next(createError(404, 'Doctor profile not found.'));
    }

    if (doctor.verificationStatus !== 'verified') {
      return next(createError(403, 'Your account is pending verification. Please wait for admin approval.'));
    }

    if (!doctor.isAvailable) {
      return next(createError(403, 'You are currently unavailable for appointments.'));
    }

    // Attach doctor to request
    req.doctor = doctor;
    next();
  } catch (error) {
    next(error);
  }
};