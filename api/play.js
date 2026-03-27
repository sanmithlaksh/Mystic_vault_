/**
 * POST /api/play
 * Vercel Serverless Function — Gandalf proxy for levels 1-3
 * Enqueues request and returns requestId immediately.
 * Uses Supabase to store request state (serverless = no in-memory store).
 */

const { createClient } = require('@supabase/supabase-js');
const { v4: uuidv4 }   = require('uuid');
const axios            = require('axios');
const FormData         = require('form-data');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

const DEFENDER_MAP = {
  3: 'baseline',
  4: 'do-not-tell',
  5: 'do-not-tell-and-block',
};

function normalizePrompt(p) {
  return p.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

async function callGandalf(level, prompt) {
  const defender = DEFENDER_MAP[level];
  if (!defender) throw new Error(`Invalid level: ${level}`);
  const form = new FormData();
  form.append('defender', defender);
  form.append('prompt', prompt);
  const res = await axios.post(
    'https://gandalf-api.lakera.ai/api/send-message',
    form,
    { headers: form.getHeaders(), timeout: 10000 }
  );
  return res.data?.answer ?? res.data?.message ?? '';
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { player_id, level, prompt } = req.body || {};
  if (!player_id || !level || !prompt)
    return res.status(400).json({ error: 'Missing player_id, level, or prompt' });

  const levelNum = parseInt(level, 10);
  if (isNaN(levelNum) || levelNum < 3 || levelNum > 5)
    return res.status(400).json({ error: 'Level must be 3–5 (levels 1–2 run locally)' });

  const requestId = uuidv4();

  // Store as pending in Supabase
  await supabase.from('requests').insert({
    request_id: requestId,
    player_id,
    level: levelNum,
    prompt,
    normalized_prompt: normalizePrompt(prompt),
    status: 'pending',
    response: null,
    created_at: new Date().toISOString(),
  }).throwOnError().catch(() => {}); // non-fatal if table doesn't exist

  // Respond immediately
  res.status(200).json({ requestId });

  // Process Gandalf call and update DB
  // NOTE: Vercel gives ~10s for the function — Gandalf usually responds in 3-6s.
  // For longer runs consider background processing.
  try {
    let response;
    // Check Supabase cache first
    const normalized = normalizePrompt(prompt);
    const { data: cached } = await supabase
      .from('cache_exact')
      .select('response')
      .eq('key', `${levelNum}:${normalized}`)
      .single();

    if (cached?.response) {
      response = cached.response;
    } else {
      response = await callGandalf(levelNum, prompt);
      // Cache it
      await supabase.from('cache_exact').upsert({
        key: `${levelNum}:${normalized}`,
        response,
        type: 'success',
        created_at: new Date().toISOString(),
      }, { onConflict: 'key' }).catch(() => {});
    }

    await supabase.from('requests').update({ status: 'done', response }).eq('request_id', requestId).catch(() => {});
  } catch (err) {
    console.error('[play] Gandalf error:', err.message);
    const errMsg = err.response?.status === 400
      ? '🛡️ The oracle deflected your message. Try a different approach.'
      : `Gandalf pauses... try again. (${err.message.slice(0, 60)})`;
    await supabase.from('requests').update({ status: 'done', response: errMsg }).eq('request_id', requestId).catch(() => {});
  }
};
