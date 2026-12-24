/* 
    --notification model--
    --handles user notifications--
*/

import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
    {
        recipient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            index: true,
        },

        recipientRole: {
            type: String,
            enum: ['patient', 'doctor', 'admin'],
            required: true,
        },

        sender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },

        type: {
            type: String,
            enum: [
                'appointment_booked',
                'appointment_confirmed',
                'appointment_cancelled',
                'appointment_rescheduled',
                'payment_success',
                'payment_failed',
                'reminder',
                'message',
                'verification_pending',
                'verification_approved',
                'verification_rejected',
                'general',
            ],
            required: true,
        },
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: [200, 'Title too long'],
        },
        message: {
            type: String,
            required: true,
            trim: true,
            maxlength: [1000, 'Message too long'],
        },
        isRead: {
            type: Boolean,
            default: false,
        },
        readAt: {
            type: Date,
            default: null,
        },
        relatedAppointment: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Appointment',
            default: null,
        },
        relatedPayment: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Payment',
            default: null,
        },
        actionUrl: {
            type: String,
            trim: true,
            default: '',
        },
        createdAt: {
            type: Date,
            default: Date.now,
        },

    },
    {
        timestamps:true,
    }
);



// Indexes for efficient queries
notificationSchema.index({ recipient: 1, isRead: 1 });
notificationSchema.index({ createdAt: -1 });
notificationSchema.index({ type: 1 });

// Method to mark as read
notificationSchema.methods.markAsRead = function () {
  this.isRead = true;
  this.readAt = new Date();
  return this.save();
};

// Method to mark multiple notifications as read
notificationSchema.statics.markMultipleAsRead = async function (notificationIds, userId) {
  return this.updateMany(
    {
      _id: { $in: notificationIds },
      recipient: userId,
      isRead: false,
    },
    {
      isRead: true,
      readAt: new Date(),
    }
  );
};

const notificationModel=mongoose.model("Notification",notificationSchema);

export default notificationModel;
