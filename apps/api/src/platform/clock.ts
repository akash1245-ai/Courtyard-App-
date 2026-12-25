export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

/** Mutable clock for deterministic integration/E2E tests. Never used in production. */
export class ManualClock implements Clock {
  private currentMs: number;

  constructor(start: Date | number = Date.now()) {
    this.currentMs = start instanceof Date ? start.getTime() : start;
  }

  now(): Date {
    return new Date(this.currentMs);
  }

  set(value: Date | number): void {
    this.currentMs = value instanceof Date ? value.getTime() : value;
  }

  advance(ms: number): void {
    this.currentMs += ms;
  }
}
