// mongosh --norc --quiet mongodb://127.0.0.1:27017/test --file sort.js
// Collectionless aggregation. All input is generated inside the pipeline.
function pipeline(count, trim) {
  const fields = { $project: { row: 1, rank: 1 } };
  return [
    { $documents: [{ seed: 'x'.repeat(2048) }] },
    { $project: { row: { $range: [0, count] }, seed: 1 } },
    { $unwind: '$row' },
    { $project: { row: 1, rank: { $mod: [{ $multiply: ['$row', 7919] }, 65537] },
      notes: { $concat: ['$seed', { $toString: '$row' }] } } },
    ...(trim ? [fields] : []),
    { $sort: { rank: 1, row: 1 } },
    { $skip: Math.floor(count * 0.9) },
    { $limit: 25 },
    ...(!trim ? [fields] : [])
  ];
}

const output = { mongo: db.version(), shell: version(), platform: process.platform, arch: process.arch, runs: [] };
for (const count of [2000, 8000, 20000]) {
  const cases = [pipeline(count, false), pipeline(count, true)];
  const samples = [];
  for (const stages of cases) {
    const command = { aggregate: 1, pipeline: stages, cursor: {}, allowDiskUse: false };
    const report = db.runCommand({ explain: command, verbosity: 'executionStats' });
    const sort = report.stages.find(stage => stage.$sort);
    const bytes = Number(sort.totalDataSizeSortedBytesEstimate);
    if (sort.usedDisk || !(bytes > 0)) throw Error('Expected an in-memory sort with size estimates');
    samples.push({ bytes, ms: [] });
  }
  let expected;
  for (let pair = -2; pair < 12; pair++) {
    for (const index of (pair % 2 ? [1, 0] : [0, 1])) {
      const start = process.hrtime.bigint();
      const rows = db.aggregate(cases[index], { allowDiskUse: false }).toArray();
      const elapsed = Number(process.hrtime.bigint() - start) / 1e6;
      const result = JSON.stringify(rows);
      if (rows.length !== 25 || (expected && result !== expected)) throw Error('Result mismatch');
      expected = result;
      if (pair >= 0) samples[index].ms.push(Number(elapsed.toFixed(3)));
    }
  }
  output.runs.push({ count, full: samples[0], slim: samples[1] });
}
print(JSON.stringify(output, null, 2));
