import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import HintIcon from './HintIcon';

const PIPELINE_STEPS = [
  { num: '01', label: 'Pick: Individual or Population', desc: 'Individual = one profile and one risk curve. Population = many simulated agents (a cohort) with summary statistics and uncertainty bands.' },
  { num: '02', label: 'Select baseline (country / dataset)', desc: 'Choose the baseline so the model uses the correct incidence calibration and competing mortality for your setting.' },
  { num: '03', label: 'Fill in risk-factor inputs', desc: 'Set the starting age / age range, genetic susceptibility (G), and exposures (smoking, diet, alcohol, plus environmental factors like pollution/occupation/radiation) based on your person or cohort.' },
  { num: '04', label: 'Run the calculation', desc: 'The engine computes age-by-age hazard and converts it into cumulative probability. In Population mode, Monte Carlo sampling runs many agents to form a distribution of outcomes.' },
  { num: '05', label: 'Read the key numbers', desc: 'Check the risk at target horizons (e.g., 10-year risk and lifetime risk such as P(85)). For populations, use median + percentiles (or CI/fan charts) instead of a single number.' },
  { num: '06', label: 'Do “what-if” comparisons', desc: 'Duplicate a baseline run, change one factor, and re-run. Compare curves and summary metrics to estimate the effect of behaviors or interventions.' },
];

function TimelineStep({ step, index }: { step: typeof PIPELINE_STEPS[0]; index: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });
  const isLast = index === PIPELINE_STEPS.length - 1;

  return (
    <div ref={ref} style={{ display: 'flex', gap: 20, position: 'relative' }}>
      {/* Connector line */}
      {!isLast && (
        <div style={{
          position: 'absolute',
          left: 19,
          top: 44,
          width: 2,
          height: 'calc(100% - 8px)',
          background: 'rgba(0,229,255,0.12)',
          zIndex: 0,
        }}>
          <motion.div
            initial={{ height: 0 }}
            animate={inView ? { height: '100%' } : {}}
            transition={{ duration: 0.6, delay: 0.4 + index * 0.1 }}
            style={{ background: 'rgba(0,229,255,0.35)', width: '100%' }}
          />
        </div>
      )}

      {/* Node dot */}
      <motion.div
        initial={{ scale: 0, opacity: 0 }}
        animate={inView ? { scale: 1, opacity: 1 } : {}}
        transition={{ duration: 0.4, delay: index * 0.1 }}
        style={{
          width: 40,
          height: 40,
          borderRadius: '50%',
          border: '2px solid rgba(0,229,255,0.4)',
          background: 'rgba(0,229,255,0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          zIndex: 1,
          boxShadow: '0 0 16px rgba(0,229,255,0.15)',
        }}
      >
        <span style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: '#00E5FF', fontWeight: 700 }}>{step.num}</span>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={inView ? { opacity: 1, x: 0 } : {}}
        transition={{ duration: 0.5, delay: 0.1 + index * 0.1 }}
        style={{
          background: 'rgba(var(--text-rgb), 0.04)',
          border: '1px solid rgba(var(--text-rgb), 0.07)',
          borderRadius: 10,
          padding: '16px 20px',
          marginBottom: 16,
          flex: 1,
        }}
      >
        <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 15, color: 'var(--text)', marginBottom: 6 }}>{step.label}</div>
        <div style={{ fontSize: 13, color: 'rgba(var(--text-rgb), 0.5)', lineHeight: 1.65 }}>{step.desc}</div>
      </motion.div>
    </div>
  );
}

export default function About() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true });

  return (
    <section id="about" style={{ padding: '100px 24px', background: 'rgba(255,179,71,0.012)', borderTop: '1px solid rgba(var(--text-rgb), 0.04)' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>
        <motion.div
          ref={ref}
          initial={{ opacity: 0, y: 40 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6 }}
          style={{ marginBottom: 56 }}
        >
          <div style={{ fontFamily: "'Space Mono', monospace", fontSize: 11, color: '#00E5FF', letterSpacing: '0.15em', marginBottom: 12 }}>07 — USER GUIDE</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 'clamp(28px, 4vw, 46px)', color: 'var(--text)', margin: 0 }}>
              How to Use the Cancer Risk Simulation Model
            </h2>
            <HintIcon hint="Start here. Follow the steps to run an Individual estimate or a Population simulation, then use scenario comparisons to see how changing one factor affects risk." />
          </div>
        </motion.div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 56 }}>
          {/* Left: user guide */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={inView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.2 }}
          >
            <h3 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 22, color: 'var(--text)', marginBottom: 20 }}>
              Step-by-step guide
            </h3>

            {[
              {
                title: '1) Choose what you want to estimate',
                body:
                  'Use Individual to calculate risk for one person (one profile → one curve). Use Population to calculate risk for a group (many simulated profiles → distribution + uncertainty bands).',
              },
              {
                title: '2) Enter inputs (what the model needs)',
                body:
                  'Set the starting age / age range, select the baseline country/dataset, then enter genetic susceptibility (G) and exposures (behavioral + environmental). If you are unsure of a value, start with the baseline/average preset and adjust one factor at a time.',
              },
              {
                title: '3) Calculate individual risk',
                body:
                  'Click Run. The model produces an age-specific risk curve and cumulative risk values. A common summary is lifetime risk (e.g., P(85)) and risk at shorter horizons (e.g., 5–10 years).',
              },
              {
                title: '4) Calculate population risk',
                body:
                  'Choose a cohort size / sampling settings (if available) and run Monte Carlo. Report the median plus percentiles (e.g., 10th–90th) to describe variation across the population; wider bands mean more heterogeneity in inputs.',
              },
              {
                title: '5) Compare scenarios (“what-if”)',
                body:
                  'Duplicate a baseline run, change one factor (e.g., smoking level), and re-run. Compare curves and P(85) to quantify the impact of the intervention or risk change.',
              },
              {
                title: 'Interpreting outputs (quick tips)',
                body:
                  'P(85) is the cumulative probability of developing cancer by age 85. If two curves separate early, the change affects younger ages; if they separate late, it mainly affects older ages. In Population mode, always report uncertainty bands alongside the central estimate.',
              },
            ].map((item, i) => (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 15 }}
                animate={inView ? { opacity: 1, y: 0 } : {}}
                transition={{ duration: 0.5, delay: 0.3 + i * 0.1 }}
                style={{ marginBottom: 24 }}
              >
                <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 15, color: '#00E5FF', marginBottom: 8 }}>{item.title}</div>
                <p style={{ fontSize: 14, color: 'rgba(var(--text-rgb), 0.5)', lineHeight: 1.75, margin: 0 }}>{item.body}</p>
              </motion.div>
            ))}
          </motion.div>

          {/* Right: workflow timeline */}
          <div>
            <h3 style={{ fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 22, color: 'var(--text)', marginBottom: 24 }}>
              Recommended workflow
            </h3>
            {PIPELINE_STEPS.map((step, i) => (
              <TimelineStep key={step.num} step={step} index={i} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
