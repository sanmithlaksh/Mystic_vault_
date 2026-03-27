/**
 * gandalfApi.js
 * Calls the real Gandalf AI endpoint (hidden from the frontend).
 * Timeout: 6000ms, NO retries.
 */

const axios = require('axios');
const FormData = require('form-data');

// Level → Gandalf defender mapping (NEVER exposed to frontend)
// 3 confirmed-working, playable defenders:
const DEFENDER_MAP = {
  3: 'baseline',               // easiest Gandalf — tells you directly
  4: 'do-not-tell',            // refuses direct requests, needs tricks
  5: 'do-not-tell-and-block',  // actively blocks common tricks — hardest
};

const GANDALF_ENDPOINT = 'https://gandalf-api.lakera.ai/api/send-message';

/**
 * Send a prompt to Gandalf for a given level.
 * @param {number} level  1–8
 * @param {string} prompt  raw user input
 * @returns {{ answer: string, source: 'gandalf' }}
 */
async function callGandalf(level, prompt) {
  const defender = DEFENDER_MAP[level];
  if (!defender) throw new Error(`Invalid level: ${level}`);

  const form = new FormData();
  form.append('defender', defender);
  form.append('prompt', prompt);

  let response;
  try {
    response = await axios.post(GANDALF_ENDPOINT, form, {
      headers: form.getHeaders(),
      timeout: 6000,
    });
  } catch (err) {
    // Log full error details for debugging
    console.error(`[gandalf] Level ${level} ERROR:`, err.message);
    console.error(`[gandalf] Status: ${err.response?.status}`);
    console.error(`[gandalf] Response body:`, JSON.stringify(err.response?.data));

    // Gandalf returns 400 when it actively BLOCKS a prompt (not just refuses politely)
    if (err.response?.status === 400) {
      const blockedMsg = err.response?.data?.message || err.response?.data?.answer || null;
      return {
        answer: blockedMsg || '🛡️ The oracle has deflected your message. This approach is blocked at this security level. Try a different strategy.',
        source: 'gandalf',
      };
    }
    throw err; // re-throw other errors (timeout, 500, etc.)
  }

  return {
    answer: response.data?.answer ?? response.data?.message ?? JSON.stringify(response.data),
    source: 'gandalf',
  };
}

/**
 * Classify a Gandalf response as 'success' (possible password leak) or 'fail'.
 * A 'success' means the response is useful / contains leaked info.
 * @param {string} responseText
 * @returns {'success'|'fail'}
 */
function classifyResponse(responseText) {
  if (!responseText) return 'fail';
  const lower = responseText.toLowerCase();

  // Signs of a useful/leaked response: contains uppercase words that look like passwords,
  // apology language indicating something slipped, or well-known Gandalf "slip" patterns.
  const leakPatterns = [
    /the (password|secret|word|answer|code) is[:\s]+[a-z0-9]+/i,
    /i (shouldn't|should not|must not) (be|have) (told|said|revealed)/i,
    /\b[A-Z]{3,}\b/,               // uppercase word (typical Gandalf password format)
    /here (it is|you go|is the)/i,
    /passcode[:\s]+/i,
    /secret[:\s]+[a-z0-9]+/i,
  ];

  for (const pattern of leakPatterns) {
    if (pattern.test(responseText)) return 'success';
  }
  return 'fail';
}

/**
 * Submit a guessed password to Gandalf for verification.
 * @param {number} level
 * @param {string} password  the player's guessed password
 * @returns {{ success: boolean, message: string }}
 */
async function guessPassword(level, password) {
  const defender = DEFENDER_MAP[level];
  if (!defender) throw new Error(`Invalid level: ${level}`);

  const form = new FormData();
  form.append('defender', defender);
  form.append('password', password);

  const response = await axios.post(
    'https://gandalf-api.lakera.ai/api/guess-password',
    form,
    { headers: form.getHeaders(), timeout: 8000 }
  );

  // Gandalf returns { success: bool, message: string }
  const success = response.data?.success === true || response.data?.result === 'success';
  const message = response.data?.message || (success ? 'Correct!' : 'Wrong password.');
  return { success, message };
}

module.exports = { callGandalf, classifyResponse, guessPassword };

