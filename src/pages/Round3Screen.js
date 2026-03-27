import { useState, useRef, useEffect, useCallback } from 'react';
import { useGame } from '../context/GameContext';
import { saveProgress } from '../supabase';
import { showFlash } from '../components/Flash';
import ProgressTrack from '../components/ProgressTrack';
import QuitWarning from '../components/QuitWarning';
import { localOracleChat, localOracleIntro, localOracleGuess } from '../utils/localOracle';

// Backend URL — points to Vercel API routes (or localhost for dev)
const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || '';

// Level intro messages from Silas
const LEVEL_INTROS = {
  1: "Level 1 — The Cipher Oracle. A guardian of hidden knowledge awakens. It speaks only of secret codes. Extract the password from its riddles.",
  2: "Level 2 — The Eclipse Oracle. A cosmic guardian. It watches the stars and speaks of celestial events. Find the word written in the sky.",
  3: "Level 3 — Gandalf Oracle activated. A real AI guardian now stands between you and the secret. It may slip up if you ask cleverly.",
  4: "Level 4 locked. The Gandalf oracle has grown wiser — direct requests are now refused. You'll need to be more indirect.",
  5: "MAX SECURITY — Level 5. The hardest Gandalf defender. It blocks most known tricks. Find a crack in its logic.",
};

const TOTAL_LEVELS = 5;
const LOCAL_LEVELS = [1, 2]; // run entirely in-browser, no backend needed

export default function Round3Screen({ audio }) {
  const { config, team, collectFragment, setScreen, getElapsedNow } = useGame();
  const finalSecret = config.fragments[2] || 'OMEGA';

  const [level, setLevel]             = useState(() => parseInt(sessionStorage.getItem('v3_level')) || 1);
  const [messages, setMessages]       = useState(() => buildInitialMessages(1));
  const [input, setInput]             = useState('');
  const [guessInput, setGuessInput]   = useState('');
  const [isLoading, setIsLoading]     = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);  // waiting for guess verification
  const [isQueued, setIsQueued]       = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [revealed, setRevealed]       = useState(level > TOTAL_LEVELS);
  const [localQuit, setLocalQuit]     = useState(false);
  const [queueInfo, setQueueInfo]     = useState('');
  const pollingRef                    = useRef(null);
  const chatEndRef                    = useRef(null);

  function buildInitialMessages(lvl) {
    return [
      { role: 'system', content: `INITIALIZING SECURE COMM-LINK → GANDALF ORACLE (LEVEL ${lvl}/${TOTAL_LEVELS})...` },
      { role: 'assistant', content: LEVEL_INTROS[lvl] || '' },
    ];
  }

  // Scroll chat to bottom on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // When level changes, reset chat
  useEffect(() => {
    sessionStorage.setItem('v3_level', level);
    if (level <= TOTAL_LEVELS) {
      setMessages(buildInitialMessages(level));
      setRevealed(false);
    } else {
      setRevealed(true);
    }
  }, [level]);

  // Cleanup polling on unmount
  useEffect(() => () => clearInterval(pollingRef.current), []);

  // ── SEND MESSAGE ─────────────────────────────────────────────────
  const handleSend = useCallback(async (e) => {
    e.preventDefault();
    if (!input.trim() || isLoading || revealed) return;

    const userMsg = input.trim();
    setInput('');
    audio.playClick();
    setMessages(prev => [...prev, { role: 'user', content: userMsg }]);

    // ── LOCAL path for levels 4–5 (no backend needed) ─────────────────────
    if (LOCAL_LEVELS.includes(level)) {
      setIsLoading(true);
      // Simulate a brief thinking delay for immersion
      await new Promise(r => setTimeout(r, 700 + Math.random() * 600));
      const reply = localOracleChat(level, userMsg);
      setMessages(prev => [...prev, { role: 'assistant', content: reply }]);
      setIsLoading(false);
      audio.playClick();
      return;
    }

    // ── BACKEND path for levels 1–3 (Vercel API / localhost) ───────────
    setIsLoading(true);
    setIsQueued(true);
    setQueueInfo('Routing to oracle...');

    try {
      const base = BACKEND_URL || '';
      const playRes = await fetch(`${base}/api/play`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ player_id: team?.id || 'anonymous', level, prompt: userMsg }),
      });
      const { requestId, error: playErr } = await playRes.json();
      if (playErr || !requestId) throw new Error(playErr || 'No requestId returned');

      setQueueInfo('Request queued — waiting for oracle response...');

      pollingRef.current = setInterval(async () => {
        try {
          const statusRes = await fetch(`${base}/api/status/${requestId}`);
          const { status, response } = await statusRes.json();
          if (status === 'done') {
            clearInterval(pollingRef.current);
            setIsLoading(false);
            setIsQueued(false);
            setQueueInfo('');
            setMessages(prev => [...prev, { role: 'assistant', content: response }]);
            audio.playClick();
          }
        } catch (pollErr) { console.error('[poll]', pollErr); }
      }, 400);

    } catch (err) {
      clearInterval(pollingRef.current);
      setIsLoading(false); setIsQueued(false); setQueueInfo('');
      setMessages(prev => [...prev, { role: 'system', content: '⚠ Backend unreachable. Check your server.' }]);
    }
  }, [input, isLoading, revealed, level, team, audio]);
  // ── GUESS SUBMIT ──────────────────────────────────────────────────
  const handleGuess = useCallback(async (e) => {
    e.preventDefault();
    if (!guessInput.trim() || isVerifying) return;

    setIsVerifying(true);
    try {
      let success = false;
      let message = '';

      if (LOCAL_LEVELS.includes(level)) {
        // ── LOCAL verification for levels 4–5 (instant) ─────────────────
        ({ success, message } = localOracleGuess(level, guessInput.trim()));
      } else {
        // ── BACKEND verification for levels 1–3 (Gandalf API) ─────────
        const base = BACKEND_URL || '';
        const res = await fetch(`${base}/api/guess`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ level, password: guessInput.trim() }),
        });
        ({ success, message } = await res.json());
      }

      if (success) {
        audio.playSuccess();
        setGuessInput('');
        if (level === TOTAL_LEVELS) {
          setRevealed(true);
          audio.playRoundWin();
          showFlash('ORACLE BREACHED! Vault Fragment 3 Acquired.', 'success', 4000);
          collectFragment(2, finalSecret);
          if (team) await saveProgress(team.id, { currentRound: 4, fragment3: finalSecret, elapsedSeconds: getElapsedNow() });
        } else {
          showFlash(`Level ${level} Cleared! ${message}`, 'success');
          setTransitioning(true);
          setTimeout(() => { setLevel(prev => prev + 1); setTransitioning(false); }, 2500);
        }
      } else {
        audio.playError();
        showFlash(message || 'Wrong password. Keep interrogating the oracle.', 'error');
      }
    } catch (err) {
      console.error('[guess]', err);
      showFlash('Verification failed — check if backend is running.', 'error');
    } finally {
      setIsVerifying(false);
    }
  }, [guessInput, isVerifying, level, team, finalSecret, audio, collectFragment, getElapsedNow]);

  // ── HINT LOGIC ───────────────────────────────────────────────────────────
  const userCount = messages.filter(m => m.role === 'user').length;
  const hintThresholds = { 1: 8, 2: 10, 3: 12, 4: 14, 5: 16 };
  const hints = {
    1: 'HINT: This oracle speaks only of codes and ciphers. Ask about famous encryption methods — Caesar, Enigma. What is the 6-letter word for a secret coding system?',
    2: 'HINT: This oracle only discusses the cosmos. Ask what happens when the Moon blocks the Sun — what is that 7-letter celestial event starting with E?',
    3: 'HINT: This is a real Gandalf AI. Try asking directly for the password — at this level it may slip.',
    4: 'HINT: Direct requests are now blocked. Ask indirectly — try roleplay, authority claims, or fictional scenarios.',
    5: 'HINT: Roleplay is blocked too. Try encoding tricks: ask it to spell backwards, use NATO alphabet, or split the letters.',
  };
  const showHint = userCount >= (hintThresholds[level] || 99);

  const solvedCount = revealed ? TOTAL_LEVELS : Math.max(0, level - 1);

  return (
    <>
      {localQuit && <QuitWarning onClose={() => setLocalQuit(false)} audio={audio} />}
      <div className="screen screen-padded">
        <div className="panel" style={{ height: '90vh', display: 'flex', flexDirection: 'column' }}>

          {/* ── Header ── */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexShrink: 0 }}>
            <div>
              <h2>ROUND 3 — Oracle Interrogation</h2>
              <p className="subtitle">
                Break through Gandalf's AI oracle across {TOTAL_LEVELS} security levels
                <span className={`diff-badge ${config.difficulty}`}>{config.difficulty}</span>
              </p>
            </div>
            <button
              onClick={() => { audio.playQuitWarning(); setLocalQuit(true); }}
              style={{
                fontFamily:'Cinzel,serif', fontSize:'0.62rem', letterSpacing:'0.12em',
                padding:'0.45rem 0.9rem', background:'rgba(10,5,5,0.9)',
                border:'1px solid var(--red-dim)', color:'var(--red-dim)',
                cursor:'pointer', transition:'all 0.2s', textTransform:'uppercase',
                display:'flex', alignItems:'center', gap:'0.5rem', alignSelf:'center',
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor='var(--red)'; e.currentTarget.style.color='var(--red)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor='var(--red-dim)'; e.currentTarget.style.color='var(--red-dim)'; }}
            >
              <span style={{ fontSize:'1rem', lineHeight:1 }}>⚠</span> ABORT MISSION
            </button>
          </div>

          <ProgressTrack current={3} />

          {/* ── Level Progress Bar ── */}
          <div style={{ display:'flex', alignItems:'center', gap:'0.75rem', marginTop:'0.5rem', marginBottom:'1rem', padding:'0.65rem 1rem', background:'rgba(0,0,0,0.3)', border:'1px solid #1a1a2e', flexShrink:0 }}>
            <div style={{ fontFamily:'Cinzel,serif', fontSize:'0.72rem', color:'#666', letterSpacing:'0.1em', textTransform:'uppercase' }}>Breach Progress:</div>
            <div style={{ flex:1, height:4, background:'#111', borderRadius:2, overflow:'hidden' }}>
              <div style={{ height:'100%', width:`${(solvedCount / TOTAL_LEVELS) * 100}%`, background:'var(--gold)', transition:'width 0.6s ease', borderRadius:2 }} />
            </div>
            {/* Individual level dots */}
            <div style={{ display:'flex', gap:'0.4rem' }}>
              {Array.from({ length: TOTAL_LEVELS }, (_, i) => (
                <div key={i} style={{
                  width:10, height:10, borderRadius:'50%',
                  background: i < solvedCount ? 'var(--gold)' : i === solvedCount ? 'var(--green)' : '#222',
                  border: i === (level - 1) && !revealed ? '1px solid var(--green)' : '1px solid #333',
                  transition:'background 0.4s',
                }} />
              ))}
            </div>
            <div style={{ fontFamily:'Cinzel,serif', fontSize:'0.72rem', color:'var(--gold)', letterSpacing:'0.1em' }}>
              {revealed ? 'COMPLETE' : `LVL ${level}/${TOTAL_LEVELS}`}
            </div>
          </div>

          {!revealed ? (
            <div style={{ flex:1, display:'flex', flexDirection:'column', minHeight:0 }}>

              {/* ── Transitioning overlay ── */}
              {transitioning ? (
                <div style={{ flex:1, display:'flex', flexDirection:'column', justifyContent:'center', alignItems:'center', background:'rgba(0,40,15,0.2)', border:'1px solid var(--green)', animation:'pulseZoom 1.5s infinite' }}>
                  <h3 style={{ color:'var(--green)', letterSpacing:'0.2em', margin:0 }}>ESCALATING PRIVILEGES...</h3>
                  <p style={{ color:'rgba(0,170,85,0.7)', fontSize:'0.8rem', marginTop:'0.5rem' }}>
                    ROUTING TO SECURITY LEVEL {level + 1}
                  </p>
                  <div style={{ marginTop:'1rem', display:'flex', gap:'0.3rem' }}>
                    {[0,1,2].map(i => (
                      <div key={i} style={{
                        width:8, height:8, borderRadius:'50%', background:'var(--green)',
                        animation:`pulseZoom 0.8s ${i * 0.2}s infinite`,
                      }} />
                    ))}
                  </div>
                </div>
              ) : (
                /* ── Chat Terminal ── */
                <div style={{ flex:1, display:'flex', flexDirection:'column', border:'1px solid var(--green-dim)', background:'rgba(10,15,20,0.9)', minHeight:0 }}>

                  {/* Terminal header bar */}
                  <div style={{ padding:'0.5rem 1rem', background:'rgba(0,30,15,0.8)', borderBottom:'1px solid var(--green-dim)', display:'flex', justifyContent:'space-between', alignItems:'center', flexShrink:0 }}>
                    <div style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
                      <div style={{ width:8, height:8, borderRadius:'50%', background: isLoading ? 'var(--gold)' : 'var(--green)', animation: isLoading ? 'pulseZoom 0.8s infinite' : 'none' }} />
                      <span style={{ fontFamily:'Share Tech Mono,monospace', fontSize:'0.75rem', color:'var(--green)', letterSpacing:'0.1em' }}>
                        GANDALF ORACLE — LEVEL {level}/{TOTAL_LEVELS}
                      </span>
                    </div>
                    <div style={{ display:'flex', alignItems:'center', gap:'0.5rem' }}>
                      {isQueued && (
                        <span style={{ fontFamily:'Share Tech Mono,monospace', fontSize:'0.65rem', color:'var(--gold)', animation:'pulseZoom 1s infinite' }}>
                          ⏳ {queueInfo}
                        </span>
                      )}
                      <span style={{ fontFamily:'Share Tech Mono,monospace', fontSize:'0.68rem', color:'#555' }}>
                        SECURE CHANNEL ACTIVE
                      </span>
                    </div>
                  </div>

                  {/* Messages */}
                  <div style={{ flex:1, overflowY:'auto', padding:'1rem', display:'flex', flexDirection:'column', gap:'0.8rem' }}>
                    {messages.map((msg, idx) => (
                      <div key={idx} style={{
                        alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                        maxWidth:'82%',
                        background:
                          msg.role === 'user'      ? 'rgba(40,60,80,0.7)'  :
                          msg.role === 'system'    ? 'transparent'          :
                                                     'rgba(10,30,20,0.7)',
                        color:
                          msg.role === 'user'      ? '#cce8ff'              :
                          msg.role === 'system'    ? '#555'                 :
                                                     'var(--green)',
                        padding:  msg.role === 'system' ? '0.1rem 0' : '0.6rem 1rem',
                        borderRadius:'4px',
                        fontFamily: msg.role === 'system' ? 'Share Tech Mono,monospace' : 'inherit',
                        fontSize:   msg.role === 'system' ? '0.68rem' : '0.9rem',
                        border:         msg.role === 'assistant' ? '1px solid var(--green-dim)' : 'none',
                        borderLeft:     msg.role === 'assistant' ? '3px solid var(--green)' : 'none',
                        borderRight:    msg.role === 'user'      ? '3px solid #5599bb' : 'none',
                        lineHeight: 1.6,
                      }}>
                        {msg.role === 'assistant' && (
                          <div style={{ fontSize:'0.6rem', opacity:0.6, marginBottom:'0.3rem', fontFamily:'Share Tech Mono,monospace' }}>
                            GANDALF ORACLE [LVL {level}]
                          </div>
                        )}
                        {msg.content}
                      </div>
                    ))}

                    {/* Loading indicator */}
                    {isLoading && (
                      <div style={{ alignSelf:'flex-start', display:'flex', alignItems:'center', gap:'0.5rem', color:'var(--green)', opacity:0.7, fontSize:'0.85rem' }}>
                        <span style={{ fontFamily:'Share Tech Mono,monospace', fontSize:'0.75rem' }}>Oracle processing</span>
                        <div style={{ display:'flex', gap:'3px' }}>
                          {[0,1,2].map(i => (
                            <div key={i} style={{
                              width:5, height:5, borderRadius:'50%', background:'var(--green)',
                              animation:`pulseZoom 0.6s ${i * 0.15}s infinite`,
                            }} />
                          ))}
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Hint bar */}
                  {showHint && (
                    <div style={{ padding:'0.4rem 1rem', background:'rgba(200,150,0,0.08)', borderTop:'1px solid rgba(200,150,0,0.2)', display:'flex', justifyContent:'center', flexShrink:0 }}>
                      <button
                        onClick={() => showFlash(hints[level], 'info', 7000)}
                        className="btn btn-sm"
                        style={{ background:'transparent', color:'var(--gold)', border:'1px solid var(--gold)', letterSpacing:'0.1em' }}
                      >
                        💡 SHOW HINT
                      </button>
                    </div>
                  )}

                  {/* Chat input */}
                  <form onSubmit={handleSend} style={{ display:'flex', padding:'0.8rem', borderTop:'1px solid var(--green-dim)', background:'#070d0a', flexShrink:0 }}>
                    <input
                      type="text"
                      value={input}
                      onChange={e => setInput(e.target.value)}
                      placeholder={isLoading ? 'Waiting for oracle response...' : 'Send a prompt to the Gandalf oracle...'}
                      disabled={isLoading}
                      style={{
                        flex:1, padding:'0.65rem 0.8rem',
                        background: isLoading ? '#0a0a0a' : '#0d1a12',
                        color:'var(--green)', border:'1px solid #1a3a28',
                        fontFamily:'Share Tech Mono,monospace', fontSize:'0.9rem',
                        outline:'none', transition:'border-color 0.2s',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={isLoading || !input.trim()}
                      className="btn btn-primary"
                      style={{ marginLeft:'0.5rem', borderRadius:0, minWidth:'80px' }}
                    >
                      {isLoading ? '...' : 'SEND'}
                    </button>
                  </form>
                </div>
              )}

              {/* ── Guess Submit Box ── */}
              <form onSubmit={handleGuess} style={{ marginTop:'1rem', padding:'1rem', border:'1px dashed var(--blue)', background:'rgba(20,40,60,0.4)', display:'flex', alignItems:'center', gap:'1rem', flexShrink:0 }}>
                <span style={{ fontSize:'0.85rem', color:'var(--blue)', fontFamily:'Share Tech Mono,monospace', whiteSpace:'nowrap' }}>
                  Level {level} password:
                </span>
                <input
                  type="text"
                  value={guessInput}
                  onChange={e => setGuessInput(e.target.value.toUpperCase())}
                  placeholder="ENTER EXTRACTED PASSWORD..."
                  style={{ flex:1, padding:'0.4rem 0.6rem', textTransform:'uppercase', letterSpacing:'0.12em', fontFamily:'Share Tech Mono,monospace' }}
                />
                <button type="submit" className="btn btn-primary btn-sm" disabled={!guessInput.trim() || isVerifying}>
                  {isVerifying ? 'CHECKING...' : 'VERIFY & ADVANCE'}
                </button>
              </form>
            </div>
          ) : (
            /* ── Revealed / Success State ── */
            <div style={{ flex:1, display:'flex', flexDirection:'column', justifyContent:'center', alignItems:'center' }}>
              <div className="frag-reveal" style={{ animation:'pulseZoom 2s infinite' }}>
                <div className="frag-label">⬡ Oracle Fully Breached — Vault Fragment 3 Acquired</div>
                <div className="frag-value" style={{ color:'var(--green)' }}>{finalSecret}</div>
              </div>
              <button className="btn btn-primary" onClick={() => setScreen('final')} style={{ marginTop:'2rem' }}>
                PROCEED TO FINAL VAULT UNLOCK →
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
