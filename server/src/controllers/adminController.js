/**
  --Admin Controller
  --Handles admin dashboard and management functions
 */
import { User, Doctor, Appointment, Payment, ChatHistory } from '../models';
import { sendDoctorVerificationApproved, sendDoctorVerificationRejected } from '../services/emailService.js';
import createError from 'http-errors';  

/**
  -- @desc    Get admin dashboard statistics
  -- @route   GET /api/admin/stats
  -- @access  Private (Admin only)
 */
export const getStats = async (req, res, next) => {
  try {
    const [
      totalPatients,
      totalDoctors,
      pendingDoctors,
      totalAppointments,
      confirmedAppointments,
      cancelledAppointments,
      totalRevenue,
    ] = await Promise.all([
      User.countDocuments({ role: 'patient' }),
      Doctor.countDocuments({}),
      Doctor.countDocuments({ verificationStatus: 'pending' }),
      Appointment.countDocuments({}),
      Appointment.countDocuments({ status: 'confirmed' }),
      Appointment.countDocuments({ status: { $in: ['cancelled', 'rejected', 'refunded'] } }),
      Payment.aggregate([
        { $match: { status: 'completed' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
    ]);

    res.status(200).json({
      status: 'success',
      data: {
        totalPatients: totalPatients || 0,
        totalDoctors: totalDoctors || 0,
        pendingDoctors: pendingDoctors || 0,
        totalAppointments: totalAppointments || 0,
        confirmedAppointments: confirmedAppointments || 0,
        cancelledAppointments: cancelledAppointments || 0,
        totalRevenue: totalRevenue[0]?.total || 0,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 -- @desc    Manage all doctors
 -- @route   GET /api/admin/doctors
 -- @access  Private (Admin only)
 */
export const getAllDoctors = async (req, res, next) => {
  try {
    const { verificationStatus, page = 1, limit = 20 } = req.query;

    const query = {};
    if (verificationStatus) {
      query.verificationStatus = verificationStatus;
    }

    const doctors = await Doctor.find(query)
      .populate('user', 'name email phone avatar')
      .sort({ createdAt: -1 })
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
 -- @desc    Approve doctor verification
 -- @route   PUT /api/admin/doctors/:id/approve
 -- @access  Private (Admin only)
 */
export const approveDoctor = async (req, res, next) => {
  try {
    const doctor = await Doctor.findById(req.params.id).populate('user', 'email name');

    if (!doctor) {
      return next(createError(404, 'Doctor not found.'));
    }

    if (doctor.verificationStatus === 'verified') {
      return next(createError(400, 'Doctor already verified.'));
    }

    doctor.verificationStatus = 'verified';
    await doctor.save();

    // Send approval email
    if (doctor.user) {
      await sendDoctorVerificationApproved(doctor.user);
    }

    res.status(200).json({
      status: 'success',
      message: 'Doctor verification approved.',
      data: { doctor },
    });
  } catch (error) {
    next(error);
  }
};

/**
 --@desc    Reject doctor verification
 --@route   PUT /api/admin/doctors/:id/reject
 --@access  Private (Admin only)
 */
export const rejectDoctor = async (req, res, next) => {
  try {
    const { reason } = req.body;
    const doctor = await Doctor.findById(req.params.id).populate('user', 'email name');

    if (!doctor) {
      return next(createError(404, 'Doctor not found.'));
    }

    if (doctor.verificationStatus === 'rejected') {
      return next(createError(400, 'Doctor already rejected.'));
    }

    doctor.verificationStatus = 'rejected';
    await doctor.save();

    // Send rejection email
    if (doctor.user) {
      await sendDoctorVerificationRejected(doctor.user, reason);
    }

    res.status(200).json({
      status: 'success',
      message: 'Doctor verification rejected.',
      data: { doctor },
    });
  } catch (error) {
    next(error);
  }
};

/**
  --@desc    Manage patients
  --@route   GET /api/admin/patients
  --@access  Private (Admin only)
 */
export const getAllPatients = async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    const patients = await User.find({ role: 'patient' })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .select('-password');

    const total = await User.countDocuments({ role: 'patient' });

    res.status(200).json({
      status: 'success',
      results: patients.length,
      total,
      page: Number(page),
      pages: Math.ceil(total / limit),
      data: { patients },
    });
  } catch (error) {
    next(error);
  }
};

/**
  --@desc    Manage appointments
  --@route   GET /api/admin/appointments
  --@access  Private (Admin only)
 */
export const getAllAppointments = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;

    const query = {};
    if (status) {
      query.status = status;
    }

    const appointments = await Appointment.find(query)
      .populate('patient', 'name email phone')
      .populate('doctor', 'name specialization')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const total = await Appointment.countDocuments(query);

    res.status(200).json({
      status: 'success',
      results: appointments.length,
      total,
      page: Number(page),
      pages: Math.ceil(total / limit),
      data: { appointments },
    });
  } catch (error) {
    next(error);
  }
};

/**
  --@desc    Manage payments
  --@route   GET /api/admin/payments
  --@access  Private (Admin only)
 */
export const getAllPayments = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;

    const query = {};
    if (status) {
      query.status = status;
    }

    const payments = await Payment.find(query)
      .populate('patient', 'name email')
      .populate('doctor', 'name specialization')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const total = await Payment.countDocuments(query);

    res.status(200).json({
      status: 'success',
      results: payments.length,
      total,
      page: Number(page),
      pages: Math.ceil(total / limit),
      data: { payments },
    });
  } catch (error) {
    next(error);
  }
};

/**
  -- @desc    Get revenue analytics
  -- @route   GET /api/admin/analytics/revenue
  -- @access  Private (Admin only)
 */
export const getRevenueAnalytics = async (req, res, next) => {
  try {
    const { startDate, endDate, period = '30d' } = req.query;

    let dateQuery = {};
    if (startDate && endDate) {
      dateQuery = {
        createdAt: {
          $gte: new Date(startDate),
          $lte: new Date(endDate),
        },
      };
    } else {
      const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
      const start = new Date();
      start.setDate(start.getDate() - days);
      dateQuery = { createdAt: { $gte: start } };
    }

    const revenueData = await Payment.aggregate([
      { $match: { ...dateQuery, status: 'completed' } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          total: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    res.status(200).json({
      status: 'success',
      data: revenueData,
    });
  } catch (error) {
    next(error);
  }
};

/**
  --@desc    Get user activity analytics
  --@route   GET /api/admin/analytics/users
  --@access  Private (Admin only)
 */
export const getUserAnalytics = async (req, res, next) => {
  try {
    const userStats = await User.aggregate([
      {
        $group: {
          _id: '$role',
          count: { $sum: 1 },
          active: {
            $sum: {
              $cond: [{ $eq: ['$isActive', true] }, 1, 0],
            },
          },
        },
      },
    ]);

    const doctorVerificationStats = await Doctor.aggregate([
      {
        $group: {
          _id: '$verificationStatus',
          count: { $sum: 1 },
        },
      },
    ]);

    res.status(200).json({
      status: 'success',
      data: {
        userStats,
        verificationStats: doctorVerificationStats,
      },
    });
  } catch (error) {
    next(error);
  }
};