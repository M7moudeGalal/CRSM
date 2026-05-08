import { useRef, useMemo } from 'react';
import { motion, useInView } from 'framer-motion';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ReferenceLine, ResponsiveContainer,
} from 'recharts';
import { COUNTRY_PARAMS, getTrajectoryForCountry } from '../utils/riskCalculator';
import HintIcon from './HintIcon';

export default function SurvivalCurves() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });

  const chartData = useMemo(() => {
    const egypt = getTrajectoryForCountry('Egypt');
    const usa = getTrajectoryForCountry('USA');
    const japan = getTrajectoryForCountry('Japan');
    return egypt.map((pt, i) => ({
      age: pt.age,
      Egypt: pt.risk,
      USA: usa[i].risk,
      Japan: japan[i].risk,
    }));
  }, []);

  return (
    <section id="trajectories" style={{ padding: '100px 24px' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: 40 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          style={{ marginBottom: 48 }}
        >
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: '#00E5FF', letterSpacing: '0.15em', marginBottom: 12 }}>06 — VISUALIZATION</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 'clamp(28px, 4vw, 46px)', color: 'var(--text)', margin: 0 }}>
              Lifetime Risk Trajectories
            </h2>
            <HintIcon hint="Use this chart to compare how risk accumulates with age across countries. Hover points to see the risk % at each age." />
          </div>
          <p style={{ color: 'rgba(var(--text-rgb), 0.45)', marginTop: 12, fontSize: 15 }}>
            Cumulative cancer risk P(T) from age 20 to 85 across three national cohorts.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.7, delay: 0.2 }}
          style={{
            background: 'rgba(var(--text-rgb), 0.03)',
            border: '1px solid rgba(var(--text-rgb), 0.08)',
            borderRadius: 12,
            padding: '32px 24px 20px',
          }}
        >
          <ResponsiveContainer width="100%" height={400}>
            <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.04)" />
              <XAxis
                dataKey="age"
                tick={{ fontFamily: "'Space Mono', monospace", fontSize: 11, fill: 'rgba(var(--text-rgb), 0.35)' }}
                label={{ value: 'Age (years)', position: 'insideBottom', offset: -6, fontFamily: "'Space Mono', monospace", fontSize: 11, fill: 'rgba(var(--text-rgb), 0.3)' }}
              />
              <YAxis
                tick={{ fontFamily: "'Space Mono', monospace", fontSize: 11, fill: 'rgba(var(--text-rgb), 0.35)' }}
                tickFormatter={(v) => `${v}%`}
                label={{ value: 'Cumulative Risk', angle: -90, position: 'insideLeft', fontFamily: "'Space Mono', monospace", fontSize: 11, fill: 'rgba(var(--text-rgb), 0.3)', dy: 60 }}
              />
              <Tooltip
                contentStyle={{
                  background: 'var(--tooltip-bg)',
                  border: '1px solid rgba(0,229,255,0.2)',
                  borderRadius: 8,
                  fontFamily: "'Space Mono', monospace",
                  fontSize: 12,
                }}
                labelStyle={{ color: '#00E5FF', marginBottom: 4 }}
                formatter={(v, name) => [`${Number(v).toFixed(1)}%`, String(name)]}
                labelFormatter={(label) => `Age ${label}`}
              />
              <Legend
                wrapperStyle={{ fontFamily: "'Space Mono', monospace", fontSize: 12 }}
                formatter={(value) => <span style={{ color: 'rgba(var(--text-rgb), 0.6)' }}>{value}</span>}
              />
              <ReferenceLine
                x={50}
                stroke="rgba(var(--text-rgb), 0.2)"
                strokeDasharray="6 4"
                label={{ value: 'Midpoint', position: 'top', fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.3)' }}
              />
              <ReferenceLine
                x={70}
                stroke="rgba(255,75,75,0.3)"
                strokeDasharray="6 4"
                label={{ value: 'High-risk zone', position: 'top', fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(255,100,100,0.5)' }}
              />
              <Line
                type="monotone"
                dataKey="Egypt"
                stroke="#FFB347"
                strokeWidth={2.5}
                dot={false}
                isAnimationActive
                animationDuration={2000}
                animationEasing="ease-in-out"
              />
              <Line
                type="monotone"
                dataKey="USA"
                stroke="#00E5FF"
                strokeWidth={2.5}
                dot={false}
                isAnimationActive
                animationDuration={2000}
                animationEasing="ease-in-out"
              />
              <Line
                type="monotone"
                dataKey="Japan"
                stroke="#39FF82"
                strokeWidth={2.5}
                dot={false}
                isAnimationActive
                animationDuration={2000}
                animationEasing="ease-in-out"
              />
            </LineChart>
          </ResponsiveContainer>

          {/* Legend chips */}
          <div style={{ display: 'flex', gap: 20, justifyContent: 'center', marginTop: 20, flexWrap: 'wrap' }}>
            {[
              { label: 'Egypt', color: '#FFB347', lambda: `λ₀=${COUNTRY_PARAMS.Egypt.lambda0.toFixed(3)}, k=${COUNTRY_PARAMS.Egypt.k}` },
              { label: 'USA', color: '#00E5FF', lambda: `λ₀=${COUNTRY_PARAMS.USA.lambda0.toFixed(3)}, k=${COUNTRY_PARAMS.USA.k}` },
              { label: 'Japan', color: '#39FF82', lambda: `λ₀=${COUNTRY_PARAMS.Japan.lambda0.toFixed(3)}, k=${COUNTRY_PARAMS.Japan.k}` },
            ].map(item => (
              <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 20, height: 2.5, background: item.color, display: 'inline-block', borderRadius: 2 }} />
                <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 12, color: item.color }}>{item.label}</span>
                <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 10, color: 'rgba(var(--text-rgb), 0.3)' }}>{item.lambda}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
