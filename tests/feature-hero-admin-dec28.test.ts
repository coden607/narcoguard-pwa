import { strict as assert } from "node:assert"
import { test } from "node:test"
import { isHeroAdmin, heroAdminEmails } from "../lib/hero-admin"

test("hero admin defaults to owner account, case/space-insensitive", () => {
  assert.equal(isHeroAdmin("coden607@gmail.com", {}), true)
  assert.equal(isHeroAdmin(" Coden607@Gmail.com ", {}), true)
  assert.equal(isHeroAdmin("someone@example.com", {}), false)
  assert.equal(isHeroAdmin(null, {}), false)
  assert.deepEqual(heroAdminEmails({ HERO_ADMIN_EMAILS: "a@example.com, B@example.com" }), ["a@example.com", "b@example.com"])
  assert.equal(isHeroAdmin("coden607@gmail.com", { HERO_ADMIN_EMAILS: "a@example.com" }), false)
})
