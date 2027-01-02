/** Throws at startup for a limit that would never work, instead of failing on requests. */
export function assertPositive(option: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) throw new TypeError(`${option} must be a positive number`);
}
