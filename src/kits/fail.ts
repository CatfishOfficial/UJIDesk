/** Something the student can fix, with the box it's about. */
export class KitError extends Error {
  constructor(
    message: string,
    public field?: string,
  ) {
    super(message);
  }
}
export const fail = (message: string, field?: string): never => {
  throw new KitError(message, field);
};
