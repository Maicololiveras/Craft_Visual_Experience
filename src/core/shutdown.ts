const managed = new Set<() => Promise<void>>();
const handlers = new Map<NodeJS.Signals, () => void>();
export function track(close: () => Promise<void>) {
  managed.add(close);
  if (managed.size === 1) {
    for (const signal of ["SIGINT", "SIGTERM"] as const) {
      const handle = () => {
        const hasHostHandler = process.listenerCount(signal) > 1;
        void Promise.allSettled([...managed].map((fn) => fn())).then(() => {
          if (!hasHostHandler) process.kill(process.pid, signal);
        });
      };
      handlers.set(signal, handle);
      process.once(signal, handle);
    }
  }
  return () => {
    managed.delete(close);
    if (!managed.size) {
      for (const [signal, fn] of handlers) process.off(signal, fn);
      handlers.clear();
    }
  };
}
