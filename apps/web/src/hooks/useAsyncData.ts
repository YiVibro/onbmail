import { useCallback, useEffect, useRef, useState } from "react";

// Loads data, re-loads when `deps` change, and optionally polls quietly in the background.
// `loading` is true only for foreground loads, so polling never flashes a spinner.
export function useAsyncData<T>(fetcher: () => Promise<T>, deps: unknown[], pollMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const latest = useRef(0);

  const load = useCallback(async (background = false) => {
    const id = ++latest.current; // ignore responses that arrive out of order
    if (!background) setLoading(true);
    try {
      const result = await fetcherRef.current();
      if (id !== latest.current) return;
      setData(result);
      setError(null);
    } catch (e) {
      if (id !== latest.current) return;
      setError(e as Error);
    } finally {
      if (!background && id === latest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
    if (!pollMs) return;
    const timer = setInterval(() => void load(true), pollMs);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, loading, error, reload: () => load(false), reloadQuiet: () => load(true) };
}
