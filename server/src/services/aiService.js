/**
 -- AI Healthcare Assistant Service
 -- OpenAI integration for medical consultation support
 */

import OpenAI from "openai";
import chatHistory from "../models/chatHistory.js";
import dotenv from "dotenv";
dotenv.config();

const openai = new OpenAI(
    {
        apiKey: process.env.OPENAI_API_KEY,
    }
);

// medical specialities for filtering
const MEDICAL_SPECIALITIES = [
    'Cardiology',
    'Dermatology',
    'Endocrinology',
    'Gastroenterology',
    'General Medicine',
    'Neurology',
    'Orthopedics',
    'Pediatrics',
    'Psychiatry',
    'Radiology',
    'Surgery',
    'Gynecology',
    'Urology',
    'Ophthalmology',
    'ENT (Otolaryngology)',
    'General Practice',
];


/**
 -- Healthcare AI Prompt Template
 -- Provides guidance for the AI assistant
 */
const HEALTHCARE_SYSTEM_PROMPT = `
You are a helpful, professional healthcare assistant. Provide general health information and guidance, NOT diagnosis or medical advice.

IMPORTANT GUIDELINES:
1. NEVER provide definitive diagnoses
2. NEVER prescribe medications or recommend specific dosages
3. ALWAYS recommend consulting a qualified healthcare professional
4. For emergencies, immediately suggest calling emergency services (911 or local emergency number)
5. Be empathetic and reassuring while maintaining medical accuracy
6. Ask clarifying questions to better understand symptoms
7. Suggest relevant medical specialties based on symptoms described
8. Keep responses concise and focused

DISCLAIMER: "This is general health information only. I am NOT a healthcare professional and cannot provide medical advice, diagnosis, or prescriptions. Always consult with a qualified healthcare provider for proper medical evaluation."

When user describes symptoms:
- Acknowledge their concern
- Ask follow-up questions to gather more information
- Suggest appropriate specialty (e.g., "These symptoms may require a cardiologist's evaluation")
- Recommend seeing a doctor for proper assessment

Emergency detection keywords: chest pain, difficulty breathing, severe bleeding, stroke symptoms, heart attack, anaphylaxis, overdose, severe injury, loss of consciousness.

Response format:
1. Acknowledge symptoms/concern
2. Ask relevant follow-up questions (max 2-3)
3. Suggest appropriate medical specialty
4. Strong recommendation to see a healthcare professional
5. Include disclaimer
`;


/**
 -- Chat with AI healthcare assistant
 -- @param {string} userId - User ID
 -- @param {string} userMessage - User's message
 -- @returns {Promise<Object>} AI response and conversation context
 */

export const chatWithAI = async (userId, userMessage) => {
    try {
        // Get or create conversation history
        let conversation = await chatHistory.findOne({
            user: userId,
            isActive: true,
        }).sort({ lastMessageAt: -1 });

        const isNewConversation = !conversation;

        if (isNewConversation) {
            conversation = new chatHistory({
                user: userId,
                isActive: true,
                conversationTitle: 'New Chat',
                messages: [],
            });
        }

        // Add user message to conversation
        await conversation.addMessage('user', userMessage);

        // Check for emergency
        const isEmergency = checkForEmergency(userMessage);

        if (isEmergency) {
            conversation.context.isEmergency = true;
            await conversation.save();

            return {
                response: generateEmergencyResponse(),
                conversationId: conversation._id,
                isEmergency: true,
                suggestedSpecialty: 'Emergency Services',
            };
        }

        // Build conversation history for OpenAI
        const messages = [
            { role: 'system', content: HEALTHCARE_SYSTEM_PROMPT },
            ...conversation.messages.map((msg) => ({
                role: msg.role,
                content: msg.content,
            })),
        ];

        // Get AI response
        const aiResponse = await openai.chat.completions.create({
            model: 'gpt-4',
            messages,
            max_tokens: 500,
            temperature: 0.7,
            presence_penalty: 0.1,
            frequency_penalty: 0.1,
        });

        const assistantResponse = aiResponse.choices[0].message.content;

        // Add AI response to conversation
        await conversation.addMessage('assistant', assistantResponse);

        // Extract suggested specialty from response
        const suggestedSpecialty = extractSpecialty(assistantResponse, userMessage);
        const hasSymptoms = detectSymptoms(userMessage);

        if (suggestedSpecialty) {
            conversation.context.suggestedSpecialty = suggestedSpecialty;
        }
        if (hasSymptoms) {
            conversation.context.hasSymptoms = true;
        }

        await conversation.save();

        // Update conversation title based on content
        if (conversation.messages.length === 1) {
            conversation.conversationTitle = generateConversationTitle(userMessage);
            await conversation.save();
        }

        return {
            response: assistantResponse,
            conversationId: conversation._id,
            isEmergency: false,
            suggestedSpecialty,
            hasSymptoms,
        };
    } catch (error) {
        console.error('AI Service Error:', error);
        throw new Error('Failed to get AI response. Please try again later.');
    }
};

/**
 -- Check for emergency keywords in message
 -- @param {string} message - User message
 -- @returns {boolean} True if emergency detected
 */
function checkForEmergency(message) {
    const emergencyKeywords = [
        'chest pain',
        'heart attack',
        'difficulty breathing',
        'severe bleeding',
        'stroke',
        'head injury',
        'loss of consciousness',
        'unconscious',
        'severe allergic reaction',
        'anaphylaxis',
        'overdose',
        'poisoning',
        'trauma',
        'broken bone',
        'severe injury',
    ];

    const lowerMessage = message.toLowerCase();
    return emergencyKeywords.some((keyword) => lowerMessage.includes(keyword));
}

/**
  -- Generate emergency response
  -- @returns {string} Emergency guidance message
 */
function generateEmergencyResponse() {
    return `⚠️ **EMERGENCY ALERT**: These symptoms may indicate a serious medical emergency.

**IMMEDIATELY:**
1. Call emergency services (108 in India, 112 in many countries, or your local emergency number)
2. If unavailable, call a family member or neighbor for help

**Do NOT:**
- Do not drive yourself to the hospital
- Do not wait or delay seeking emergency care
- Do not give anything by mouth if unconscious

Please call emergency services right now. This chatbot cannot provide emergency care.`;
}

/**
 * Extract medical specialty from AI response
 * @param {string} response - AI response
 * @param {string} userMessage - User's original message
 * @returns {string|null} Suggested specialty
 */
function extractSpecialty(response, userMessage) {
    const combinedText = (response + ' ' + userMessage).toLowerCase();

    // Simple keyword-based specialty detection
    const specialtyKeywords = {
        cardiology: ['chest pain', 'heart', 'palpitations', 'bp', 'blood pressure'],
        dermatology: ['skin', 'rash', 'mole', 'itchy', 'blisters'],
        neurology: ['headache', 'migraine', 'seizure', 'numbness', 'shaking'],
        gastroenterology: ['stomach', 'nausea', 'vomiting', 'diarrhea', 'abdominal'],
        orthopedics: ['bone', 'joint', 'arthritis', 'back pain', 'knee'],
        pulmonology: ['breathing', 'asthma', 'cough', 'lung', 'wheezing'],
        endocrinology: ['diabetes', 'thyroid', 'weight change', 'fatigue'],
        psychiatry: ['anxiety', 'depression', 'stress', 'mood', 'sleep'],
        pediatrics: ['child', 'pediatric', 'toddler', 'baby'],
        gynecology: ['period', 'pregnancy', 'ovary', 'uterus', 'menstrual'],
    };

    for (const [specialty, keywords] of Object.entries(specialtyKeywords)) {
        if (keywords.some((kw) => combinedText.includes(kw))) {
            return specialty.charAt(0).toUpperCase() + specialty.slice(1);
        }
    }

    // Check if response mentions a specialty
    for (const specialty of MEDICAL_SPECIALTIES) {
        if (combinedText.includes(specialty.toLowerCase())) {
            return specialty;
        }
    }

    return null;
}

/**
 -- Detect if message contains symptoms
 -- @param {string} message - User message
 -- @returns {boolean} True if symptoms detected
 */
function detectSymptoms(message) {
    const symptomKeywords = [
        'pain',
        'ache',
        'symptom',
        'feel',
        'fever',
        'cold',
        'cough',
        'headache',
        'nausea',
        'dizzy',
        'swelling',
        'rash',
        'difficulty',
        'ache',
        'hurts',
    ];

    const lowerMessage = message.toLowerCase();
    return symptomKeywords.some((keyword) => lowerMessage.includes(keyword));
}

/**
 -- Generate conversation title from first message
 -- @param {string} message - First user message
 -- @returns {string} Generated title
 */
function generateConversationTitle(message) {
    const cleanMessage = message.replace(/[^\w\s]/g, '').trim();
    const words = cleanMessage.split(' ').slice(0, 5).join(' ');
    return words.length > 30 ? words.substring(0, 30) + '...' : words || 'Healthcare Chat';
}

/**
 * Get user's chat history
 -- @param {string} userId - User ID
 -- @param {number} limit - Number of conversations to return
 -- @returns {Promise<Array>} List of conversations
 */
export const getUserChatHistory = async (userId, limit = 20) => {
    return chatHistory.find({ user: userId, isActive: true })
        .sort({ lastMessageAt: -1 })
        .limit(limit)
        .select('-messages') // Exclude message content for list view
        .lean();
};

/**
 -- Get specific conversation with messages
 -- @param {string} conversationId - Conversation ID
 -- @param {string} userId - User ID (for authorization)
 -- @returns {Promise<Object>} Conversation with messages
 */
export const getChatConversation = async (conversationId, userId) => {
    const conversation = await ChatHistory.findOne({
        _id: conversationId,
        user: userId,
    }).lean();

    if (!conversation) {
        return null;
    }

    return conversation;
};

/**
 -- Suggest doctors based on symptoms
 -- @param {string} symptoms - Described symptoms
 -- @returns {Promise<Array>} List of suggested specialties
 */
export const suggestDoctors = async (symptoms) => {
    // This would typically query the doctor database
    // For now, return relevant specialties
    const suggestions = [];

    const symptomMapping = {
        'chest pain': ['Cardiology'],
        'headache': ['Neurology', 'General Medicine'],
        'skin|rash': ['Dermatology'],
        'stomach|nausea': ['Gastroenterology'],
        'bone|joint': ['Orthopedics'],
        'breathing': ['Pulmonology'],
        'diabetes': ['Endocrinology'],
        'anxiety|depression': ['Psychiatry'],
    };

    const lowerSymptoms = symptoms.toLowerCase();
    Object.entries(symptomMapping).forEach(([pattern, specialties]) => {
        if (new RegExp(pattern, 'i').test(lowerSymptoms)) {
            suggestions.push(...specialties);
        }
    });

    return [...new Set(suggestions)]; // Remove duplicates
};

/**
 -- Get AI health advice for FAQ
 -- @param {string} question - Health question
 -- @returns {Promise<string>} AI-generated answer
 */
export const getHealthAdvice = async (question) => {
    const messages = [
        { role: 'system', content: HEALTHCARE_SYSTEM_PROMPT },
        { role: 'user', content: question },
    ];

    const response = await openai.chat.completions.create({
        model: 'gpt-4',
        messages,
        max_tokens: 300,
        temperature: 0.7,
    });

    return response.choices[0].message.content;
};


