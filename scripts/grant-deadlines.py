#!/usr/bin/env python3
"""Fail-closed deadline report; source dates require manual official-NOFO review."""
import argparse
import datetime as dt
import json
from pathlib import Path

def report(data, today):
    seen = set()
    rows = []
    for item in data["opportunities"]:
        key = item["id"]
        if key in seen:
            raise ValueError(f"duplicate opportunity: {key}")
        seen.add(key)
        deadline = dt.date.fromisoformat(item["deadline"])
        days = (deadline - today).days
        rows.append({
            **item,
            "days_remaining": days,
            "urgency": "expired" if days < 0 else "urgent" if days <= 7 else "soon" if days <= 30 else "future",
            "can_submit": False,
            "blocker": "Applicant eligibility, official deadline and required registrations must be independently verified; explicit final approval required",
        })
    return {"generated": today.isoformat(), "opportunities": sorted(rows, key=lambda x: x["days_remaining"])}

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="-")
    args = parser.parse_args()
    data = json.loads(Path("grants/opportunities.json").read_text())
    result = report(data, dt.datetime.now(dt.timezone.utc).date())
    output = json.dumps(result, indent=2) + "\n"
    if args.out == "-":
        print(output, end="")
    else:
        Path(args.out).write_text(output)
    for item in result["opportunities"]:
        print(f'{item["id"]}: {item["days_remaining"]} days ({item["urgency"]}); eligibility {item["eligibility"]}')
