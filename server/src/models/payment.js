/* 
    --Payment Model
    --Handles payment transactions and receipts
*/

import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
    {
        patient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        doctor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Doctor',
            required: true,
        },
        appointment: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Appointment',
            required: true,
        },
        amount: {
            type: Number,
            required: [true, 'Please specify payment amount'],
            min: [0, 'Amount cannot be negative'],
        },
        currency: {
            type: String,
            default: 'INR',
            enum: {
                values: ['INR', 'USD', 'EUR', 'GBP'],
                message: 'Unsupported currency',
            },
        },

        razorpayOrderId: {
            type: String,
            required: true,
            index: true,
        },
        razorpayPaymentId: {
            type: String,
            index: true,
        },
        razorpaySignature: {
            type: String,
        },
        status: {
            type: String,
            enum: ['pending', 'completed', 'failed', 'refunded', 'cancelled'],
            default: 'pending',
        },
        paymentMethod: {
            type: String,
            enum: ['razorpay', 'upi', 'card', 'netbanking', 'wallet', 'other'],
            default: 'razorpay',
        },
        tax: {
            type: Number,
            default: 0,
        },
        platformFee: {
            type: Number,
            default: 0,
        },
        netAmount: {
            type: Number,
            default: 0,
        },
        refund: {
            amount: {
                type: Number,
                default: 0,
            },
            reason: {
                type: String,
                trim: true,
                maxlength: [500, 'Refund reason too long'],
            },
            processedAt: {
                type: Date,
            },
            razorpayRefundId: {
                type: String,
            },
        },
        receipt: {
            type: String, // Cloudinary URL
            default: '',
        },
        failureReason: {
            type: String,
            trim: true,
            maxlength: [500, 'Failure reason too long'],
        },
        transactionDescription: {
            type: String,
            trim: true,
            maxlength: [200, 'Description too long'],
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
paymentSchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    next();
});

// Indexes for efficient queries
paymentSchema.index({ patient: 1 });
paymentSchema.index({ doctor: 1 });
paymentSchema.index({ appointment: 1 });
paymentSchema.index({ razorpayPaymentId: 1 });
paymentSchema.index({ status: 1 });
paymentSchema.index({ createdAt: -1 });
paymentSchema.index({ razorpayOrderId: 1 }, { unique: true, sparse: true });

// Virtual field for payment status display
paymentSchema.virtual('statusDisplay').get(function () {
    const statusMap = {
        pending: 'Pending',
        completed: 'Completed',
        failed: 'Failed',
        refunded: 'Refunded',
        cancelled: 'Cancelled',
    };
    return statusMap[this.status] || this.status;
});

// Virtual field for formatted amount
paymentSchema.virtual('formattedAmount').get(function () {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: this.currency,
    }).format(this.amount);
});

// Method to generate receipt data
paymentSchema.methods.generateReceiptData = function () {
    return {
        paymentId: this.razorpayPaymentId,
        appointmentId: this.appointment,
        doctorName: this.doctor,
        amount: this.formattedAmount,
        date: this.createdAt,
        status: this.statusDisplay,
    };
};

const paymentModeel=mongoose.model("Payment",paymentSchema);

export default paymentModeel;
