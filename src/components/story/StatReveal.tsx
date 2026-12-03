import { useEffect, useState } from 'react';

export interface StatRevealProps {
  value: number;
  suffix?: string;
  className?: string;
}

export function StatReveal({ value, suffix = '', className = '' }: StatRevealProps) {
  const [displayed, setDisplayed] = useState(value);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || value === 0) {
      setDisplayed(value);
      return;
    }

    let raf = 0;
    const duration = 560;
    const start = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Cubic ease-out
      const eased = 1 - (1 - t) ** 3;
      setDisplayed(Math.round(value * eased));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <span className={`tabular ${className}`}>
      {displayed.toLocaleString('en-US')}
      {suffix}
    </span>
  );
}
