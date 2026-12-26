import { AiError } from "./errors";

type Clock = () => number;

export class InMemoryAiRateLimiter {
  private readonly requestsByKey = new Map<string, number[]>();

  constructor(private readonly clock: Clock = Date.now) {}

  consume(key: string, limit: number, windowMs = 60_000): void {
    const now = this.clock();

    if (this.requestsByKey.size > 1_000) {
      for (const [storedKey, timestamps] of this.requestsByKey) {
        const active = timestamps.filter((timestamp) => now - timestamp < windowMs);
        if (active.length === 0) this.requestsByKey.delete(storedKey);
        else this.requestsByKey.set(storedKey, active);
      }
    }

    const active = (this.requestsByKey.get(key) ?? []).filter(
      (timestamp) => now - timestamp < windowMs,
    );
    if (active.length >= limit) {
      throw new AiError(
        "RATE_LIMIT",
        "AI request limit reached. Try again in a minute.",
      );
    }

    active.push(now);
    this.requestsByKey.set(key, active);
  }
}

export const aiRateLimiter = new InMemoryAiRateLimiter();
