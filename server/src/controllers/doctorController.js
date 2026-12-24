/**
  --Doctor Controller
  --Handles doctor profile management and availability
 */
import { Doctor, User, Appointment, Payment } from '../models';
import { cloudinary } from '../config/cloudinary';
import createError from 'http-errors';  

/**
 -- @desc    Get all verified doctors (public)
 -- @route   GET /api/doctors
 -- @access  Public
 */
export const getAllDoctors = async (req, res, next) => {
  try {
    const {
      specialization,
      page = 1,
      limit = 20,
      sortBy = 'ratings.average',
      sortOrder = 'desc',
      minFee,
      maxFee,
    } = req.query;

    // Build query
    let query = {
      verificationStatus: 'verified',
      isAvailable: true,
    };

    if (specialization) {
      query.specialization = { $regex: specialization, $options: 'i' };
    }

    if (minFee || maxFee) {
      query.consultationFee = {};
      if (minFee) query.consultationFee.$gte = Number(minFee);
      if (maxFee) query.consultationFee.$lte = Number(maxFee);
    }

    const doctors = await Doctor.find(query)
      .populate('user', 'name email avatar')
      .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const total = await Doctor.countDocuments(query);

    res.status(200).json({
      status: 'success',
      results: doctors.length,
      total,
      page: Number(page),
      pages: Math.ceil(total / limit),
      data: { doctors },
    });
  } catch (error) {
    next(error);
  }
};

/**
  --@desc    Get single doctor (public)
  --@route   GET /api/doctors/:id
  --@access  Public
 */
export const getDoctor = async (req, res, next) => {
  try {
    const doctor = await Doctor.findById(req.params.id)
      .populate('user', 'name email phone avatar')
      .lean();

    if (!doctor || doctor.verificationStatus !== 'verified') {
      return next(createError(404, 'Doctor not found or not verified.'));
    }

    // Get doctor's appointment count
    const stats = await Appointment.aggregate([
      { $match: { doctor: doctor._id, status: 'completed' } },
      {
        $group: {
          _id: null,
          appointmentCount: { $sum: 1 },
          totalEarnings: { $sum: '$consultationFee' },
        },
      },
    ]);

    res.status(200).json({
      status: 'success',
      data: {
        doctor,
        stats: stats[0] || { appointmentCount: 0, totalEarnings: 0 },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 -- @desc    Get doctor by specialization
 -- @route   GET /api/doctors/specialization/:spec
 -- @access  Public
 */
export const getDoctorsBySpecialization = async (req, res, next) => {
  try {
    const specialization = req.params.spec;
    const specialty = specialization.replace(/-/g, ' ');

    const doctors = await Doctor.find({
      specialization: { $regex: specialty, $options: 'i' },
      verificationStatus: 'verified',
      isAvailable: true,
    })
      .populate('user', 'name avatar')
      .sort({ 'ratings.average': -1 })
      .limit(50);

    res.status(200).json({
      status: 'success',
      data: { doctors },
    });
  } catch (error) {
    next(error);
  }
};

/**
 -- @desc    Get own doctor profile
 -- @route   GET /api/doctors/profile
 -- @access  Private (Doctor only)
 */
export const getMyProfile = async (req, res, next) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id })
      .populate('user', 'name email phone avatar')
      .lean();

    if (!doctor) {
      return next(createError(404, 'Doctor profile not found.'));
    }

    res.status(200).json({
      status: 'success',
      data: { doctor },
    });
  } catch (error) {
    next(error);
  }
};

/**
 -- @desc    Update doctor profile
 -- @route   PATCH /api/doctors/me
 -- @access  Private (Doctor only)
 */
export const updateMyProfile = async (req, res, next) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });

    if (!doctor) {
      return next(createError(404, 'Doctor profile not found.'));
    }

    // Check if already verified
    if (doctor.verificationStatus === 'verified') {
      return next(createError(403, 'Cannot update profile after verification. Please contact admin.'));
    }

    // Update fields
    const updateFields = [
      'bio',
      'clinicName',
      'clinicAddress',
      'consultationModes',
      'consultationFee',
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
 -- @desc    Update own availability
 -- @route   PUT /api/doctors/me/availability
 -- @access  Private (Doctor only)
 */
export const updateAvailability = async (req, res, next) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });

    if (!doctor) {
      return next(createError(404, 'Doctor profile not found.'));
    }

    const { isAvailable, workingDays, availability } = req.body;

    if (isAvailable !== undefined) {
      doctor.isAvailable = isAvailable;
    }

    if (workingDays) {
      doctor.workingDays = workingDays;
    }

    if (availability) {
      doctor.availability = availability;
    }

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
 -- @desc    Get doctor's appointments
 -- @route   GET /api/doctors/appointments
 -- @access  Private (Doctor only)
 */
export const getMyAppointments = async (req, res, next) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });

    if (!doctor) {
      return next(createError(404, 'Doctor profile not found.'));
    }

    const appointments = await Appointment.find({ doctor: doctor._id })
      .populate('patient', 'name email phone')
      .sort({ appointmentDate: 1 })
      .limit(100);

    const stats = await Appointment.aggregate([
      { $match: { doctor: doctor._id } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
    ]);

    const statusCounts = {
      pending: 0,
      confirmed: 0,
      cancelled: 0,
      completed: 0,
      rejected: 0,
    };

    stats.forEach((item) => {
      statusCounts[item._id] = item.count;
    });

    res.status(200).json({
      status: 'success',
      data: {
        appointments,
        stats: statusCounts,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 -- @desc    Accept appointment request
 -- @route   POST /api/doctors/appointments/:id/accept
 -- @access  Private (Doctor only)
 */
export const acceptAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return next(createError(404, 'Appointment not found.'));
    }

    if (appointment.status !== 'payment_pending') {
      return next(createError(400, 'Only pending appointments can be accepted.'));
    }

    appointment.status = 'confirmed';
    await appointment.save();

    res.status(200).json({
      status: 'success',
      message: 'Appointment accepted.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 -- @desc    Reject appointment request
 -- @route   POST /api/doctors/appointments/:id/reject
 -- @access  Private (Doctor only)
 */
export const rejectAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id);

    if (!appointment) {
      return next(createError(404, 'Appointment not found.'));
    }

    if (appointment.status !== 'payment_pending') {
      return next(createError(400, 'Only pending appointments can be rejected.'));
    }

    appointment.status = 'rejected';

    await appointment.save();

    res.status(200).json({
      status: 'success',
      message: 'Appointment rejected.',
    });
  } catch (error) {
    next(error);
  }
};

/**
 -- @desc    Get doctor earnings
 -- @route   GET /api/doctors/earnings
 -- @access  Private (Doctor only)
 */
export const getEarnings = async (req, res, next) => {
  try {
    const doctor = await Doctor.findOne({ user: req.user._id });

    if (!doctor) {
      return next(createError(404, 'Doctor profile not found.'));
    }

    const payments = await Payment.find({ doctor: doctor._id, status: 'completed' })
      .select('amount currency createdAt')
      .sort({ createdAt: -1 });

    const totalEarnings = payments.reduce((sum, payment) => sum + payment.amount, 0);

    res.status(200).json({
      status: 'success',
      data: {
        totalEarnings,
        paymentCount: payments.length,
        recentPayments: payments,
      },
    });
  } catch (error) {
    next(error);
  }
};