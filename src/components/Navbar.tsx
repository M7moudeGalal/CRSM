import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, Sun, Moon } from 'lucide-react';
import type { ThemeMode } from '../utils/theme';

const NAV_LINKS = [
  { label: 'Model', href: '#model' },
  { label: 'Calculator', href: '#calculator' },
  { label: 'Population', href: '#population' },
  { label: 'Scenarios', href: '#scenarios' },
  { label: 'Analytics', href: '#analytics' },
  { label: 'About', href: '#about' },
];

interface NavbarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export default function Navbar({ theme, onToggleTheme }: NavbarProps) {
  const [active, setActive] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
      const sections = NAV_LINKS.map(l => l.href.slice(1));
      for (const id of [...sections].reverse()) {
        const el = document.getElementById(id);
        if (el && window.scrollY >= el.offsetTop - 120) {
          setActive(id);
          break;
        }
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleNav = (href: string) => {
    setMenuOpen(false);
    const id = href.slice(1);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <motion.nav
      initial={{ y: -60, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 100,
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        background: scrolled ? 'var(--nav-bg-scrolled)' : 'var(--nav-bg)',
        borderBottom: '1px solid rgba(var(--text-rgb), 0.06)',
        transition: 'background 0.3s',
      }}
    >
      <div style={{ maxWidth: 1280, margin: '0 auto', padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 64 }}>
        <a
          href="#"
          onClick={e => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
          style={{ fontFamily: "'Space Mono', monospace", fontSize: 20, fontWeight: 700, color: 'var(--accent-cyan)', letterSpacing: '0.15em', textDecoration: 'none' }}
        >
          CRSM
        </a>

        {/* Desktop nav */}
        <div className="hidden-mobile" style={{ display: 'flex', gap: 28, alignItems: 'center' }}>
          {NAV_LINKS.map(link => (
            <button
              key={link.label}
              onClick={() => handleNav(link.href)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontFamily: "'Space Mono', monospace",
                fontSize: 13,
                letterSpacing: '0.08em',
                color: active === link.href.slice(1) ? 'var(--accent-cyan)' : 'rgba(var(--text-rgb), 0.6)',
                position: 'relative',
                padding: '4px 0',
                transition: 'color 0.2s',
              }}
            >
              {link.label}
              <motion.span
                style={{
                  position: 'absolute',
                  bottom: 0,
                  left: 0,
                  height: 1,
                  background: 'var(--accent-cyan)',
                  width: active === link.href.slice(1) ? '100%' : '0%',
                  transition: 'width 0.25s ease',
                  display: 'block',
                }}
              />
            </button>
          ))}

          <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />
        </div>

        {/* Mobile actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} className="mobile-menu-btn-wrapper">
          <ThemeToggleButton theme={theme} onToggle={onToggleTheme} compact />
          <button
            onClick={() => setMenuOpen(v => !v)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text)', display: 'none', alignItems: 'center', justifyContent: 'center' }}
            className="mobile-menu-btn"
            aria-label="Toggle menu"
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            style={{ overflow: 'hidden', background: 'var(--mobile-menu-bg)', borderBottom: '1px solid rgba(var(--text-rgb), 0.06)' }}
          >
            <div style={{ padding: '12px 24px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {NAV_LINKS.map(link => (
                <button
                  key={link.label}
                  onClick={() => handleNav(link.href)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    fontFamily: "'Space Mono', monospace",
                    fontSize: 14,
                    color: active === link.href.slice(1) ? 'var(--accent-cyan)' : 'rgba(var(--text-rgb), 0.7)',
                    textAlign: 'left',
                    padding: '4px 0',
                  }}
                >
                  {link.label}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.nav>
  );
}

function ThemeToggleButton({
  theme,
  onToggle,
  compact = false,
}: {
  theme: ThemeMode;
  onToggle: () => void;
  compact?: boolean;
}) {
  const isDark = theme === 'dark';
  return (
    <motion.button
      onClick={onToggle}
      whileTap={{ scale: 0.92 }}
      whileHover={{ scale: 1.05 }}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      style={{
        position: 'relative',
        width: compact ? 36 : 56,
        height: compact ? 36 : 30,
        borderRadius: 100,
        background: isDark ? 'rgba(0,229,255,0.08)' : 'rgba(255,179,71,0.12)',
        border: `1px solid ${isDark ? 'rgba(0,229,255,0.3)' : 'rgba(255,179,71,0.4)'}`,
        cursor: 'pointer',
        display: 'flex',
        alignItems: 'center',
        justifyContent: compact ? 'center' : 'flex-start',
        padding: compact ? 0 : 3,
        transition: 'background 0.25s, border-color 0.25s',
        boxShadow: isDark
          ? '0 0 12px rgba(0,229,255,0.18)'
          : '0 0 12px rgba(255,179,71,0.25)',
      }}
    >
      {compact ? (
        isDark ? (
          <Moon size={16} color="var(--accent-cyan)" />
        ) : (
          <Sun size={16} color="var(--accent-amber)" />
        )
      ) : (
        <motion.div
          layout
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
          style={{
            position: 'absolute',
            left: isDark ? 3 : 'calc(100% - 27px)',
            width: 24,
            height: 24,
            borderRadius: '50%',
            background: isDark ? 'var(--accent-cyan)' : 'var(--accent-amber)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#0A0D14',
            boxShadow: isDark
              ? '0 0 10px rgba(0,229,255,0.6)'
              : '0 0 10px rgba(255,179,71,0.6)',
          }}
        >
          {isDark ? <Moon size={13} /> : <Sun size={13} />}
        </motion.div>
      )}
    </motion.button>
  );
}