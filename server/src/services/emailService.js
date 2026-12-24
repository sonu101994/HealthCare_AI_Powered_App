/*
    --Email Service
    --Handles all email notifications using Nodemailer
 */

    import nodemailer from 'nodemailer';
    import ejs from 'ejs';
    import path from 'path';
    import dotenv from 'dotenv';

    dotenv.config();

/**
        --Create Nodemailer transporter
        --Uses environment variables for email credentials
 */
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: process.env.EMAIL_PORT,
  secure: false, // TLS
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

/**
    --Send email template
    --@param {Object} options - Email options
    --@param {string} options.to - Recipient email
    --@param {string} options.subject - Email subject
    --@param {string} options.template - Template file name
    --@param {Object} options.data - Data for template rendering
 */
const sendEmail = async (options) => {
  const mailOptions = {
    from: `Healthcare App <${process.env.EMAIL_FROM}>`,
    to: options.to,
    subject: options.subject,
    html: options.html,
  };

  // If template is provided, render it
  if (options.template) {
    const templatePath = path.join(__dirname, '../templates', `${options.template}.ejs`);
    mailOptions.html = await ejs.renderFile(templatePath, options.data || {});
  }

   return await transporter.sendMail(mailOptions);
};

/**
 * Send registration confirmation email
 */
export const sendRegistrationConfirmation = async (user) => {
  await sendEmail({
    to: user.email,
    subject: 'Welcome to Healthcare App - Registration Successful',
    template: 'registration-confirmation',
    data: {
      name: user.name,
      role: user.role,
      loginUrl: `${process.env.FRONTEND_URL}/login`,
    },
  });
};

/**
 * Send email verification email
 */
export const sendVerificationEmail = async (user, verificationToken) => {
  const verificationUrl = `${process.env.FRONTEND_URL}/verify-email/${verificationToken}`;

  await sendEmail({
    to: user.email,
    subject: 'Verify Your Email - Healthcare App',
    template: 'verification-email',
    data: {
      name: user.name,
      verificationUrl,
    },
  });
};

/**
 * Send password reset email
 */
export const sendPasswordResetEmail = async (user, resetToken) => {
  const resetUrl = `${process.env.FRONTEND_URL}/reset-password/${resetToken}`;

  await sendEmail({
    to: user.email,
    subject: 'Password Reset - Healthcare App',
    template: 'password-reset',
    data: {
      name: user.name,
      resetUrl,
    },
  });
};

/**
 * Send appointment confirmation email
 */
export const sendAppointmentConfirmation = async (appointment, patient, doctor, payment) => {
  const appointmentUrl = `${process.env.FRONTEND_URL}/appointments/${appointment._id}`;

  await sendEmail({
    to: patient.email,
    subject: 'Appointment Confirmed - Healthcare App',
    template: 'appointment-confirmation',
    data: {
      patientName: patient.name,
      doctorName: doctor.name,
      specialization: doctor.specialization,
      appointmentDate: appointment.appointmentDate.toDateString(),
      appointmentTime: appointment.appointmentTime,
      amount: payment?.amount || appointment.consultationFee,
      appointmentUrl,
    },
  });
};

/**
 * Send appointment cancellation email
 */
export const sendAppointmentCancellation = async (appointment, patient, doctor, cancellationReason) => {
  await sendEmail({
    to: patient.email,
    subject: 'Appointment Cancelled - Healthcare App',
    template: 'appointment-cancellation',
    data: {
      patientName: patient.name,
      doctorName: doctor?.name || 'Doctor',
      appointmentDate: appointment.appointmentDate.toDateString(),
      appointmentTime: appointment.appointmentTime,
      reason: cancellationReason,
    },
  });
};

/**
 * Send doctor appointment notification email
 */
export const sendDoctorAppointmentNotification = async (appointment, patient) => {
  await sendEmail({
    to: appointment.doctor.email || '',
    subject: 'New Appointment Request - Healthcare App',
    template: 'doctor-appointment-notification',
    data: {
      doctorName: appointment.doctor.name,
      patientName: patient?.name || 'Patient',
      appointmentDate: appointment.appointmentDate.toDateString(),
      appointmentTime: appointment.appointmentTime,
      patientPhone: patient?.phone || 'N/A',
      patientNotes: appointment.notes || 'No notes provided',
    },
  });
};

/**
 * Send payment success email
 */
export const sendPaymentSuccessEmail = async (payment, appointment, patient, doctor) => {
  await sendEmail({
    to: patient.email,
    subject: 'Payment Successful - Healthcare App',
    template: 'payment-success',
    data: {
      patientName: patient.name,
      doctorName: doctor.name,
      amount: payment.formattedAmount,
      appointmentDate: appointment.appointmentDate.toDateString(),
      appointmentTime: appointment.appointmentTime,
      paymentId: payment.razorpayPaymentId,
    },
  });
};

/**
 * Send payment failure email
 */
export const sendPaymentFailureEmail = async (payment, appointment, patient) => {
  await sendEmail({
    to: patient.email,
    subject: 'Payment Failed - Healthcare App',
    template: 'payment-failure',
    data: {
      patientName: patient.name,
      amount: payment.formattedAmount,
      reason: payment.failureReason || 'Payment could not be processed',
      retryUrl: `${process.env.FRONTEND_URL}/appointments/${appointment._id}/payment`,
    },
  });
};

/**
 * Send doctor verification approval email
 */
export const sendDoctorVerificationApproved = async (doctor) => {
  await sendEmail({
    to: doctor.email,
    subject: 'Doctor Account Verified - Healthcare App',
    template: 'doctor-verification-approved',
    data: {
      name: doctor.name,
      specialization: doctor.specialization,
      loginUrl: `${process.env.FRONTEND_URL}/login`,
    },
  });
};

/**
 * Send doctor verification rejection email
 */
export const sendDoctorVerificationRejected = async (doctor, reason) => {
  await sendEmail({
    to: doctor.email,
    subject: 'Doctor Account Verification Update - Healthcare App',
    template: 'doctor-verification-rejected',
    data: {
      name: doctor.name,
      reason: reason || 'Your verification documents do not meet our requirements.',
      contactUrl: `${process.env.FRONTEND_URL}/contact`,
    },
  });
};

/**
 * Send daily appointment reminder email
 */
export const sendAppointmentReminder = async (appointment, patient, doctor) => {
  await sendEmail({
    to: patient.email,
    subject: 'Appointment Reminder - Healthcare App',
    template: 'appointment-reminder',
    data: {
      patientName: patient.name,
      doctorName: doctor.name,
      appointmentDate: appointment.appointmentDate.toDateString(),
      appointmentTime: appointment.appointmentTime,
      duration: appointment.duration,
    },
  });
};

/**
 * Send refund confirmation email
 */
export const sendRefundConfirmation = async (payment, patient) => {
  await sendEmail({
    to: patient.email,
    subject: 'Refund Processed - Healthcare App',
    template: 'refund-confirmation',
    data: {
      patientName: patient.name,
      refundAmount: payment.refund.formattedAmount || payment.refund.amount,
      reason: payment.refund.reason || 'Appointment cancellation',
      paymentId: payment.razorpayPaymentId,
    },
  });
};