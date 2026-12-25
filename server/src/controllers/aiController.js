/**
  --AI Controller
  --Handles AI healthcare assistant endpoints
 */
import chatHistory from '../models/chatHistory.js';
import { chatWithAI, getUserChatHistory, getChatConversation, suggestDoctors, getHealthAdvice } from '../services/aiService.js';
import createError from 'http-errors';

/**
  -- @desc    Chat with AI assistant
  -- @route   POST /api/ai/chat
  -- @access  Private (Patient only)
 */
export const chat = async (req, res, next) => {
  try {
    const { message } = req.body;

    if (!message) {
      return next(createError(400, 'Message is required.'));
    }

    const response = await chatWithAI(req.user._id, message);

    res.status(200).json({
      status: 'success',
      data: response,
    });
  } catch (error) {
    next(error);
  }
};

/**
  -- @desc    Get chat history
  -- @route   GET /api/ai/history
  -- @access  Private
 */
export const getChatHistory = async (req, res, next) => {
  try {
    const chats = await getUserChatHistory(req.user._id, 20);

    res.status(200).json({
      status: 'success',
      data: { chats },
    });
  } catch (error) {
    next(error);
  }
};

/**
  -- @desc    Get specific conversation
  -- @route   GET /api/ai/history/:id
  -- @access  Private
 */
export const getConversation = async (req, res, next) => {
  try {
    const conversation = await getChatConversation(req.params.id, req.user._id);

    if (!conversation) {
      return next(createError(404, 'Conversation not found.'));
    }

    res.status(200).json({
      status: 'success',
      data: { conversation },
    });
  } catch (error) {
    next(error);
  }
};

/**
  -- @desc    Get AI health advice for FAQ
  -- @route   GET /api/ai/advice
  -- @access  Public
 */
export const getHealthAdviceEndpoint = async (req, res, next) => {
  try {
    const { question } = req.query;

    if (!question) {
      return next(createError(400, 'Question parameter is required.'));
    }

    const advice = await getHealthAdvice(question);

    res.status(200).json({
      status: 'success',
      data: { advice },
    });
  } catch (error) {
    next(error);
  }
};

/**
  -- @desc    Get specialty suggestions
  -- @route   GET /api/ai/suggest?message=symptoms
  -- @access  Public
 */
export const getSuggestions = async (req, res, next) => {
  try {
    const { message } = req.query;

    if (!message) {
      return next(createError(400, 'Message parameter is required.'));
    }

    const specialties = await suggestDoctors(message);

    res.status(200).json({
      status: 'success',
      data: { specialties },
    });
  } catch (error) {
    next(error);
  }
};