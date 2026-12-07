"use client";
import { useEffect, useState } from "react";

/** Animates 0 -> `to`. The only interactive bit of a stat card, so only this ships as client JS. */
export function CountUp({ to }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let f;
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min((t - t0) / 700, 1);
      setN(Math.round(to * p));
      if (p < 1) f = requestAnimationFrame(step);
    };
    f = requestAnimationFrame(step);
    return () => cancelAnimationFrame(f);
  }, [to]);
  return <>{n}</>;
}
