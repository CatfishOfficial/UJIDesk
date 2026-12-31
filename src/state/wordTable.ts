/** A lookup table for words people type. A plain object also "has" constructor and toString; this one has only what you gave it. */
export const wordTable = <T>(table: Record<string, T>): Record<string, T> => Object.assign(Object.create(null), table);
