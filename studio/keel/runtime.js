const randomUUID = () => globalThis.crypto.randomUUID();
import { CancelledError, DivergenceError, PausedError, StepFailedError, TimeoutError, WorkflowVersionError, } from './errors.js';
import { defaultStepRetry, runWithRetry } from './retry.js';
import { MemoryStore } from './store/memory.js';
import { assertJsonSafe } from './store/serialize.js';
const realSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/**
 * Race `work` against a timer. On timeout the controller is aborted (so a
 * cooperative `work` can stop) and the promise rejects with `TimeoutError`.
 */
function withTimeout(work, ms, stepName, controller) {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            controller.abort();
            reject(new TimeoutError(stepName, ms));
        }, ms);
        if (typeof timer === 'object' && typeof timer.unref === 'function') {
            timer.unref();
        }
        Promise.resolve(work()).then((v) => {
            clearTimeout(timer);
            resolve(v);
        }, (e) => {
            clearTimeout(timer);
            reject(e);
        });
    });
}
let counter = 0;
const defaultIdFactory = () => {
    counter += 1;
    return `run_${Date.now().toString(36)}_${counter.toString(36)}`;
};
const isTerminalStatus = (status) => status === 'completed' || status === 'failed' || status === 'cancelled';
/**
 * The durable execution engine. A workflow handler records every side effect
 * as a named step; on a second pass (resume after crash) completed steps return
 * their persisted result instead of running again, so the handler deterministically
 * fast-forwards to where it left off.
 *
 * Execution is at-least-once: a step whose side effect ran but whose process
 * crashed before its result was persisted re-runs on resume. Use
 * `StepOptions.idempotencyKey` (or `ctx.step`'s `helpers.idempotencyKey`) to
 * make those side effects safe to repeat. Completed steps, and runs that have
 * reached `completed` or `cancelled`, never re-execute.
 */
export class Keel {
    store;
    provider;
    idFactory;
    sleepFn;
    now;
    durableTimers;
    onEvent;
    registry = new Map();
    // Per-run in-process execution mutex. Two overlapping passes for the same run
    // (an operator retry racing a Worker, a signal delivery racing a resume, or a
    // reclaimed lease under a shared engine) would otherwise both clear a step's
    // "already completed?" memo before either persists it, running the side
    // effect twice. Serializing execute/resume per run within the process closes
    // that window; the cross-process lease-expiry case is documented in
    // docs/KNOWN_ISSUES.md and covered by `idempotencyKey`.
    runChain = new Map();
    constructor(opts = {}) {
        this.store = opts.store ?? new MemoryStore();
        this.provider = opts.provider;
        this.idFactory = opts.idFactory ?? defaultIdFactory;
        this.sleepFn = opts.sleepFn ?? realSleep;
        this.now = opts.now ?? (() => Date.now());
        this.durableTimers = opts.durableTimers ?? false;
        this.onEvent = opts.onEvent;
    }
    /** The store backing this engine, exposed for supervisors and tooling. */
    get backingStore() {
        return this.store;
    }
    /**
     * Run `fn` after any in-flight pass for the same run has settled, so two
     * overlapping executions of one run never interleave inside the process. Each
     * run keeps a tail promise; the next caller chains onto it. The tail swallows
     * rejections so one failed pass cannot reject a later caller's turn, and is
     * cleared once no one is waiting.
     */
    serializeRun(runId, fn) {
        const prev = this.runChain.get(runId) ?? Promise.resolve();
        const result = prev.then(fn, fn);
        const tail = result.then(() => { }, () => { });
        this.runChain.set(runId, tail);
        void tail.then(() => {
            if (this.runChain.get(runId) === tail)
                this.runChain.delete(runId);
        });
        return result;
    }
    toRunResult(runId, run) {
        return {
            runId,
            status: run.status,
            ...(run.output !== undefined ? { output: run.output } : {}),
            ...(run.error ? { error: run.error } : {}),
        };
    }
    /**
     * Commit a run's terminal/paused state, but only if a concurrent owner has not
     * already moved it to a terminal state. A pass whose lease was reclaimed (or
     * that raced a cancel) is a zombie; letting it write would clobber the
     * authoritative result the new owner recorded. When the run is already
     * terminal, return that state instead of overwriting it.
     */
    async finalizeRun(runId, patch, result) {
        const latest = await this.store.getRun(runId);
        if (latest && isTerminalStatus(latest.status)) {
            return this.toRunResult(runId, latest);
        }
        await this.store.updateRun(runId, { ...patch, updatedAt: this.now() });
        return result;
    }
    /**
     * Deliver a signal to a run. If the run is paused waiting for it, the run is
     * resumed and its result returned; otherwise the signal is stored for when
     * the run reaches `ctx.waitForSignal(name)`.
     */
    async sendSignal(runId, name, value) {
        await this.store.saveSignal({
            runId,
            name,
            value,
            createdAt: this.now(),
        });
        const run = await this.store.getRun(runId);
        if (run && run.status === 'paused') {
            return this.resume(runId);
        }
        return undefined;
    }
    /** Make a workflow resumable by id without re-supplying its definition. */
    register(def) {
        this.registry.set(def.name, def);
    }
    async run(def, input) {
        this.register(def);
        const id = this.idFactory();
        const ts = this.now();
        const run = {
            id,
            workflowName: def.name,
            status: 'running',
            input,
            version: 0,
            workflowVersion: def.version,
            createdAt: ts,
            updatedAt: ts,
        };
        await this.store.createRun(run);
        return this.serializeRun(id, () => this.execute(def, id, input));
    }
    /**
     * Request cancellation of a run. Cooperative: a running handler stops at its
     * next durable op (step/sleep/llm/waitForSignal), and a paused or queued run
     * will not resume. Returns true if the run moved to `cancelled`, false if it
     * had already finished.
     */
    async cancel(runId) {
        const run = await this.store.getRun(runId);
        if (!run)
            throw new Error(`run ${runId} not found`);
        if (run.status === 'completed' ||
            run.status === 'failed' ||
            run.status === 'cancelled') {
            return false;
        }
        await this.store.updateRun(runId, {
            status: 'cancelled',
            updatedAt: this.now(),
        });
        return true;
    }
    /**
     * Create a run without executing it, returning its id. A `Worker` polling the
     * same store claims and executes it later. This is the entry point for
     * multi-worker mode; use `run` for inline single-process execution.
     */
    async enqueue(def, input) {
        this.register(def);
        const id = this.idFactory();
        const ts = this.now();
        const run = {
            id,
            workflowName: def.name,
            status: 'queued',
            input,
            version: 0,
            workflowVersion: def.version,
            createdAt: ts,
            updatedAt: ts,
        };
        await this.store.createRun(run);
        return id;
    }
    /** Resume a run by id. The workflow must have been registered (run() does so). */
    async resume(runId) {
        return this.serializeRun(runId, () => this.resumeInner(runId));
    }
    async resumeInner(runId) {
        const run = await this.store.getRun(runId);
        if (!run)
            throw new Error(`run ${runId} not found`);
        // Terminal states never re-execute. A completed run replays its recorded
        // output; a cancelled run stays cancelled. This is what guarantees a
        // finished workflow's side effects are not repeated by a stray resume.
        if (run.status === 'completed') {
            return {
                runId,
                status: 'completed',
                ...(run.output !== undefined ? { output: run.output } : {}),
            };
        }
        if (run.status === 'cancelled') {
            return {
                runId,
                status: 'cancelled',
                ...(run.error ? { error: run.error } : {}),
            };
        }
        const def = this.registry.get(run.workflowName);
        if (!def) {
            throw new Error(`workflow ${run.workflowName} is not registered; call register() first`);
        }
        const runVersion = run.workflowVersion ?? 1;
        if (runVersion !== def.version) {
            throw new WorkflowVersionError(run.workflowName, runVersion, def.version);
        }
        await this.store.updateRun(runId, {
            status: 'running',
            updatedAt: this.now(),
        });
        return this.execute(def, runId, run.input);
    }
    async execute(def, runId, input) {
        const priorSteps = await this.store.listSteps(runId);
        const ctx = this.makeContext(runId, priorSteps);
        try {
            const output = await def.handler(ctx, input);
            // A cancel that lands while the final pass is running - or a new owner that
            // finalized this run after reclaiming an expired lease - must win over the
            // completion write. finalizeRun defers to any terminal state already set.
            return this.finalizeRun(runId, { status: 'completed', output }, { runId, status: 'completed', output });
        }
        catch (err) {
            if (err instanceof PausedError) {
                return this.finalizeRun(runId, { status: 'paused' }, { runId, status: 'paused' });
            }
            if (err instanceof CancelledError) {
                return this.finalizeRun(runId, { status: 'cancelled' }, { runId, status: 'cancelled' });
            }
            const message = err instanceof Error ? err.message : String(err);
            const result = await this.finalizeRun(runId, { status: 'failed', error: message }, { runId, status: 'failed', error: message });
            // Divergence is a programming error (the workflow code changed under a
            // live run), not a workflow-level failure. Surface it to the caller.
            if (err instanceof DivergenceError)
                throw err;
            return result;
        }
    }
    makeContext(runId, priorSteps) {
        const store = this.store;
        const provider = this.provider;
        const sleepFn = this.sleepFn;
        const now = this.now;
        const durableTimers = this.durableTimers;
        const onEvent = this.onEvent;
        // Fire a lifecycle event, swallowing anything the user callback throws so
        // observability can never break a run.
        const emit = (event) => {
            if (!onEvent)
                return;
            try {
                onEvent(event);
            }
            catch {
                /* observability is best-effort */
            }
        };
        // Deterministic replay guard. Every durable op advances a sequence counter;
        // the first time a step is reached its position is recorded as `index`. On
        // replay the recorded name at each position must match, or the workflow's
        // code has changed underneath the run. This is a best-effort positional
        // check (it catches renames, reorders, inserts, and removals at or before
        // the divergence point); `defineWorkflow({ version })` is the hard guard for
        // intentional changes. See docs/LIMITATIONS.md.
        const indexToName = new Map();
        for (const s of priorSteps) {
            if (s.index !== undefined)
                indexToName.set(s.index, s.name);
        }
        let seq = 0;
        const claimIndex = (name) => {
            const recorded = indexToName.get(seq);
            if (recorded !== undefined && recorded !== name) {
                throw new DivergenceError(seq, recorded, name);
            }
            const i = seq;
            seq += 1;
            return i;
        };
        // Cooperative cancellation: every durable op checks the live run status, so
        // a run cancelled mid-flight stops at its next op instead of running on.
        const checkCancelled = async () => {
            const run = await store.getRun(runId);
            if (run && run.status === 'cancelled')
                throw new CancelledError(runId);
        };
        // Core step execution: memo, retry, per-attempt timeout/abort, and a
        // post-side-effect cancellation re-check before the result is committed.
        // `claimIndex` and the leading cancel check are done by the callers, so
        // that `all` can reserve all of its child indices up front.
        const executeStep = async (name, index, fn, opts) => {
            const existing = await store.getStep(runId, name);
            if (existing && existing.status === 'completed') {
                return existing.result;
            }
            if (existing && existing.status === 'poisoned') {
                // The side effect already ran once, but its result could not be
                // persisted (e.g. a non-JSON-safe value). Re-running would repeat the
                // side effect on every resume and never heal, so fail deterministically
                // without running it again.
                throw new StepFailedError(name, new Error(existing.error ?? 'step result could not be persisted'));
            }
            const policy = {
                ...defaultStepRetry,
                ...(opts?.retry ?? {}),
            };
            // A timeout means a side effect may still be running; retrying would spawn
            // a second concurrent copy. Do not retry timeouts unless the caller opts
            // in with their own `retryable`.
            if (policy.retryable === undefined) {
                policy.retryable = (err) => !(err instanceof TimeoutError);
            }
            const timeoutMs = opts?.timeoutMs;
            const idempotencyKey = opts?.idempotencyKey ?? `${runId}:${name}`;
            const startedAt = now();
            emit({ type: 'step:start', runId, step: name, index, kind: 'step', attempts: 0, at: startedAt });
            let attemptNo = 0;
            const attempt = () => {
                attemptNo += 1;
                const controller = new AbortController();
                const helpers = {
                    attempt: attemptNo,
                    signal: controller.signal,
                    idempotencyKey,
                };
                if (timeoutMs !== undefined) {
                    return withTimeout(() => fn(helpers), timeoutMs, name, controller);
                }
                return Promise.resolve(fn(helpers));
            };
            let result;
            let attempts;
            try {
                ({ result, attempts } = await runWithRetry(attempt, policy, {
                    sleep: sleepFn,
                }));
            }
            catch (err) {
                const message = err instanceof Error ? err.message : String(err);
                const failedAt = now();
                await store.saveStep({
                    runId,
                    name,
                    index,
                    status: 'failed',
                    // The real counter, not policy.maxAttempts. A non-retryable failure
                    // (the default `retryable` excludes TimeoutError) runs once, and
                    // persisting it as 3 attempts lies to anyone reading the store.
                    attempts: attemptNo,
                    error: message,
                    startedAt,
                    finishedAt: failedAt,
                });
                emit({
                    type: 'step:fail',
                    runId,
                    step: name,
                    index,
                    kind: 'step',
                    attempts: attemptNo,
                    at: failedAt,
                    durationMs: failedAt - startedAt,
                    error: message,
                });
                throw new StepFailedError(name, err);
            }
            // Side effect succeeded. If the run was cancelled while it ran, the
            // cancel wins: do not commit this step as completed.
            await checkCancelled();
            const finishedAt = now();
            try {
                await store.saveStep({
                    runId,
                    name,
                    index,
                    status: 'completed',
                    attempts,
                    result,
                    startedAt,
                    finishedAt,
                });
            }
            catch (persistErr) {
                // Separate a deterministic persistence failure - the result itself is
                // not storable (a Date/Map/bigint), so re-running can never heal it -
                // from a transient one (a crash or power loss before the write landed,
                // which is the honest at-least-once path that re-runs on resume). Only
                // the former is poisoned; a transient failure re-throws so resume
                // re-runs the step.
                let deterministic = false;
                try {
                    assertJsonSafe(result, `step ${name} result`);
                }
                catch {
                    deterministic = true;
                }
                if (!deterministic)
                    throw persistErr;
                // The side effect succeeded but its result can never be durably stored.
                // Recording nothing would let the step re-run its side effect on every
                // resume, forever. Persist a poison marker (without the offending
                // result) so a later resume refuses to re-run it, then fail
                // non-retryably.
                const message = persistErr instanceof Error ? persistErr.message : String(persistErr);
                await store.saveStep({
                    runId,
                    name,
                    index,
                    status: 'poisoned',
                    attempts,
                    error: message,
                    startedAt,
                    finishedAt,
                });
                emit({
                    type: 'step:fail',
                    runId,
                    step: name,
                    index,
                    kind: 'step',
                    attempts,
                    at: finishedAt,
                    durationMs: finishedAt - startedAt,
                    error: message,
                });
                throw new StepFailedError(name, persistErr);
            }
            emit({
                type: 'step:complete',
                runId,
                step: name,
                index,
                kind: 'step',
                attempts,
                at: finishedAt,
                durationMs: finishedAt - startedAt,
            });
            return result;
        };
        const runStep = async (name, fn, opts) => {
            await checkCancelled();
            const index = claimIndex(name);
            return executeStep(name, index, fn, opts);
        };
        let nowSeq = 0;
        let randomSeq = 0;
        let uuidSeq = 0;
        return {
            runId,
            step: runStep,
            async all(name, fns, opts) {
                await checkCancelled();
                // Reserve every child's call position synchronously, in array order,
                // before any of them runs. Replay is deterministic regardless of which
                // child settles first.
                const planned = fns.map((fn, i) => {
                    const childName = `${name}#${i}`;
                    return { childName, fn, index: claimIndex(childName) };
                });
                // allSettled, not all. Promise.all rejects on the first failure, which
                // finalizes the run `failed` while the other children are still
                // executing - they then write `completed` steps into a terminal run.
                // Wait for every child, then rethrow the first failure in array order.
                const settled = await Promise.allSettled(planned.map((p) => executeStep(p.childName, p.index, p.fn, opts)));
                const failure = settled.find((r) => r.status === 'rejected');
                if (failure)
                    throw failure.reason;
                return settled.map((r) => r.value);
            },
            async sleep(name, ms) {
                await checkCancelled();
                const index = claimIndex(name);
                const existing = await store.getStep(runId, name);
                if (existing && existing.status === 'completed')
                    return;
                if (durableTimers) {
                    const wakeAt = existing?.wakeAt ?? now() + ms;
                    if (now() >= wakeAt) {
                        await store.saveStep({
                            runId,
                            name,
                            index,
                            status: 'completed',
                            attempts: 0,
                            wakeAt,
                            startedAt: existing?.startedAt ?? now(),
                            finishedAt: now(),
                        });
                        return;
                    }
                    if (!existing) {
                        await store.saveStep({
                            runId,
                            name,
                            index,
                            status: 'pending',
                            attempts: 0,
                            wakeAt,
                            startedAt: now(),
                        });
                    }
                    throw new PausedError(name);
                }
                // In-process path: block, then mark complete. We deliberately do NOT
                // persist a pending+wakeAt row here. With non-durable timers no
                // supervisor should wake this run, and a stray pending+wakeAt row would
                // make a polling Supervisor/Worker try to resume a run that is still
                // sleeping in-process.
                const startedAt = now();
                await sleepFn(ms);
                await checkCancelled();
                await store.saveStep({
                    runId,
                    name,
                    index,
                    status: 'completed',
                    attempts: 0,
                    startedAt,
                    finishedAt: now(),
                });
            },
            async waitForSignal(name) {
                await checkCancelled();
                const index = claimIndex(name);
                const existing = await store.getStep(runId, name);
                if (existing && existing.status === 'completed') {
                    return existing.result;
                }
                const signal = await store.getSignal(runId, name);
                if (signal) {
                    await store.saveStep({
                        runId,
                        name,
                        index,
                        status: 'completed',
                        attempts: 0,
                        result: signal.value,
                        startedAt: existing?.startedAt ?? now(),
                        finishedAt: now(),
                    });
                    return signal.value;
                }
                if (!existing) {
                    await store.saveStep({
                        runId,
                        name,
                        index,
                        status: 'pending',
                        attempts: 0,
                        startedAt: now(),
                    });
                }
                throw new PausedError(name);
            },
            async llm(name, args) {
                await checkCancelled();
                const index = claimIndex(name);
                if (!provider) {
                    throw new Error('no LLM provider configured; pass one to the Keel constructor');
                }
                const existing = await store.getStep(runId, name);
                if (existing && existing.status === 'completed') {
                    return existing.result;
                }
                const startedAt = now();
                emit({ type: 'step:start', runId, step: name, index, kind: 'llm', attempts: 0, at: startedAt });
                try {
                    const res = await provider.complete({
                        prompt: args.prompt,
                        model: args.model,
                    });
                    const result = {
                        text: res.text,
                        tokensIn: res.tokensIn,
                        tokensOut: res.tokensOut,
                        costUsd: res.costUsd,
                    };
                    await checkCancelled();
                    const finishedAt = now();
                    await store.saveStep({
                        runId,
                        name,
                        index,
                        status: 'completed',
                        attempts: 1,
                        result,
                        tokensIn: res.tokensIn,
                        tokensOut: res.tokensOut,
                        costUsd: res.costUsd,
                        startedAt,
                        finishedAt,
                    });
                    emit({
                        type: 'step:complete',
                        runId,
                        step: name,
                        index,
                        kind: 'llm',
                        attempts: 1,
                        at: finishedAt,
                        durationMs: finishedAt - startedAt,
                    });
                    return result;
                }
                catch (err) {
                    const message = err instanceof Error ? err.message : String(err);
                    const failedAt = now();
                    await store.saveStep({
                        runId,
                        name,
                        index,
                        status: 'failed',
                        attempts: 1,
                        error: message,
                        startedAt,
                        finishedAt: failedAt,
                    });
                    emit({
                        type: 'step:fail',
                        runId,
                        step: name,
                        index,
                        kind: 'llm',
                        attempts: 1,
                        at: failedAt,
                        durationMs: failedAt - startedAt,
                        error: message,
                    });
                    throw new StepFailedError(name, err);
                }
            },
            now(name) {
                const stepName = name ?? `__now#${nowSeq++}`;
                return runStep(stepName, () => now());
            },
            random(name) {
                const stepName = name ?? `__random#${randomSeq++}`;
                return runStep(stepName, () => Math.random());
            },
            uuid(name) {
                const stepName = name ?? `__uuid#${uuidSeq++}`;
                return runStep(stepName, () => randomUUID());
            },
        };
    }
}
