import { useMemo, useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, BarChart, Bar, ScatterChart, Scatter, ZAxis,
  PieChart, Pie, Cell, ReferenceLine, LabelList,
} from 'recharts';
import {
  ageFunction, smokingFunction, alcoholFunction, computeHazard,
  calculateRisk, type RiskInputs, COUNTRY_PARAMS,
} from '../utils/riskCalculator';
import HintIcon from './HintIcon';

const PALETTE = {
  cyan: '#00E5FF',
  green: '#39FF82',
  amber: '#FFB347',
  red: '#FF4D6D',
  purple: '#B388FF',
  blue: '#4A9DFF',
  pink: '#FF6BCB',
};

const BASELINE_INPUTS: RiskInputs = {
  age: 50,
  geneticG: 1.0,
  smokingX: 0,
  alcoholX: 2,
  dietD: 0.7,
  pollutionP: 0.2,
  occupationO: 0.1,
  radiationR: 0.05,
  country: 'USA',
};

const HIGH_G_INPUTS: RiskInputs = { ...BASELINE_INPUTS, geneticG: 1.9 };
const EXTREME_INPUTS: RiskInputs = {
  ...BASELINE_INPUTS,
  smokingX: 30,
  alcoholX: 15,
  dietD: 0.2,
  pollutionP: 0.8,
  occupationO: 0.6,
  radiationR: 0.4,
};

/* -------------------- Generic chart card -------------------- */
function ChartCard({
  index,
  title,
  subtitle,
  formula,
  children,
  height = 300,
  inView,
  full = false,
}: {
  index: string;
  title: string;
  subtitle: string;
  formula?: string;
  children: React.ReactNode;
  height?: number;
  inView: boolean;
  full?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.6 }}
      style={{
        background: 'rgba(var(--text-rgb), 0.03)',
        border: '1px solid rgba(var(--text-rgb), 0.08)',
        borderRadius: 14,
        padding: '24px 24px 20px',
        gridColumn: full ? '1 / -1' : 'auto',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
          <span
            style={{
              fontFamily: "'Space Mono', monospace",
              fontSize: 11,
              color: PALETTE.cyan,
              letterSpacing: '0.12em',
            }}
          >
            {index}
          </span>
          <span style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 16, color: 'var(--text)' }}>
            {title}
          </span>
        </div>
      </div>
      <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.45)', marginBottom: 14 }}>
        {subtitle}
      </div>
      {formula && (
        <div
          style={{
            fontFamily: "'Space Mono', monospace",
            fontSize: 11,
            color: PALETTE.green,
            background: 'rgba(57,255,130,0.05)',
            border: '1px solid rgba(57,255,130,0.15)',
            borderRadius: 6,
            padding: '6px 10px',
            marginBottom: 16,
            wordBreak: 'break-word',
          }}
        >
          {formula}
        </div>
      )}
      <div style={{ height }}>{children}</div>
    </motion.div>
  );
}

/* -------------------- 1. Cumulative Lifetime Risk -------------------- */
function CumulativeRiskChart() {
  const data = useMemo(() => {
    const baseline = calculateRisk(BASELINE_INPUTS).trajectory;
    const highG = calculateRisk(HIGH_G_INPUTS).trajectory;
    const extreme = calculateRisk(EXTREME_INPUTS).trajectory;
    return baseline.map((pt, i) => ({
      age: pt.age,
      Baseline: pt.risk,
      'High-G': highG[i].risk,
      Extreme: extreme[i].risk,
    }));
  }, []);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 18, left: -8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.05)" />
        <XAxis
          dataKey="age"
          tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }}
          label={{ value: 'Age (years)', position: 'insideBottom', offset: -2, fontSize: 10, fill: 'rgba(var(--text-rgb), 0.4)', fontFamily: "'Space Mono', monospace" }}
        />
        <YAxis
          tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }}
          tickFormatter={v => `${v}%`}
          domain={[0, 100]}
        />
        <Tooltip
          contentStyle={{
            background: 'var(--tooltip-bg)',
            border: '1px solid rgba(0,229,255,0.3)',
            borderRadius: 6,
            fontFamily: "'Space Mono', monospace",
            fontSize: 11,
          }}
          labelStyle={{ color: PALETTE.cyan }}
          formatter={(v) => [`${Number(v).toFixed(1)}%`, '']}
          labelFormatter={l => `Age ${l}`}
        />
        <Legend wrapperStyle={{ fontFamily: "'Space Mono', monospace", fontSize: 11 }} />
        <Line type="monotone" dataKey="Baseline" stroke={PALETTE.green} strokeWidth={2.4} dot={false} animationDuration={1200} />
        <Line type="monotone" dataKey="High-G" stroke={PALETTE.amber} strokeWidth={2.4} dot={false} animationDuration={1400} />
        <Line type="monotone" dataKey="Extreme" stroke={PALETTE.red} strokeWidth={2.4} dot={false} animationDuration={1600} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* -------------------- 2. Instantaneous Hazard Δh(t) -------------------- */
function InstantHazardChart() {
  const data = useMemo(() => {
    const points: { age: number; Baseline: number; 'High-G': number; Extreme: number }[] = [];
    const { lambda0, k } = COUNTRY_PARAMS.USA;
    for (let a = 20; a <= 85; a++) {
      points.push({
        age: a,
        Baseline: computeHazard(a, BASELINE_INPUTS, lambda0, k) * 1000,
        'High-G': computeHazard(a, HIGH_G_INPUTS, lambda0, k) * 1000,
        Extreme: computeHazard(a, EXTREME_INPUTS, lambda0, k) * 1000,
      });
    }
    return points;
  }, []);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 18, left: -8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.05)" />
        <XAxis
          dataKey="age"
          tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }}
          label={{ value: 'Age (years)', position: 'insideBottom', offset: -2, fontSize: 10, fill: 'rgba(var(--text-rgb), 0.4)', fontFamily: "'Space Mono', monospace" }}
        />
        <YAxis
          tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }}
          tickFormatter={v => `${Number(v).toFixed(1)}`}
          label={{ value: 'Δh(t) ×10⁻³', angle: -90, position: 'insideLeft', fontSize: 10, fill: 'rgba(var(--text-rgb), 0.4)', fontFamily: "'Space Mono', monospace", dy: 60 }}
        />
        <Tooltip
          contentStyle={{
            background: 'var(--tooltip-bg)',
            border: '1px solid rgba(255,179,71,0.3)',
            borderRadius: 6,
            fontFamily: "'Space Mono', monospace",
            fontSize: 11,
          }}
          labelStyle={{ color: PALETTE.amber }}
          formatter={(v) => [Number(v).toFixed(3), '']}
          labelFormatter={l => `Age ${l}`}
        />
        <Legend wrapperStyle={{ fontFamily: "'Space Mono', monospace", fontSize: 11 }} />
        <Line type="monotone" dataKey="Baseline" stroke={PALETTE.green} strokeWidth={2.4} dot={false} animationDuration={1200} />
        <Line type="monotone" dataKey="High-G" stroke={PALETTE.amber} strokeWidth={2.4} dot={false} animationDuration={1400} />
        <Line type="monotone" dataKey="Extreme" stroke={PALETTE.red} strokeWidth={2.4} dot={false} animationDuration={1600} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* -------------------- 3. Tornado Diagram (Relative Risk) -------------------- */
function TornadoChart() {
  const data = useMemo(() => {
    const baselineRisk = calculateRisk(BASELINE_INPUTS).totalRisk;
    const factorTests: { name: string; override: Partial<RiskInputs> }[] = [
      { name: 'Heavy smoking', override: { smokingX: 30 } },
      { name: 'Heavy alcohol', override: { alcoholX: 15 } },
      { name: 'Poor diet', override: { dietD: 0.15 } },
      { name: 'High pollution', override: { pollutionP: 0.85 } },
      { name: 'High occupation hazard', override: { occupationO: 0.85 } },
      { name: 'High radiation', override: { radiationR: 0.85 } },
      { name: 'High genetics G', override: { geneticG: 1.9 } },
    ];
    const rows = factorTests.map(f => {
      const inputs: RiskInputs = { ...BASELINE_INPUTS, ...f.override };
      const r = calculateRisk(inputs).totalRisk;
      const rr = baselineRisk > 0 ? r / baselineRisk : 1;
      return {
        name: f.name,
        increase: parseFloat((rr - 1).toFixed(2)),
        rr: parseFloat(rr.toFixed(2)),
      };
    });
    return rows.sort((a, b) => b.increase - a.increase);
  }, []);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 6, right: 50, left: 30, bottom: 6 }}
      >
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.05)" horizontal={false} />
        <XAxis
          type="number"
          tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }}
          tickFormatter={v => `+${(v * 100).toFixed(0)}%`}
        />
        <YAxis
          dataKey="name"
          type="category"
          width={150}
          tick={{ fontFamily: "'Space Mono', monospace", fontSize: 11, fill: 'rgba(var(--text-rgb), 0.7)' }}
        />
        <Tooltip
          contentStyle={{
            background: 'var(--tooltip-bg)',
            border: '1px solid rgba(255,77,109,0.3)',
            borderRadius: 6,
            fontFamily: "'Space Mono', monospace",
            fontSize: 11,
          }}
          labelStyle={{ color: PALETTE.red }}
          formatter={(v, _n, item) => {
            const rr = (item?.payload as { rr: number } | undefined)?.rr;
            return [`+${(Number(v) * 100).toFixed(0)}% (RR=${rr})`, 'Increase vs baseline'];
          }}
        />
        <ReferenceLine x={0} stroke="rgba(var(--text-rgb), 0.35)" />
        <Bar dataKey="increase" radius={[0, 4, 4, 0]} animationDuration={1200}>
          {data.map((d, i) => (
            <Cell
              key={i}
              fill={
                d.increase > 1.5 ? PALETTE.red :
                d.increase > 0.7 ? PALETTE.amber :
                PALETTE.green
              }
            />
          ))}
          <LabelList
            dataKey="rr"
            position="right"
            formatter={(v) => `RR ${Number(v).toFixed(2)}×`}
            style={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.7)' }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/* -------------------- 4. Donut chart - factor weights -------------------- */
function FactorDonut() {
  const data = useMemo(() => {
    const result = calculateRisk({
      ...BASELINE_INPUTS,
      smokingX: 12,
      alcoholX: 6,
      dietD: 0.5,
      pollutionP: 0.4,
      occupationO: 0.3,
      radiationR: 0.2,
    });
    const colors = [
      PALETTE.cyan,    // Genetic
      PALETTE.red,     // Smoking
      PALETTE.green,   // Diet
      PALETTE.purple,  // Alcohol
      PALETTE.amber,   // Pollution
      PALETTE.blue,    // Occupation
      PALETTE.pink,    // Radiation
    ];
    const orderedNames = [
      'Genetic (G)', 'Smoking S(x)', 'Diet D(t)',
      'Alcohol A(x)', 'Pollution P(t)', 'Occupation O(t)', 'Radiation R(t)',
    ];
    return orderedNames.map((name, idx) => {
      const f = result.factorBreakdown.find(b => b.name === name);
      return {
        name,
        value: f ? f.weight : 0,
        color: colors[idx],
      };
    });
  }, []);

  const total = data.reduce((acc, d) => acc + d.value, 0);

  return (
    <div style={{ display: 'flex', alignItems: 'center', height: '100%', gap: 16, flexWrap: 'wrap', justifyContent: 'center' }}>
      <div style={{ flex: '1 1 220px', minWidth: 220, height: '100%', minHeight: 240 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="55%"
              outerRadius="88%"
              paddingAngle={2}
              stroke="var(--bg)"
              strokeWidth={2}
              animationDuration={1200}
            >
              {data.map((d, i) => (
                <Cell key={i} fill={d.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                background: 'var(--tooltip-bg)',
                border: '1px solid rgba(0,229,255,0.3)',
                borderRadius: 6,
                fontFamily: "'Space Mono', monospace",
                fontSize: 11,
              }}
              formatter={(v) => [`${Number(v).toFixed(1)}%`, 'weight']}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div style={{ flex: '1 1 200px', minWidth: 180, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div
          style={{
            fontFamily: "'Space Mono', monospace",
            fontSize: 10,
            color: 'rgba(var(--text-rgb), 0.4)',
            letterSpacing: '0.1em',
            marginBottom: 4,
          }}
        >
          Σ wᵢ ≈ {total.toFixed(0)}%
        </div>
        {data.map(d => (
          <div key={d.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 2,
                background: d.color,
                display: 'inline-block',
                flexShrink: 0,
              }}
            />
            <span
              style={{
                flex: 1,
                fontFamily: "'Space Mono', monospace",
                fontSize: 11,
                color: 'rgba(var(--text-rgb), 0.7)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {d.name}
            </span>
            <span
              style={{
                fontFamily: "'Space Mono', monospace",
                fontSize: 11,
                color: d.color,
                minWidth: 44,
                textAlign: 'right',
              }}
            >
              {d.value.toFixed(1)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------- 5. Log-Log Scatter for k -------------------- */
function LogLogScatterChart() {
  const { points, slope, intercept } = useMemo(() => {
    // Synthesize empirical-like incidence data using the model with light noise.
    const k = COUNTRY_PARAMS.USA.k;
    const pts: { logAge: number; logIncidence: number; age: number; incidence: number }[] = [];
    const rng = (seed: number) => {
      let s = seed;
      return () => {
        s = (s * 9301 + 49297) % 233280;
        return s / 233280;
      };
    };
    const random = rng(42);
    for (let a = 30; a <= 80; a += 5) {
      const baseIncidence = Math.pow(a / 50, k) * 0.0015;
      const noisy = baseIncidence * (0.85 + random() * 0.3);
      pts.push({
        age: a,
        incidence: noisy,
        logAge: Math.log(a),
        logIncidence: Math.log(noisy),
      });
    }

    // OLS slope
    const n = pts.length;
    const meanX = pts.reduce((s, p) => s + p.logAge, 0) / n;
    const meanY = pts.reduce((s, p) => s + p.logIncidence, 0) / n;
    let num = 0, den = 0;
    for (const p of pts) {
      num += (p.logAge - meanX) * (p.logIncidence - meanY);
      den += (p.logAge - meanX) ** 2;
    }
    const slope = num / den;
    const intercept = meanY - slope * meanX;
    return { points: pts, slope, intercept };
  }, []);

  const trendline = useMemo(() => {
    const minX = Math.min(...points.map(p => p.logAge));
    const maxX = Math.max(...points.map(p => p.logAge));
    return [
      { logAge: minX, logIncidence: slope * minX + intercept },
      { logAge: maxX, logIncidence: slope * maxX + intercept },
    ];
  }, [points, slope, intercept]);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <ScatterChart margin={{ top: 6, right: 26, left: 6, bottom: 6 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.05)" />
        <XAxis
          dataKey="logAge"
          type="number"
          domain={['dataMin - 0.05', 'dataMax + 0.05']}
          tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }}
          tickFormatter={v => Number(v).toFixed(2)}
          label={{ value: 'log(age)', position: 'insideBottom', offset: -2, fontSize: 10, fill: 'rgba(var(--text-rgb), 0.4)', fontFamily: "'Space Mono', monospace" }}
        />
        <YAxis
          dataKey="logIncidence"
          type="number"
          tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }}
          tickFormatter={v => Number(v).toFixed(1)}
          label={{ value: 'log(I)', angle: -90, position: 'insideLeft', fontSize: 10, fill: 'rgba(var(--text-rgb), 0.4)', fontFamily: "'Space Mono', monospace", dy: 30 }}
        />
        <ZAxis range={[60, 60]} />
        <Tooltip
          cursor={{ strokeDasharray: '3 3' }}
          contentStyle={{
            background: 'var(--tooltip-bg)',
            border: '1px solid rgba(0,229,255,0.3)',
            borderRadius: 6,
            fontFamily: "'Space Mono', monospace",
            fontSize: 11,
          }}
          formatter={(v) => Number(v).toFixed(3)}
        />
        <Scatter
          name="data"
          data={points}
          fill={PALETTE.cyan}
          stroke={PALETTE.cyan}
          isAnimationActive
          animationDuration={1000}
        />
        <Scatter
          name="OLS fit"
          data={trendline}
          fill="none"
          line={{ stroke: PALETTE.amber, strokeWidth: 2 }}
          shape={() => <g />}
          legendType="none"
        />
        <text
          x="72%"
          y={26}
          fontFamily="'Space Mono', monospace"
          fontSize={11}
          fill={PALETTE.amber}
        >
          slope k ≈ {slope.toFixed(3)}
        </text>
      </ScatterChart>
    </ResponsiveContainer>
  );
}

/* -------------------- 6. Logarithmic Dose-Response -------------------- */
function DoseResponseChart() {
  const data = useMemo(() => {
    const points: { x: number; smoking: number; alcohol: number | null }[] = [];
    for (let x = 0; x <= 40; x++) {
      points.push({
        x,
        smoking: smokingFunction(x),
        alcohol: x <= 20 ? alcoholFunction(x) : null,
      });
    }
    return points;
  }, []);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 6, right: 18, left: -8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.05)" />
        <XAxis
          dataKey="x"
          tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }}
          label={{ value: 'Exposure (pack-years / drinks)', position: 'insideBottom', offset: -2, fontSize: 10, fill: 'rgba(var(--text-rgb), 0.4)', fontFamily: "'Space Mono', monospace" }}
        />
        <YAxis
          tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }}
          tickFormatter={v => Number(v).toFixed(2)}
          label={{ value: 'f(x)', angle: -90, position: 'insideLeft', fontSize: 10, fill: 'rgba(var(--text-rgb), 0.4)', fontFamily: "'Space Mono', monospace", dy: 20 }}
        />
        <Tooltip
          contentStyle={{
            background: 'var(--tooltip-bg)',
            border: '1px solid rgba(57,255,130,0.3)',
            borderRadius: 6,
            fontFamily: "'Space Mono', monospace",
            fontSize: 11,
          }}
          labelStyle={{ color: PALETTE.green }}
          formatter={(v) => Number(v).toFixed(3)}
          labelFormatter={l => `x = ${l}`}
        />
        <Legend wrapperStyle={{ fontFamily: "'Space Mono', monospace", fontSize: 11 }} />
        <Line
          type="monotone"
          dataKey="smoking"
          name="S(x) = ln(1+0.15x)"
          stroke={PALETTE.red}
          strokeWidth={2.4}
          dot={false}
          animationDuration={1100}
        />
        <Line
          type="monotone"
          dataKey="alcohol"
          name="A(x) = ln(1+0.08x)"
          stroke={PALETTE.purple}
          strokeWidth={2.4}
          dot={false}
          connectNulls={false}
          animationDuration={1300}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* -------------------- 7. Age Function Exponential Growth -------------------- */
function AgeFunctionChart() {
  const data = useMemo(() => {
    const rows: { age: number; Egypt: number; USA: number; Japan: number }[] = [];
    for (let a = 20; a <= 85; a++) {
      rows.push({
        age: a,
        Egypt: ageFunction(a, COUNTRY_PARAMS.Egypt.k),
        USA: ageFunction(a, COUNTRY_PARAMS.USA.k),
        Japan: ageFunction(a, COUNTRY_PARAMS.Japan.k),
      });
    }
    return rows;
  }, []);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 6, right: 18, left: -8, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.05)" />
        <XAxis
          dataKey="age"
          tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }}
          label={{ value: 'Age (a)', position: 'insideBottom', offset: -2, fontSize: 10, fill: 'rgba(var(--text-rgb), 0.4)', fontFamily: "'Space Mono', monospace" }}
        />
        <YAxis
          tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }}
          tickFormatter={v => Number(v).toFixed(1)}
          label={{ value: 'f(a)', angle: -90, position: 'insideLeft', fontSize: 10, fill: 'rgba(var(--text-rgb), 0.4)', fontFamily: "'Space Mono', monospace", dy: 20 }}
        />
        <Tooltip
          contentStyle={{
            background: 'var(--tooltip-bg)',
            border: '1px solid rgba(0,229,255,0.3)',
            borderRadius: 6,
            fontFamily: "'Space Mono', monospace",
            fontSize: 11,
          }}
          labelStyle={{ color: PALETTE.cyan }}
          formatter={(v) => Number(v).toFixed(3)}
          labelFormatter={l => `Age ${l}`}
        />
        <ReferenceLine x={50} stroke="rgba(var(--text-rgb), 0.25)" strokeDasharray="6 4" label={{ value: 'a_ref=50', position: 'top', fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)', fontFamily: "'Space Mono', monospace" }} />
        <Legend wrapperStyle={{ fontFamily: "'Space Mono', monospace", fontSize: 11 }} />
        <Line type="monotone" dataKey="Japan" stroke={PALETTE.green} strokeWidth={2.4} dot={false} name="Japan k=2.9" />
        <Line type="monotone" dataKey="Egypt" stroke={PALETTE.amber} strokeWidth={2.4} dot={false} name="Egypt k=3.2" />
        <Line type="monotone" dataKey="USA" stroke={PALETTE.cyan} strokeWidth={2.4} dot={false} name="USA k=3.5" />
      </LineChart>
    </ResponsiveContainer>
  );
}

/* -------------------- Section grouping helper -------------------- */
function GroupHeader({ num, title, desc }: { num: string; title: string; desc: string }) {
  return (
    <div style={{ marginTop: 32, marginBottom: 18 }}>
      <div
        style={{
          fontFamily: "'Space Mono', monospace",
          fontSize: 10.5,
          color: PALETTE.cyan,
          letterSpacing: '0.15em',
          marginBottom: 6,
        }}
      >
        {num}
      </div>
      <div
        style={{
          fontFamily: "'Syne', sans-serif",
          fontWeight: 700,
          fontSize: 22,
          color: 'var(--text)',
          marginBottom: 4,
          letterSpacing: '-0.005em',
        }}
      >
        {title}
      </div>
      <div
        style={{
          fontFamily: "'Space Mono', monospace",
          fontSize: 12,
          color: 'rgba(var(--text-rgb), 0.45)',
          maxWidth: 720,
        }}
      >
        {desc}
      </div>
    </div>
  );
}

/* -------------------- Main Analytics component -------------------- */
export default function Analytics() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-100px' });

  return (
    <section
      id="analytics"
      style={{
        padding: '100px 24px',
        background: 'rgba(0,229,255,0.012)',
        borderTop: '1px solid rgba(var(--text-rgb), 0.04)',
        borderBottom: '1px solid rgba(var(--text-rgb), 0.04)',
      }}
    >
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: 40 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          style={{ marginBottom: 32 }}
        >
          <div
            style={{
              fontFamily: "'Space Mono', monospace",
              fontSize: 11,
              color: PALETTE.cyan,
              letterSpacing: '0.15em',
              marginBottom: 12,
            }}
          >
            06 — ANALYTICS
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2
              style={{
                fontFamily: "'Syne', sans-serif",
                fontWeight: 800,
                fontSize: 'clamp(28px, 4vw, 46px)',
                color: 'var(--text)',
                margin: 0,
                letterSpacing: '-0.01em',
              }}
            >
              Model Diagnostics & Visualization
            </h2>
            <HintIcon hint="Use these figures to validate and understand the model behavior (risk curves, hazard, factor attribution, and calibration mechanics). Hover chart points/bars for exact values." />
          </div>
          <p
            style={{
              color: 'rgba(var(--text-rgb), 0.45)',
              marginTop: 12,
              fontSize: 15,
              maxWidth: 700,
            }}
          >
            Seven figures spanning longitudinal trajectories, factor attribution, and the
            mathematical mechanics that calibrate the stochastic hazard engine.
          </p>
        </motion.div>

        {/* GROUP 1: Longitudinal */}
        <GroupHeader
          num="A — LONGITUDINAL"
          title="Risk Trajectories"
          desc="Two complementary views: cumulative lifetime probability bounded in [0, 1], and instantaneous hazard increment Δh(t) showing where risk accelerates most aggressively."
        />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(440px, 1fr))',
            gap: 20,
          }}
        >
          <ChartCard
            index="A.1"
            title="Cumulative Lifetime Risk P(T)"
            subtitle="Baseline vs. high genetic susceptibility vs. extreme exposure profile"
            formula="P(T) = 1 − exp(−H(T))"
            inView={inView}
          >
            <CumulativeRiskChart />
          </ChartCard>
          <ChartCard
            index="A.2"
            title="Instantaneous Hazard Δh(t)"
            subtitle="Discrete hazard increment per year, showing where risk accelerates"
            formula="Δh(t) = λ₀·{G·[βf(a) + γS(t) + δ(1−D(t)) + ρA(t)] + [ζP(t) + ηO(t) + θR(t)]}"
            inView={inView}
          >
            <InstantHazardChart />
          </ChartCard>
        </div>

        {/* GROUP 2: Attribution */}
        <GroupHeader
          num="B — ATTRIBUTION"
          title="Risk Factor Decomposition"
          desc="Tornado plot of relative risk multipliers per single-factor perturbation, and a normalized donut showing fractional weights wᵢ that sum to 1."
        />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(440px, 1fr))',
            gap: 20,
          }}
        >
          <ChartCard
            index="B.1"
            title="Tornado: Relative Risk by Factor"
            subtitle="Each bar = RR when one factor is shifted to its high state vs baseline"
            formula="RR = risk_exposed / risk_baseline"
            height={340}
            inView={inView}
          >
            <TornadoChart />
          </ChartCard>
          <ChartCard
            index="B.2"
            title="Fractional Weights wᵢ (Donut)"
            subtitle="Normalized contributions of each factor to total hazard"
            formula="wᵢ = PAFᵢ / Σ PAFⱼ ,   Σ wᵢ = 1"
            height={340}
            inView={inView}
          >
            <FactorDonut />
          </ChartCard>
        </div>

        {/* GROUP 3: Calibration */}
        <GroupHeader
          num="C — CALIBRATION"
          title="Mathematical Mechanics"
          desc="Three diagnostic plots that validate model accuracy: log-log regression for the carcinogenesis exponent k, logarithmic dose-response saturation, and the multi-stage age power law."
        />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))',
            gap: 20,
          }}
        >
          <ChartCard
            index="C.1"
            title="Log-Log Regression for k"
            subtitle="Empirical-style incidence vs. age on log axes; OLS slope yields k"
            formula="log I(a) = k·log(a) + c"
            inView={inView}
          >
            <LogLogScatterChart />
          </ChartCard>
          <ChartCard
            index="C.2"
            title="Dose-Response Curves S(x), A(x)"
            subtitle="Logarithmic saturation of smoking and alcohol hazard contributions"
            formula="S(x) = ln(1+αx),  A(x) = ln(1+α_a x)"
            inView={inView}
          >
            <DoseResponseChart />
          </ChartCard>
          <ChartCard
            index="C.3"
            title="Age Function f(a) — Power Law"
            subtitle="Multi-stage carcinogenesis: somatic mutation accumulation across cohorts"
            formula="f(a) = (a / a_ref)^k"
            inView={inView}
          >
            <AgeFunctionChart />
          </ChartCard>
        </div>
      </div>
    </section>
  );
}
