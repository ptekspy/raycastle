/**
 * Rolling frames-per-second meter: feed it the timestamp of every frame and
 * it reports the average rate over the last `windowMs` milliseconds.
 */
export class FpsCounter {
  private readonly stamps: number[] = [];

  constructor(private readonly windowMs = 1000) {}

  /** Records a frame at time `now` (milliseconds) and returns the current rate. */
  tick(now: number): number {
    this.stamps.push(now);
    const cutoff = now - this.windowMs;
    while (this.stamps.length > 0 && (this.stamps[0] as number) < cutoff) this.stamps.shift();
    return this.fps;
  }

  /** Frames per second across the current window; 0 until two frames are in it. */
  get fps(): number {
    if (this.stamps.length < 2) return 0;
    const span = (this.stamps[this.stamps.length - 1] as number) - (this.stamps[0] as number);
    return span > 0 ? ((this.stamps.length - 1) * 1000) / span : 0;
  }

  reset(): void {
    this.stamps.length = 0;
  }
}
