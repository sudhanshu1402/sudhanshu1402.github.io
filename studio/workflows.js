import { Keel } from './keel/runtime.js';
import { defineWorkflow } from './keel/workflow.js';

export function startExample(recipe, failures, emit) {
  if (!['export', 'review'].includes(recipe) || ![0, 1, 2, 3].includes(failures)) {
    throw new RangeError('Unknown sample or failure count');
  }
  const engine = new Keel({
    onEvent(event) {
      if (event.type !== 'step:start') emit(event.step, event.type === 'step:complete' ? 'saved' : 'failed');
    }
  });
  const workflow = defineWorkflow(recipe, async ctx => {
    const rows = await ctx.step('select rows', () => ['A', 'B', 'C']);
    const file = await ctx.step('render CSV', () => {
      if (failures-- > 0) {
        emit('render CSV', 'timeout');
        throw Error('Sample renderer timed out');
      }
      return ['sku', ...rows].join('\n');
    }, { retry: { maxAttempts: 3, baseMs: 350, factor: 2, jitter: false } });
    if (recipe === 'review') {
      const decision = await ctx.waitForSignal('review');
      if (decision !== 'accept') return 'Discarded by reviewer';
    }
    return ctx.step('return file', () => file);
  });
  let waiting;
  return {
    async run() {
      const result = await engine.run(workflow, {});
      if (result.status === 'paused') waiting = result.runId;
      return result;
    },
    async decide(decision) {
      if (!waiting || !['accept', 'reject'].includes(decision)) throw Error('No matching pending review');
      const id = waiting;
      waiting = null;
      return engine.sendSignal(id, 'review', decision);
    }
  };
}
