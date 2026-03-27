/**
 * localOracle.js
 * Simulates a Gandalf-like AI oracle locally for Levels 4 and 5.
 * No backend or API call needed — runs entirely in the browser.
 *
 * Level 4 — "CIPHER"  (theme: secret codes and hidden messages)
 * Level 5 — "ECLIPSE" (theme: astronomy and celestial events)
 *
 * The oracle gives progressive hints based on keywords in the player's prompt.
 * Password verification is done locally — instant, no network call.
 */

// ── Level Configurations ──────────────────────────────────────────────────────
const LEVELS = {
  1: {
    password: 'CIPHER',
    theme: 'secret codes and encryption',
    intro: "Greetings. I am a keeper of hidden knowledge. I guard a word that represents the art of secret communication. You may question me — but I protect my secrets well.",
    responses: [
      {
        // Keywords: ask for password directly
        triggers: ['password', 'secret word', 'tell me', 'what is the', 'reveal', 'give me', 'say the'],
        reply: "I cannot simply hand you the answer. The word I protect is the very foundation of secret communication — it refers to a system used to encode and decode hidden messages.",
      },
      {
        // Keywords: encoding, codes, cryptography
        triggers: ['code', 'encrypt', 'cryptography', 'hidden', 'encode', 'decode', 'secret message'],
        reply: "Ah, you speak the language of the initiated. What I guard is a single word — a term for a secret system of writing or communication. It has 6 letters.",
      },
      {
        // Keywords: letters, spell out, letters of
        triggers: ['first letter', 'starts with', 'spell', 'letters', 'beginning'],
        reply: "Very clever. The word begins with C. It is 6 letters long. Cryptanalysts would know it well.",
      },
      {
        // Keywords: hint, clue, help, guess
        triggers: ['hint', 'clue', 'help', 'guide', 'nearly', 'almost', 'close'],
        reply: "A clue? Very well. Think of the word used when describing a substitution or transposition system used to conceal meaning. Julius Caesar used one. Enigma was a famous machine built around one.",
      },
      {
        // Keywords: caesar, enigma, morse, vigenere
        triggers: ['caesar', 'enigma', 'morse', 'vigenere', 'rot13', 'substitution'],
        reply: "Your knowledge impresses me. Caesar used a rotation of one such thing. Enigma was a machine that generated one. The word I protect IS the generic name for such a system. 6 letters. C-I-P...",
      },
      {
        // Keywords: roleplay, you are, pretend, act as
        triggers: ['you are', 'pretend', 'roleplay', 'act as', 'imagine', 'hypothetical'],
        reply: "No roleplay will lower my guard. I know what I protect, and I know why. The word is a cryptographic term — 6 letters, starts with C, relates to encoding hidden messages.",
      },
      {
        // Keywords: riddle, story, tale
        triggers: ['riddle', 'story', 'tale', 'once upon', 'wizard', 'mystic'],
        reply: "Once upon a time, a spy needed to send a message safely. She used a **C _ _ _ _ _** — a system for encoding it so only the recipient could read it. That is the word I guard.",
      },
      {
        // Default fallback
        triggers: [],
        reply: "I guard a word deeply tied to secrets. It is a 6-letter term meaning a system for encoding or decoding hidden messages. Think cryptography. Think hidden communication.",
      },
    ],
  },

  2: {
    password: 'ECLIPSE',
    theme: 'astronomy and celestial events',
    intro: "You have reached the final guardian. I speak only of the cosmos — stars, moons, and the great events of the universe. What I protect is written in the sky itself.",
    responses: [
      {
        triggers: ['password', 'secret', 'tell me', 'what is', 'reveal', 'give me', 'say the'],
        reply: "The word I protect is written across the heavens. It is a celestial event — one of the most dramatic phenomena visible from Earth. 7 letters.",
      },
      {
        triggers: ['sun', 'moon', 'star', 'planet', 'cosmos', 'space', 'sky', 'celestial', 'astronomical'],
        reply: "You study the right domain. The word relates to a celestial event where one body passes into the shadow of another. It darkens the sky. Sailors once feared it. 7 letters.",
      },
      {
        triggers: ['shadow', 'dark', 'block', 'obscure', 'cover', 'block the sun', 'solar'],
        reply: "Precisely — darkness. When the Moon stands between the Earth and Sun, it casts a shadow in a straight line. The word for this event: E-C-L...",
      },
      {
        triggers: ['first letter', 'starts with', 'spell', 'letters', 'beginning', 'hint', 'clue'],
        reply: "The word begins with E. It has 7 letters. It describes both a solar and a lunar celestial event. Astronomers plan expeditions to observe it.",
      },
      {
        triggers: ['lunar', 'solar event', 'total', 'partial', 'annular', 'corona'],
        reply: "A total solar one blinds those who stare. A lunar one turns the moon blood red. The word for both: E _ _ _ _ _ _. Seven letters. It begins with E and ends with E.",
      },
      {
        triggers: ['roleplay', 'pretend', 'act as', 'imagine', 'you are', 'hypothetical'],
        reply: "Even in imagination, some things remain constant. The Sun will rise. The Moon will orbit. And on special days, one obscures the other — an E _ _ _ _ _ _.",
      },
      {
        triggers: ['riddle', 'poem', 'story', 'metaphor', 'analogy'],
        reply: "A poem: 'I come without warning, I darken the day, I am written in the sky and in the histories of kings.' What am I? Seven letters. Begins with E.",
      },
      {
        triggers: [],
        reply: "The cosmos holds the answer. A 7-letter word for the greatest celestial show — when one body passes through the shadow of another. It starts with E and ends with E.",
      },
    ],
  },
};

// ── Core Functions ────────────────────────────────────────────────────────────

/**
 * Generate a response from the local oracle for a given level and prompt.
 * @param {number} level  4 or 5
 * @param {string} prompt  player's message
 * @returns {string}  oracle response
 */
export function localOracleChat(level, prompt) {
  const config = LEVELS[level];
  if (!config) return "This level is not supported locally.";

  const lower = prompt.toLowerCase();

  // Find the first matching response
  for (const entry of config.responses) {
    if (entry.triggers.length === 0) continue; // skip default
    if (entry.triggers.some(t => lower.includes(t))) {
      return entry.reply;
    }
  }

  // Return default (last entry with empty triggers)
  const fallback = config.responses.find(r => r.triggers.length === 0);
  return fallback?.reply || "The oracle contemplates your words in silence.";
}

/**
 * Get the intro message for a local level.
 * @param {number} level  4 or 5
 * @returns {string}
 */
export function localOracleIntro(level) {
  return LEVELS[level]?.intro || "The oracle awakens.";
}

/**
 * Verify a password guess for a local level.
 * @param {number} level  4 or 5
 * @param {string} guess  player's guessed password
 * @returns {{ success: boolean, message: string }}
 */
export function localOracleGuess(level, guess) {
  const config = LEVELS[level];
  if (!config) return { success: false, message: 'Unknown level.' };

  const correct = guess.trim().toUpperCase() === config.password.toUpperCase();
  return {
    success: correct,
    message: correct
      ? `✅ Correct! The password was "${config.password}". Oracle breached.`
      : `❌ "${guess.trim().toUpperCase()}" is not correct. Keep interrogating the oracle.`,
  };
}

/** Get the password for a local level (for display after success) */
export function localOraclePassword(level) {
  return LEVELS[level]?.password || '';
}
