/** Registers a named workflow. The name is used to resume runs by id later. */
export function defineWorkflow(name, handler, opts = {}) {
    return { name, handler, version: opts.version ?? 1 };
}
