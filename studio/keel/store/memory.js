import { assertJsonSafe } from './serialize.js';
const stepKey = (runId, name) => `${runId}::${name}`;
// Deep copy so callers never share nested references with stored records. A
// workflow that mutates a value it got back from the store (or one it passed
// in) must not corrupt durable state, matching how the file/sqlite stores
// behave after a JSON round-trip.
const clone = (v) => structuredClone(v);
/**
 * In-memory store. The default for development and tests; not durable across
 * restarts. Implements `ConcurrentStore` so multiple `Worker`s in one process
 * can fan out over runs safely (claim/CAS bodies run synchronously, so they
 * are atomic with respect to other pending promises).
 */
export class MemoryStore {
    runs = new Map();
    steps = new Map();
    signals = new Map();
    async createRun(run) {
        assertJsonSafe(run.input, `run ${run.id} input`);
        if (run.output !== undefined)
            assertJsonSafe(run.output, `run ${run.id} output`);
        this.runs.set(run.id, clone(run));
    }
    async getRun(id) {
        const run = this.runs.get(id);
        return run ? clone(run) : undefined;
    }
    async updateRun(id, patch) {
        const existing = this.runs.get(id);
        if (!existing)
            throw new Error(`run ${id} not found`);
        if (patch.output !== undefined)
            assertJsonSafe(patch.output, `run ${id} output`);
        // Matches SqliteStore: any write moves the version, so a stale
        // updateRunCAS fails rather than overwriting this one.
        const version = 'version' in patch ? patch.version : (existing.version ?? 0) + 1;
        this.runs.set(id, clone({ ...existing, ...patch, version }));
    }
    async getStep(runId, name) {
        const step = this.steps.get(stepKey(runId, name));
        return step ? clone(step) : undefined;
    }
    async saveStep(step) {
        if (step.result !== undefined) {
            assertJsonSafe(step.result, `step ${step.name} result`);
        }
        this.steps.set(stepKey(step.runId, step.name), clone(step));
    }
    async listRuns() {
        return [...this.runs.values()].map((r) => clone(r));
    }
    async listSteps(runId) {
        return [...this.steps.values()]
            .filter((s) => s.runId === runId)
            .map((s) => clone(s));
    }
    async getReadySteps(beforeMs) {
        return [...this.steps.values()]
            .filter((s) => s.status === 'pending' &&
            s.wakeAt !== undefined &&
            s.wakeAt <= beforeMs)
            .map((s) => ({ runId: s.runId, name: s.name, wakeAt: s.wakeAt }));
    }
    async saveSignal(signal) {
        assertJsonSafe(signal.value, `signal ${signal.name} value`);
        this.signals.set(stepKey(signal.runId, signal.name), clone(signal));
    }
    async getSignal(runId, name) {
        const s = this.signals.get(stepKey(runId, name));
        return s ? clone(s) : undefined;
    }
    // The bodies below run to completion without awaiting, so a check-then-set is
    // atomic relative to other in-flight promises in the same process.
    async claimRun(runId, workerId, leaseMs, now) {
        const run = this.runs.get(runId);
        if (!run)
            return false;
        const held = run.leaseExpiresAt !== undefined &&
            run.leaseExpiresAt > now &&
            run.leaseOwner !== workerId;
        if (held)
            return false;
        this.runs.set(runId, {
            ...run,
            leaseOwner: workerId,
            leaseExpiresAt: now + leaseMs,
            version: (run.version ?? 0) + 1,
        });
        return true;
    }
    async releaseClaim(runId, workerId) {
        const run = this.runs.get(runId);
        if (!run || run.leaseOwner !== workerId)
            return;
        this.runs.set(runId, {
            ...run,
            leaseOwner: undefined,
            leaseExpiresAt: undefined,
            version: (run.version ?? 0) + 1,
        });
    }
    async updateRunCAS(id, patch, expectedVersion) {
        const run = this.runs.get(id);
        if (!run || (run.version ?? 0) !== expectedVersion)
            return false;
        this.runs.set(id, {
            ...run,
            ...patch,
            version: expectedVersion + 1,
        });
        return true;
    }
}
