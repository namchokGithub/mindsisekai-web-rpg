export interface ClockAdapter {
  now(): number;
}

export class SystemClockAdapter implements ClockAdapter {
  now(): number {
    return Date.now();
  }
}

export class ManualClockAdapter implements ClockAdapter {
  private currentMs: number;

  constructor(initialMs = 0) {
    this.currentMs = Math.max(0, Math.floor(initialMs));
  }

  now(): number {
    return this.currentMs;
  }

  advance(deltaMs: number): number {
    if (Number.isFinite(deltaMs) && deltaMs > 0) {
      this.currentMs += Math.floor(deltaMs);
    }
    return this.currentMs;
  }

  set(nowMs: number): void {
    if (Number.isFinite(nowMs) && nowMs >= 0) {
      this.currentMs = Math.floor(nowMs);
    }
  }
}
