export const defaultStepRetry = {
    maxAttempts: 3,
    baseMs: 100,
    factor: 2,
    jitter: true,
};
const realSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function backoffDelay(policy, attempt) {
    const base = policy.baseMs * Math.pow(policy.factor, attempt - 1);
    return policy.jitter ? base * (0.5 + Math.random() * 0.5) : base;
}
/**
 * Runs fn with retries per policy. Returns the result and the attempt number
 * that succeeded, or throws the last error after exhausting attempts.
 */
export async function runWithRetry(fn, policy, hooks = {}) {
    const sleep = hooks.sleep ?? realSleep;
    // Without this, maxAttempts <= 0 skips the loop entirely and the throw below
    // rethrows a literal `undefined` - an error with no message and no stack.
    if (!Number.isInteger(policy.maxAttempts) || policy.maxAttempts < 1) {
        throw new TypeError(`retry maxAttempts must be an integer >= 1, got ${String(policy.maxAttempts)}`);
    }
    let lastErr;
    for (let attempt = 1; attempt <= policy.maxAttempts; attempt++) {
        hooks.onAttempt?.(attempt);
        try {
            const result = await fn();
            return { result, attempts: attempt };
        }
        catch (err) {
            lastErr = err;
            const canRetry = policy.retryable ? policy.retryable(err) : true;
            if (!canRetry || attempt >= policy.maxAttempts)
                break;
            await sleep(backoffDelay(policy, attempt));
        }
    }
    throw lastErr;
}
