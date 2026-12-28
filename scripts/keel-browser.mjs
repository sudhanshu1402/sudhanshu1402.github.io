// Build the pinned keel checkout first, then pass its directory to this script.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const source = process.argv[2];
const revision = '39265615a6eff0c9cc32707efe6f4d8b2def7ebe';
if (!source || execFileSync('git', ['-C', source, 'rev-parse', 'HEAD']).toString().trim() !== revision) {
  throw new Error('Expected sudhanshu1402/keel at ' + revision);
}
const target = new URL('../studio/keel/', import.meta.url);
for (const entry of ['runtime', 'errors', 'store/memory', 'store/serialize', 'retry', 'workflow']) {
  const module = readFileSync(join(source, 'dist', entry + '.js'), 'utf8')
    .replace("import { randomUUID } from 'node:crypto';", 'const randomUUID = () => globalThis.crypto.randomUUID();')
    .replace(/\/\/# sourceMappingURL=.*/, '').trimEnd();
  if (module.includes("from 'node:")) throw Error('Unexpected Node import');
  writeFileSync(new URL(entry + '.js', target), module + '\n');
}
writeFileSync(new URL('LICENSE.txt', target), readFileSync(join(source, 'LICENSE')));
