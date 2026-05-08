import { COUNTRY_PARAMS, type Country, type RiskInputs, computeHazard, calculateRisk } from './riskCalculator';

export type AgeGroup =
  | '20-24' | '25-29' | '30-34' | '35-39' | '40-44' | '45-49'
  | '50-54' | '55-59' | '60-64' | '65-69' | '70-74' | '75-79' | '80-84';

export interface PopulationInputs extends Omit<RiskInputs, 'age'> {
  /** Sample size (max 100,000) */
  n: number;
  /** RNG seed for reproducibility */
  seed?: number;
}

export interface PopulationResult {
  n: number;
  country: Country;
  asirPer100k: number;
  ageSpecific: { group: AgeGroup; midpointAge: number; ratePer100k: number }[];
}

export interface PopulationExportRow {
  id: number;
  geneticG: number;
  smokingX: number;
  alcoholX: number;
  dietD: number;
  pollutionP: number;
  occupationO: number;
  radiationR: number;
  age: number;
  ageGroup: AgeGroup;
  /** Simulated cohort rate for this age interval from the same run (per 100k). */
  intervalRatePer100k: number;
  /** Same value as the individual calculator’s main cumulative risk for this age and profile (`calculateRisk`.totalRisk). */
  cancerRiskPercent: number;
  country: Country;
}

// 5-year groups 20–84 with midpoints; these are the groups we standardize over.
const AGE_GROUPS: { group: AgeGroup; min: number; max: number; midpoint: number }[] = [
  { group: '20-24', min: 20, max: 24, midpoint: 22 },
  { group: '25-29', min: 25, max: 29, midpoint: 27 },
  { group: '30-34', min: 30, max: 34, midpoint: 32 },
  { group: '35-39', min: 35, max: 39, midpoint: 37 },
  { group: '40-44', min: 40, max: 44, midpoint: 42 },
  { group: '45-49', min: 45, max: 49, midpoint: 47 },
  { group: '50-54', min: 50, max: 54, midpoint: 52 },
  { group: '55-59', min: 55, max: 59, midpoint: 57 },
  { group: '60-64', min: 60, max: 64, midpoint: 62 },
  { group: '65-69', min: 65, max: 69, midpoint: 67 },
  { group: '70-74', min: 70, max: 74, midpoint: 72 },
  { group: '75-79', min: 75, max: 79, midpoint: 77 },
  { group: '80-84', min: 80, max: 84, midpoint: 82 },
];

// A simple standard population weight vector across 5-year bands (20–84).
// We keep it neutral (sums to 1) and use it consistently for all cohorts.
const STANDARD_WEIGHTS: number[] = (() => {
  const w = new Array(AGE_GROUPS.length).fill(1 / AGE_GROUPS.length);
  return w;
})();

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

// Fast deterministic RNG (xorshift32).
function makeRng(seed = 123456789) {
  let x = seed | 0;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) / 4294967296);
  };
}

function randn(rng: () => number) {
  // Box-Muller
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function sampleAround(rng: () => number, mean: number, sd: number, min: number, max: number) {
  return clamp(mean + randn(rng) * sd, min, max);
}

function sample01Around(rng: () => number, mean: number, sd: number) {
  return clamp(mean + randn(rng) * sd, 0, 1);
}

/**
 * Simulate an age-standardized annual incidence rate (ASIR) per 100,000.
 * We approximate the ASIR by:
 * - Sampling N individuals' covariates around provided mean inputs (with light variability)
 * - For each 5-year age band, compute annual event probability p(a)=1-exp(-Δh(a)) at the midpoint
 * - Convert to rate per 100k and standardize using `STANDARD_WEIGHTS`
 */
export function simulatePopulation(inputs: PopulationInputs): PopulationResult {
  const n = Math.floor(clamp(inputs.n, 1, 100_000));
  const seed = inputs.seed ?? 42;
  const rng = makeRng(seed);

  const { lambda0: baseLambda0, k } = COUNTRY_PARAMS[inputs.country];
  const lambda0 = baseLambda0 * getLambda0Scale(inputs.country);

  // Variability (tuned for stable output + plausible heterogeneity).
  const SD = {
    geneticG: 0.25,
    smokingX: 6,
    alcoholX: 3,
    dietD: 0.12,
    pollutionP: 0.10,
    occupationO: 0.12,
    radiationR: 0.08,
  } as const;

  const ageSpecific: PopulationResult['ageSpecific'] = [];
  let asir = 0;

  for (let gi = 0; gi < AGE_GROUPS.length; gi++) {
    const g = AGE_GROUPS[gi];
    let cases = 0;

    for (let i = 0; i < n; i++) {
      const sampled: RiskInputs = {
        age: g.midpoint,
        country: inputs.country,
        geneticG: sampleAround(rng, inputs.geneticG, SD.geneticG, 0.5, 2.5),
        smokingX: sampleAround(rng, inputs.smokingX, SD.smokingX, 0, 40),
        alcoholX: sampleAround(rng, inputs.alcoholX, SD.alcoholX, 0, 20),
        dietD: sample01Around(rng, inputs.dietD, SD.dietD),
        pollutionP: sample01Around(rng, inputs.pollutionP, SD.pollutionP),
        occupationO: sample01Around(rng, inputs.occupationO, SD.occupationO),
        radiationR: sample01Around(rng, inputs.radiationR, SD.radiationR),
      };

      const dh = computeHazard(g.midpoint, sampled, lambda0, k);
      const p = 1 - Math.exp(-dh);
      if (rng() < p) cases++;
    }

    const ratePer100k = (cases / n) * 100_000;
    ageSpecific.push({ group: g.group, midpointAge: g.midpoint, ratePer100k });
    asir += STANDARD_WEIGHTS[gi] * ratePer100k;
  }

  return {
    n,
    country: inputs.country,
    asirPer100k: asir,
    ageSpecific,
  };
}

export const REAL_ASIR_2021: Record<Country, number> = {
  USA: 348.1,
  Japan: 261.4,
  Egypt: 144,
};

// Baseline mean profiles per country (used for λ₀ incidence calibration).
const BASELINE_MEAN: Record<Country, Omit<RiskInputs, 'age'>> = {
  Egypt: { geneticG: 1.0, smokingX: 12, alcoholX: 3, dietD: 0.5, pollutionP: 0.55, occupationO: 0.30, radiationR: 0.15, country: 'Egypt' },
  USA: { geneticG: 1.0, smokingX: 10, alcoholX: 6, dietD: 0.5, pollutionP: 0.30, occupationO: 0.25, radiationR: 0.15, country: 'USA' },
  Japan: { geneticG: 1.0, smokingX: 8, alcoholX: 5, dietD: 0.6, pollutionP: 0.25, occupationO: 0.20, radiationR: 0.10, country: 'Japan' },
};

const lambda0ScaleCache: Partial<Record<Country, number>> = {};

function estimateAsirForLambda0(country: Country, lambda0: number, seed: number, n: number) {
  const rng = makeRng(seed);
  const { k } = COUNTRY_PARAMS[country];
  const mean = BASELINE_MEAN[country];

  const SD = {
    geneticG: 0.25,
    smokingX: 6,
    alcoholX: 3,
    dietD: 0.12,
    pollutionP: 0.10,
    occupationO: 0.12,
    radiationR: 0.08,
  } as const;

  let asir = 0;
  for (let gi = 0; gi < AGE_GROUPS.length; gi++) {
    const g = AGE_GROUPS[gi];
    let cases = 0;
    for (let i = 0; i < n; i++) {
      const sampled: RiskInputs = {
        age: g.midpoint,
        country,
        geneticG: sampleAround(rng, mean.geneticG, SD.geneticG, 0.5, 2.5),
        smokingX: sampleAround(rng, mean.smokingX, SD.smokingX, 0, 40),
        alcoholX: sampleAround(rng, mean.alcoholX, SD.alcoholX, 0, 20),
        dietD: sample01Around(rng, mean.dietD, SD.dietD),
        pollutionP: sample01Around(rng, mean.pollutionP, SD.pollutionP),
        occupationO: sample01Around(rng, mean.occupationO, SD.occupationO),
        radiationR: sample01Around(rng, mean.radiationR, SD.radiationR),
      };
      const dh = computeHazard(g.midpoint, sampled, lambda0, k);
      const p = 1 - Math.exp(-dh);
      if (rng() < p) cases++;
    }
    const ratePer100k = (cases / n) * 100_000;
    asir += STANDARD_WEIGHTS[gi] * ratePer100k;
  }
  return asir;
}

function getLambda0Scale(country: Country) {
  const cached = lambda0ScaleCache[country];
  if (typeof cached === 'number') return cached;

  const base = COUNTRY_PARAMS[country].lambda0;
  const asir0 = estimateAsirForLambda0(country, base, 42, 2500);
  const target = REAL_ASIR_2021[country];
  const scale = asir0 > 0 ? clamp(target / asir0, 0.2, 5) : 1;
  lambda0ScaleCache[country] = scale;
  return scale;
}

/** λ₀ after country calibration (matches `simulatePopulation`). */
export function getSimulationLambda0(country: Country): number {
  return COUNTRY_PARAMS[country].lambda0 * getLambda0Scale(country);
}

function ageToInterval(age: number): { group: AgeGroup; midpoint: number } {
  const a = clamp(Math.round(age), 20, 84);
  for (const g of AGE_GROUPS) {
    if (a >= g.min && a <= g.max) return { group: g.group, midpoint: g.midpoint };
  }
  return { group: '80-84', midpoint: 82 };
}

function uniformIntAge(rng: () => number, min: number, max: number) {
  return min + Math.floor(rng() * (max - min + 1));
}

function meanPreserveClamp(values: number[], target: number, lo: number, hi: number): number[] {
  const n = values.length;
  if (n === 0) return values;
  const mean = values.reduce((s, v) => s + v, 0) / n;
  return values.map((v) => clamp(v - mean + target, lo, hi));
}

/**
 * Build N synthetic person-rows for CSV export: random covariates with column means matching
 * cohort input means, random age 20–84, interval rate and cumulative cancer risk %.
 */
export function buildPopulationExportRows(
  inputs: PopulationInputs,
  sim: PopulationResult,
  csvSeed: number
): PopulationExportRow[] {
  const n = Math.floor(clamp(inputs.n, 1, 100_000));
  const rng = makeRng((csvSeed ^ 0xc5f1635f) >>> 0);

  const intervalRateByGroup = new Map<AgeGroup, number>(
    sim.ageSpecific.map((r) => [r.group, r.ratePer100k])
  );

  const SD = {
    geneticG: 0.25,
    smokingX: 6,
    alcoholX: 3,
    dietD: 0.12,
    pollutionP: 0.10,
    occupationO: 0.12,
    radiationR: 0.08,
  } as const;

  const rawG: number[] = [];
  const rawS: number[] = [];
  const rawA: number[] = [];
  const rawD: number[] = [];
  const rawP: number[] = [];
  const rawO: number[] = [];
  const rawR: number[] = [];
  const ages: number[] = [];

  for (let i = 0; i < n; i++) {
    rawG.push(sampleAround(rng, inputs.geneticG, SD.geneticG, 0.5, 2.5));
    rawS.push(sampleAround(rng, inputs.smokingX, SD.smokingX, 0, 40));
    rawA.push(sampleAround(rng, inputs.alcoholX, SD.alcoholX, 0, 20));
    rawD.push(sample01Around(rng, inputs.dietD, SD.dietD));
    rawP.push(sample01Around(rng, inputs.pollutionP, SD.pollutionP));
    rawO.push(sample01Around(rng, inputs.occupationO, SD.occupationO));
    rawR.push(sample01Around(rng, inputs.radiationR, SD.radiationR));
    ages.push(uniformIntAge(rng, 20, 84));
  }

  const geneticG = meanPreserveClamp(rawG, inputs.geneticG, 0.5, 2.5);
  const smokingX = meanPreserveClamp(rawS, inputs.smokingX, 0, 40);
  const alcoholX = meanPreserveClamp(rawA, inputs.alcoholX, 0, 20);
  const dietD = meanPreserveClamp(rawD, inputs.dietD, 0, 1);
  const pollutionP = meanPreserveClamp(rawP, inputs.pollutionP, 0, 1);
  const occupationO = meanPreserveClamp(rawO, inputs.occupationO, 0, 1);
  const radiationR = meanPreserveClamp(rawR, inputs.radiationR, 0, 1);

  const rows: PopulationExportRow[] = [];
  for (let i = 0; i < n; i++) {
    const age = ages[i];
    const { group } = ageToInterval(age);
    const sampled: RiskInputs = {
      age,
      country: inputs.country,
      geneticG: geneticG[i],
      smokingX: smokingX[i],
      alcoholX: alcoholX[i],
      dietD: dietD[i],
      pollutionP: pollutionP[i],
      occupationO: occupationO[i],
      radiationR: radiationR[i],
    };
    const intervalRatePer100k = intervalRateByGroup.get(group) ?? 0;
    const cancerRiskPercent = calculateRisk(sampled, {
      lambda0: getSimulationLambda0(inputs.country),
    }).totalRisk;

    rows.push({
      id: i + 1,
      geneticG: geneticG[i],
      smokingX: smokingX[i],
      alcoholX: alcoholX[i],
      dietD: dietD[i],
      pollutionP: pollutionP[i],
      occupationO: occupationO[i],
      radiationR: radiationR[i],
      age,
      ageGroup: group,
      intervalRatePer100k,
      cancerRiskPercent,
      country: inputs.country,
    });
  }

  return rows;
}

function escapeCsvCell(v: string | number): string {
  const s = String(v);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export const POPULATION_EXPORT_CSV_HEADERS = [
  'id',
  'genetic_susceptibility',
  'smoking_pack_years',
  'alcohol_units_per_week',
  'diet_quality',
  'pollution_exposure',
  'occupational_hazard',
  'radiation',
  'age',
  'age_group',
  'interval_rate_per_100k',
  'cancer_risk_percent',
  'country',
] as const;

export type PopulationExportCsvHeader = (typeof POPULATION_EXPORT_CSV_HEADERS)[number];

/** Row shape after parsing a cohort export / random-simulation CSV. */
export interface PopulationCsvParsedRow {
  id: number;
  geneticG: number;
  smokingX: number;
  alcoholX: number;
  dietD: number;
  pollutionP: number;
  occupationO: number;
  radiationR: number;
  age: number;
  ageGroup: string;
  intervalRatePer100k: number;
  cancerRiskPercent: number;
  country: Country;
}

function splitCsvPhysicalLines(text: string): string[] {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return normalized.split('\n').filter((ln) => ln.trim().length > 0);
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQ) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQ = false;
        }
      } else {
        cur += c;
      }
    } else if (c === '"') {
      inQ = true;
    } else if (c === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += c;
    }
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const CSV_COUNTRY_SET = new Set<Country>(['Egypt', 'USA', 'Japan']);

export function parsePopulationExportCsv(text: string):
  | { ok: true; rows: PopulationCsvParsedRow[]; skipped: number }
  | { ok: false; error: string } {
  const lines = splitCsvPhysicalLines(text);
  if (lines.length === 0) return { ok: false, error: 'File is empty.' };

  const headerCells = parseCsvLine(lines[0]).map((h) => h.trim());
  const required = [...POPULATION_EXPORT_CSV_HEADERS];
  const idx: Partial<Record<PopulationExportCsvHeader, number>> = {};
  for (const h of required) {
    const i = headerCells.indexOf(h);
    if (i < 0) return { ok: false, error: `Missing column: ${h}` };
    idx[h as PopulationExportCsvHeader] = i;
  }

  const rows: PopulationCsvParsedRow[] = [];
  let skipped = 0;

  for (let li = 1; li < lines.length; li++) {
    const cells = parseCsvLine(lines[li]);
    if (cells.length < headerCells.length) {
      skipped++;
      continue;
    }

    const g = (h: PopulationExportCsvHeader) => cells[idx[h]!] ?? '';

    const country = g('country') as Country;
    if (!CSV_COUNTRY_SET.has(country)) {
      skipped++;
      continue;
    }

    const id = parseInt(g('id'), 10);
    const age = parseInt(g('age'), 10);
    const geneticG = parseFloat(g('genetic_susceptibility'));
    const smokingX = parseFloat(g('smoking_pack_years'));
    const alcoholX = parseFloat(g('alcohol_units_per_week'));
    const dietD = parseFloat(g('diet_quality'));
    const pollutionP = parseFloat(g('pollution_exposure'));
    const occupationO = parseFloat(g('occupational_hazard'));
    const radiationR = parseFloat(g('radiation'));
    const intervalRatePer100k = parseFloat(g('interval_rate_per_100k'));
    const cancerRiskPercent = parseFloat(g('cancer_risk_percent'));
    const ageGroup = g('age_group');

    if (
      [id, age, geneticG, smokingX, alcoholX, dietD, pollutionP, occupationO, radiationR, intervalRatePer100k, cancerRiskPercent].some(
        (n) => Number.isNaN(n),
      ) ||
      !ageGroup
    ) {
      skipped++;
      continue;
    }

    rows.push({
      id,
      geneticG,
      smokingX,
      alcoholX,
      dietD,
      pollutionP,
      occupationO,
      radiationR,
      age,
      ageGroup,
      intervalRatePer100k,
      cancerRiskPercent,
      country,
    });
  }

  if (rows.length === 0) return { ok: false, error: 'No valid data rows found.' };

  return { ok: true, rows, skipped };
}

export function populationExportRowsToCsv(rows: PopulationExportRow[]): string {
  const headers = POPULATION_EXPORT_CSV_HEADERS;

  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.geneticG.toFixed(6),
        r.smokingX.toFixed(4),
        r.alcoholX.toFixed(4),
        r.dietD.toFixed(6),
        r.pollutionP.toFixed(6),
        r.occupationO.toFixed(6),
        r.radiationR.toFixed(6),
        r.age,
        escapeCsvCell(r.ageGroup),
        r.intervalRatePer100k.toFixed(4),
        r.cancerRiskPercent.toFixed(1),
        escapeCsvCell(r.country),
      ].join(','),
    );
  }
  return lines.join('\r\n');
}

