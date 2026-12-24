/**
    --Doctor Model
    --Handles doctor profile and availability
 */

import mongoose from "mongoose";

const doctorSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            unique: true,
        },
        specialization: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100,
        },
        qualifications: [
            {
                degree: {
                    type: String,
                    required: true,
                    trim: true,
                },
                university: {
                    type: String,
                    required: true,
                    trim: true,
                },
                year: {
                    type: Number,
                    required: true,
                    min: 1900, 
                    max: new Date().getFullYear(),
                },
                certificate: {
                    type: String, // Cloudinary URL
                    default: '',
                },
            },
        ],
        experience: {
            type: Number,
            required: true,
            min: 0,//years of experience
            max: 60,//assuming max 60 years of experience
        },
        consultationFee: {
            type: Number,
            required: true,
            min: 0,
        },
        clinicName: {
            type: String,
            trim: true,
            maxlength: 100,
        },
        clinicAddress: {
            type: String,
            trim: true,
            maxlength: 500, 
        },
        consultationModes: {
            type: [String],
            enum: {
                values: ['online', 'offline'],
                message: 'Consultation mode must be online or offline',
            },
            required: [true, 'Please specify consultation mode(s)'],
        },
        workingDays: {
            type: [Number],
            enum: [0, 1, 2, 3, 4, 5, 6], // 0 = Sunday, 6 = Saturday
            required: [true, 'Please specify working days'],
        },
        availability: [
            {
                day: {
                    type: Number,
                    enum: [0, 1, 2, 3, 4, 5, 6],
                    required: true,
                },
                slots: [
                    {
                        startTime: {
                            type: String,
                            required: true,
                            match: [/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format'],
                        },
                        endTime: {
                            type: String,
                            required: true,
                            match: [/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid time format'],
                        },
                        isBooked: {
                            type: Boolean,
                            default: false,
                        },
                    },
                ],
            },
        ],
        bio: {
            type: String,
            trim: true,
            maxlength: [1000, 'Bio too long'],
        },
        verificationStatus: {
            type: String,
            enum: ['pending', 'verified', 'rejected'],
            default: 'pending',
        },
        verificationDocuments: [
            {
                type: String, // Cloudinary URLs
            },
        ],
        ratings: {
            average: {
                type: Number,
                default: 0,
                min: [0, 'Rating cannot be negative'],
                max: [5, 'Rating cannot exceed 5'],
            },
            count: {
                type: Number,
                default: 0,
            },
        },
        totalEarnings: {
            type: Number,
            default: 0,
        },
        appointmentCount: {
            type: Number,
            default: 0,
        },
        isAvailable: {
            type: Boolean,
            default: true,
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
doctorSchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    next();
});

// Indexes for efficient queries
doctorSchema.index({ user: 1 });
doctorSchema.index({ specialization: 1 });
doctorSchema.index({ verificationStatus: 1 });
doctorSchema.index({ isAvailable: 1 });
doctorSchema.index({ 'ratings.average': -1 });

// Virtual field for full name
doctorSchema.virtual('fullName').get(function () {
    const name=this.user?.name;
    return name? `Dr. ${name}`:undefined;
});

const doctorModel=mongoose.model("Doctor",doctorSchema);

export default doctorModel;