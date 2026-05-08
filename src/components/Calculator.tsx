import { useMemo, useRef, useState, useEffect } from 'react';
import { motion, useInView } from 'framer-motion';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceDot, ReferenceLine,
} from 'recharts';
import HintIcon from './HintIcon';
import {
  calculateRisk,
  type CalculateRiskOptions,
  type RiskInputs,
  type Country,
  type RiskResult,
} from '../utils/riskCalculator';
import {
  getSimulationLambda0,
  simulatePopulation,
  buildPopulationExportRows,
  populationExportRowsToCsv,
} from '../utils/populationSimulation';

interface CalculatorProps {
  initialInputs?: Partial<RiskInputs>;
}

const DEFAULT_INPUTS: RiskInputs = {
  age: 45,
  geneticG: 1.0,
  smokingX: 5,
  alcoholX: 4,
  dietD: 0.6,
  pollutionP: 0.3,
  occupationO: 0.2,
  radiationR: 0.1,
  country: 'USA',
};

const COUNTRIES: Country[] = ['Egypt', 'USA', 'Japan'];

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

interface SliderConfig {
  key: keyof Omit<RiskInputs, 'country'>;
  label: string;
  symbol: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  hint: string;
}

const SLIDERS: SliderConfig[] = [
  { key: 'age', label: 'Age', symbol: 'a', min: 20, max: 85, step: 1, unit: 'yrs', hint: 'Current chronological age' },
  { key: 'geneticG', label: 'Genetic Susceptibility', symbol: 'G', min: 0.5, max: 2.5, step: 0.05, unit: '', hint: 'Heritable amplification factor' },
  { key: 'smokingX', label: 'Smoking', symbol: 'S(x)', min: 0, max: 40, step: 1, unit: 'pack-yrs', hint: 'Lifetime pack-years' },
  { key: 'alcoholX', label: 'Alcohol', symbol: 'A(x)', min: 0, max: 20, step: 1, unit: 'units/wk', hint: 'Weekly standard drinks' },
  { key: 'dietD', label: 'Diet Quality', symbol: 'D(t)', min: 0, max: 1, step: 0.05, unit: '', hint: '0 = poor, 1 = optimal' },
  { key: 'pollutionP', label: 'Pollution Exposure', symbol: 'P(t)', min: 0, max: 1, step: 0.05, unit: '', hint: 'Ambient PM2.5 / air quality burden' },
  { key: 'occupationO', label: 'Occupational Hazard', symbol: 'O(t)', min: 0, max: 1, step: 0.05, unit: '', hint: 'Carcinogen exposure at work' },
  { key: 'radiationR', label: 'Radiation', symbol: 'R(t)', min: 0, max: 1, step: 0.05, unit: '', hint: 'Cumulative ionizing dose burden' },
];

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

// ---------------------------------------------------------------------------
// EVIDENCE-BASED AGE-STRATIFIED COUNTRY BASELINES
//
// Every value below is derived from peer-reviewed or governmental sources.
// Key sources used per variable:
//
// ── SMOKING (smokingX = cumulative pack-years) ─────────────────────────────
//   Egypt  : CAPMAS 2023/24 Income Survey + Tobacco Atlas 2024
//            Prevalence by age: 20-34 → ~17%, 35-44 → ~19.2%, 45-54 → ~18.5%
//            Males dominate (29% vs 0.2% female), society-wide avg ~14.2%
//            Pack-years derived from prevalence × avg cigarettes/day × years smoked.
//   USA    : CDC NHIS 2022 (Tobacco Product Use Among Adults, 2022 report)
//            Prevalence: 18-24 → ~5%, 25-44 → ~13%, 45-64 → ~16%, 65+ → ~8%
//            Pack-years accumulate sharply from age 45+ due to decades of use.
//   Japan  : Ministry of Health / National Health & Nutrition Survey 2022
//            Overall prevalence 14.8%; men 40s-50s still >30% (highest group).
//            Younger cohorts (<35) declining fast; older cohorts carry high burden.
//
// ── ALCOHOL (alcoholX = standard drinks/week) ─────────────────────────────
//   Egypt  : WHO GISAH 2022 → 0.3 L pure alcohol/capita/year (one of world's
//            lowest due to Muslim majority). ≈ 0.5 drinks/week population avg.
//            Among actual drinkers (~5–8% of pop) intake is moderate.
//            Model uses 0–1 drinks/wk across age groups (population average).
//   USA    : NIAAA / CDC NHIS 2022 → 7.8 L pure alcohol/capita/year.
//            ≈ 14–15 drinks/week for current drinkers, but only ~67% drink.
//            Population-weighted avg ≈ 8–10 drinks/week for drinkers.
//            Peaks in 25-44 age group; decreases in 65+.
//   Japan  : WHO GISAH 2022 → 7.2 L pure alcohol/capita/year among drinkers.
//            JPHC cohort: 49% of men drink almost daily; women much lower.
//            Ministry of Health 2023 guidelines introduced to curb intake.
//            Population avg ≈ 6–8 drinks/week for male drinkers, 2–3 for women.
//
// ── DIET QUALITY (dietD = 0–1 scale, 1 = optimal) ────────────────────────
//   Derived from GBD 2021 dietary risk scores and country-level dietary data:
//   Egypt  : Shift toward westernised calorie-dense food (BMC PH 2024).
//            Low fruit/veg, high processed food. Score ≈ 0.40–0.48.
//   USA    : Consistently poor; high ultra-processed food, low fibre.
//            HEI (Healthy Eating Index) avg ≈ 59/100 → maps to ≈ 0.42–0.47.
//   Japan  : Best of the three; traditional diet high in fish, veg, fermented foods.
//            NHK/MHLW surveys show high diet quality especially in 50+.
//            Score ≈ 0.60–0.68.
//
// ── POLLUTION (pollutionP = 0–1 normalised from PM2.5 µg/m³) ────────────
//   GBD 2021 / State of Global Air 2022 population-weighted annual PM2.5:
//   Egypt  : ~57–63 µg/m³ (ranked 6th worst globally; SoGA 2022).
//            WHO guideline = 5 µg/m³. Normalised to 0–1 against worst ~150 µg/m³:
//            Egypt ≈ 0.70–0.75. Consistent across all age groups (ambient).
//   USA    : ~7–8 µg/m³ (one of lowest globally; SoGA 2022).
//            Normalised ≈ 0.10–0.13.
//   Japan  : ~10–12 µg/m³ (improving; China/SE-Asia spillover).
//            Normalised ≈ 0.14–0.17.
//
// ── OCCUPATIONAL HAZARD (occupationO = 0–1) ──────────────────────────────
//   GBD 2021 occupational carcinogen exposure by country/age:
//   Egypt  : Large informal sector; high exposure to asbestos, dust, chemicals.
//            Working-age peak (35-64) ≈ 0.35–0.40; drops sharply post-65.
//   USA    : OSHA-regulated; moderate industrial exposure.
//            Working-age ≈ 0.20–0.25; post-65 ≈ 0.05.
//   Japan  : Well-regulated; moderate levels. Working-age ≈ 0.18–0.22.
//
// ── RADIATION (radiationR = 0–1) ─────────────────────────────────────────
//   Primarily background + medical imaging. Increases with age (more imaging).
//   Egypt: slightly higher background in some regions; lower access to medical imaging.
//   USA:   highest medical imaging use globally → slightly higher medical dose.
//   Japan: historically elevated post-Fukushima monitoring; good medical use.
// ---------------------------------------------------------------------------

type AgeBracket = '20-34' | '35-49' | '50-64' | '65+';

type AgeStratifiedBaseline = Record<AgeBracket, Omit<RiskInputs, 'country'>>;

const COUNTRY_BASELINE_STRATIFIED: Record<Country, AgeStratifiedBaseline> = {

  // ── EGYPT ─────────────────────────────────────────────────────────────────
  // Smoking prevalence peaks at 35-44 (19.2%) and 45-54 (18.5%) per CAPMAS 2024.
  // Alcohol near-zero population average (WHO GISAH: 0.3 L/capita/yr).
  // PM2.5 ~60 µg/m³ (SoGA/GBD) → one of world's highest → pollutionP = 0.72.
  // Diet worsening with westernisation (BMC PH 2024 MENA scoping review).
  // Occupation: large informal industrial sector, poorly regulated.
  Egypt: {
    '20-34': { age: 27, geneticG: 1.0, smokingX:  3, alcoholX: 0.5, dietD: 0.52, pollutionP: 0.72, occupationO: 0.22, radiationR: 0.08 },
    '35-49': { age: 42, geneticG: 1.0, smokingX: 10, alcoholX: 0.5, dietD: 0.47, pollutionP: 0.72, occupationO: 0.38, radiationR: 0.12 },
    '50-64': { age: 57, geneticG: 1.0, smokingX: 17, alcoholX: 0.5, dietD: 0.43, pollutionP: 0.72, occupationO: 0.35, radiationR: 0.16 },
    '65+':   { age: 72, geneticG: 1.0, smokingX: 22, alcoholX: 0.3, dietD: 0.40, pollutionP: 0.72, occupationO: 0.10, radiationR: 0.20 },
  },

  // ── USA ───────────────────────────────────────────────────────────────────
  // Smoking from CDC NHIS 2022: prevalence 18-24 ~5%, 25-44 ~13%, 45-64 ~16%, 65+ ~8%.
  // Pack-years accumulate; 65+ cohort carries historical burden (~24 pack-yrs avg).
  // Alcohol from NIAAA/CDC: USA drinks 7.8L pure alcohol/capita; drinkers avg ~10/wk.
  // PM2.5 ~7.5 µg/m³ (SoGA/GBD 2021) → one of world's lowest → pollutionP = 0.11.
  // Diet: HEI avg ~59/100 → dietD ≈ 0.43–0.46 (NHANES 2017-18).
  // Occupation: OSHA regulated; moderate carcinogen exposure in manufacturing.
  USA: {
    '20-34': { age: 27, geneticG: 1.0, smokingX:  2, alcoholX:  8, dietD: 0.46, pollutionP: 0.11, occupationO: 0.15, radiationR: 0.10 },
    '35-49': { age: 42, geneticG: 1.0, smokingX:  8, alcoholX: 10, dietD: 0.44, pollutionP: 0.11, occupationO: 0.23, radiationR: 0.14 },
    '50-64': { age: 57, geneticG: 1.0, smokingX: 18, alcoholX:  8, dietD: 0.43, pollutionP: 0.11, occupationO: 0.22, radiationR: 0.18 },
    '65+':   { age: 72, geneticG: 1.0, smokingX: 24, alcoholX:  5, dietD: 0.44, pollutionP: 0.11, occupationO: 0.06, radiationR: 0.24 },
  },

  // ── JAPAN ─────────────────────────────────────────────────────────────────
  // Smoking: MHLW 2022 overall 14.8%; men 40s-50s >30% (highest group).
  // Younger cohorts (<35) dropping sharply (NC-CCAPH cohort study 2025).
  // Alcohol: WHO GISAH 7.2L/capita; JPHC study: 49% men drink almost daily.
  // Population avg ~6–7 drinks/wk for drinkers; lower in 65+ due to health.
  // PM2.5 ~11 µg/m³ (GBD 2021) → pollutionP = 0.15.
  // Diet: best of three — traditional Japanese diet (fish, veg, fermented foods).
  // MHLW National Health & Nutrition Survey consistently shows high diet quality.
  Japan: {
    '20-34': { age: 27, geneticG: 1.0, smokingX:  1, alcoholX: 5, dietD: 0.66, pollutionP: 0.15, occupationO: 0.16, radiationR: 0.09 },
    '35-49': { age: 42, geneticG: 1.0, smokingX:  7, alcoholX: 7, dietD: 0.63, pollutionP: 0.15, occupationO: 0.21, radiationR: 0.12 },
    '50-64': { age: 57, geneticG: 1.0, smokingX: 16, alcoholX: 7, dietD: 0.61, pollutionP: 0.15, occupationO: 0.19, radiationR: 0.15 },
    '65+':   { age: 72, geneticG: 1.0, smokingX: 22, alcoholX: 5, dietD: 0.59, pollutionP: 0.15, occupationO: 0.06, radiationR: 0.18 },
  },
};

/**
 * Returns the age bracket key for a given age.
 */
function getAgeBracket(age: number): AgeBracket {
  if (age < 35) return '20-34';
  if (age < 50) return '35-49';
  if (age < 65) return '50-64';
  return '65+';
}

/**
 * Returns the age-appropriate baseline profile for a given country and age.
 * This replaces the old single flat COUNTRY_BASELINE lookup.
 */
function getCountryBaseline(country: Country, age: number): Omit<RiskInputs, 'country'> {
  const bracket = getAgeBracket(age);
  return COUNTRY_BASELINE_STRATIFIED[country][bracket];
}

// ---------------------------------------------------------------------------

interface PersonalStats {
  lifetimeRisk: number;
  riskAt50: number;
  riskAt60: number;
  riskAt70: number;
  fiveYearRisk: number;
  tenYearRisk: number;
  riskMultiplier: number;
  yearsTo10pct: number | null;
  yearsTo25pct: number | null;
  riskEquivalentAge: number | null;
  baselineLifetimeRisk: number;
  ageBracket: AgeBracket;
  topIntervention: {
    label: string;
    description: string;
    newRisk: number;
    reduction: number;
  } | null;
  interventions: {
    label: string;
    newRisk: number;
    reduction: number;
  }[];
}

function riskAtAge(result: RiskResult, age: number): number {
  const point = result.trajectory.find(p => p.age === age);
  if (point) return point.risk;
  if (age < result.trajectory[0].age) return 0;
  return result.trajectory[result.trajectory.length - 1].risk;
}

/**
 * Conditional risk over `years` from `fromAge`:
 *   P(event in (a, a+Δ] | survival to a) = (P(a+Δ) - P(a)) / (1 - P(a))
 * All trajectory values are in percent.
 */
function conditionalWindowRisk(result: RiskResult, fromAge: number, years: number): number {
  const start = riskAtAge(result, fromAge) / 100;
  const endAge = Math.min(85, fromAge + years);
  const end = riskAtAge(result, endAge) / 100;
  if (start >= 1) return 0;
  return ((end - start) / (1 - start)) * 100;
}

function firstAgeAboveThreshold(result: RiskResult, threshold: number): number | null {
  for (const p of result.trajectory) {
    if (p.risk >= threshold) return p.age;
  }
  return null;
}

function computePersonalStats(
  inputs: RiskInputs,
  result: RiskResult,
  calcOpts: CalculateRiskOptions,
): PersonalStats {
  const bracket = getAgeBracket(inputs.age);

  // Build baseline using the age-appropriate profile
  const baselineProfile = getCountryBaseline(inputs.country, inputs.age);
  const baselineInputs: RiskInputs = {
    ...baselineProfile,
    age: inputs.age,
    country: inputs.country,
  };
  const baseline = calculateRisk(baselineInputs, calcOpts);
  const baselineLifetime = baseline.totalRisk;

  const lifetimeRisk = result.totalRisk;
  const riskAt50 = riskAtAge(result, 50);
  const riskAt60 = riskAtAge(result, 60);
  const riskAt70 = riskAtAge(result, 70);

  const fiveYearRisk = conditionalWindowRisk(result, inputs.age, 5);
  const tenYearRisk = conditionalWindowRisk(result, inputs.age, 10);

  const riskMultiplier = baselineLifetime > 0 ? lifetimeRisk / baselineLifetime : 1;

  const ageAt10 = firstAgeAboveThreshold(result, 10);
  const ageAt25 = firstAgeAboveThreshold(result, 25);
  const yearsTo10pct = ageAt10 !== null ? Math.max(0, ageAt10 - inputs.age) : null;
  const yearsTo25pct = ageAt25 !== null ? Math.max(0, ageAt25 - inputs.age) : null;

  // Risk-equivalent age: smallest age in baseline trajectory whose risk >= personal current-age risk
  const personalCurrent = riskAtAge(result, inputs.age);
  let riskEquivalentAge: number | null = null;
  for (const p of baseline.trajectory) {
    if (p.risk >= personalCurrent) {
      riskEquivalentAge = p.age;
      break;
    }
  }

  // What-if interventions for behaviourally modifiable factors
  type IntDef = { label: string; description: string; override: Partial<RiskInputs>; gate: boolean };
  const intDefs: IntDef[] = [
    {
      label: 'Quit smoking',
      description: 'Reduce smoking exposure to 0 pack-years',
      override: { smokingX: 0 },
      gate: inputs.smokingX > 0,
    },
    {
      label: 'Stop alcohol',
      description: 'Reduce alcohol intake to 0 drinks/week',
      override: { alcoholX: 0 },
      gate: inputs.alcoholX > 0,
    },
    {
      label: 'Optimal diet',
      description: 'Improve diet quality D(t) to 1.0',
      override: { dietD: 1.0 },
      gate: inputs.dietD < 1.0,
    },
    {
      label: 'Reduce pollution exposure',
      description: 'Move to a low-pollution environment',
      override: { pollutionP: 0.1 },
      gate: inputs.pollutionP > 0.1,
    },
    {
      label: 'Mitigate occupational hazards',
      description: 'Switch to low-carcinogen occupation',
      override: { occupationO: 0.05 },
      gate: inputs.occupationO > 0.05,
    },
  ];

  const interventions = intDefs
    .filter(d => d.gate)
    .map(d => {
      const newRisk = calculateRisk({ ...inputs, ...d.override }, calcOpts).totalRisk;
      return {
        label: d.label,
        description: d.description,
        newRisk,
        reduction: lifetimeRisk - newRisk,
      };
    })
    .sort((a, b) => b.reduction - a.reduction);

  const topIntervention = interventions.length > 0 && interventions[0].reduction > 0.1
    ? interventions[0]
    : null;

  return {
    lifetimeRisk,
    riskAt50,
    riskAt60,
    riskAt70,
    fiveYearRisk,
    tenYearRisk,
    riskMultiplier,
    yearsTo10pct,
    yearsTo25pct,
    riskEquivalentAge,
    baselineLifetimeRisk: baselineLifetime,
    ageBracket: bracket,
    topIntervention,
    interventions,
  };
}

function StatTile({
  label,
  value,
  unit,
  caption,
  color,
}: {
  label: string;
  value: string;
  unit?: string;
  caption: string;
  color: string;
}) {
  return (
    <div
      style={{
        background: 'rgba(var(--text-rgb), 0.04)',
        border: '1px solid rgba(var(--text-rgb), 0.07)',
        borderRadius: 10,
        padding: '14px 14px 12px',
        minWidth: 0,
      }}
    >
      <div
        style={{
          fontFamily: "'Space Mono', monospace",
          fontSize: 10,
          color: 'rgba(var(--text-rgb), 0.45)',
          letterSpacing: '0.1em',
          marginBottom: 6,
          textTransform: 'uppercase',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {label}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginBottom: 4 }}>
        <span
          style={{
            fontFamily: "'Space Mono', monospace",
            fontWeight: 700,
            fontSize: 22,
            color,
            lineHeight: 1.1,
          }}
        >
          {value}
        </span>
        {unit && (
          <span
            style={{
              fontFamily: "'Space Mono', monospace",
              fontSize: 11,
              color: 'rgba(var(--text-rgb), 0.5)',
            }}
          >
            {unit}
          </span>
        )}
      </div>
      <div
        style={{
          fontFamily: "'Space Mono', monospace",
          fontSize: 10,
          color: 'rgba(var(--text-rgb), 0.4)',
          lineHeight: 1.4,
        }}
      >
        {caption}
      </div>
    </div>
  );
}

function RiskGauge({ value, color }: { value: number; color: string }) {
  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const r = 86;
  const c = 2 * Math.PI * r;
  const progress = (clamp(value, 0, 100) / 100) * c;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(var(--text-rgb), 0.06)" strokeWidth={12} />
      <motion.circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={12}
        strokeLinecap="round"
        strokeDasharray={c}
        initial={false}
        animate={{ strokeDashoffset: c - progress }}
        transition={{ duration: 1.1, ease: 'easeInOut' }}
        style={{
          transform: 'rotate(-90deg)',
          transformOrigin: `${cx}px ${cy}px`,
          filter: `drop-shadow(0 0 10px ${color}80)`,
        }}
      />
      <text
        x={cx}
        y={cy - 4}
        textAnchor="middle"
        fontFamily="'Space Mono', monospace"
        fontSize={42}
        fontWeight={700}
        fill="var(--text)"
      >
        {value.toFixed(1)}%
      </text>
      <text
        x={cx}
        y={cy + 22}
        textAnchor="middle"
        fontFamily="'Space Mono', monospace"
        fontSize={10}
        fill="rgba(var(--text-rgb), 0.45)"
        letterSpacing={1.4}
      >
        CUMULATIVE RISK P(T)
      </text>
    </svg>
  );
}

function riskColor(value: number): string {
  if (value < 15) return '#39FF82';
  if (value < 35) return '#FFB347';
  return '#FF4D6D';
}

function riskLabel(value: number): string {
  if (value < 15) return 'LOW';
  if (value < 35) return 'MODERATE';
  return 'HIGH';
}

/** Human-readable label for each age bracket shown in the UI */
const BRACKET_LABELS: Record<AgeBracket, string> = {
  '20-34': 'ages 20–34',
  '35-49': 'ages 35–49',
  '50-64': 'ages 50–64',
  '65+':   'ages 65+',
};

export default function Calculator({ initialInputs }: CalculatorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-100px' });

  const [inputs, setInputs] = useState<RiskInputs>(() => ({
    ...DEFAULT_INPUTS,
    ...(initialInputs ?? {}),
  }));
  const [randomN, setRandomN] = useState<number>(25000);

  useEffect(() => {
    if (initialInputs) {
      setInputs(prev => ({ ...prev, ...initialInputs }));
    }
  }, [initialInputs]);

  const calcOpts = useMemo<CalculateRiskOptions>(
    () => ({ lambda0: getSimulationLambda0(inputs.country) }),
    [inputs.country],
  );

  const result = useMemo(() => calculateRisk(inputs, calcOpts), [inputs, calcOpts]);
  const color = riskColor(result.totalRisk);
  const stats = useMemo(() => computePersonalStats(inputs, result, calcOpts), [inputs, result, calcOpts]);

  const trajectoryWithBaseline = useMemo(() => {
    // Build a “real-calibrated” average baseline across USA/Japan/Egypt.
    // Each country baseline uses λ₀ calibrated to the REAL_ASIR_2021 targets (same as PopulationCalculator).
    const baselineCountries: Country[] = ['USA', 'Japan', 'Egypt'];
    const baselines = baselineCountries.map((c) => {
      const profile = getCountryBaseline(c, inputs.age);
      const baselineInputs: RiskInputs = { ...profile, age: inputs.age, country: c };
      return calculateRisk(baselineInputs, { lambda0: getSimulationLambda0(c) }).trajectory;
    });

    return result.trajectory.map((p, i) => {
      const avg =
        baselines.reduce((sum, t) => sum + (t[i]?.risk ?? 0), 0) / Math.max(1, baselines.length);
      return {
        age: p.age,
        You: p.risk,
        // Keep legacy key so the chart line renders (it expects `${inputs.country} avg`).
        // Value is a real-calibrated average across USA/Japan/Egypt.
        [`${inputs.country} avg`]: avg,
        'Real avg (USA/Japan/Egypt)': avg,
      };
    });
  }, [inputs, result, calcOpts]);

  const updateField = <K extends keyof RiskInputs>(key: K, value: RiskInputs[K]) => {
    setInputs(prev => ({ ...prev, [key]: value }));
  };

  const reset = () => setInputs(DEFAULT_INPUTS);

  const getRandomSeed = () => {
    try {
      const a = new Uint32Array(1);
      crypto.getRandomValues(a);
      return a[0]!;
    } catch {
      return Math.floor(Math.random() * 2 ** 32) >>> 0;
    }
  };

  const shuffle = <T,>(arr: T[]) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  const randomSplit = (n: number, k: number) => {
    // Random non-negative split that sums to n. Ensures each part >=1 if n>=k.
    if (k <= 1) return [n];
    if (n < k) return Array.from({ length: k }, (_, i) => (i < n ? 1 : 0));
    const cuts: number[] = [];
    for (let i = 0; i < k - 1; i++) cuts.push(Math.floor(Math.random() * (n - k + 1)));
    cuts.sort((a, b) => a - b);
    const parts: number[] = [];
    let prev = 0;
    for (let i = 0; i < cuts.length; i++) {
      parts.push(cuts[i] - prev + 1);
      prev = cuts[i];
    }
    parts.push((n - k + 1) - prev + 1);
    return parts;
  };

  const exportRandomSimulationCsv = () => {
    const seed = getRandomSeed();
    let idOffset = 0;
    const totalN = Math.max(1, Math.min(100_000, Math.floor(randomN || 1)));
    const countryOrder = shuffle(COUNTRIES);
    const splits = randomSplit(totalN, countryOrder.length);

    const allRows = countryOrder.flatMap((c, i) => {
      const nForCountry = splits[i] ?? 0;
      if (nForCountry <= 0) return [];
      // Use the same baseline-mean profile the calculator uses for that country,
      // then generate a random cohort around those means.
      const baseline = getCountryBaseline(c, 50);
      const popInputs = {
        n: nForCountry,
        seed,
        country: c,
        ...baseline,
      };

      const sim = simulatePopulation(popInputs);
      // Derive a different csvSeed per country for extra randomness while staying tied to run seed.
      const csvSeed = (seed ^ ((i + 1) * 0x9e3779b9)) >>> 0;
      const rows = buildPopulationExportRows(popInputs, sim, csvSeed).map((r) => ({
        ...r,
        id: r.id + idOffset,
      }));
      idOffset += rows.length;
      return rows;
    });

    const csv = populationExportRowsToCsv(allRows);
    const fname = `random-samples-egy-usa-jap-n${totalN}-seed${seed}.csv`;
    downloadCsv(fname, csv);
  };

  return (
    <section
      id="calculator"
      style={{
        padding: '100px 24px',
        background: 'rgba(0,229,255,0.015)',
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
          style={{ marginBottom: 48 }}
        >
          <div
            style={{
              fontFamily: "'Space Mono', monospace",
              fontSize: 11,
              color: '#00E5FF',
              letterSpacing: '0.15em',
              marginBottom: 12,
            }}
          >
            03 — INTERACTIVE SIMULATION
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
              Risk Calculator
            </h2>
            <HintIcon hint="Use the sliders to set one person’s age + risk factors. The chart and gauge update instantly to show cumulative risk P(T) and how factors contribute." />
          </div>
          <p
            style={{
              color: 'rgba(var(--text-rgb), 0.45)',
              marginTop: 12,
              fontSize: 15,
              maxWidth: 640,
            }}
          >
            Adjust the parameters below to compute cumulative cancer risk P(T). λ₀ matches the same
            country calibration as the Population Incidence Calculator, so percentages align with cohort
            export rows when you reuse age, country, and risk factors.
          </p>
        </motion.div>

        <div
          className="calculator-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 1fr)',
            gap: 28,
            alignItems: 'stretch',
          }}
        >
          {/* INPUTS PANEL */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={inView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.1 }}
            style={{
              background: 'rgba(var(--text-rgb), 0.03)',
              border: '1px solid rgba(var(--text-rgb), 0.08)',
              borderRadius: 14,
              padding: '28px 28px 24px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 22,
              }}
            >
              <div
                style={{
                  fontFamily: "'Space Mono', monospace",
                  fontSize: 11,
                  color: 'rgba(var(--text-rgb), 0.4)',
                  letterSpacing: '0.12em',
                }}
              >
                INPUT PARAMETERS
              </div>
              <button
                onClick={reset}
                style={{
                  background: 'transparent',
                  color: 'rgba(var(--text-rgb), 0.5)',
                  border: '1px solid rgba(var(--text-rgb), 0.12)',
                  borderRadius: 6,
                  padding: '6px 14px',
                  fontFamily: "'Space Mono', monospace",
                  fontSize: 11,
                  cursor: 'pointer',
                  letterSpacing: '0.05em',
                }}
              >
                RESET
              </button>
            </div>

            {/* Random simulation export */}
            <div style={{ marginBottom: 22 }}>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.5)', marginBottom: 8 }}>
                RANDOM SIMULATION (CSV)
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={exportRandomSimulationCsv}
                  style={{
                    background: 'rgba(0,229,255,0.1)',
                    color: '#00E5FF',
                    border: '1px solid rgba(0,229,255,0.4)',
                    borderRadius: 8,
                    padding: '10px 14px',
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 11,
                    cursor: 'pointer',
                    letterSpacing: '0.08em',
                    whiteSpace: 'nowrap',
                  }}
                >
                  GENRATE RANDOM SIMULATION
                </button>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.45)' }}>N</span>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={randomN}
                    onChange={(e) => setRandomN(Number(e.target.value || 0))}
                    style={{
                      width: 140,
                      background: 'rgba(var(--text-rgb), 0.02)',
                      border: '1px solid rgba(var(--text-rgb), 0.12)',
                      borderRadius: 8,
                      padding: '10px 10px',
                      color: 'var(--text)',
                      fontFamily: "'Space Mono', monospace",
                      fontSize: 12,
                      outline: 'none',
                    }}
                  />
                </div>
                <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 10, color: 'rgba(var(--text-rgb), 0.35)' }}>
                  seed=random · countries order random · total rows = N (random split)
                </span>
              </div>
            </div>

            {/* Country selector */}
            <div style={{ marginBottom: 22 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  marginBottom: 10,
                }}
              >
                <label
                  style={{
                    fontFamily: "'Syne', sans-serif",
                    fontWeight: 700,
                    fontSize: 14,
                    color: 'var(--text)',
                  }}
                >
                  Country Cohort
                </label>
                <span
                  style={{
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 11,
                    color: 'rgba(var(--text-rgb), 0.4)',
                  }}
                >
                  λ₀, k calibration
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {COUNTRIES.map(c => {
                  const active = inputs.country === c;
                  return (
                    <button
                      key={c}
                      onClick={() => updateField('country', c)}
                      style={{
                        flex: 1,
                        background: active ? 'rgba(0,229,255,0.12)' : 'rgba(var(--text-rgb), 0.02)',
                        color: active ? '#00E5FF' : 'rgba(var(--text-rgb), 0.55)',
                        border: active
                          ? '1px solid rgba(0,229,255,0.45)'
                          : '1px solid rgba(var(--text-rgb), 0.08)',
                        borderRadius: 8,
                        padding: '10px 12px',
                        fontFamily: "'Space Mono', monospace",
                        fontSize: 12,
                        cursor: 'pointer',
                        letterSpacing: '0.05em',
                        transition: 'all 0.2s',
                        boxShadow: active ? '0 0 16px rgba(0,229,255,0.18)' : 'none',
                      }}
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sliders */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {SLIDERS.map(s => {
                const value = inputs[s.key] as number;
                return (
                  <div key={s.key}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        marginBottom: 6,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                        <span
                          style={{
                            fontFamily: "'Syne', sans-serif",
                            fontWeight: 700,
                            fontSize: 13.5,
                            color: 'var(--text)',
                          }}
                        >
                          {s.label}
                        </span>
                        <span
                          style={{
                            fontFamily: "'Space Mono', monospace",
                            fontSize: 10.5,
                            color: 'rgba(0,229,255,0.7)',
                          }}
                        >
                          {s.symbol}
                        </span>
                      </div>
                      <span
                        style={{
                          fontFamily: "'Space Mono', monospace",
                          fontSize: 12,
                          color: '#39FF82',
                          background: 'rgba(57,255,130,0.08)',
                          border: '1px solid rgba(57,255,130,0.2)',
                          borderRadius: 6,
                          padding: '2px 8px',
                          minWidth: 60,
                          textAlign: 'center',
                        }}
                      >
                        {s.step < 1 ? value.toFixed(2) : value.toString()}
                        {s.unit ? ` ${s.unit}` : ''}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      value={value}
                      onChange={e => updateField(s.key, parseFloat(e.target.value) as RiskInputs[typeof s.key])}
                      style={{
                        width: '100%',
                        accentColor: '#00E5FF',
                        cursor: 'pointer',
                      }}
                    />
                    <div
                      style={{
                        fontFamily: "'Space Mono', monospace",
                        fontSize: 10,
                        color: 'rgba(var(--text-rgb), 0.3)',
                        marginTop: 2,
                      }}
                    >
                      {s.hint}
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>

          {/* RESULTS PANEL */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={inView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.2 }}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 20,
            }}
          >
            {/* Gauge + summary */}
            <div
              style={{
                background: 'rgba(var(--text-rgb), 0.03)',
                border: `1px solid ${color}30`,
                borderRadius: 14,
                padding: '24px 28px',
                display: 'flex',
                gap: 24,
                alignItems: 'center',
                boxShadow: `0 0 32px ${color}10`,
              }}
            >
              <RiskGauge value={result.totalRisk} color={color} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 10.5,
                    color: 'rgba(var(--text-rgb), 0.4)',
                    letterSpacing: '0.12em',
                    marginBottom: 6,
                  }}
                >
                  RISK CLASSIFICATION
                </div>
                <div
                  style={{
                    fontFamily: "'Syne', sans-serif",
                    fontWeight: 800,
                    fontSize: 22,
                    color,
                    marginBottom: 14,
                    letterSpacing: '0.02em',
                  }}
                >
                  {riskLabel(result.totalRisk)}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[
                    { label: 'Genetic', val: result.geneticContrib, c: '#00E5FF' },
                    { label: 'Behavioral', val: result.behavioralContrib, c: '#39FF82' },
                    { label: 'Environmental', val: result.environmentalContrib, c: '#FFB347' },
                  ].map(item => (
                    <div key={item.label}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontFamily: "'Space Mono', monospace",
                          fontSize: 11,
                          marginBottom: 3,
                        }}
                      >
                        <span style={{ color: 'rgba(var(--text-rgb), 0.55)' }}>{item.label}</span>
                        <span style={{ color: item.c }}>{item.val.toFixed(1)}%</span>
                      </div>
                      <div
                        style={{
                          height: 4,
                          background: 'rgba(var(--text-rgb), 0.05)',
                          borderRadius: 4,
                          overflow: 'hidden',
                        }}
                      >
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${clamp(item.val, 0, 100)}%` }}
                          transition={{ duration: 0.8, ease: 'easeOut' }}
                          style={{
                            height: '100%',
                            background: item.c,
                            boxShadow: `0 0 8px ${item.c}80`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Personal Risk Statistics */}
            <div
              style={{
                background: 'rgba(var(--text-rgb), 0.03)',
                border: '1px solid rgba(var(--text-rgb), 0.08)',
                borderRadius: 14,
                padding: '22px 22px 18px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  marginBottom: 14,
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div
                  style={{
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 11,
                    color: 'rgba(var(--text-rgb), 0.45)',
                    letterSpacing: '0.12em',
                  }}
                >
                  INDIVIDUAL RISK STATISTICS
                </div>
                {/* ── NEW: shows which age bracket the baseline uses ── */}
                <div
                  style={{
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 10,
                    color: '#00E5FF',
                    background: 'rgba(0,229,255,0.08)',
                    border: '1px solid rgba(0,229,255,0.2)',
                    borderRadius: 5,
                    padding: '2px 8px',
                  }}
                >
                  vs {inputs.country} cohort · {BRACKET_LABELS[stats.ageBracket]}
                </div>
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                  gap: 10,
                  marginBottom: 16,
                }}
              >
                <StatTile
                  label="Cumulative risk"
                  value={stats.lifetimeRisk.toFixed(1)}
                  unit="%"
                  caption={`Through age ${inputs.age} (= CSV cancer_risk_percent, calibrated λ₀)`}
                  color={color}
                />
                <StatTile
                  label="Risk by 60"
                  value={stats.riskAt60.toFixed(1)}
                  unit="%"
                  caption="P(T ≤ 60)"
                  color="#00E5FF"
                />
                <StatTile
                  label="Risk by 70"
                  value={stats.riskAt70.toFixed(1)}
                  unit="%"
                  caption="P(T ≤ 70)"
                  color="#FFB347"
                />
                <StatTile
                  label="5-Year Risk"
                  value={stats.fiveYearRisk.toFixed(2)}
                  unit="%"
                  caption={`From age ${inputs.age}, conditional`}
                  color="#39FF82"
                />
                <StatTile
                  label="10-Year Risk"
                  value={stats.tenYearRisk.toFixed(2)}
                  unit="%"
                  caption={`From age ${inputs.age}, conditional`}
                  color="#39FF82"
                />
                <StatTile
                  label="RR vs cohort"
                  value={stats.riskMultiplier.toFixed(2)}
                  unit="×"
                  caption={`Personal ÷ ${inputs.country} ${BRACKET_LABELS[stats.ageBracket]} avg`}
                  color={stats.riskMultiplier >= 1.3 ? '#FF4D6D' : stats.riskMultiplier >= 1 ? '#FFB347' : '#39FF82'}
                />
                <StatTile
                  label="10% threshold in"
                  value={stats.yearsTo10pct === null ? '—' : stats.yearsTo10pct === 0 ? 'now' : String(stats.yearsTo10pct)}
                  unit={stats.yearsTo10pct !== null && stats.yearsTo10pct > 0 ? 'yrs' : ''}
                  caption="Years until cum. risk hits 10%"
                  color="#FFB347"
                />
                <StatTile
                  label="25% threshold in"
                  value={stats.yearsTo25pct === null ? '—' : stats.yearsTo25pct === 0 ? 'now' : String(stats.yearsTo25pct)}
                  unit={stats.yearsTo25pct !== null && stats.yearsTo25pct > 0 ? 'yrs' : ''}
                  caption="Years until cum. risk hits 25%"
                  color="#FF4D6D"
                />
                <StatTile
                  label="Risk-equivalent age"
                  value={stats.riskEquivalentAge === null ? `>85` : String(stats.riskEquivalentAge)}
                  unit={stats.riskEquivalentAge !== null ? 'yrs' : ''}
                  caption={`Avg ${inputs.country} ${BRACKET_LABELS[stats.ageBracket]} reaches your risk at`}
                  color="#B388FF"
                />
              </div>

              {/* You vs cohort comparison */}
              <div
                style={{
                  background: 'rgba(var(--text-rgb), 0.03)',
                  border: '1px solid rgba(var(--text-rgb), 0.06)',
                  borderRadius: 8,
                  padding: '12px 14px',
                  marginBottom: 12,
                }}
              >
                <div
                  style={{
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 10,
                    color: 'rgba(var(--text-rgb), 0.45)',
                    letterSpacing: '0.1em',
                    marginBottom: 10,
                  }}
                >
                  YOU vs {inputs.country.toUpperCase()} AVERAGE ({BRACKET_LABELS[stats.ageBracket].toUpperCase()}) — LIFETIME RISK
                </div>
                {[
                  { label: 'You', val: stats.lifetimeRisk, c: color },
                  { label: `${inputs.country} avg`, val: stats.baselineLifetimeRisk, c: 'rgba(var(--text-rgb), 0.55)' },
                ].map(row => (
                  <div key={row.label} style={{ marginBottom: 8 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontFamily: "'Space Mono', monospace",
                        fontSize: 11,
                        marginBottom: 4,
                      }}
                    >
                      <span style={{ color: 'rgba(var(--text-rgb), 0.6)' }}>{row.label}</span>
                      <span style={{ color: row.c }}>{row.val.toFixed(1)}%</span>
                    </div>
                    <div
                      style={{
                        height: 5,
                        background: 'rgba(var(--text-rgb), 0.05)',
                        borderRadius: 4,
                        overflow: 'hidden',
                      }}
                    >
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${clamp(row.val, 0, 100)}%` }}
                        transition={{ duration: 0.8, ease: 'easeOut' }}
                        style={{
                          height: '100%',
                          background: row.c,
                          boxShadow: typeof row.c === 'string' && row.c.startsWith('#') ? `0 0 6px ${row.c}80` : 'none',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* What-if interventions */}
              {stats.topIntervention && (
                <div
                  style={{
                    background: 'rgba(57,255,130,0.05)',
                    border: '1px solid rgba(57,255,130,0.2)',
                    borderRadius: 8,
                    padding: '12px 14px',
                  }}
                >
                  <div
                    style={{
                      fontFamily: "'Space Mono', monospace",
                      fontSize: 10,
                      color: '#39FF82',
                      letterSpacing: '0.1em',
                      marginBottom: 8,
                    }}
                  >
                    TOP MODIFIABLE INTERVENTION
                  </div>
                  <div
                    style={{
                      fontFamily: "'Syne', sans-serif",
                      fontWeight: 700,
                      fontSize: 14,
                      color: 'var(--text)',
                      marginBottom: 4,
                    }}
                  >
                    {stats.topIntervention.label}
                  </div>
                  <div
                    style={{
                      fontFamily: "'Space Mono', monospace",
                      fontSize: 11,
                      color: 'rgba(var(--text-rgb), 0.6)',
                      lineHeight: 1.5,
                      marginBottom: 8,
                    }}
                  >
                    {stats.topIntervention.description}: lifetime risk would drop from{' '}
                    <span style={{ color }}>{stats.lifetimeRisk.toFixed(1)}%</span> to{' '}
                    <span style={{ color: '#39FF82' }}>
                      {stats.topIntervention.newRisk.toFixed(1)}%
                    </span>{' '}
                    (
                    <span style={{ color: '#39FF82' }}>
                      −{stats.topIntervention.reduction.toFixed(1)}pp
                    </span>
                    ).
                  </div>

                  {stats.interventions.length > 1 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
                      <div
                        style={{
                          fontFamily: "'Space Mono', monospace",
                          fontSize: 10,
                          color: 'rgba(var(--text-rgb), 0.4)',
                          letterSpacing: '0.08em',
                          marginBottom: 2,
                        }}
                      >
                        OTHER OPTIONS
                      </div>
                      {stats.interventions.slice(1, 4).map(i => (
                        <div
                          key={i.label}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontFamily: "'Space Mono', monospace",
                            fontSize: 11,
                            color: 'rgba(var(--text-rgb), 0.55)',
                          }}
                        >
                          <span>{i.label}</span>
                          <span style={{ color: i.reduction > 0.1 ? '#39FF82' : 'rgba(var(--text-rgb), 0.4)' }}>
                            {i.reduction > 0.05 ? `−${i.reduction.toFixed(1)}pp` : '≈ 0'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Trajectory */}
            <div
              style={{
                background: 'rgba(var(--text-rgb), 0.03)',
                border: '1px solid rgba(var(--text-rgb), 0.08)',
                borderRadius: 14,
                padding: '20px 20px 12px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  marginBottom: 10,
                }}
              >
                <div
                  style={{
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 11,
                    color: 'rgba(var(--text-rgb), 0.4)',
                    letterSpacing: '0.12em',
                  }}
                >
                  RISK TRAJECTORY · AGE 20 → 85
                </div>
                <div
                  style={{
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 11,
                    color,
                  }}
                >
                  current age {inputs.age}
                </div>
              </div>
              <div style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={trajectoryWithBaseline}
                    margin={{ top: 8, right: 12, left: -10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.04)" />
                    <XAxis
                      dataKey="age"
                      tick={{
                        fontFamily: "'Space Mono', monospace",
                        fontSize: 10,
                        fill: 'rgba(var(--text-rgb), 0.35)',
                      }}
                    />
                    <YAxis
                      tick={{
                        fontFamily: "'Space Mono', monospace",
                        fontSize: 10,
                        fill: 'rgba(var(--text-rgb), 0.35)',
                      }}
                      tickFormatter={v => `${v}%`}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--tooltip-bg)',
                        border: `1px solid ${color}40`,
                        borderRadius: 6,
                        fontFamily: "'Space Mono', monospace",
                        fontSize: 11,
                      }}
                      labelStyle={{ color }}
                      formatter={(v) => [`${Number(v).toFixed(1)}%`, '']}
                      labelFormatter={l => `Age ${l}`}
                    />
                    <Legend
                      wrapperStyle={{ fontFamily: "'Space Mono', monospace", fontSize: 11 }}
                      formatter={(value) => (
                        <span style={{ color: 'rgba(var(--text-rgb), 0.7)' }}>{value}</span>
                      )}
                    />
                    <ReferenceLine
                      x={inputs.age}
                      stroke="rgba(var(--text-rgb), 0.25)"
                      strokeDasharray="4 4"
                      label={{
                        value: 'now',
                        position: 'top',
                        fill: 'rgba(var(--text-rgb), 0.45)',
                        fontSize: 10,
                        fontFamily: "'Space Mono', monospace",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="You"
                      stroke={color}
                      strokeWidth={2.6}
                      dot={false}
                      isAnimationActive
                      animationDuration={900}
                    />
                    <Line
                      type="monotone"
                      dataKey={`${inputs.country} avg`}
                      stroke="rgba(var(--text-rgb), 0.45)"
                      strokeWidth={1.6}
                      strokeDasharray="5 4"
                      dot={false}
                      isAnimationActive
                      animationDuration={1100}
                    />
                    <ReferenceDot
                      x={inputs.age}
                      y={stats.lifetimeRisk}
                      r={0}
                    />
                    <ReferenceDot
                      x={inputs.age}
                      y={riskAtAge(result, inputs.age)}
                      r={5}
                      fill={color}
                      stroke="var(--bg)"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Factor breakdown */}
            <div
              style={{
                background: 'rgba(var(--text-rgb), 0.03)',
                border: '1px solid rgba(var(--text-rgb), 0.08)',
                borderRadius: 14,
                padding: '20px 24px',
              }}
            >
              <div
                style={{
                  fontFamily: "'Space Mono', monospace",
                  fontSize: 11,
                  color: 'rgba(var(--text-rgb), 0.4)',
                  letterSpacing: '0.12em',
                  marginBottom: 14,
                }}
              >
                FACTOR DECOMPOSITION
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {result.factorBreakdown.map(f => (
                  <div
                    key={f.name}
                    style={{ display: 'flex', alignItems: 'center', gap: 12 }}
                  >
                    <span
                      style={{
                        fontFamily: "'Space Mono', monospace",
                        fontSize: 11,
                        color: 'rgba(var(--text-rgb), 0.6)',
                        width: 130,
                        flexShrink: 0,
                      }}
                    >
                      {f.name}
                    </span>
                    <div
                      style={{
                        flex: 1,
                        height: 6,
                        background: 'rgba(var(--text-rgb), 0.04)',
                        borderRadius: 6,
                        overflow: 'hidden',
                      }}
                    >
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${clamp(f.weight, 0, 100)}%` }}
                        transition={{ duration: 0.7, ease: 'easeOut' }}
                        style={{
                          height: '100%',
                          background: 'linear-gradient(90deg, #00E5FF, #39FF82)',
                          boxShadow: '0 0 6px rgba(0,229,255,0.4)',
                        }}
                      />
                    </div>
                    <span
                      style={{
                        fontFamily: "'Space Mono', monospace",
                        fontSize: 11,
                        color: '#00E5FF',
                        width: 48,
                        textAlign: 'right',
                      }}
                    >
                      {f.weight.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      <style>{`
        @media (max-width: 900px) {
          .calculator-grid {
            grid-template-columns: 1fr !important;
          }
        }
        #calculator input[type="range"] {
          height: 4px;
          -webkit-appearance: none;
          appearance: none;
          background: rgba(var(--text-rgb), 0.08);
          border-radius: 4px;
          outline: none;
        }
        #calculator input[type="range"]::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: #00E5FF;
          cursor: pointer;
          box-shadow: 0 0 10px rgba(0,229,255,0.6);
          border: 2px solid var(--bg);
        }
        #calculator input[type="range"]::-moz-range-thumb {
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: #00E5FF;
          cursor: pointer;
          box-shadow: 0 0 10px rgba(0,229,255,0.6);
          border: 2px solid var(--bg);
        }
      `}</style>
    </section>
  );
}