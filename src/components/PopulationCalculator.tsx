import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { motion, useInView } from 'framer-motion';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend,
  LineChart,
  Line,
  ScatterChart,
  Scatter,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { type Country, type RiskInputs } from '../utils/riskCalculator';
import {
  REAL_ASIR_2021,
  simulatePopulation,
  buildPopulationExportRows,
  populationExportRowsToCsv,
  parsePopulationExportCsv,
  type PopulationCsvParsedRow,
} from '../utils/populationSimulation';
import HintIcon from './HintIcon';

type PopInputs = Omit<RiskInputs, 'age'> & { n: number };

const COUNTRIES: Country[] = ['Egypt', 'USA', 'Japan'];

const DEFAULTS: Record<Country, PopInputs> = {
  Egypt: { n: 25_000, geneticG: 1.0, smokingX: 12, alcoholX: 3, dietD: 0.5, pollutionP: 0.55, occupationO: 0.30, radiationR: 0.15, country: 'Egypt' },
  USA: { n: 25_000, geneticG: 1.0, smokingX: 10, alcoholX: 6, dietD: 0.5, pollutionP: 0.30, occupationO: 0.25, radiationR: 0.15, country: 'USA' },
  Japan: { n: 25_000, geneticG: 1.0, smokingX: 8, alcoholX: 5, dietD: 0.6, pollutionP: 0.25, occupationO: 0.20, radiationR: 0.10, country: 'Japan' },
};

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

const SLIDERS: Array<{
  key: keyof Omit<PopInputs, 'n' | 'country'>;
  label: string;
  symbol: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  hint: string;
}> = [
  { key: 'geneticG', label: 'Genetic Susceptibility (mean)', symbol: 'G', min: 0.5, max: 2.5, step: 0.05, unit: '', hint: 'Mean heritable multiplier for the cohort' },
  { key: 'smokingX', label: 'Smoking (mean)', symbol: 'S(x)', min: 0, max: 40, step: 1, unit: 'pack-yrs', hint: 'Mean pack-years across population' },
  { key: 'alcoholX', label: 'Alcohol (mean)', symbol: 'A(x)', min: 0, max: 20, step: 1, unit: 'units/wk', hint: 'Mean drinks/week across population' },
  { key: 'dietD', label: 'Diet Quality (mean)', symbol: 'D(t)', min: 0, max: 1, step: 0.05, unit: '', hint: '0 = poor, 1 = optimal' },
  { key: 'pollutionP', label: 'Pollution Exposure (mean)', symbol: 'P(t)', min: 0, max: 1, step: 0.05, unit: '', hint: 'Ambient air-quality burden' },
  { key: 'occupationO', label: 'Occupational Hazard (mean)', symbol: 'O(t)', min: 0, max: 1, step: 0.05, unit: '', hint: 'Workplace carcinogen exposure' },
  { key: 'radiationR', label: 'Radiation (mean)', symbol: 'R(t)', min: 0, max: 1, step: 0.05, unit: '', hint: 'Cumulative ionizing dose burden' },
];

function formatNumber(n: number) {
  return n.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

function downloadPopulationCsv(filename: string, csv: string) {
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

const AGE_GROUP_ORDER: readonly string[] = [
  '20-24',
  '25-29',
  '30-34',
  '35-39',
  '40-44',
  '45-49',
  '50-54',
  '55-59',
  '60-64',
  '65-69',
  '70-74',
  '75-79',
  '80-84',
];

const COUNTRY_CHART_COLORS: Record<Country, string> = {
  Egypt: '#FFB347',
  USA: '#00E5FF',
  Japan: '#39FF82',
};

function mean(xs: number[]) {
  if (xs.length === 0) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function computeImportedAsir(countryRows: PopulationCsvParsedRow[]): number {
  // Reconstruct ASIR from age-group interval rates using the same neutral standardization
  // used in the population simulation (equal weights across the 13 five-year bands).
  if (countryRows.length === 0) return 0;
  const byGroup = new Map<string, number[]>();
  for (const r of countryRows) {
    const list = byGroup.get(r.ageGroup) ?? [];
    list.push(r.intervalRatePer100k);
    byGroup.set(r.ageGroup, list);
  }
  let sum = 0;
  for (const g of AGE_GROUP_ORDER) {
    const xs = byGroup.get(g) ?? [];
    sum += mean(xs);
  }
  return sum / AGE_GROUP_ORDER.length;
}

function sortAgeGroups(groups: Iterable<string>): string[] {
  const rank = new Map(AGE_GROUP_ORDER.map((g, i) => [g, i]));
  return [...new Set(groups)].sort((a, b) => (rank.get(a) ?? 999) - (rank.get(b) ?? 999));
}

function binCancerRisk(values: number[], bins: number) {
  if (values.length === 0) return [];
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (min === max) {
    return [{ label: `${min.toFixed(1)}%`, lo: min, hi: max, count: values.length }];
  }
  const w = (max - min) / bins;
  const out = Array.from({ length: bins }, (_, i) => ({
    label: `${(min + i * w).toFixed(1)}–${(min + (i + 1) * w).toFixed(1)}%`,
    lo: min + i * w,
    hi: min + (i + 1) * w,
    count: 0,
  }));
  for (const v of values) {
    const i = Math.min(bins - 1, Math.max(0, Math.floor((v - min) / w)));
    out[i].count++;
  }
  return out;
}

function sampleRows<T>(arr: T[], max: number): T[] {
  if (arr.length <= max) return [...arr];
  const out: T[] = [];
  const step = (arr.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(arr[Math.round(i * step)]);
  return out;
}

function ImportedCohortDashboard({
  rows,
  filename,
  skipped,
  onClear,
}: {
  rows: PopulationCsvParsedRow[];
  filename: string;
  skipped: number;
  onClear: () => void;
}) {
  const countriesInData = useMemo(() => {
    const s = new Set<Country>();
    for (const r of rows) s.add(r.country);
    return COUNTRIES.filter((c) => s.has(c));
  }, [rows]);

  const summary = useMemo(() => {
    const byC = new Map<Country, PopulationCsvParsedRow[]>();
    for (const c of COUNTRIES) byC.set(c, []);
    for (const r of rows) {
      byC.get(r.country)?.push(r);
    }
    return COUNTRIES.map((c) => {
      const list = byC.get(c) ?? [];
      const asir = computeImportedAsir(list);
      const real = REAL_ASIR_2021[c];
      const delta = asir - real;
      return {
        country: c,
        n: list.length,
        meanRisk: mean(list.map((x) => x.cancerRiskPercent)),
        // Note: the interval-rate column is repeated per person; averaging it over all rows is
        // not stable if the age distribution differs. We report reconstructed ASIR instead.
        asirPer100k: asir,
        realAsirPer100k: real,
        deltaPer100k: delta,
        meanAge: mean(list.map((x) => x.age)),
      };
    });
  }, [rows]);

  const countryCountsChart = useMemo(
    () => COUNTRIES.map((c) => ({ country: c, count: rows.filter((r) => r.country === c).length })),
    [rows],
  );

  const factorMeans = useMemo(() => {
    const keys = [
      { k: 'geneticG' as const, label: 'Genetic' },
      { k: 'smokingX' as const, label: 'Smoking' },
      { k: 'alcoholX' as const, label: 'Alcohol' },
      { k: 'dietD' as const, label: 'Diet' },
      { k: 'pollutionP' as const, label: 'Pollution' },
      { k: 'occupationO' as const, label: 'Occupation' },
      { k: 'radiationR' as const, label: 'Radiation' },
    ];
    return keys.map(({ k, label }) => {
      const row: Record<string, string | number> = { metric: label };
      for (const c of countriesInData) {
        const xs = rows.filter((r) => r.country === c).map((r) => r[k]);
        row[c] = mean(xs);
      }
      return row;
    });
  }, [rows, countriesInData]);

  const intervalByAge = useMemo(() => {
    const groups = sortAgeGroups(rows.map((r) => r.ageGroup));
    return groups.map((g) => {
      const pt: Record<string, string | number> = { group: g };
      for (const c of countriesInData) {
        const xs = rows.filter((r) => r.country === c && r.ageGroup === g).map((r) => r.intervalRatePer100k);
        pt[c] = xs.length ? mean(xs) : 0;
      }
      return pt;
    });
  }, [rows, countriesInData]);

  const ageCounts = useMemo(() => {
    const groups = sortAgeGroups(rows.map((r) => r.ageGroup));
    return groups.map((g) => {
      const row: Record<string, string | number> = { group: g };
      for (const c of countriesInData) {
        row[c] = rows.filter((r) => r.country === c && r.ageGroup === g).length;
      }
      return row;
    });
  }, [rows, countriesInData]);

  const riskBins = useMemo(() => binCancerRisk(rows.map((r) => r.cancerRiskPercent), 12), [rows]);

  const riskBinsCountry = useMemo(() => {
    return countriesInData.map((c) => ({
      country: c,
      bins: binCancerRisk(
        rows.filter((r) => r.country === c).map((r) => r.cancerRiskPercent),
        12,
      ),
    }));
  }, [rows, countriesInData]);

  const scatterData = useMemo(() => {
    const cap = 2000;
    return sampleRows(rows, Math.min(cap, rows.length)).map((r, i) => ({
      age: r.age,
      risk: r.cancerRiskPercent,
      country: r.country,
      id: `${r.id}-${i}`,
    }));
  }, [rows]);

  const pieData = countryCountsChart.filter((d) => d.count > 0);

  const tooltipSx = {
    background: 'var(--tooltip-bg)',
    border: '1px solid rgba(0,229,255,0.3)',
    borderRadius: 6,
    fontFamily: "'Space Mono', monospace",
    fontSize: 11,
  } as const;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      style={{
        marginTop: 28,
        padding: '22px 20px',
        background: 'rgba(var(--text-rgb), 0.03)',
        border: '1px solid rgba(0,229,255,0.14)',
        borderRadius: 14,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div>
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: '#00E5FF', letterSpacing: '0.12em', marginBottom: 8 }}>
            IMPORTED COHORT (CSV)
          </div>
          <h3 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 20, color: 'var(--text)', margin: 0 }}>
            {filename}
          </h3>
          <p style={{ color: 'rgba(var(--text-rgb), 0.45)', marginTop: 8, fontSize: 13, maxWidth: 720 }}>
            {rows.length.toLocaleString()} rows
            {skipped > 0 ? ` · ${skipped} line(s) skipped` : ''}. Same schema as Export CSV / Calculator “Generate Random Simulation”.
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          style={{
            background: 'transparent',
            color: 'rgba(var(--text-rgb), 0.55)',
            border: '1px solid rgba(var(--text-rgb), 0.15)',
            borderRadius: 8,
            padding: '8px 14px',
            fontFamily: "'Space Mono', monospace",
            fontSize: 11,
            cursor: 'pointer',
            letterSpacing: '0.06em',
          }}
        >
          CLEAR IMPORT
        </button>
      </div>

      {/* Summary table */}
      <div style={{ overflowX: 'auto', marginBottom: 22 }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}>
          <thead>
            <tr style={{ textAlign: 'left' }}>
              {['Country', 'Rows', 'Mean age', 'Mean cancer risk %', 'ASIR (import)', '2021 (real)', 'Δ'].map((h) => (
                <th
                  key={h}
                  style={{
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 11,
                    color: 'rgba(var(--text-rgb), 0.6)',
                    padding: '8px 10px',
                    borderBottom: '1px solid rgba(var(--text-rgb), 0.08)',
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {summary.map((s) => (
              <tr key={s.country}>
                <td style={{ padding: '8px 10px', borderBottom: '1px solid rgba(var(--text-rgb), 0.06)', fontWeight: 700, color: COUNTRY_CHART_COLORS[s.country] }}>
                  {s.country}
                </td>
                <td style={{ padding: '8px 10px', borderBottom: '1px solid rgba(var(--text-rgb), 0.06)', fontFamily: "'Space Mono', monospace" }}>{s.n.toLocaleString()}</td>
                <td style={{ padding: '8px 10px', borderBottom: '1px solid rgba(var(--text-rgb), 0.06)', fontFamily: "'Space Mono', monospace" }}>{s.meanAge.toFixed(1)}</td>
                <td style={{ padding: '8px 10px', borderBottom: '1px solid rgba(var(--text-rgb), 0.06)', fontFamily: "'Space Mono', monospace" }}>{s.meanRisk.toFixed(2)}%</td>
                <td style={{ padding: '8px 10px', borderBottom: '1px solid rgba(var(--text-rgb), 0.06)', fontFamily: "'Space Mono', monospace", color: '#00E5FF' }}>{formatNumber(s.asirPer100k)}</td>
                <td style={{ padding: '8px 10px', borderBottom: '1px solid rgba(var(--text-rgb), 0.06)', fontFamily: "'Space Mono', monospace", color: 'rgba(var(--text-rgb), 0.75)' }}>{formatNumber(s.realAsirPer100k)}</td>
                <td style={{ padding: '8px 10px', borderBottom: '1px solid rgba(var(--text-rgb), 0.06)', fontFamily: "'Space Mono', monospace", color: Math.abs(s.deltaPer100k) <= 15 ? '#39FF82' : '#FFB347' }}>
                  {s.deltaPer100k >= 0 ? '+' : ''}{formatNumber(s.deltaPer100k)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: 20 }}>
        {/* Row mix */}
        <div style={{ background: 'rgba(var(--text-rgb), 0.02)', border: '1px solid rgba(var(--text-rgb), 0.08)', borderRadius: 12, padding: 14 }}>
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.5)', marginBottom: 10 }}>ROWS PER COUNTRY</div>
          <div style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={pieData} dataKey="count" nameKey="country" cx="50%" cy="50%" outerRadius={88} stroke="rgba(var(--text-rgb),0.06)" strokeWidth={1}>
                  {pieData.map((entry) => (
                    <Cell key={entry.country} fill={COUNTRY_CHART_COLORS[entry.country as Country]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipSx} formatter={(v, n) => [`${Number(v).toLocaleString()}`, String(n)]} />
                <Legend wrapperStyle={{ fontFamily: "'Space Mono', monospace", fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Mean covariates */}
        <div style={{ background: 'rgba(var(--text-rgb), 0.02)', border: '1px solid rgba(var(--text-rgb), 0.08)', borderRadius: 12, padding: 14 }}>
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.5)', marginBottom: 10 }}>MEAN COVARIATES BY COUNTRY</div>
          <div style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={factorMeans} margin={{ top: 8, right: 12, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.05)" />
                <XAxis dataKey="metric" tick={{ fontFamily: "'Space Mono', monospace", fontSize: 9, fill: 'rgba(var(--text-rgb), 0.45)' }} interval={0} angle={-28} textAnchor="end" height={64} />
                <YAxis tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }} />
                <Tooltip contentStyle={tooltipSx} />
                <Legend wrapperStyle={{ fontFamily: "'Space Mono', monospace", fontSize: 10 }} />
                {countriesInData.map((c) => (
                  <Bar key={c} dataKey={c} fill={COUNTRY_CHART_COLORS[c]} radius={[3, 3, 0, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Interval rate by age */}
        <div style={{ background: 'rgba(var(--text-rgb), 0.02)', border: '1px solid rgba(var(--text-rgb), 0.08)', borderRadius: 12, padding: 14, gridColumn: '1 / -1' }}>
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.5)', marginBottom: 10 }}>
            MEAN INTERVAL RATE (PER 100K) BY AGE GROUP
          </div>
          <div style={{ height: 300 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={intervalByAge} margin={{ top: 10, right: 12, left: -6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.05)" />
                <XAxis dataKey="group" tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }} />
                <YAxis tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }} />
                <Tooltip contentStyle={tooltipSx} formatter={(v) => [`${Number(v).toFixed(2)} / 100k`, '']} />
                <Legend wrapperStyle={{ fontFamily: "'Space Mono', monospace", fontSize: 10 }} />
                {countriesInData.map((c) => (
                  <Line key={c} type="monotone" dataKey={c} stroke={COUNTRY_CHART_COLORS[c]} strokeWidth={2} dot={{ r: 3 }} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Age group counts */}
        <div style={{ background: 'rgba(var(--text-rgb), 0.02)', border: '1px solid rgba(var(--text-rgb), 0.08)', borderRadius: 12, padding: 14, gridColumn: '1 / -1' }}>
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.5)', marginBottom: 10 }}>SAMPLE COUNTS BY AGE GROUP</div>
          <div style={{ height: 300 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ageCounts} margin={{ top: 10, right: 12, left: -6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.05)" />
                <XAxis dataKey="group" tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }} />
                <YAxis tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }} />
                <Tooltip contentStyle={tooltipSx} />
                <Legend wrapperStyle={{ fontFamily: "'Space Mono', monospace", fontSize: 10 }} />
                {countriesInData.map((c) => (
                  <Bar key={c} dataKey={c} stackId="a" fill={COUNTRY_CHART_COLORS[c]} radius={[0, 0, 0, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Cancer risk histogram – overall */}
        <div style={{ background: 'rgba(var(--text-rgb), 0.02)', border: '1px solid rgba(var(--text-rgb), 0.08)', borderRadius: 12, padding: 14 }}>
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.5)', marginBottom: 10 }}>CANCER RISK % (ALL ROWS)</div>
          <div style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskBins} margin={{ top: 8, right: 8, left: -16, bottom: 36 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.05)" />
                <XAxis dataKey="label" tick={{ fontFamily: "'Space Mono', monospace", fontSize: 8, fill: 'rgba(var(--text-rgb), 0.45)' }} interval={0} angle={-35} textAnchor="end" height={70} />
                <YAxis tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }} allowDecimals={false} />
                <Tooltip contentStyle={tooltipSx} formatter={(v) => [String(v), 'count']} />
                <Bar dataKey="count" fill="rgba(0,229,255,0.65)" stroke="rgba(0,229,255,0.9)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Per-country risk histograms */}
        <div style={{ background: 'rgba(var(--text-rgb), 0.02)', border: '1px solid rgba(var(--text-rgb), 0.08)', borderRadius: 12, padding: 14 }}>
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.5)', marginBottom: 10 }}>CANCER RISK % BY COUNTRY</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {riskBinsCountry.map(({ country: c, bins }) => (
              <div key={c}>
                <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 12, color: COUNTRY_CHART_COLORS[c], marginBottom: 6 }}>{c}</div>
                <div style={{ height: 180 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={bins} margin={{ top: 4, right: 4, left: -16, bottom: 28 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.05)" />
                      <XAxis dataKey="label" tick={{ fontFamily: "'Space Mono', monospace", fontSize: 7, fill: 'rgba(var(--text-rgb), 0.4)' }} interval={0} angle={-45} textAnchor="end" height={58} />
                      <YAxis tick={{ fontFamily: "'Space Mono', monospace", fontSize: 9, fill: 'rgba(var(--text-rgb), 0.45)' }} allowDecimals={false} width={36} />
                      <Tooltip contentStyle={tooltipSx} formatter={(v) => [String(v), 'count']} />
                      <Bar dataKey="count" fill={COUNTRY_CHART_COLORS[c]} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Scatter age vs risk */}
        <div style={{ background: 'rgba(var(--text-rgb), 0.02)', border: '1px solid rgba(var(--text-rgb), 0.08)', borderRadius: 12, padding: 14, gridColumn: '1 / -1' }}>
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.5)', marginBottom: 10 }}>
            AGE VS CANCER RISK % (UP TO {Math.min(2000, rows.length)} EVENLY SPACED SAMPLES)
          </div>
          <div style={{ height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 12, right: 12, left: -6, bottom: 12 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.05)" />
                <XAxis type="number" dataKey="age" name="Age" tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }} domain={['dataMin - 2', 'dataMax + 2']} />
                <YAxis type="number" dataKey="risk" name="Risk %" tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }} />
                <Tooltip contentStyle={tooltipSx} cursor={{ strokeDasharray: '3 3' }} formatter={(v, name) => [`${typeof v === 'number' ? v.toFixed(2) : v}`, String(name)]} />
                <Legend wrapperStyle={{ fontFamily: "'Space Mono', monospace", fontSize: 10 }} />
                {countriesInData.map((c) => (
                  <Scatter key={c} name={c} data={scatterData.filter((p) => p.country === c)} fill={COUNTRY_CHART_COLORS[c]} />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Raw preview */}
      <div style={{ marginTop: 22 }}>
        <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.5)', marginBottom: 10 }}>
          ROW PREVIEW (FIRST 120)
        </div>
        <div style={{ overflow: 'auto', maxHeight: 320, border: '1px solid rgba(var(--text-rgb), 0.08)', borderRadius: 10 }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, fontFamily: "'Space Mono', monospace" }}>
            <thead style={{ position: 'sticky', top: 0, background: 'var(--tooltip-bg)', zIndex: 1 }}>
              <tr style={{ textAlign: 'left' }}>
                {['id', 'country', 'age', 'age_group', 'genetic', 'smoking', 'alcohol', 'diet', 'pollution', 'occup', 'radiation', 'interval/100k', 'risk %'].map((h) => (
                  <th key={h} style={{ padding: '8px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.1)', color: 'rgba(var(--text-rgb), 0.65)', whiteSpace: 'nowrap' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 120).map((r, ri) => (
                <tr key={`imp-prev-${ri}`}>
                  <td style={{ padding: '6px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.05)' }}>{r.id}</td>
                  <td style={{ padding: '6px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.05)', color: COUNTRY_CHART_COLORS[r.country] }}>{r.country}</td>
                  <td style={{ padding: '6px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.05)' }}>{r.age}</td>
                  <td style={{ padding: '6px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.05)' }}>{r.ageGroup}</td>
                  <td style={{ padding: '6px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.05)' }}>{r.geneticG.toFixed(3)}</td>
                  <td style={{ padding: '6px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.05)' }}>{r.smokingX.toFixed(2)}</td>
                  <td style={{ padding: '6px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.05)' }}>{r.alcoholX.toFixed(2)}</td>
                  <td style={{ padding: '6px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.05)' }}>{r.dietD.toFixed(3)}</td>
                  <td style={{ padding: '6px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.05)' }}>{r.pollutionP.toFixed(3)}</td>
                  <td style={{ padding: '6px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.05)' }}>{r.occupationO.toFixed(3)}</td>
                  <td style={{ padding: '6px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.05)' }}>{r.radiationR.toFixed(3)}</td>
                  <td style={{ padding: '6px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.05)' }}>{r.intervalRatePer100k.toFixed(2)}</td>
                  <td style={{ padding: '6px 8px', borderBottom: '1px solid rgba(var(--text-rgb), 0.05)' }}>{r.cancerRiskPercent.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}

export default function PopulationCalculator() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-100px' });
  const importFileRef = useRef<HTMLInputElement>(null);

  const [country, setCountry] = useState<Country>('USA');
  const [inputs, setInputs] = useState<PopInputs>(() => DEFAULTS.USA);
  const [seed, setSeed] = useState<number>(42);
  /** Max |sim − real| (per 100k) to count as “within tolerance”. */
  const [tolerance, setTolerance] = useState<number>(15);
  const [importedCsv, setImportedCsv] = useState<{
    rows: PopulationCsvParsedRow[];
    filename: string;
    skipped: number;
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const updateCountry = (c: Country) => {
    setCountry(c);
    setInputs(DEFAULTS[c]);
  };

  const sim = useMemo(() => {
    return simulatePopulation({ ...inputs, country, seed });
  }, [inputs, country, seed]);

  const real = REAL_ASIR_2021[country];
  const delta = sim.asirPer100k - real;
  const tol = clamp(tolerance, 0, 500);
  const within = Math.abs(delta) <= tol;

  const rows = useMemo(() => (
    COUNTRIES.map(c => {
      const result = simulatePopulation({ ...inputs, country: c, seed });
      return {
        country: c,
        simulated: result.asirPer100k,
        real: REAL_ASIR_2021[c],
      };
    })
  ), [inputs, seed]);

  const exportCsv = () => {
    const exportRows = buildPopulationExportRows({ ...inputs, country, seed }, sim, seed);
    const csv = populationExportRowsToCsv(exportRows);
    const fname = `population-cohort-${country}-n${inputs.n}-seed${seed}.csv`;
    downloadPopulationCsv(fname, csv);
  };

  const onImportCsv = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parsePopulationExportCsv(String(reader.result ?? ''));
      if (!parsed.ok) {
        setImportError(parsed.error);
        setImportedCsv(null);
        return;
      }
      setImportedCsv({ rows: parsed.rows, filename: f.name, skipped: parsed.skipped });
    };
    reader.readAsText(f);
  };

  const clearImport = () => {
    setImportedCsv(null);
    setImportError(null);
  };

  return (
    <section
      id="population"
      style={{
        padding: '100px 24px',
        background: 'rgba(0,229,255,0.01)',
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
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: '#00E5FF', letterSpacing: '0.15em', marginBottom: 12 }}>
            04 — POPULATION SIMULATION
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 'clamp(28px, 4vw, 46px)', color: 'var(--text)', margin: 0 }}>
              Population Incidence Calculator (ASIR)
            </h2>
            <HintIcon hint="Simulate a whole cohort (N agents). Choose country + mean factor levels, then read the simulated ASIR and age-specific rates. Export/import CSV to reuse or validate runs." />
          </div>
          <p style={{ color: 'rgba(var(--text-rgb), 0.45)', marginTop: 12, fontSize: 15, maxWidth: 820 }}>
            Simulate a cohort of size N (max 100,000) and estimate age-standardized annual incidence per 100,000 using the same hazard model as the individual calculator.
          </p>
        </motion.div>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.1fr) minmax(0, 1fr)', gap: 24 }} className="population-grid">
          {/* INPUTS */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={inView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.1 }}
            style={{ background: 'rgba(var(--text-rgb), 0.03)', border: '1px solid rgba(var(--text-rgb), 0.08)', borderRadius: 14, padding: '24px 24px 20px' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
              <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.4)', letterSpacing: '0.12em' }}>
                COHORT INPUTS
              </div>
              <button
                onClick={() => setInputs(DEFAULTS[country])}
                style={{
                  background: 'transparent',
                  color: 'rgba(var(--text-rgb), 0.5)',
                  border: '1px solid rgba(var(--text-rgb), 0.12)',
                  borderRadius: 6,
                  padding: '6px 12px',
                  fontFamily: "'Space Mono', monospace",
                  fontSize: 11,
                  cursor: 'pointer',
                  letterSpacing: '0.05em',
                }}
              >
                RESET
              </button>
            </div>

            {/* Country */}
            <div style={{ marginBottom: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                <label style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>Country</label>
                <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.4)' }}>calibrated λ₀, k</span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {COUNTRIES.map(c => {
                  const active = c === country;
                  return (
                    <button
                      key={c}
                      onClick={() => updateCountry(c)}
                      style={{
                        flex: 1,
                        background: active ? 'rgba(0,229,255,0.12)' : 'rgba(var(--text-rgb), 0.02)',
                        color: active ? '#00E5FF' : 'rgba(var(--text-rgb), 0.55)',
                        border: active ? '1px solid rgba(0,229,255,0.45)' : '1px solid rgba(var(--text-rgb), 0.08)',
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

            {/* N + seed */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 18 }}>
              <div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.5)', marginBottom: 6 }}>N sample size</div>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={inputs.n}
                  onChange={(e) => setInputs(prev => ({ ...prev, n: clamp(Number(e.target.value || 0), 1, 100000) }))}
                  style={{
                    width: '100%',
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
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 10, color: 'rgba(var(--text-rgb), 0.35)', marginTop: 4 }}>
                  Max 100,000
                </div>
              </div>
              <div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.5)', marginBottom: 6 }}>Seed</div>
                <input
                  type="number"
                  value={seed}
                  onChange={(e) => setSeed(Number(e.target.value || 0))}
                  style={{
                    width: '100%',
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
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 10, color: 'rgba(var(--text-rgb), 0.35)', marginTop: 4 }}>
                  Reproducible runs
                </div>
              </div>
            </div>

            {/* Sliders */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {SLIDERS.map(s => {
                const value = inputs[s.key] as number;
                return (
                  <div key={s.key}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                        <span style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 13.5, color: 'var(--text)' }}>{s.label}</span>
                        <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 10.5, color: 'rgba(0,229,255,0.7)' }}>{s.symbol}</span>
                      </div>
                      <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 12, color: '#39FF82', background: 'rgba(57,255,130,0.08)', border: '1px solid rgba(57,255,130,0.2)', borderRadius: 6, padding: '2px 8px', minWidth: 86, textAlign: 'center' }}>
                        {s.step < 1 ? value.toFixed(2) : value.toString()}{s.unit ? ` ${s.unit}` : ''}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={s.min}
                      max={s.max}
                      step={s.step}
                      value={value}
                      onChange={(e) => setInputs(prev => ({ ...prev, [s.key]: parseFloat(e.target.value) } as PopInputs))}
                      style={{ width: '100%', accentColor: '#00E5FF', cursor: 'pointer' }}
                    />
                    <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 10, color: 'rgba(var(--text-rgb), 0.3)', marginTop: 2 }}>
                      {s.hint}
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>

          {/* RESULTS */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={inView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.2 }}
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            {/* Incidence table (like screenshot) */}
            <div style={{ background: 'rgba(var(--text-rgb), 0.03)', border: '1px solid rgba(var(--text-rgb), 0.08)', borderRadius: 14, padding: '18px 18px 14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
                <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 18, color: 'var(--text)' }}>
                  Cancer Incidence Rates (per 100,000, age-standardized)
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 10, color: 'rgba(var(--text-rgb), 0.45)', whiteSpace: 'nowrap' }}>Tolerance ±</span>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      step={1}
                      value={tolerance}
                      onChange={(e) => setTolerance(clamp(Number(e.target.value || 0), 0, 500))}
                      style={{
                        width: 72,
                        background: 'rgba(var(--text-rgb), 0.02)',
                        border: '1px solid rgba(var(--text-rgb), 0.12)',
                        borderRadius: 8,
                        padding: '6px 8px',
                        color: 'var(--text)',
                        fontFamily: "'Space Mono', monospace",
                        fontSize: 12,
                        outline: 'none',
                      }}
                    />
                    <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 10, color: 'rgba(var(--text-rgb), 0.35)' }}>per 100k</span>
                  </label>
                  <input ref={importFileRef} type="file" accept=".csv,text/csv" style={{ display: 'none' }} onChange={onImportCsv} />
                  <button
                    type="button"
                    onClick={() => importFileRef.current?.click()}
                    style={{
                      background: 'rgba(var(--text-rgb), 0.03)',
                      color: 'rgba(var(--text-rgb), 0.75)',
                      border: '1px solid rgba(var(--text-rgb), 0.15)',
                      borderRadius: 8,
                      padding: '8px 14px',
                      fontFamily: "'Space Mono', monospace",
                      fontSize: 11,
                      cursor: 'pointer',
                      letterSpacing: '0.08em',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    IMPORT CSV
                  </button>
                  <button
                    type="button"
                    onClick={exportCsv}
                    style={{
                      background: 'rgba(0,229,255,0.1)',
                      color: '#00E5FF',
                      border: '1px solid rgba(0,229,255,0.4)',
                      borderRadius: 8,
                      padding: '8px 14px',
                      fontFamily: "'Space Mono', monospace",
                      fontSize: 11,
                      cursor: 'pointer',
                      letterSpacing: '0.08em',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    EXPORT CSV
                  </button>
                </div>
              </div>
              {importError && (
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: '#FF4D6D', marginBottom: 10 }}>
                  {importError}
                </div>
              )}
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}>
                  <thead>
                    <tr style={{ textAlign: 'left' }}>
                      {['Country', '2021 (real)', 'Simulated (this run)', 'Δ', `Within ±${formatNumber(tol)}?`].map(h => (
                        <th
                          key={h}
                          style={{
                            fontFamily: "'Space Mono', monospace",
                            fontSize: 11,
                            color: 'rgba(var(--text-rgb), 0.6)',
                            padding: '10px 10px',
                            borderBottom: '1px solid rgba(var(--text-rgb), 0.08)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(r => {
                      const d = r.simulated - r.real;
                      const ok = Math.abs(d) <= tol;
                      return (
                        <tr key={r.country}>
                          <td style={{ padding: '10px 10px', borderBottom: '1px solid rgba(var(--text-rgb), 0.06)', fontFamily: "'Syne', sans-serif", fontWeight: 700, color: 'var(--text)' }}>
                            {r.country}
                          </td>
                          <td style={{ padding: '10px 10px', borderBottom: '1px solid rgba(var(--text-rgb), 0.06)', fontFamily: "'Space Mono', monospace", color: 'rgba(var(--text-rgb), 0.75)' }}>
                            {formatNumber(r.real)}
                          </td>
                          <td style={{ padding: '10px 10px', borderBottom: '1px solid rgba(var(--text-rgb), 0.06)', fontFamily: "'Space Mono', monospace", color: '#00E5FF' }}>
                            {formatNumber(r.simulated)}
                          </td>
                          <td style={{ padding: '10px 10px', borderBottom: '1px solid rgba(var(--text-rgb), 0.06)', fontFamily: "'Space Mono', monospace", color: ok ? '#39FF82' : '#FFB347' }}>
                            {d >= 0 ? '+' : ''}{formatNumber(d)}
                          </td>
                          <td style={{ padding: '10px 10px', borderBottom: '1px solid rgba(var(--text-rgb), 0.06)', fontFamily: "'Space Mono', monospace", color: ok ? '#39FF82' : '#FF4D6D' }}>
                            {ok ? 'YES' : 'NO'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Highlight selected country */}
              <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 10, border: `1px solid ${within ? 'rgba(57,255,130,0.25)' : 'rgba(255,179,71,0.25)'}`, background: within ? 'rgba(57,255,130,0.05)' : 'rgba(255,179,71,0.05)' }}>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: within ? '#39FF82' : '#FFB347', letterSpacing: '0.08em', marginBottom: 4 }}>
                  SELECTED COHORT — {country.toUpperCase()}
                </div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 12, color: 'rgba(var(--text-rgb), 0.7)', lineHeight: 1.6 }}>
                  ASIR(sim) = <span style={{ color: '#00E5FF' }}>{formatNumber(sim.asirPer100k)}</span> per 100,000 / year,
                  real 2021 ≈ <span style={{ color: 'rgba(var(--text-rgb), 0.85)' }}>{formatNumber(real)}</span>,
                  error Δ = <span style={{ color: within ? '#39FF82' : '#FFB347' }}>{delta >= 0 ? '+' : ''}{formatNumber(delta)}</span>.
                  {' '}Target tolerance: ±{formatNumber(tol)} per 100,000 / year.
                </div>
              </div>
            </div>

            {/* Age-specific bar chart */}
            <div style={{ background: 'rgba(var(--text-rgb), 0.03)', border: '1px solid rgba(var(--text-rgb), 0.08)', borderRadius: 14, padding: '18px 18px 12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.45)', letterSpacing: '0.12em' }}>
                  AGE-SPECIFIC ANNUAL INCIDENCE (MIDPOINTS)
                </div>
                <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: 'rgba(var(--text-rgb), 0.45)' }}>
                  N={inputs.n.toLocaleString()}
                </div>
              </div>
              <div style={{ height: 300 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sim.ageSpecific} margin={{ top: 10, right: 12, left: -6, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(var(--text-rgb), 0.05)" />
                    <XAxis
                      dataKey="group"
                      tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }}
                    />
                    <YAxis
                      tick={{ fontFamily: "'Space Mono', monospace", fontSize: 10, fill: 'rgba(var(--text-rgb), 0.45)' }}
                      tickFormatter={(v) => `${Number(v).toFixed(0)}`}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--tooltip-bg)',
                        border: '1px solid rgba(0,229,255,0.3)',
                        borderRadius: 6,
                        fontFamily: "'Space Mono', monospace",
                        fontSize: 11,
                      }}
                      formatter={(v) => [`${Number(v).toFixed(1)} per 100k`, 'rate']}
                      labelFormatter={(l) => `Age ${l}`}
                    />
                    <ReferenceLine y={sim.asirPer100k} stroke="rgba(0,229,255,0.35)" strokeDasharray="6 4" />
                    <Bar dataKey="ratePer100k" fill="rgba(0,229,255,0.75)" stroke="rgba(0,229,255,0.9)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </motion.div>
        </div>

        {importedCsv && (
          <ImportedCohortDashboard
            rows={importedCsv.rows}
            filename={importedCsv.filename}
            skipped={importedCsv.skipped}
            onClear={clearImport}
          />
        )}

        <style>{`
          @media (max-width: 900px) {
            .population-grid {
              grid-template-columns: 1fr !important;
            }
          }
          #population input[type="range"] {
            height: 4px;
            -webkit-appearance: none;
            appearance: none;
            background: rgba(var(--text-rgb), 0.08);
            border-radius: 4px;
            outline: none;
          }
          #population input[type="range"]::-webkit-slider-thumb {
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
          #population input[type="range"]::-moz-range-thumb {
            width: 16px;
            height: 16px;
            border-radius: 50%;
            background: #00E5FF;
            cursor: pointer;
            box-shadow: 0 0 10px rgba(0,229,255,0.6);
            border: 2px solid var(--bg);
          }
        `}</style>
      </div>
    </section>
  );
}

