import { useRef, useMemo } from 'react';
import { motion, useInView } from 'framer-motion';
import { calculateRisk, SCENARIO_PRESETS, type RiskInputs } from '../utils/riskCalculator';
import { getSimulationLambda0 } from '../utils/populationSimulation';
import { LineChart, Line, ResponsiveContainer, Tooltip } from 'recharts';
import HintIcon from './HintIcon';

interface ScenarioCardProps {
  preset: RiskInputs & { label: string };
  color: string;
  delay: number;
  onSelect: (inputs: RiskInputs) => void;
}

function RiskArc({ value, color, size = 100 }: { value: number; color: string; size?: number }) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.38;
  const circumference = 2 * Math.PI * r;
  const progress = (value / 100) * circumference;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(var(--text-rgb), 0.07)" strokeWidth={7} />
      <motion.circle
        cx={cx} cy={cy} r={r}
        fill="none"
        stroke={color}
        strokeWidth={7}
        strokeLinecap="round"
        strokeDasharray={circumference}
        initial={{ strokeDashoffset: circumference }}
        animate={{ strokeDashoffset: circumference - progress }}
        transition={{ duration: 1.8, ease: 'easeInOut' }}
        style={{ transform: 'rotate(-90deg)', transformOrigin: `${cx}px ${cy}px`, filter: `drop-shadow(0 0 6px ${color}80)` }}
      />
      <text x={cx} y={cy + 1} textAnchor="middle" dominantBaseline="middle" fontFamily="'Space Mono', monospace" fontSize={size * 0.16} fontWeight={700} fill={color}>
        {value}%
      </text>
    </svg>
  );
}

function ScenarioCard({ preset, color, delay, onSelect }: ScenarioCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });
  const result = useMemo(
    () => calculateRisk(preset, { lambda0: getSimulationLambda0(preset.country) }),
    [preset],
  );

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 30 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.6, delay }}
      whileHover={{ scale: 1.03, boxShadow: `0 0 32px ${color}25` }}
      onClick={() => onSelect(preset)}
      style={{
        background: 'rgba(var(--text-rgb), 0.04)',
        border: `1px solid ${color}25`,
        borderRadius: 12,
        padding: '28px 24px',
        cursor: 'pointer',
        transition: 'border-color 0.2s',
      }}
    >
      <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 18, color: 'var(--text)', marginBottom: 6 }}>{preset.label}</div>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: color, marginBottom: 20 }}>{preset.country} · Age {preset.age}</div>

      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 20 }}>
        <RiskArc value={result.totalRisk} color={color} size={110} />
      </div>

      {/* Contribution pills */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 20 }}>
        {[
          { label: 'Genetic', val: result.geneticContrib },
          { label: 'Behavioral', val: result.behavioralContrib },
          { label: 'Environmental', val: result.environmentalContrib },
        ].map(pill => (
          <span key={pill.label} style={{
            fontFamily: "'Space Mono', monospace",
            fontSize: 10,
            background: `${color}18`,
            border: `1px solid ${color}30`,
            color: color,
            borderRadius: 100,
            padding: '4px 10px',
          }}>
            {pill.label} {pill.val.toFixed(0)}%
          </span>
        ))}
      </div>

      {/* Sparkline */}
      <div style={{ height: 60 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={result.trajectory}>
            <Line type="monotone" dataKey="risk" stroke={color} strokeWidth={1.5} dot={false} isAnimationActive />
            <Tooltip
              contentStyle={{ background: 'var(--tooltip-bg)', border: `1px solid ${color}30`, borderRadius: 6, fontFamily: "'Space Mono', monospace", fontSize: 10 }}
              formatter={(v) => [`${v}%`, 'Risk']}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Top factor */}
      <div style={{ marginTop: 14, padding: '8px 12px', background: 'rgba(var(--text-rgb), 0.03)', borderRadius: 6 }}>
        <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 10, color: 'rgba(var(--text-rgb), 0.35)' }}>TOP FACTOR  </span>
        <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: color }}>{result.factorBreakdown[0].name}</span>
      </div>
    </motion.div>
  );
}

interface ScenariosProps {
  onSelectScenario: (inputs: RiskInputs) => void;
}

export default function Scenarios({ onSelectScenario }: ScenariosProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });

  const scenarios = [
    { preset: SCENARIO_PRESETS.highRisk, color: '#FF4D6D' },
    { preset: SCENARIO_PRESETS.average, color: '#FFB347' },
    { preset: SCENARIO_PRESETS.lowRisk, color: '#39FF82' },
  ];

  return (
    <section id="scenarios" style={{ padding: '100px 24px', background: 'rgba(57,255,130,0.015)', borderTop: '1px solid rgba(var(--text-rgb), 0.04)', borderBottom: '1px solid rgba(var(--text-rgb), 0.04)' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: 40 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          style={{ marginBottom: 48 }}
        >
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: '#00E5FF', letterSpacing: '0.15em', marginBottom: 12 }}>05 — SCENARIOS</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 'clamp(28px, 4vw, 46px)', color: 'var(--text)', margin: 0 }}>
              Scenario Analysis
            </h2>
            <HintIcon hint="Click a scenario card to load its inputs into the calculator. Use this for quick comparisons (high vs average vs low risk) before customizing sliders." />
          </div>
          <p style={{ color: 'rgba(var(--text-rgb), 0.45)', marginTop: 12, fontSize: 15 }}>
            Three preset risk profiles. Click any card to load its parameters into the calculator.
          </p>
        </motion.div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 24 }}>
          {scenarios.map(({ preset, color }, i) => (
            <ScenarioCard
              key={preset.label}
              preset={preset}
              color={color}
              delay={i * 0.15}
              onSelect={onSelectScenario}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
