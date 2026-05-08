export type Country = 'Egypt' | 'USA' | 'Japan';

export interface RiskInputs {
  age: number;
  geneticG: number;
  smokingX: number;
  alcoholX: number;
  dietD: number;
  pollutionP: number;
  occupationO: number;
  radiationR: number;
  country: Country;
}

export interface RiskResult {
  totalRisk: number;
  geneticContrib: number;
  behavioralContrib: number;
  environmentalContrib: number;
  trajectory: { age: number; risk: number }[];
  factorBreakdown: { name: string; value: number; weight: number }[];
}

// Country calibration parameters.
// Note: λ₀ is tuned against population-level incidence (per 100k) in `populationSimulation.ts`.
export const COUNTRY_PARAMS: Record<Country, { lambda0: number; k: number }> = {
  Egypt: { lambda0: 0.028, k: 3.2 },
  USA: { lambda0: 0.040, k: 3.5 },
  Japan: { lambda0: 0.033, k: 2.9 },
};

// Smoking/alcohol are modeled with logarithmic dose-response functions:
//   S(x) = ln(1 + αx), A(x) = ln(1 + α_a x)
// where x is exposure (pack-years / drinks per week).
const ALPHA_S = 0.15;
const ALPHA_A = 0.08;

// Age function f(a) = (a / a_ref)^k
const A_REF = 70;

// Executive Summary normalized weights (β..θ). Alcohol weight (ρ) is included as an additional behavioral term.
// β+γ+δ+ζ+η+θ ≈ 1 by design (ρ is separate).
const WEIGHTS = {
  betaAge: 0.32,
  gammaSmoking: 0.24,
  deltaDiet: 0.25,
  rhoAlcohol: 0.10,
  zetaPollution: 0.06,
  etaOccupation: 0.08,
  thetaRadiation: 0.05,
} as const;

export function ageFunction(a: number, k: number): number {
  return Math.pow(a / A_REF, k);
}

export function smokingFunction(x: number): number {
  return Math.log(1 + ALPHA_S * x);
}

export function alcoholFunction(x: number): number {
  return Math.log(1 + ALPHA_A * x);
}

export function computeHazard(
  age: number,
  inputs: RiskInputs,
  lambda0: number,
  k: number
): number {
  const fa = ageFunction(age, k);
  const Sx = smokingFunction(inputs.smokingX);
  const Ax = alcoholFunction(inputs.alcoholX);
  const { geneticG, dietD, pollutionP, occupationO, radiationR } = inputs;

  // Core hazard model (PDF):
  // Δh(t) = λ₀ · { G · [β f(a) + γ S(t) + δ (1 − D(t)) + ρ A(t)] + [ζ P(t) + η O(t) + θ R(t)] }
  const geneticTerm =
    geneticG *
    (WEIGHTS.betaAge * fa +
      WEIGHTS.gammaSmoking * Sx +
      WEIGHTS.deltaDiet * (1 - dietD) +
      WEIGHTS.rhoAlcohol * Ax);

  const envTerm =
    WEIGHTS.zetaPollution * pollutionP +
    WEIGHTS.etaOccupation * occupationO +
    WEIGHTS.thetaRadiation * radiationR;

  return lambda0 * (geneticTerm + envTerm);
}

/** Override table λ₀ — use population-calibrated λ₀ from `populationSimulation` to match cohort ASIR tuning. */
export type CalculateRiskOptions = {
  lambda0?: number;
};

export function calculateRisk(inputs: RiskInputs, options?: CalculateRiskOptions): RiskResult {
  const { lambda0: tableLambda0, k } = COUNTRY_PARAMS[inputs.country];
  const lambda0 = options?.lambda0 ?? tableLambda0;
  const startAge = 20;

  let H = 0;
  const trajectory: { age: number; risk: number }[] = [];

  for (let a = startAge; a <= 85; a++) {
    H += computeHazard(a, inputs, lambda0, k);
    const P = 1 - Math.exp(-H);
    trajectory.push({ age: a, risk: parseFloat((P * 100).toFixed(2)) });
  }

  const currentH = trajectory.find(p => p.age === inputs.age)?.risk ?? trajectory[trajectory.length - 1].risk;

  // Compute individual contributions for breakdown
  const fa = ageFunction(inputs.age, k);
  const Sx = smokingFunction(inputs.smokingX);
  const Ax = alcoholFunction(inputs.alcoholX);

  const geneticRaw = inputs.geneticG * WEIGHTS.betaAge * fa;
  const smokingRaw = inputs.geneticG * WEIGHTS.gammaSmoking * Sx;
  const dietRaw = inputs.geneticG * WEIGHTS.deltaDiet * (1 - inputs.dietD);
  const alcoholRaw = inputs.geneticG * WEIGHTS.rhoAlcohol * Ax;
  const pollutionRaw = WEIGHTS.zetaPollution * inputs.pollutionP;
  const occupationRaw = WEIGHTS.etaOccupation * inputs.occupationO;
  const radiationRaw = WEIGHTS.thetaRadiation * inputs.radiationR;

  const total = geneticRaw + smokingRaw + dietRaw + alcoholRaw + pollutionRaw + occupationRaw + radiationRaw || 1;

  const geneticContrib = ((geneticRaw) / total) * 100;
  const behavioralContrib = ((smokingRaw + dietRaw + alcoholRaw) / total) * 100;
  const environmentalContrib = ((pollutionRaw + occupationRaw + radiationRaw) / total) * 100;

  const factorBreakdown = [
    { name: 'Genetic (G)', value: parseFloat(geneticRaw.toFixed(4)), weight: parseFloat((geneticRaw / total * 100).toFixed(1)) },
    { name: 'Smoking S(x)', value: parseFloat(smokingRaw.toFixed(4)), weight: parseFloat((smokingRaw / total * 100).toFixed(1)) },
    { name: 'Diet D(t)', value: parseFloat(dietRaw.toFixed(4)), weight: parseFloat((dietRaw / total * 100).toFixed(1)) },
    { name: 'Alcohol A(x)', value: parseFloat(alcoholRaw.toFixed(4)), weight: parseFloat((alcoholRaw / total * 100).toFixed(1)) },
    { name: 'Pollution P(t)', value: parseFloat(pollutionRaw.toFixed(4)), weight: parseFloat((pollutionRaw / total * 100).toFixed(1)) },
    { name: 'Occupation O(t)', value: parseFloat(occupationRaw.toFixed(4)), weight: parseFloat((occupationRaw / total * 100).toFixed(1)) },
    { name: 'Radiation R(t)', value: parseFloat(radiationRaw.toFixed(4)), weight: parseFloat((radiationRaw / total * 100).toFixed(1)) },
  ].sort((a, b) => b.weight - a.weight);

  return {
    totalRisk: parseFloat(currentH.toFixed(1)),
    geneticContrib: parseFloat(geneticContrib.toFixed(1)),
    behavioralContrib: parseFloat(behavioralContrib.toFixed(1)),
    environmentalContrib: parseFloat(environmentalContrib.toFixed(1)),
    trajectory,
    factorBreakdown,
  };
}

export function getTrajectoryForCountry(country: Country, baseInputs: Partial<RiskInputs> = {}): { age: number; risk: number }[] {
  const inputs: RiskInputs = {
    age: 50,
    geneticG: 1.0,
    smokingX: 10,
    alcoholX: 7,
    dietD: 0.5,
    pollutionP: 0.3,
    occupationO: 0.2,
    radiationR: 0.1,
    country,
    ...baseInputs,
  };
  return calculateRisk(inputs).trajectory;
}

export const SCENARIO_PRESETS = {
  highRisk: {
    label: 'High-Risk Profile',
    age: 55,
    geneticG: 1.8,
    smokingX: 30,
    alcoholX: 12,
    dietD: 0.2,
    pollutionP: 0.8,
    occupationO: 0.7,
    radiationR: 0.5,
    country: 'Egypt' as Country,
  },
  average: {
    label: 'Average Profile',
    age: 45,
    geneticG: 1.0,
    smokingX: 10,
    alcoholX: 7,
    dietD: 0.5,
    pollutionP: 0.3,
    occupationO: 0.3,
    radiationR: 0.2,
    country: 'USA' as Country,
  },
  lowRisk: {
    label: 'Low-Risk Profile',
    age: 40,
    geneticG: 0.8,
    smokingX: 0,
    alcoholX: 2,
    dietD: 0.9,
    pollutionP: 0.1,
    occupationO: 0.1,
    radiationR: 0.05,
    country: 'Japan' as Country,
  },
};
