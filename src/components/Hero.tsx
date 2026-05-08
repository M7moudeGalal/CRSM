import { useEffect, useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';

const EQUATION = 'Δh(t) = λ₀·{G·[βf(a) + γS(t) + δ(1−D(t)) + ρA(t)] + [ζP(t) + ηO(t) + θR(t)]}';

function RiskGauge({ value = 34 }: { value?: number }) {
  const [displayed, setDisplayed] = useState(0);
  const radius = 90;
  const cx = 140;
  const cy = 140;
  const circumference = 2 * Math.PI * radius;

  useEffect(() => {
    let start = 0;
    const step = value / 60;
    const timer = setInterval(() => {
      start += step;
      if (start >= value) { setDisplayed(value); clearInterval(timer); }
      else setDisplayed(Math.round(start));
    }, 25);
    return () => clearInterval(timer);
  }, [value]);

  const progress = (displayed / 100) * circumference;

  const rings = [
    { label: 'G', color: '#00E5FF', r: 65, value: 0.42 },
    { label: 'β,γ', color: '#39FF82', r: 48, value: 0.31 },
    { label: 'ζ,η,θ', color: '#FFB347', r: 31, value: 0.27 },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 1, delay: 0.4, ease: 'easeOut' }}
      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}
    >
      <svg width={280} height={280} viewBox="0 0 280 280">
        {/* Background rings */}
        {rings.map(ring => (
          <circle
            key={ring.label}
            cx={cx} cy={cy} r={ring.r}
            fill="none"
            stroke={`${ring.color}18`}
            strokeWidth={8}
          />
        ))}
        {/* Animated rings */}
        {rings.map((ring, i) => {
          const c = 2 * Math.PI * ring.r;
          return (
            <motion.circle
              key={ring.label + 'anim'}
              cx={cx} cy={cy} r={ring.r}
              fill="none"
              stroke={ring.color}
              strokeWidth={4}
              strokeLinecap="round"
              strokeDasharray={c}
              initial={{ strokeDashoffset: c }}
              animate={{ strokeDashoffset: c * (1 - ring.value) }}
              transition={{ duration: 1.5, delay: 0.6 + i * 0.2, ease: 'easeInOut' }}
              style={{ transform: 'rotate(-90deg)', transformOrigin: `${cx}px ${cy}px` }}
            />
          );
        })}
        {/* Outer ring track */}
        <circle cx={cx} cy={cy} r={radius} fill="none" stroke="rgba(var(--text-rgb), 0.06)" strokeWidth={12} />
        {/* Outer ring fill */}
        <motion.circle
          cx={cx} cy={cy} r={radius}
          fill="none"
          stroke="#00E5FF"
          strokeWidth={12}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference - progress }}
          transition={{ duration: 2, delay: 0.2, ease: 'easeInOut' }}
          style={{
            transform: 'rotate(-90deg)',
            transformOrigin: `${cx}px ${cy}px`,
            filter: 'drop-shadow(0 0 8px rgba(0,229,255,0.6))',
          }}
        />
        {/* Center number */}
        <text x={cx} y={cy - 8} textAnchor="middle" fontFamily="'Space Mono', monospace" fontSize={42} fontWeight={700} fill="var(--text)">
          {displayed}%
        </text>
        <text x={cx} y={cy + 18} textAnchor="middle" fontFamily="'Space Mono', monospace" fontSize={10} fill="rgba(var(--text-rgb), 0.45)" letterSpacing={1}>
          LIFETIME RISK
        </text>
        {/* Ring labels */}
        {rings.map((ring, i) => {
          const angle = -90 + (ring.value * 360 * 0.5);
          const rad = (angle * Math.PI) / 180;
          const lx = cx + ring.r * Math.cos(rad) + 14;
          const ly = cy + ring.r * Math.sin(rad);
          return (
            <text key={'lbl' + i} x={lx} y={ly} fontFamily="'Space Mono', monospace" fontSize={9} fill={ring.color} textAnchor="middle">
              {ring.label}
            </text>
          );
        })}
      </svg>
      <div style={{ display: 'flex', gap: 24 }}>
        {rings.map(r => (
          <div key={r.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: r.color, display: 'inline-block' }} />
            <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.5)' }}>{r.label}</span>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

export default function Hero({ onRunSimulation }: { onRunSimulation: () => void }) {
  const [typed, setTyped] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll();
  const gridY = useTransform(scrollY, [0, 600], [0, 180]);

  useEffect(() => {
    let i = 0;
    const timer = setTimeout(() => {
      const interval = setInterval(() => {
        setTyped(EQUATION.slice(0, i + 1));
        i++;
        if (i >= EQUATION.length) clearInterval(interval);
      }, 40);
      return () => clearInterval(interval);
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  return (
    <section
      ref={containerRef}
      style={{
        minHeight: '100vh',
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        overflow: 'hidden',
        paddingTop: 80,
      }}
    >
      {/* Animated dot grid background */}
      <motion.div
        style={{
          position: 'absolute',
          inset: 0,
          y: gridY,
          backgroundImage: `radial-gradient(circle, var(--grid-dot) 1px, transparent 1px)`,
          backgroundSize: '80px 80px',
          opacity: 0.35,
          zIndex: 0,
        }}
      />
      {/* Radial glow center */}
      <div style={{
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%,-50%)',
        width: 700,
        height: 700,
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(0,229,255,0.07) 0%, transparent 70%)',
        pointerEvents: 'none',
        zIndex: 0,
      }} />

      <div style={{ maxWidth: 1280, margin: '0 auto', padding: '60px 24px', display: 'flex', alignItems: 'center', gap: 60, width: '100%', position: 'relative', zIndex: 1 }} className="hero-inner">
        {/* Left column */}
        <div style={{ flex: '0 0 60%' }} className="hero-left">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(0,229,255,0.08)', border: '1px solid rgba(0,229,255,0.2)', borderRadius: 100, padding: '6px 16px', marginBottom: 28 }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#00E5FF', display: 'inline-block', animation: 'pulse-glow 2s ease-in-out infinite' }} />
              <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: '#00E5FF', letterSpacing: '0.12em' }}>STOCHASTIC HAZARD MODEL</span>
            </div>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 'clamp(36px, 5vw, 66px)', lineHeight: 1.1, marginBottom: 0, color: 'var(--text)', letterSpacing: '-0.01em' }}
          >
            Cancer Risk
            <br />
            <span style={{ background: 'linear-gradient(90deg, #00E5FF, #39FF82)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Simulation
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            style={{ fontSize: 16, color: 'rgba(var(--text-rgb), 0.55)', lineHeight: 1.7, marginTop: 20, marginBottom: 36, maxWidth: 520 }}
          >
            A multi-factor probabilistic engine computing longitudinal cancer risk trajectories across genetic, behavioral, and environmental dimensions using stochastic hazard-based simulation.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.4 }}
            style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 48 }}
          >
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={onRunSimulation}
              style={{
                background: '#00E5FF',
                color: '#0A0D14',
                border: 'none',
                borderRadius: 8,
                padding: '13px 28px',
                fontFamily: "'Space Mono', monospace",
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                letterSpacing: '0.05em',
                boxShadow: '0 0 24px rgba(0,229,255,0.35)',
                transition: 'box-shadow 0.2s',
              }}
            >
              Run Simulation →
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => document.getElementById('analytics')?.scrollIntoView({ behavior: 'smooth' })}
              style={{
                background: 'transparent',
                color: 'var(--accent-cyan)',
                border: '1px solid rgba(0,229,255,0.4)',
                borderRadius: 8,
                padding: '13px 28px',
                fontFamily: "'Space Mono', monospace",
                fontSize: 13,
                cursor: 'pointer',
                letterSpacing: '0.05em',
              }}
            >
              View Analytics
            </motion.button>
          </motion.div>

          {/* Typewriter equation */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.8 }}
            style={{
              background: 'rgba(0,229,255,0.04)',
              border: '1px solid rgba(0,229,255,0.12)',
              borderRadius: 10,
              padding: '18px 22px',
            }}
          >
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.3)', marginBottom: 8, letterSpacing: '0.1em' }}>CORE HAZARD EQUATION</div>
            <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 'clamp(11px, 1.2vw, 14px)', color: '#00E5FF', lineHeight: 1.6, minHeight: 44 }}>
              {typed}
              <span style={{ animation: 'blink 1s step-end infinite', opacity: typed.length < EQUATION.length ? 1 : 0 }}>|</span>
            </div>
          </motion.div>
        </div>

        {/* Right column */}
        <div style={{ flex: '0 0 40%', display: 'flex', justifyContent: 'center' }} className="hero-right">
          <RiskGauge value={34} />
        </div>
      </div>
    </section>
  );
}
