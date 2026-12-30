/**
 * Subscriber fan-out for the plain stores. `notify` inside an action marks
 * the store dirty; the listeners run once when the outermost `batch` ends,
 * so a subscriber never observes a half-done action.
 */
export function createStoreNotifier() {
  const listeners = new Set<() => void>();
  let depth = 0;
  let pending = false;
  const fire = () => listeners.forEach((listener) => listener());

  return {
    batch<R>(run: () => R): R {
      depth++;
      try {
        return run();
      } finally {
        depth--;
        if (depth === 0 && pending) {
          pending = false;
          fire();
        }
      }
    },
    notify() {
      if (depth > 0) {
        pending = true;
        return;
      }
      fire();
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
