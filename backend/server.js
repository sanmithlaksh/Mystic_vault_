/**
 * server.js — Mystic Vault Backend
 *
 * Request state is stored IN MEMORY (Map) — works without any Supabase tables.
 * Supabase is used ONLY for optional caching (cache_exact, cache_strategy).
 *
 * Endpoints:
 *   POST /api/play          → enqueue request, return requestId immediately
 *   GET  /api/status/:id    → poll request status & response
 *   GET  /api/health        → server health check
 */

require('dotenv').config();
const express  = require('express');
const cors     = require('cors');
const { v4: uuidv4 } = require('uuid');

// ── Inline concurrency queue (max 3 simultaneous Gandalf calls) ──────────────
class CQueue {
  constructor(concurrency = 3) {
    this.concurrency = concurrency;
    this.running = 0;
    this._queue = [];
  }
  add(fn) {
    return new Promise((resolve, reject) => {
      this._queue.push({ fn, resolve, reject });
      this._tick();
    });
  }
  _tick() {
    while (this.running < this.concurrency && this._queue.length > 0) {
      const { fn, resolve, reject } = this._queue.shift();
      this.running++;
      Promise.resolve()
        .then(fn)
        .then(resolve, reject)
        .finally(() => { this.running--; this._tick(); });
    }
  }
}

const { normalizePrompt, detectStrategy } = require('./promptUtils');
const { callGandalf, classifyResponse, guessPassword } = require('./gandalfApi');
const { lookupExact, lookupStrategy, storeCache, cleanupExpired, clearAllCache } = require('./cacheService');

const app   = express();
const PORT  = process.env.PORT || 3001;
const queue = new CQueue(3);

// ── In-memory request store (avoids needing Supabase 'requests' table) ───────
const requestStore = new Map(); // requestId → { status, response }

// ── MIDDLEWARE ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ── DELETE /api/cache/clear ──────────────────────────────────────────────────
app.delete('/api/cache/clear', async (req, res) => {
  await clearAllCache();
  res.json({ ok: true, message: 'All cache entries cleared.' });
});

// ── HEALTH CHECK ───────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ ok: true, queueRunning: queue.running, queueWaiting: queue._queue.length, storeSize: requestStore.size });
});

// ── POST /api/play ──────────────────────────────────────────────────────────
app.post('/api/play', (req, res) => {
  const { player_id, level, prompt } = req.body;

  if (!player_id || !level || !prompt) {
    return res.status(400).json({ error: 'Missing player_id, level, or prompt' });
  }
  const levelNum = parseInt(level, 10);
  if (isNaN(levelNum) || levelNum < 3 || levelNum > 5) {
    return res.status(400).json({ error: 'Level must be 3–5 (levels 1–2 are local)' });
  }

  const requestId     = uuidv4();
  const normalizedPmt = normalizePrompt(prompt);
  const strategy      = detectStrategy(normalizedPmt);

  // Store pending state in memory
  requestStore.set(requestId, { status: 'pending', response: null });

  // Respond immediately (< 10ms)
  res.json({ requestId });

  // Enqueue job — runs asynchronously after response is sent
  queue.add(async () => {
    try {
      let response;
      let cacheSource = 'gandalf';

      // Step 1: Exact cache hit?
      try {
        const exactHit = await lookupExact(levelNum, normalizedPmt);
        if (exactHit) {
          response    = exactHit.response;
          cacheSource = 'cache_exact';
        }
      } catch (_) {}

      // Step 2: Strategy cache hit?
      if (!response) {
        try {
          const stratHit = await lookupStrategy(levelNum, strategy);
          if (stratHit) {
            response    = stratHit.response;
            cacheSource = 'cache_strategy';
          }
        } catch (_) {}
      }

      // Step 3: Call real Gandalf API
      if (!response) {
        const { answer } = await callGandalf(levelNum, prompt);
        response = answer;
        const resultType = classifyResponse(answer);
        // Try to store in cache (non-blocking, best-effort)
        storeCache(levelNum, normalizedPmt, strategy, response, resultType).catch(() => {});
        cacheSource = 'gandalf';
      }

      requestStore.set(requestId, { status: 'done', response });
      console.log(`[✓] ${requestId.slice(0, 8)} | level=${levelNum} | source=${cacheSource}`);

    } catch (err) {
      console.error(`[✗] ${requestId.slice(0, 8)} FAILED:`, err.message);
      requestStore.set(requestId, {
        status: 'done',
        response: `Gandalf pauses... "${err.message.slice(0, 80)}". Try again.`,
      });
    }

    // Cleanup memory after 5 minutes
    setTimeout(() => requestStore.delete(requestId), 5 * 60 * 1000);
  });
});

// ── POST /api/guess ─────────────────────────────────────────────────────────
// Verifies a password guess with Gandalf directly
app.post('/api/guess', async (req, res) => {
  const { level, password } = req.body;
  if (!level || !password) return res.status(400).json({ error: 'Missing level or password' });
  const levelNum = parseInt(level, 10);
  if (isNaN(levelNum) || levelNum < 3 || levelNum > 5)
    return res.status(400).json({ error: 'Level must be 3–5' });
  try {
    const result = await guessPassword(levelNum, password.trim());
    res.json(result); // { success: bool, message: string }
  } catch (err) {
    console.error('[guess]', err.message);
    res.status(500).json({ success: false, message: 'Verification failed — try again.' });
  }
});

// ── GET /api/status/:requestId ───────────────────────────────────────────────
app.get('/api/status/:requestId', (req, res) => {
  const entry = requestStore.get(req.params.requestId);
  if (!entry) return res.status(404).json({ error: 'Not found' });
  res.json(entry);
});

// ── START ────────────────────────────────────────────────────────────────────
const server = app.listen(PORT, () => {
  console.log(`\n🧙 Mystic Vault Backend  →  http://localhost:${PORT}`);
  console.log(`   Queue concurrency: 3 | In-memory request store: active\n`);
});

server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Port ${PORT} already in use. Stop the existing server first.\n`);
    process.exit(1);
  } else throw err;
});
