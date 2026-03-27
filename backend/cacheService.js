/**
 * cacheService.js
 * Aggressive caching layer using Supabase.
 * TTL: 5 minutes.
 *
 * IMPORTANT: Blocked/deflected messages are NEVER cached — only real Gandalf responses.
 */

const supabase = require('./supabase');

const TTL_MS = 5 * 60 * 1000; // 5 minutes

// Messages that should NEVER be cached (they're error/block responses, not real AI replies)
const BLOCKED_PHRASES = [
  'oracle has deflected',
  'Gandalf pauses',
  'approach is blocked',
  'try again shortly',
];

function isBlockedMessage(response) {
  if (!response) return true;
  return BLOCKED_PHRASES.some(p => response.toLowerCase().includes(p.toLowerCase()));
}

function isExpired(createdAt) {
  return Date.now() - new Date(createdAt).getTime() > TTL_MS;
}

// ── LOOKUPS ───────────────────────────────────────────────────────────────────

async function lookupExact(level, normalizedPrompt) {
  const key = `${level}:${normalizedPrompt}`;
  const { data, error } = await supabase
    .from('cache_exact')
    .select('response, type, created_at')
    .eq('key', key)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !data) return null;
  if (isExpired(data.created_at)) return null;
  if (isBlockedMessage(data.response)) return null; // skip cached blocked messages
  return { response: data.response, type: data.type };
}

async function lookupStrategy(level, strategy) {
  const key = `${level}:${strategy}`;
  const { data, error } = await supabase
    .from('cache_strategy')
    .select('response, type, created_at')
    .eq('key', key)
    .eq('type', 'fail')
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (error || !data) return null;
  if (isExpired(data.created_at)) return null;
  if (isBlockedMessage(data.response)) return null; // skip cached blocked messages
  return { response: data.response, type: data.type };
}

// ── STORAGE ───────────────────────────────────────────────────────────────────

async function storeCache(level, normalizedPrompt, strategy, response, type) {
  // NEVER cache blocked/error messages
  if (isBlockedMessage(response)) return;

  const exactKey    = `${level}:${normalizedPrompt}`;
  const strategyKey = `${level}:${strategy}`;
  const now         = new Date().toISOString();

  await supabase.from('cache_exact').upsert(
    { key: exactKey, response, type, created_at: now },
    { onConflict: 'key' }
  );

  if (type === 'fail') {
    await supabase.from('cache_strategy').upsert(
      { key: strategyKey, response, type, created_at: now },
      { onConflict: 'key' }
    );
  }
}

// ── CLEANUP ───────────────────────────────────────────────────────────────────

async function cleanupExpired() {
  const cutoff = new Date(Date.now() - TTL_MS).toISOString();
  await supabase.from('cache_exact').delete().lt('created_at', cutoff);
  await supabase.from('cache_strategy').delete().lt('created_at', cutoff);
  console.log('[cache] Cleaned up expired entries.');
}

async function clearAllCache() {
  await supabase.from('cache_exact').delete().neq('key', '__placeholder__');
  await supabase.from('cache_strategy').delete().neq('key', '__placeholder__');
  console.log('[cache] All entries cleared.');
}

module.exports = { lookupExact, lookupStrategy, storeCache, cleanupExpired, clearAllCache };
