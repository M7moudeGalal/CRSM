import { useState, useRef } from 'react';
import { motion, useInView, AnimatePresence } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import HintIcon from './HintIcon';

interface ModelItem {
  num: string;
  title: string;
  formula: string;
  explanation: string;
}

const MODEL_ITEMS: ModelItem[] = [
  {
    num: '01',
    title: 'Core Hazard Model',
    formula: 'Δh(t) = λ₀·{G·[βf(a) + γS(t) + δ(1−D(t)) + ρA(t)] + [ζP(t) + ηO(t) + θR(t)]}',
    explanation: 'The central stochastic hazard increment at time t integrates genetic susceptibility G with behavioral and environmental modulators. λ₀ is the baseline hazard rate calibrated per population. The formula separates heritable risk amplification from ambient environmental exposure components.',
  },
  {
    num: '02',
    title: 'Age Function f(a)',
    formula: 'f(a) = (a / a_ref)^k',
    explanation: 'A power-law function modeling the accelerating accumulation of somatic mutations with age, where a_ref = 50 years is the reference age and k is the carcinogenesis exponent. Higher k values indicate steeper age-dependent risk acceleration in a given population.',
  },
  {
    num: '03',
    title: 'Cumulative Risk P(T)',
    formula: 'H(T) = Σ Δh(t)  |  P(T) = 1 − exp(−H(T))',
    explanation: 'The cumulative hazard H(T) is computed as the discrete sum of all hazard increments from age 20 to T. The survival function converts this to a probability via the complementary exponential CDF. This is equivalent to a non-homogeneous Poisson process formulation.',
  },
  {
    num: '04',
    title: 'Log-Log Regression for k',
    formula: 'log I(a) = k·log(a) + c  →  k = OLS slope',
    explanation: 'The carcinogenesis exponent k is estimated via ordinary least squares regression of log incidence rates against log age, using age-specific incidence data from IARC CI5. The slope of this regression directly yields k under multi-stage carcinogenesis theory.',
  },
  {
    num: '05',
    title: 'Relative Risk (RR)',
    formula: 'RR = risk_exposed / risk_non_exposed',
    explanation: 'The relative risk quantifies how much more likely an exposed individual is to develop cancer compared to a non-exposed reference population. RR is used to derive the smoking and alcohol calibration parameters from published epidemiological meta-analyses.',
  },
  {
    num: '06',
    title: 'Population Attributable Fraction',
    formula: 'PAF = P(RR−1) / [1 + P(RR−1)]',
    explanation: 'The PAF estimates the proportion of cancer cases in the population attributable to a given risk factor, accounting for its prevalence P and its relative risk RR. PAF-weighted coefficients allow inter-factor comparison on a population burden basis.',
  },
  {
    num: '07',
    title: 'Weight Formulas',
    formula: 'w_i (pop) = PAF_i / Σ PAF  |  w_i (ind) = RR_i / Σ RR',
    explanation: 'Two weighting schemas are used. Population-level weights are PAF-normalized, reflecting societal burden. Individual-level weights use RR ratios for personalized risk attribution. Both are normalized so all weights sum to 1.0 across all factors.',
  },
  {
    num: '08',
    title: 'Calibration Parameter λ₀',
    formula: 'λ₀ : P(85) ≈ 0.30–0.40  (bisection search)',
    explanation: 'The baseline hazard λ₀ is calibrated per country using bisection search until the modeled lifetime risk P(85) matches the target GLOBOCAN age-standardized incidence rate. Egypt λ₀=0.0012, USA λ₀=0.0015, Japan λ₀=0.0010.',
  },
  {
    num: '09',
    title: 'Smoking Function S(x)',
    formula: 'S(x) = ln(1 + α·x)  |  α = [exp(RR_s−1) − 1] / x₀',
    explanation: 'A logarithmic saturation function models diminishing marginal hazard increase per additional pack-year x. The calibration constant α is derived from the published relative risk RR_s for a reference exposure level x₀, typically 20 pack-years over 30 years.',
  },
  {
    num: '10',
    title: 'Alcohol Function A(x)',
    formula: 'A(x) = ln(1 + α_a·x)  |  α_a = [exp(RR_a−1) − 1] / x₀_a',
    explanation: 'Analogous logarithmic function for weekly alcohol units x_a with its own calibration α_a derived from alcohol-cancer relative risk literature. The log form captures biological dose-response saturation at high intake levels consistent with IARC Group 1 carcinogen evidence.',
  },
  {
    num: '11',
    title: 'Model Summary',
    formula: 'P(T) = stochastic synthesis: genetic × behavioral × chronological × environmental',
    explanation: 'The complete CRSM model integrates four orthogonal risk dimensions: genetic susceptibility (heritable amplification), behavioral exposure (smoking, diet, alcohol), chronological aging (power-law mutagenesis), and environmental burden (pollution, occupation, radiation). Each dimension contributes additively within the hazard framework, enabling interpretable factor decomposition.',
  },
];

function AccordionCard({ item, index }: { item: ModelItem; index: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 30 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.5, delay: index * 0.06 }}
    >
      <motion.div
        whileHover={{ scale: 1.01 }}
        style={{
          background: 'rgba(var(--text-rgb), 0.04)',
          border: '1px solid rgba(var(--text-rgb), 0.08)',
          borderRadius: 12,
          overflow: 'hidden',
          marginBottom: 10,
          cursor: 'pointer',
          boxShadow: open ? '0 0 24px rgba(0,229,255,0.08)' : 'none',
          transition: 'box-shadow 0.3s',
        }}
        onClick={() => setOpen(v => !v)}
      >
        <div style={{ padding: '18px 24px', display: 'flex', alignItems: 'center', gap: 20 }}>
          <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 13, color: '#00E5FF', minWidth: 32, fontWeight: 700 }}>
            {item.num}
          </span>
          <span style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 16, color: 'var(--text)', flex: 1 }}>
            {item.title}
          </span>
          <motion.div
            animate={{ rotate: open ? 180 : 0 }}
            transition={{ duration: 0.25 }}
          >
            <ChevronDown size={18} color="rgba(var(--text-rgb), 0.4)" />
          </motion.div>
        </div>

        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              key="content"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: 'easeInOut' }}
              style={{ overflow: 'hidden' }}
            >
              <div style={{ padding: '0 24px 22px', borderTop: '1px solid rgba(var(--text-rgb), 0.06)', paddingTop: 18 }}>
                <div style={{
                  fontFamily: "'Space Mono', monospace",
                  fontSize: 'clamp(11px, 1.1vw, 13px)',
                  color: '#39FF82',
                  background: 'rgba(57,255,130,0.04)',
                  border: '1px solid rgba(57,255,130,0.12)',
                  borderRadius: 8,
                  padding: '12px 16px',
                  marginBottom: 14,
                  lineHeight: 1.7,
                  wordBreak: 'break-word',
                }}>
                  {item.formula}
                </div>
                <p style={{ fontSize: 14, color: 'rgba(var(--text-rgb), 0.55)', lineHeight: 1.7, margin: 0 }}>
                  {item.explanation}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

export default function ModelSection() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });

  return (
    <section id="model" style={{ padding: '100px 24px', maxWidth: 900, margin: '0 auto' }}>
      <motion.div
        ref={ref}
        initial={{ opacity: 0, y: 40 }}
        animate={inView ? { opacity: 1, y: 0 } : {}}
        transition={{ duration: 0.6 }}
        style={{ marginBottom: 48 }}
      >
        <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: '#00E5FF', letterSpacing: '0.15em', marginBottom: 12 }}>02 — FRAMEWORK</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 'clamp(28px, 4vw, 46px)', color: 'var(--text)', margin: 0, letterSpacing: '-0.01em' }}>
            Mathematical Framework
          </h2>
          <HintIcon hint="Read these equations to understand what each input means. Click any card to expand and see the formula + explanation used by the simulation." />
        </div>
        <p style={{ color: 'rgba(var(--text-rgb), 0.45)', marginTop: 12, fontSize: 15, maxWidth: 600 }}>
          Eleven interconnected equations forming the complete stochastic cancer risk model.
        </p>
      </motion.div>

      <div>
        {MODEL_ITEMS.map((item, i) => (
          <AccordionCard key={item.num} item={item} index={i} />
        ))}
      </div>
    </section>
  );
}
