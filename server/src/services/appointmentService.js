/**
 -- Appointment Service
 -- Handles appointment booking logic with concurrency safety
 */
import Appointment from '../models/appointment.js';
import Doctor from '../models/Doctor.js';
import User from '../models/User.js';
import createError from 'http-errors';

/**
 -- Check if appointment slot is available
 -- @param {ObjectId} doctorId - Doctor ID
 -- @param {Date} date - Appointment date
 -- @param {string} time - Appointment time (HH:MM)
 -- @param {ObjectId} excludeAppointmentId - Exclude specific appointment (for updates)
 -- @returns {Promise<boolean>} True if available
 */
export const isSlotAvailable = async (doctorId, date, time, excludeAppointmentId = null) => {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const query = {
        doctor: doctorId,
        appointmentDate: { $gte: startOfDay, $lte: endOfDay },
        appointmentTime: time,
        status: { $in: ['pending', 'payment_pending', 'confirmed'] },
    };

    if (excludeAppointmentId) {
        query._id = { $ne: excludeAppointmentId };
    }

    const existingAppointment = await Appointment.findOne(query);
    return !existingAppointment;
};

/**
 -- Lock appointment slot to prevent double booking
 -- Creates a pending appointment temporarily
 -- @param {Object} appointmentData - Appointment data
 -- @returns {Promise<Object>} Created appointment
 */
export const lockSlot = async (appointmentData) => {
    const { patient, doctor, appointmentDate, appointmentTime } = appointmentData;

    // Check if slot is available
    const isAvailable = await this.isSlotAvailable(doctor, appointmentDate, appointmentTime);
    if (!isAvailable) {
        throw createError(409, 'This appointment slot is no longer available. Please select another time.');
    }

    // Check doctor availability
    const doctorDoc = await Doctor.findById(doctor);
    if (!doctorDoc) {
        throw createError(404, 'Doctor not found.');
    }

    if (!doctorDoc.isAvailable) {
        throw createError(400, 'This doctor is currently unavailable.');
    }

    if (doctorDoc.verificationStatus !== 'verified') {
        throw createError(400, 'This doctor is pending verification.');
    }

    // Check doctor's working days
    const dayOfWeek = appointmentDate.getDay();
    if (!doctorDoc.workingDays.includes(dayOfWeek)) {
        throw createError(400, 'This doctor is not available on this day.');
    }

    // Create pending appointment
    const appointment = new Appointment({
        ...appointmentData,
        status: 'payment_pending',
    });

    return await appointment.save();
};

/**
 -- Confirm appointment after successful payment
 -- @param {string} appointmentId - Appointment ID
 -- @param {string} paymentId - Payment ID
 -- @param {string} razorpayPaymentId - Razorpay payment ID
 -- @returns {Promise<Object>} Confirmed appointment
 */
export const confirmAppointment = async (appointmentId, paymentId, razorpayPaymentId) => {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
        throw createError(404, 'Appointment not found.');
    }

    if (appointment.status !== 'payment_pending') {
        throw createError(400, `Cannot confirm appointment in ${appointment.status} state.`);
    }

    appointment.status = 'confirmed';
    appointment.payment = paymentId;
    appointment.razorpayPaymentId = razorpayPaymentId;

    // Update doctor's appointment count
    await Doctor.findByIdAndUpdate(appointment.doctor, {
        $inc: { appointmentCount: 1, totalEarnings: appointment.consultationFee },
    });

    // Send notifications
    // This would be called via email service
    // await sendNotifications(appointment);

    return await appointment.save();
};

/**
 -- Cancel appointment
 -- @param {ObjectId} appointmentId - Appointment ID
 -- @param {string} cancelledBy - Who cancelled ('patient', 'doctor', 'admin')
 -- @param {string} reason - Cancellation reason
 -- @returns {Promise<Object>} Cancelled appointment
 */
export const cancelAppointment = async (appointmentId, cancelledBy, reason) => {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
        throw createError(404, 'Appointment not found.');
    }

    // Only allow cancellation in certain states
    if (!['pending', 'payment_pending', 'confirmed'].includes(appointment.status)) {
        throw createError(400, `Cannot cancel appointment in ${appointment.status} state.`);
    }

    appointment.status = 'cancelled';
    appointment.cancelledBy = cancelledBy;
    appointment.cancellationReason = reason;

    // Process refund if payment was completed
    if (appointment.status === 'confirmed' && appointment.payment) {
        // Mark for refund processing
        // This would trigger refund logic
    }

    return await appointment.save();
};

/**
 --  Reschedule appointment
 --  @param {ObjectId} appointmentId - Appointment ID
 --  @param {Date} newDate - New appointment date
 --  @param {string} newTime - New appointment time
 --  @returns {Promise<Object>} Rescheduled appointment
 */
export const rescheduleAppointment = async (appointmentId, newDate, newTime) => {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
        throw createError(404, 'Appointment not found.');
    }

    // Check if we can reschedule
    if (['completed', 'cancelled', 'rejected', 'refunded'].includes(appointment.status)) {
        throw createError(400, 'Cannot reschedule a completed or cancelled appointment.');
    }

    // Check new slot availability
    const isAvailable = await this.isSlotAvailable(
        appointment.doctor,
        newDate,
        newTime,
        appointmentId
    );

    if (!isAvailable) {
        throw createError(409, 'The new time slot is not available.');
    }

    // Update appointment
    appointment.appointmentDate = newDate;
    appointment.appointmentTime = newTime;
    appointment.status = 'pending'; // Reset status for payment if needed

    return await appointment.save();
};

/**
 --  Mark appointment as completed
 --  @param {ObjectId} appointmentId - Appointment ID
 --  @returns {Promise<Object>} Updated appointment
 */
export const markCompleted = async (appointmentId) => {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
        throw createError(404, 'Appointment not found.');
    }

    if (appointment.status !== 'confirmed') {
        throw createError(400, 'Only confirmed appointments can be marked as completed.');
    }

    appointment.status = 'completed';
    return await appointment.save();
};

/**
 --  Reject appointment request
 --  @param {ObjectId} appointmentId - Appointment ID
 --  @returns {Promise<Object>} Updated appointment
 */
export const rejectAppointment = async (appointmentId) => {
    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
        throw createError(404, 'Appointment not found.');
    }

    if (appointment.status !== 'payment_pending' && appointment.status !== 'pending') {
        throw createError(400, 'Only pending appointments can be rejected.');
    }

    appointment.status = 'rejected';

    return await appointment.save();
};

/**
 --  Get patient's appointments
 --  @param {ObjectId} patientId - Patient ID
 --  @param {Object} options - Query options
 --  @returns {Promise<Array>} List of appointments
 */
export const getPatientAppointments = async (patientId, options = {}) => {
    const { status, page = 1, limit = 10, sortBy = 'createdAt', sortOrder = 'desc' } = options;

    const query = { patient: patientId };
    if (status) {
        query.status = status;
    }

    const appointments = await Appointment.find(query)
        .populate('doctor', 'name specialization clinicName avatar')
        .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();

    const total = await Appointment.countDocuments(query);

    return {
        appointments,
        pagination: {
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            hasNext: page < Math.ceil(total / limit),
        },
    };
};

/**
 --  Get doctor's appointments
 --  @param {ObjectId} doctorId - Doctor ID
 --  @param {Object} options - Query options
 --  @returns {Promise<Object>} Appointments with pagination
 */
export const getDoctorAppointments = async (doctorId, options = {}) => {
    const { status, page = 1, limit = 10, sortBy = 'appointmentDate', sortOrder = 'asc' } = options;

    const query = { doctor: doctorId };
    if (status) {
        query.status = status;
    }

    const appointments = await Appointment.find(query)
        .populate('patient', 'name email phone')
        .sort({ [sortBy]: sortOrder === 'asc' ? 1 : -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();

    const total = await Appointment.countDocuments(query);

    return {
        appointments,
        pagination: {
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            hasNext: page < Math.ceil(total / limit),
        },
    };
};

/**
 --  Get upcoming appointments for patient
 --  @param {ObjectId} patientId - Patient ID
 --  @returns {Promise<Array>} List of upcoming appointments
 */
export const getUpcomingAppointments = async (patientId) => {
    const now = new Date();

    return Appointment.find({
        patient: patientId,
        appointmentDate: { $gte: now },
        status: { $in: ['confirmed', 'pending'] },
    })
        .populate('doctor', 'name specialization clinicName')
        .sort({ appointmentDate: 1 })
        .limit(10)
        .lean();
};

/**
 --  Calculate available time slots for a doctor
 --  @param {ObjectId} doctorId - Doctor ID
 --  @param {Date} date - Date to check
 --  @returns {Promise<Array>} Available time slots
 */
export const getAvailableSlots = async (doctorId, date) => {
    const doctor = await Doctor.findById(doctorId);
    if (!doctor) {
        throw createError(404, 'Doctor not found.');
    }

    const dayOfWeek = date.getDay();

    // Check if doctor works on this day
    const dayAvailability = doctor.availability.find(
        (day) => day.day === dayOfWeek
    );

    if (!dayAvailability) {
        return [];
    }

    // Get all booked slots for this date
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const bookedSlots = await Appointment.find({
        doctor: doctorId,
        appointmentDate: { $gte: startOfDay, $lte: endOfDay },
        status: { $in: ['pending', 'payment_pending', 'confirmed'] },
    }).select('appointmentTime');

    const bookedTimes = bookedSlots.map((slot) => slot.appointmentTime);

    // Return available slots
    const availableSlots = dayAvailability.slots
        .filter((slot) => !bookedTimes.includes(slot.startTime))
        .map((slot) => ({
            startTime: slot.startTime,
            endTime: slot.endTime,
        }));

    return availableSlots;
};

/**
 --  Get appointment statistics for a doctor
 --  @param {ObjectId} doctorId - Doctor ID
 --  @returns {Promise<Object>} Appointment statistics
 */
export const getDoctorStats = async (doctorId) => {
    const stats = await Appointment.aggregate([
        { $match: { doctor: doctorId } },
        {
            $group: {
                _id: '$status',
                count: { $sum: 1 },
            },
        },
    ]);

    const result = {
        total: 0,
        pending: 0,
        confirmed: 0,
        cancelled: 0,
        completed: 0,
        rejected: 0,
    };

    stats.forEach((item) => {
        result[item._id] = item.count;
        result.total += item.count;
    });

    return result;
};

/**
 --  Get appointment statistics for a patient
 --  @param {ObjectId} patientId - Patient ID
 --  @returns {Promise<Object>} Appointment statistics
 */
export const getPatientStats = async (patientId) => {
    const stats = await Appointment.aggregate([
        { $match: { patient: patientId } },
        {
            $group: {
                _id: '$status',
                count: { $sum: 1 },
            },
        },
    ]);

    const result = {
        total: 0,
        pending: 0,
        confirmed: 0,
        cancelled: 0,
        completed: 0,
    };

    stats.forEach((item) => {
        result[item._id] = item.count;
        result.total += item.count;
    });

    return result;
};