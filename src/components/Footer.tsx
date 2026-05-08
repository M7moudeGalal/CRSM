export default function Footer() {
  const navLinks = [
    { label: 'Model', href: '#model' },
    { label: 'Calculator', href: '#calculator' },
    { label: 'Analytics', href: '#analytics' },
  ];

  const handleNav = (href: string) => {
    const id = href.slice(1);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <footer
      style={{
        borderTop: '1px solid rgba(0,229,255,0.2)',
        background: 'var(--footer-bg)',
        padding: '40px 24px',
      }}
    >
      <div
        style={{
          maxWidth: 1280,
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 24,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <div
            style={{
              fontFamily: "'Space Mono', monospace",
              fontSize: 15,
              fontWeight: 700,
              color: 'var(--text)',
              letterSpacing: '0.05em',
              marginBottom: 4,
            }}
          >
            Cancer Risk Simulation Model
          </div>
          <div
            style={{
              fontFamily: "'Space Mono', monospace",
              fontSize: 11,
              color: 'rgba(var(--text-rgb), 0.4)',
            }}
          >
            Stochastic hazard-based computational oncology
          </div>
        </div>

        <div style={{ display: 'flex', gap: 28 }}>
          {navLinks.map(link => (
            <button
              key={link.label}
              onClick={() => handleNav(link.href)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontFamily: "'Space Mono', monospace",
                fontSize: 12,
                color: 'rgba(var(--text-rgb), 0.55)',
                transition: 'color 0.2s',
              }}
              onMouseEnter={e => (e.currentTarget.style.color = 'var(--accent-cyan)')}
              onMouseLeave={e => (e.currentTarget.style.color = 'rgba(var(--text-rgb), 0.55)')}
            >
              {link.label}
            </button>
          ))}
        </div>

        <div
          style={{
            fontFamily: "'Space Mono', monospace",
            fontSize: 11,
            color: 'rgba(var(--text-rgb), 0.4)',
            textAlign: 'right',
          }}
        >
          Built on GLOBOCAN · IARC CI5 · WHO Life Tables
        </div>
      </div>
    </footer>
  );
}
