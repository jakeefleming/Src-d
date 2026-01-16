import OpenAI from 'openai';

let clientInitError = null;
let openaiClientInstance = null;

try {
  // Lazily initialize the OpenAI client using the API key from environment variables.
  // We avoid throwing at import time to keep tests lightweight; call sites should
  // validate configuration before invoking the client.
  openaiClientInstance = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });
} catch (err) {
  clientInitError = err;
}

export const openaiClient = openaiClientInstance;
export const openaiClientError = clientInitError;

export function ensureOpenAIConfigured() {
  if (!process.env.OPENAI_API_KEY) {
    const err = new Error('OpenAI API key is not configured. Set OPENAI_API_KEY.');
    err.status = 500;
    throw err;
  }
}
