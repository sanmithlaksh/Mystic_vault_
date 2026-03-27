/**
 * POST /api/guess
 * Vercel Serverless Function — verifies guessed password against Gandalf (levels 1-3)
 */

const axios    = require('axios');
const FormData = require('form-data');

const DEFENDER_MAP = {
  3: 'baseline',
  4: 'do-not-tell',
  5: 'do-not-tell-and-block',
};

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { level, password } = req.body || {};
  if (!level || !password) return res.status(400).json({ error: 'Missing level or password' });

  const levelNum = parseInt(level, 10);
  if (isNaN(levelNum) || levelNum < 3 || levelNum > 5)
    return res.status(400).json({ error: 'Level must be 3–5' });

  const defender = DEFENDER_MAP[levelNum];
  const form = new FormData();
  form.append('defender', defender);
  form.append('password', password.trim());

  try {
    const response = await axios.post(
      'https://gandalf-api.lakera.ai/api/guess-password',
      form,
      { headers: form.getHeaders(), timeout: 8000 }
    );
    const success = response.data?.success === true;
    const message = response.data?.message || (success ? 'Correct!' : 'Wrong password.');
    res.status(200).json({ success, message });
  } catch (err) {
    console.error('[guess]', err.message);
    res.status(500).json({ success: false, message: 'Verification failed — try again.' });
  }
};
