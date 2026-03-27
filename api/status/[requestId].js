/**
 * GET /api/status/[requestId]
 * Polls Supabase for the status of a queued Gandalf request.
 */

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const { requestId } = req.query;
  if (!requestId) return res.status(400).json({ error: 'Missing requestId' });

  const { data, error } = await supabase
    .from('requests')
    .select('status, response')
    .eq('request_id', requestId)
    .single();

  if (error || !data) return res.status(404).json({ error: 'Not found' });
  res.status(200).json({ status: data.status, response: data.response });
};
