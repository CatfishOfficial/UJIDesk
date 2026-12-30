/** Lets the desk ask the open sandbox to save this moment: before its window closes, and when the desk itself is saved. */
const savers = new Set<() => void>();
/** Returns how to take it back. */
export const onSandboxSave = (f: () => void) => {
  savers.add(f);
  return () => void savers.delete(f);
};
export const saveSandbox = () => savers.forEach((f) => f());
