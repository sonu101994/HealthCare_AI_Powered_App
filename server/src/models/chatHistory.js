/* 
    --chatHistory model--
    --handles AI healthcare chat history sessions
*/
import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
    {
        role: {
            type: String,
            enum: ['user', 'assistant', 'system'],
            required: true,
        },
        content: {
            type: String,
            required: true,
        },
        timestamps: {
            type: Date,
            default: Date.now(),
        }
    },
    {
        _id: false,
    }
);

const chatHistorySchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            index: true,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        conversationTitle: {
            type: String,
            trim: true,
            maxlength: [100, 'Title too long'],
        },
        messages: [messageSchema],
        lastMessageAt: {
            type: Date,
            default: Date.now,
            index: true,
        },
        context: {
            hasSymptoms: {
                type: Boolean,
                default: false,
            },
            suspectedCondition: {
                type: String,
                trim: true,
                maxlength: [200, 'Condition name too long'],
            },
            suggestedSpecialty: {
                type: String,
                trim: true,
                maxlength: [100, 'Specialty name too long'],
            },
            isEmergency: {
                type: Boolean,
                default: false,
            },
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
chatHistorySchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    next();
});

// Indexes for efficient queries
chatHistorySchema.index({ user: 1, lastMessageAt: -1 });
chatHistorySchema.index({ createdAt: -1 });
chatHistorySchema.index({ isActive: 1 });

// Method to add a message
chatHistorySchema.methods.addMessage = function (role, content) {
    this.messages.push({
        role,
        content,
        timestamp: new Date(),
    });
    this.lastMessageAt = new Date();
    return this.save();
};

// Method to get conversation summary
chatHistorySchema.methods.getSummary = function () {
    const messageCount = this.messages.length;
    const lastMessage = this.messages[messages.length - 1];

    return {
        conversationId: this._id,
        title: this.conversationTitle,
        messageCount,
        lastMessage: lastMessage ? lastMessage.content.substring(0, 100) : '',
        lastMessageAt: this.lastMessageAt,
        hasSymptoms: this.context?.hasSymptoms || false,
        isEmergency: this.context?.isEmergency || false,
    };
};


const chatHistoryModel=mongoose.model("Chat",chatHistorySchema);

export default chatHistoryModel;