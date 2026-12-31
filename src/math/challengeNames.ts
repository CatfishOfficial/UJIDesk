/**
 * The names of the practice topics, on their own. The desk's store counts mastered topics, and
 * shouldn't have to load every practice problem (and the solvers behind them) to do it.
 */
export const NEW_TOPICS = ['pointSlope', 'systems', 'quadratic', 'factoring', 'pythag', 'area', 'trig', 'midsegment', 'isosceles', 'linearEq', 'triangleAngles', 'centroid', 'stats', 'sequences'] as const;
export type NewTopic = (typeof NEW_TOPICS)[number];
export type ChallengeTopic = 'slope' | 'standard' | NewTopic;
export const ALL_TOPICS: ChallengeTopic[] = ['slope', 'standard', ...NEW_TOPICS];
/** Has every practice topic been mastered? */
export const masteredAll = (topics: readonly string[]) => ALL_TOPICS.every((t) => topics.includes(t));
