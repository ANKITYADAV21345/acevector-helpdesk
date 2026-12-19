import { useEffect, useRef, useState } from 'react';

export function AnimatedNumber({ value, decimals = 0, duration = 420 }) {
  const numeric = Number(value);
  const valid = Number.isFinite(numeric);
  const [display, setDisplay] = useState(valid ? numeric : 0);
  const prevRef = useRef(0);

  useEffect(() => {
    if (!valid) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplay(numeric);
      prevRef.current = numeric;
      return;
    }

    const from = prevRef.current;
    const to = numeric;
    if (from === to) return;

    const start = performance.now();
    let rafId = 0;

    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      // Ease-out cubic for snappy, calm settle
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (to - from) * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = to;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [numeric, valid, duration]);

  if (!valid) return value ?? '—';
  return decimals > 0 ? display.toFixed(decimals) : Math.round(display);
}
