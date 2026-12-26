import { AiError } from "./errors";

const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export async function withProviderRetry<T>(
  operation: () => Promise<T>,
  maxRetries: number,
  delay: (milliseconds: number) => Promise<void> = wait,
): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (
        !(error instanceof AiError) ||
        !error.retryable ||
        attempt >= maxRetries
      ) {
        throw error;
      }

      await delay(100 * 2 ** attempt);
    }
  }
}
