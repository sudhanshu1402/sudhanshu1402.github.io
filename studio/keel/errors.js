/** Thrown internally when a workflow pauses to wait for an external signal. */
export class PausedError extends Error {
    stepName;
    constructor(stepName) {
        super(`workflow paused at ${stepName}`);
        this.stepName = stepName;
        this.name = 'PausedError';
    }
}
/**
 * Thrown on resume when the handler's step order no longer matches what was
 * recorded. A workflow's code was changed (a step renamed, reordered, or
 * removed) underneath a run that is still in flight, so the persisted history
 * can no longer be replayed safely.
 */
export class DivergenceError extends Error {
    index;
    expected;
    actual;
    constructor(index, expected, actual) {
        super(`replay divergence at step ${index}: expected "${expected}", got "${actual}". ` +
            `The workflow code changed under a running execution.`);
        this.index = index;
        this.expected = expected;
        this.actual = actual;
        this.name = 'DivergenceError';
    }
}
/** Wraps the underlying error when a step exhausts its retries. */
export class StepFailedError extends Error {
    stepName;
    cause;
    constructor(stepName, cause) {
        const detail = cause instanceof Error ? cause.message : String(cause);
        super(`step ${stepName} failed: ${detail}`);
        this.stepName = stepName;
        this.cause = cause;
        this.name = 'StepFailedError';
    }
}
/** Thrown internally when a run is cancelled while it is executing. */
export class CancelledError extends Error {
    runId;
    constructor(runId) {
        super(`run ${runId} was cancelled`);
        this.runId = runId;
        this.name = 'CancelledError';
    }
}
/** Thrown when a step does not settle within its configured `timeoutMs`. */
export class TimeoutError extends Error {
    stepName;
    timeoutMs;
    constructor(stepName, timeoutMs) {
        super(`step ${stepName} timed out after ${timeoutMs}ms`);
        this.stepName = stepName;
        this.timeoutMs = timeoutMs;
        this.name = 'TimeoutError';
    }
}
/**
 * Thrown on resume when the registered workflow's `version` differs from the
 * version pegged on the run. The workflow was intentionally evolved, so the old
 * run cannot be safely replayed against the new code. Migrate or drain the old
 * runs before bumping the version.
 */
export class WorkflowVersionError extends Error {
    workflowName;
    runVersion;
    codeVersion;
    constructor(workflowName, runVersion, codeVersion) {
        super(`workflow ${workflowName} run was created at version ${runVersion} but the ` +
            `registered code is version ${codeVersion}; cannot resume across versions.`);
        this.workflowName = workflowName;
        this.runVersion = runVersion;
        this.codeVersion = codeVersion;
        this.name = 'WorkflowVersionError';
    }
}
