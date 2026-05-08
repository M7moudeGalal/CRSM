import { useId, useState } from 'react';

export default function HintIcon({ hint }: { hint: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <span
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <span
        role="button"
        tabIndex={0}
        aria-label="Help"
        aria-describedby={id}
        style={{
          width: 18,
          height: 18,
          borderRadius: 999,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: "'Space Mono', monospace",
          fontSize: 12,
          fontWeight: 800,
          lineHeight: 1,
          color: '#00E5FF',
          border: '1px solid rgba(0,229,255,0.45)',
          background: 'rgba(0,229,255,0.08)',
          cursor: 'help',
          userSelect: 'none',
          boxShadow: open ? '0 0 12px rgba(0,229,255,0.18)' : 'none',
        }}
      >
        !
      </span>

      <span
        id={id}
        role="tooltip"
        style={{
          pointerEvents: 'none',
          position: 'absolute',
          top: 'calc(100% + 10px)',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 320,
          maxWidth: 'min(320px, calc(100vw - 40px))',
          padding: '10px 12px',
          borderRadius: 10,
          background: 'var(--tooltip-bg)',
          border: '1px solid rgba(0,229,255,0.28)',
          color: 'rgba(var(--text-rgb), 0.8)',
          fontFamily: "'Space Mono', monospace",
          fontSize: 11,
          lineHeight: 1.55,
          boxShadow: '0 18px 44px rgba(0,0,0,0.45)',
          opacity: open ? 1 : 0,
          transition: 'opacity 0.12s ease',
          zIndex: 50,
        }}
      >
        {hint}
      </span>
    </span>
  );
}

