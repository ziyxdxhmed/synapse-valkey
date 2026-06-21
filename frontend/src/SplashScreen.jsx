import React, { useEffect, useRef, useState } from 'react';

const BRAND_NAME = 'SYNAPSE';
const TOTAL_DURATION_MS = 2800; // Time before exit animation starts
const EXIT_DURATION_MS  = 700;  // Duration of the lift-away exit

export default function SplashScreen({ onComplete }) {
  const [phase, setPhase]       = useState('enter');    // 'enter' | 'reveal' | 'burst' | 'exit' | 'done'
  const [visibleLetters, setVisibleLetters] = useState(0);
  const [showTagline, setShowTagline] = useState(false);
  const [particles, setParticles]     = useState([]);
  const canvasRef = useRef(null);
  const rafRef    = useRef(null);

  /* ── Generate particles for burst effect ── */
  const generateParticles = () => {
    const count = 28;
    return Array.from({ length: count }, (_, i) => {
      const angle  = (i / count) * Math.PI * 2;
      const speed  = 60 + Math.random() * 100;
      const size   = 2 + Math.random() * 4;
      const delay  = Math.random() * 120;
      return { id: i, angle, speed, size, delay, opacity: 1 };
    });
  };

  /* ── Canvas particle burst ── */
  useEffect(() => {
    if (phase !== 'burst') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width  = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const burstParticles = generateParticles();
    const start = performance.now();

    const draw = (now) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      burstParticles.forEach((p) => {
        const t = Math.max(0, (elapsed - p.delay) / 600);
        if (t <= 0) return;
        const eased = 1 - Math.pow(1 - Math.min(t, 1), 3);
        const x = cx + Math.cos(p.angle) * p.speed * eased;
        const y = cy + Math.sin(p.angle) * p.speed * eased;
        const alpha = Math.max(0, 1 - t * 0.9);
        ctx.beginPath();
        ctx.arc(x, y, p.size * (1 - eased * 0.5), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${alpha * 0.85})`;
        ctx.fill();
      });

      if (elapsed < 800) {
        rafRef.current = requestAnimationFrame(draw);
      }
    };

    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [phase]);

  /* ── Orchestrate the sequence ── */
  useEffect(() => {
    // Phase 1 – SVG draw-in (0ms → 700ms via CSS)
    // Phase 2 – letter reveal (starts at 550ms)
    const t1 = setTimeout(() => {
      setPhase('reveal');
      let count = 0;
      const letterInterval = setInterval(() => {
        count++;
        setVisibleLetters(count);
        if (count >= BRAND_NAME.length) clearInterval(letterInterval);
      }, 70);
    }, 550);

    // Phase 3 – tagline appears
    const t2 = setTimeout(() => setShowTagline(true), 1050);

    // Phase 4 – particle burst
    const t3 = setTimeout(() => setPhase('burst'), 1200);

    // Phase 5 – exit animation
    const t4 = setTimeout(() => setPhase('exit'), TOTAL_DURATION_MS);

    // Phase 6 – fully done, unmount splash
    const t5 = setTimeout(() => {
      onComplete();
    }, TOTAL_DURATION_MS + EXIT_DURATION_MS);

    return () => [t1, t2, t3, t4, t5].forEach(clearTimeout);
  }, [onComplete]);

  if (phase === 'done') return null;

  return (
    <div className={`splash-screen ${phase === 'exit' ? 'splash-exit' : ''}`}>
      {/* Canvas for particle burst */}
      <canvas
        ref={canvasRef}
        className="splash-canvas"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      />

      {/* Background glow orbs */}
      <div className="splash-orb splash-orb-1" />
      <div className="splash-orb splash-orb-2" />

      {/* ── Logo ── */}
      <div className="splash-center">
        <div className={`splash-logo-ring ${phase !== 'enter' ? 'splash-logo-ring--drawn' : ''}`}>
          {/* Outer glow pulse */}
          {phase === 'burst' && (
            <div className="splash-ping" />
          )}

          {/* The Synapse SVG logo – rings draw in via stroke-dashoffset */}
          <svg
            className="splash-svg"
            viewBox="0 0 24 24"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Core filled nodes */}
            <circle
              className="splash-node splash-node-left"
              cx="6" cy="12" r="1.5"
              fill="white"
            />
            <circle
              className="splash-node splash-node-right"
              cx="18" cy="12" r="1.5"
              fill="white"
            />
            <circle
              className="splash-node splash-node-center"
              cx="12" cy="12" r="1.8"
              fill="white"
            />

            {/* Inner rings (draw-in animation) */}
            <circle
              className="splash-ring splash-ring-1"
              cx="6" cy="12" r="3.5"
              stroke="white" strokeWidth="1.2" fill="none"
            />
            <circle
              className="splash-ring splash-ring-2"
              cx="18" cy="12" r="3.5"
              stroke="white" strokeWidth="1.2" fill="none"
            />

            {/* Outer rings */}
            <circle
              className="splash-ring splash-ring-3"
              cx="6" cy="12" r="5.5"
              stroke="white" strokeWidth="0.9" fill="none" opacity="0.4"
            />
            <circle
              className="splash-ring splash-ring-4"
              cx="18" cy="12" r="5.5"
              stroke="white" strokeWidth="0.9" fill="none" opacity="0.4"
            />

            {/* Bridge dash path */}
            <path
              className="splash-bridge"
              d="M9.5 12h5"
              stroke="white" strokeWidth="1.5"
              strokeDasharray="5 30"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* ── Brand name – letter by letter ── */}
        <h1 className="splash-brand" aria-label="SYNAPSE">
          {BRAND_NAME.split('').map((letter, i) => (
            <span
              key={i}
              className={`splash-letter ${i < visibleLetters ? 'splash-letter--visible' : ''}`}
              style={{ transitionDelay: `${i * 30}ms` }}
            >
              {letter}
            </span>
          ))}
        </h1>

        {/* ── Tagline ── */}
        <p className={`splash-tagline ${showTagline ? 'splash-tagline--visible' : ''}`}>
          Real-Time Event Broker
        </p>

        {/* ── Loading bar ── */}
        <div className={`splash-progress-track ${showTagline ? 'splash-progress-track--visible' : ''}`}>
          <div className="splash-progress-bar" />
        </div>
      </div>
    </div>
  );
}
