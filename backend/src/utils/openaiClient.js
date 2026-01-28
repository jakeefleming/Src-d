import OpenAI from 'openai';

let clientInitError = null;
let openaiClientInstance = null;

function initializeClient() {
  if (openaiClientInstance !== null || clientInitError !== null) {
    return; // Already initialized or failed
  }

  if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY.trim() === '') {
    clientInitError = new Error('OpenAI API key is not configured. Set OPENAI_API_KEY in your .env file.');
    return;
  }

  try {
    openaiClientInstance = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  } catch (err) {
    clientInitError = err;
  }
}

// Initialize lazily - only when first accessed
function getClient() {
  initializeClient();
  if (clientInitError) {
    throw clientInitError;
  }
  if (!openaiClientInstance) {
    throw new Error('OpenAI client failed to initialize');
  }
  return openaiClientInstance;
}

// Export a proxy that initializes on first access
export const openaiClient = {
  get chat() {
    return getClient().chat;
  }
};

export let openaiClientError = null;

export function ensureOpenAIConfigured() {
  initializeClient();
  if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY.trim() === '') {
    const err = new Error('OpenAI API key is not configured. Set OPENAI_API_KEY in your .env file.');
    err.status = 500;
    throw err;
  }
  if (clientInitError) {
    openaiClientError = clientInitError;
    throw clientInitError;
  }
}
