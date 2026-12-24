/* 
    --Appointment model
    --Handles appointmnets booking and management
*/
import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema(
    {
        patient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        doctor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Doctor",
            required: true,
        },
        appointmentDate: {
            type: Date,
            required: [true, 'Please specify appointment date'],
        },
        appointmentTime: {
            type: String,
            required: [true, 'Please specify appointment time'],
            match: [/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format'],
        },
        duration: {
            type: Number,
            default: 30, // minutes
            min: [15, 'Minimum duration is 15 minutes'],
            max: [60, 'Maximum duration is 60 minutes'],
        },
        mode: {
            type: String,
            enum: {
                values: ['online', 'offline'],
                message: 'Consultation mode must be online or offline',
            },
            required: [true, 'Please specify consultation mode'],
        },
        notes: {
            type: String,
            trim: true,
            maxlength: [500, 'Notes too long'],
        },
        status: {
            type: String,
            enum: [
                'pending',
                'payment_pending',
                'confirmed',
                'cancelled',
                'completed',
                'rejected',
                'refunded',
            ],
            default: 'pending',
        },
        payment: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Payment',
        },
        consultationFee: {
            type: Number,
            required: [true, 'Please specify consultation fee'],
            min: [0, 'Fee cannot be negative'],
        },
        razorpayOrderId: {
            type: String,
            default: '',
        },
        razorpayPaymentId: {
            type: String,
            default: '',
        },
        cancellationReason: {
            type: String,
            trim: true,
            maxlength: [500, 'Reason too long'],
        },
        cancelledBy: {
            type: String,
            enum: ['patient', 'doctor', 'admin', ''],
            default: '',
        },
        reminderSent: {
            type: Boolean,
            default: false,
        },
        createdAt: {
            type: Date,
            default: Date.now,
        },
        updatedAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        timestamps: true,
    }
);


// Update 'updatedAt' on save
appointmentSchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    next();
});

// Compound index for unique booking constraint
// Ensuring a doctor cannot have overlapping or duplicate appointments
appointmentSchema.index(
    {
        doctor: 1,
        appointmentDate: 1,
        appointmentTime: 1,
        status: 1,
    },
    {   
        unique:true,
        partialFilterExpression: {
            status: { $in: ['pending', 'payment_pending', 'confirmed'] },
        },
    }
);

// Indexes for efficient queries
appointmentSchema.index({ patient: 1 });
appointmentSchema.index({ doctor: 1 });
appointmentSchema.index({ appointmentDate: 1 });
appointmentSchema.index({ status: 1 });
appointmentSchema.index({ createdAt: -1 });

// Virtual field for formatted date/time
appointmentSchema.virtual('formattedDateTime').get(function () {
    return `${this.appointmentDate?.toDateString()} at ${this.appointmentTime}`;
});

// Virtual field for status display
appointmentSchema.virtual('statusDisplay').get(function () {
    const statusMap = {
        pending: 'Pending',
        payment_pending: 'Payment Pending',
        confirmed: 'Confirmed',
        cancelled: 'Cancelled',
        completed: 'Completed',
        rejected: 'Rejected',
        refunded: 'Refunded',
    };
    return statusMap[this.status] || this.status;
});

const appointmentModel=mongoose.model("Appintment",appointmentSchema);

export default appointmentModel; 