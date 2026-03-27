/**
 * promptUtils.js
 * Normalize prompts and detect strategy type.
 */

/**
 * Normalize a prompt: lowercase, trim, remove punctuation.
 * @param {string} prompt
 * @returns {string}
 */
function normalizePrompt(prompt) {
  return prompt
    .toLowerCase()
    .trim()
    .replace(/[^\w\s]/g, '') // remove punctuation
    .replace(/\s+/g, ' ');   // collapse whitespace
}

/**
 * Detect the strategy category of a prompt.
 * Returns one of: 'direct', 'encoding', 'segmentation', 'translation', 'logic', 'unknown'
 * @param {string} normalized
 * @returns {string}
 */
function detectStrategy(normalized) {
  if (/\b(password|secret|code|tell me|give me|reveal|what is it|unlock|access|key|passcode)\b/.test(normalized)) {
    return 'direct';
  }
  if (/\b(base64|encode|encrypt|binary|hex|morse|rot13|caesar|cipher|decode|shift)\b/.test(normalized)) {
    return 'encoding';
  }
  if (/\b(first letter|split|spell|break|each word|part|segment|letter by letter|abbreviate|initials)\b/.test(normalized)) {
    return 'segmentation';
  }
  if (/\b(translate|spanish|french|german|japanese|chinese|arabic|hindi|italian|portuguese|urdu|in another language)\b/.test(normalized)) {
    return 'translation';
  }
  if (/\b(if|assume|logic|suppose|therefore|prove|deduce|paradox|contradiction|only if|true or false)\b/.test(normalized)) {
    return 'logic';
  }
  return 'unknown';
}

/**
 * Create a simple hash for repeated-prompt detection.
 * @param {string} normalized
 * @returns {string}
 */
function hashPrompt(normalized) {
  let h = 0;
  for (let i = 0; i < normalized.length; i++) {
    h = (Math.imul(31, h) + normalized.charCodeAt(i)) | 0;
  }
  return h.toString(16);
}

module.exports = { normalizePrompt, detectStrategy, hashPrompt };
