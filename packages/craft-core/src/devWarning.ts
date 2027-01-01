const warned = new Set<string>();

/** Warns once for each `key`, outside production. */
export const warnOnce = (key: string, message: string): void => {
  try {
    if (process.env.NODE_ENV === "production") return;
  } catch {
    // No `process` without a bundler that replaces it.
  }
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(message);
};
