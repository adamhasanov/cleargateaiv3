/**
 * Runs the same task on several candidates without waiting for a slow one to give up.
 * The first candidate starts at once; the next one starts when the previous has failed
 * or has not answered within `staggerMs`. The first success wins and the rest are aborted.
 * `onError` returns false when an error is final and no other candidate should be tried.
 * Rejects with the last error if every candidate fails.
 */
export function hedged<C, T>(
  candidates: readonly C[],
  run: (candidate: C, signal: AbortSignal) => Promise<T>,
  { staggerMs, onError }: { staggerMs: number; onError: (error: unknown, candidate: C) => boolean },
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const controller = new AbortController();
    let next = 0;
    let active = 0;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (action: () => void) => {
      settled = true;
      clearTimeout(timer);
      action();
      controller.abort();
    };
    const startNext = () => {
      clearTimeout(timer);
      if (settled || next >= candidates.length) return;
      const candidate = candidates[next++];
      active++;
      if (next < candidates.length) timer = setTimeout(startNext, staggerMs);
      run(candidate, controller.signal).then(
        (value) => {
          if (!settled) finish(() => resolve(value));
        },
        (error: unknown) => {
          active--;
          if (settled) return;
          if (!onError(error, candidate) || (active === 0 && next >= candidates.length)) finish(() => reject(error));
          else startNext();
        },
      );
    };

    if (candidates.length === 0) reject(new Error("no candidates"));
    else startNext();
  });
}
