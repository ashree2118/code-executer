import { useCallback, useEffect, useState } from "react";

/** Play / step / reset controller for the "Watch it work" diagrams. */
export function useStepper(total: number, intervalMs = 1900) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setIndex((i) => {
        if (i >= total - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, intervalMs);
    return () => clearInterval(id);
  }, [playing, total, intervalMs]);

  const select = useCallback((i: number) => {
    setPlaying(false);
    setIndex(i);
  }, []);
  const step = useCallback(() => {
    setPlaying(false);
    setIndex((i) => Math.min(total - 1, i + 1));
  }, [total]);
  const reset = useCallback(() => {
    setPlaying(false);
    setIndex(0);
  }, []);
  const toggle = useCallback(() => {
    if (!playing && index >= total - 1) setIndex(0);
    setPlaying((p) => !p);
  }, [playing, index, total]);

  return { index, playing, select, step, reset, toggle };
}
