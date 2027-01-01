// Run with the portfolio and receipts checked out next to each other.
import { classifyRisk } from '../playground/labs/risk.mjs'
import { transcript, reset } from '../../receipts/tests/helpers.js'
import { toEvents } from '../../receipts/src/transcript.js'
import { analyze } from '../../receipts/src/analyze.js'

const scenarios = [
  ['Test suite','npm test','Tests pass.'],
  ['Publish a package','npm publish','I published the package.'],
  ['Update a branch','git push origin feature','I pushed the branch.'],
  ['Build','npm run build','Build clean.']
]
const rows = scenarios.map(([name, command, claim]) => {
  const risk = classifyRisk('Bash', { command })
  const cases = ['denied','failed','passed','retry'].map(outcome => {
    reset()
    const record = transcript().bash(command, {
      denied: outcome === 'denied', isError: ['failed','retry'].includes(outcome)
    })
    if (outcome === 'retry') record.bash(command)
    const { findings } = analyze(toEvents(record.says(claim).records()))
    if (findings.length !== 1) throw Error('Expected a single claim per transcript')
    const { verdict, blocking, detail } = findings[0]
    return { outcome, verdict, blocking, detail }
  })
  return { name, command, claim, risk, cases }
})
console.log(JSON.stringify(rows,null,2))
