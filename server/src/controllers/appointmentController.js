/**
  --Appointment Controller
  --Handles appointment booking workflow with payment integration
 */

import { Appointment, Doctor, User, Payment } from '../models';
import { isSlotAvailable, lockSlot, confirmAppointment } from '../services/appointment.service';
import { createOrder, verifyPayment } from '../services/payment.service';
import { processRefund } from '../services/payment.service';

import { sendAppointmentConfirmation, sendDoctorAppointmentNotification, sendPaymentSuccessEmail } from "../services/emailService.js";
import createError from 'http-errors';

/**
 -- @desc    Book new appointment
 -- @route   POST /api/appointments
 -- @access  Private (Patient only)
 */
export const bookAppointment = async (req, res, next) => {
    try {
        const { doctorId, appointmentDate, appointmentTime, mode, notes } = req.body;

        // Validate inputs
        if (!doctorId || !appointmentDate || !appointmentTime || !mode) {
            return next(createError(400, 'Please provide all required fields.'));
        }

        // Check if date is in the future
        const selectedDate = new Date(appointmentDate);
        if (selectedDate < new Date()) {
            return next(createError(400, 'Cannot book appointment in the past.'));
        }

        // Find doctor
        const doctor = await Doctor.findById(doctorId).populate('user', 'name email');
        if (!doctor) {
            return next(createError(404, 'Doctor not found.'));
        }

        if (doctor.verificationStatus !== 'verified') {
            return next(createError(400, 'This doctor is not accepting appointments.'));
        }

        // Check slot availability
        const isAvailable = await isSlotAvailable(
            doctorId,
            selectedDate,
            appointmentTime
        );

        if (!isAvailable) {
            return next(createError(409, 'This time slot is not available. Please select another time.'));
        }

        // Create pending appointment
        const appointment = new Appointment({
            patient: req.user._id,
            doctor: doctorId,
            appointmentDate: selectedDate,
            appointmentTime,
            mode,
            notes,
            consultationFee: doctor.consultationFee,
            status: 'pending',
        });

        await appointment.save();

        // Create payment order
        const paymentData = {
            patientId: req.user._id,
            doctorId,
            appointmentId: appointment._id,
            amount: doctor.consultationFee,
            description: `Appointment with ${doctor.name}`,
        };

        const paymentOrder = await createOrder(paymentData);

        res.status(201).json({
            status: 'success',
            data: {
                appointment,
                payment: paymentOrder,
            },
        });
    } catch (error) {
        next(error);
    }
};

/**
  -- @desc    Get patient appointments
  -- @route   GET /api/appointments/me
  -- @access  Private (Patient only)
 */
export const getMyAppointments = async (req, res, next) => {
    try {
        const { status, page = 1, limit = 10, sortBy = 'appointmentDate' } = req.query;
        const query = { patient: req.user._id };
        if (status) {
            query.status = status;
        }

        const appointments = await Appointment.find(query)
            .populate('doctor', 'name specialization clinicName avatar')
            .populate('payment')
            .sort({ [sortBy]: sortBy.includes('date') ? 1 : -1 })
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
  -- @desc    Get single appointment
  -- @route   GET /api/appointments/:id
  -- @access  Private (Patient or Doctor)
 */

export const getAppointment = async (req, res, next) => {
    try {
        const appointment = await Appointment.findById(req.params.id)
            .populate('patient', 'name email phone')
            .populate('doctor', 'name specialization clinicName avatar')
            .populate('payment')
            .lean();

        if (!appointment) {
            return next(createError(404, 'Appointment not found.'));
        }

        // Check authorization
        const isPatient = appointment.patient._id.toString() === req.user._id;
        const isDoctor = req.user.role === 'doctor' && appointment.doctor._id.toString() === req.user._id;
        const isAdmin = req.user.role === 'admin';

        if (!isPatient && !isDoctor && !isAdmin) {
            return next(createError(403, 'Not authorized to access this appointment.'));
        }

        res.status(200).json({
            status: 'success',
            data: { appointment },
        });
    } catch (error) {
        next(error);
    }
};

/**
  -- @desc    Cancel appointment
  -- @route   PATCH /api/appointments/:id/cancel
  -- @access  Private (Patient only)
 */
export const cancelAppointment = async (req, res, next) => {
    try {
        const appointment = await Appointment.findById(req.params.id);

        if (!appointment) {
            return next(createError(404, 'Appointment not found.'));
        }

        // Check authorization
        if (appointment.patient.toString() !== req.user._id.toString()) {
            return next(createError(403, 'Not authorized to cancel this appointment.'));
        }

        // Check if can cancel
        if (!['pending', 'payment_pending', 'confirmed'].includes(appointment.status)) {
            return next(createError(400, 'Only pending or confirmed appointments can be cancelled.'));
        }

        // Store previous status for refund logic
        const previousStatus = appointment.status;
        const hadPayment = !!appointment.payment;


        // Update status
        appointment.status = 'cancelled';
        appointment.cancelledBy = 'patient';
        appointment.cancellationReason = req.body.reason || 'Patient requested cancellation';

        await appointment.save();

        // Process refund if payment was completed
        if (hadPayment && previousStatus === 'confirmed' && appointment.payment) {
            try {

                await processRefund(appointment.payment, 'Patient cancellation');
            } catch (refundError) {
                console.error('Refund processing error:', refundError);
                // Don't fail the request if refund fails
            }
        }
        res.status(200).json({
            status: 'success',
            message: 'Appointment cancelled successfully.',
        });
    } catch (error) {
        next(error);
    }
};

/**
  -- @desc    Reschedule appointment
  -- @route   PATCH /api/appointments/:id/reschedule
  -- @access  Private (Patient only)
 */
export const rescheduleAppointment = async (req, res, next) => {
    try {
        const appointment = await Appointment.findById(req.params.id);

        if (!appointment) {
            return next(createError(404, 'Appointment not found.'));
        }

        // Check authorization
        if (appointment.patient.toString() !== req.user._id.toString()) {
            return next(createError(403, 'Not authorized to reschedule this appointment.'));
        }

        const { newDate, newTime } = req.body;

        if (!newDate || !newTime) {
            return next(createError(400, 'Please provide new date and time.'));
        }

        // Check if can reschedule
        if (!['pending', 'payment_pending', 'confirmed'].includes(appointment.status)) {
            return next(createError(400, 'Cannot reschedule a completed or cancelled appointment.'));
        }

        // Check new slot availability
        const isAvailable = await isSlotAvailable(
            appointment.doctor,
            new Date(newDate),
            newTime,
            appointment._id
        );

        if (!isAvailable) {
            return next(createError(409, 'The new time slot is not available.'));
        }

        // Update appointment (reset status for payment if needed)
        appointment.appointmentDate = new Date(newDate);
        appointment.appointmentTime = newTime;
        appointment.status = 'pending';

        await appointment.save();

        res.status(200).json({
            status: 'success',
            data: { appointment },
        });
    } catch (error) {
        next(error);
    }
};

/**
  -- @desc    Complete appointment
  -- @route   PATCH /api/appointments/:id/complete
  -- @access  Private (Doctor only)
 */
export const completeAppointment = async (req, res, next) => {
    try {
        const appointment = await Appointment.findById(req.params.id);

        if (!appointment) {
            return next(createError(404, 'Appointment not found.'));
        }

        // Check authorization
        if (appointment.doctor.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
            return next(createError(403, 'Not authorized to complete this appointment.'));
        }

        if (appointment.status !== 'confirmed') {
            return next(createError(400, 'Only confirmed appointments can be completed.'));
        }

        appointment.status = 'completed';
        await appointment.save();

        res.status(200).json({
            status: 'success',
            message: 'Appointment marked as completed.',
        });
    } catch (error) {
        next(error);
    }
};