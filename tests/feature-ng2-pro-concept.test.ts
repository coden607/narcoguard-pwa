import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const fund = readFileSync("app/fund/page.tsx", "utf8")

test("the fund page names the three NG2 Pro concept features as planned, not shipping", () => {
  assert.match(fund, /NG2 Pro watch concept/)
  assert.match(fund, /Concept only — none of this exists yet/)
  assert.match(fund, /Self-winding crown \(planned\)/)
  assert.match(fund, /auto-winds to charge the watch in a battery emergency/)
  assert.match(fund, /A phone in the watch \(planned\)/)
  assert.match(fund, /double as a phone with an eSIM/)
  assert.match(fund, /Body-heat charging \(planned\)/)
  assert.match(fund, /Thermoelectric harvesting.*turn body heat into energy/)
  assert.match(fund, /not built hardware, not tested, and not medically validated/)
  assert.match(fund, /A donation does not buy a device/)
})

test("the NG2 Pro section never claims the features exist or work", () => {
  const section = fund.slice(fund.indexOf("ng2-pro-concept"))
  assert.doesNotMatch(section, /the watch (charges|harvests|places calls)/i)
  assert.doesNotMatch(section, /already (built|tested|working)/i)
  assert.match(section, /not medically validated/i)
  assert.doesNotMatch(section, /automatically (call|contact|notify)/i)
})
