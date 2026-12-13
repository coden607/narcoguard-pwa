import datetime as dt
import importlib.util
import unittest

spec = importlib.util.spec_from_file_location("grant_deadlines", "scripts/grant-deadlines.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

class DeadlineTests(unittest.TestCase):
    def test_urgent_and_expired(self):
        data = {"opportunities": [
            {"id": "A", "deadline": "2027-01-01", "eligibility": "unverified"},
            {"id": "B", "deadline": "2026-12-01", "eligibility": "unverified"},
        ]}
        rows = mod.report(data, dt.date(2026, 12, 29))["opportunities"]
        self.assertEqual([r["id"] for r in rows], ["B", "A"])
        self.assertEqual([r["urgency"] for r in rows], ["expired", "urgent"])
        self.assertTrue(all(not r["can_submit"] for r in rows))
    def test_duplicates_rejected(self):
        data = {"opportunities": [{"id": "A", "deadline": "2027-01-01"}] * 2}
        with self.assertRaises(ValueError):
            mod.report(data, dt.date(2026, 12, 29))

if __name__ == "__main__":
    unittest.main()
