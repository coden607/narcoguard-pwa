import { test } from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"

test("the proposed ratification process defines the vote before it can begin", async () => {
  const source = await readFile(new URL("../docs/governance/RATIFICATION-PROCESS.md", import.meta.url), "utf8")
  assert.match(source, /PROPOSED — NOT YET ADOPTED/)
  assert.match(source, /No vote has taken place/)
  for (const requirement of [
    /at least 30 days/,
    /14-day cooling-off/,
    /at least \*\*25 Support\*\*/i,
    /2 to 1/,
    /One voice per person/,
    /Independent rights review/,
    /A vote cannot authorize a rights violation/,
    /does \*\*not\*\* change emergency behavior/,
  ]) {
    assert.match(source, requirement)
  }
})

test("the constitution draft keeps the amendment visibly proposed, never adopted silently", async () => {
  const source = await readFile(new URL("../docs/governance/CONSTITUTION.md", import.meta.url), "utf8")
  assert.match(source, /## 2A\. Privacy guarantees \(PROPOSED AMENDMENT — NOT YET ADOPTED\)/)
  assert.match(source, /0\.4 draft \(proposed December 5, 2026\)/)
  assert.match(source, /FOUNDING DRAFT — NOT YET RATIFIED/)
})
