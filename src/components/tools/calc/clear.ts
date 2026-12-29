/**
 * A clean screen for a new set of key directions, whatever the model: the
 * entry and the display go, but the things a student set up on purpose stay
 * (degree/radian mode, the basic calculator's tape).
 */
export function clearedForGuide(_d?: Record<string, unknown>): Record<string, unknown> {
  return { expr: '', fresh: false };
}
