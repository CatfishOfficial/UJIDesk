/** Lets the store ask the open sandbox to save this moment before its board is put away (leaveSandbox). */
let save: (() => void) | null = null;
export const onSandboxLeave = (f: (() => void) | null) => void (save = f);
export const saveSandbox = () => save?.();
