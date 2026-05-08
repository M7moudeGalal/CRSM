import { useState, useCallback } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import ModelSection from './components/ModelSection';
import Calculator from './components/Calculator';
import PopulationCalculator from './components/PopulationCalculator';
import Scenarios from './components/Scenarios';
import SurvivalCurves from './components/SurvivalCurves';
import Analytics from './components/Analytics';
import About from './components/About';
import Footer from './components/Footer';
import { type RiskInputs } from './utils/riskCalculator';
import { useTheme } from './utils/theme';

export default function App() {
  const { theme, toggle } = useTheme();
  const [calculatorInputs, setCalculatorInputs] = useState<Partial<RiskInputs> | undefined>();

  const handleRunSimulation = useCallback(() => {
    document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const handleSelectScenario = useCallback((inputs: RiskInputs) => {
    setCalculatorInputs(inputs);
    setTimeout(() => {
      document.getElementById('calculator')?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  }, []);

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', color: 'var(--text)' }}>
      <Navbar theme={theme} onToggleTheme={toggle} />
      <main>
        <section id="hero">
          <Hero onRunSimulation={handleRunSimulation} />
        </section>
        <ModelSection />
        <Calculator key={JSON.stringify(calculatorInputs)} initialInputs={calculatorInputs} />
        <PopulationCalculator />
        <Scenarios onSelectScenario={handleSelectScenario} />
        <SurvivalCurves />
        <Analytics />
        <About />
      </main>
      <Footer />
    </div>
  );
}
