#!/usr/bin/env python3
"""Build compact static JSON data for ratiosingularis.com from /home/bde/solves/index.json."""

from __future__ import annotations

import json
import pathlib
import sys
from collections import Counter
from datetime import datetime, timezone

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "site" / "data"
SOLVES_INDEX = pathlib.Path("/home/bde/solves/index.json")
ERDOS114_COMMITMENT = pathlib.Path("/home/bde/erdos-114-lean/COMMITMENT.json")


def classify_family(problem_id: str) -> str:
    pid = problem_id or ""
    if pid.startswith("mo-"):
        return "MathOverflow"
    if pid.startswith("arxiv-"):
        return "arXiv"
    if pid.startswith("oeis-") or pid.startswith("OEIS") or pid.startswith("Oeis"):
        return "OEIS"
    if pid.startswith("Erdos") or pid.startswith("erdos"):
        return "Erdős"
    if pid.startswith("mse-"):
        return "MathStackExchange"
    if pid.startswith(("opg-", "wp-", "aist-")):
        return "Open / Prize"
    return "Other"


def main() -> int:
    if not SOLVES_INDEX.exists():
        print(f"Missing {SOLVES_INDEX}", file=sys.stderr)
        return 1

    with SOLVES_INDEX.open("r", encoding="utf-8") as f:
        raw = json.load(f)

    problems = raw.get("problems", [])
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    fam_counts: Counter[str] = Counter()
    fam_proofs: Counter[str] = Counter()
    fam_disproofs: Counter[str] = Counter()
    fam_points: Counter[str] = Counter()
    model_counts: Counter[str] = Counter()
    model_points: Counter[str] = Counter()
    daily_counts: Counter[str] = Counter()

    compact = []
    total_points = 0
    max_points = 0
    proofs_total = 0
    disproofs_total = 0

    for p in problems:
        pid = str(p.get("problem_id", ""))
        title = str(p.get("title") or pid)
        pol = str(p.get("polarity") or "proof")
        pts = int(p.get("points") or 0)
        model = str(p.get("model") or "unlabeled")
        merged = str(p.get("merged_at") or "")
        day = merged[:10] if len(merged) >= 10 else ""
        pr_url = p.get("pr_url") or ""
        pr_num = p.get("pr_number")
        files = p.get("files") or []
        first_file = files[0].get("path", "") if files and isinstance(files[0], dict) else ""

        fam = classify_family(pid)
        fam_counts[fam] += 1
        fam_points[fam] += pts
        if pol == "disproof":
            fam_disproofs[fam] += 1
            disproofs_total += 1
        else:
            fam_proofs[fam] += 1
            proofs_total += 1

        model_counts[model] += 1
        model_points[model] += pts
        if day:
            daily_counts[day] += 1

        total_points += pts
        if pts > max_points:
            max_points = pts

        compact.append(
            {
                "id": pid,
                "t": title[:120],
                "f": fam,
                "p": "d" if pol == "disproof" else "p",
                "pts": pts,
                "m": model if model != "unlabeled" else "",
                "d": day,
                "pr": pr_num or 0,
                "u": pr_url,
                "lf": first_file,
            }
        )

    # Sort newest date first, then highest points, then ID
    compact.sort(key=lambda r: (r["d"], r["pts"], r["id"]), reverse=True)

    erdos114 = {}
    if ERDOS114_COMMITMENT.exists():
        try:
            with ERDOS114_COMMITMENT.open("r", encoding="utf-8") as f:
                c = json.load(f)
            closing = c.get("closing_waves_8_to_19", {})
            base = c.get("open_math_agents_base", {})
            erdos114 = {
                "theorem_id": c.get("theorem_id"),
                "total_lean_files": closing.get("total_lean_files"),
                "reductions": closing.get("reductions"),
                "proofs": closing.get("proofs"),
                "merged_files_on_base": base.get("merged_erdos114_files_on_base"),
                "merged_prs": base.get("merged_erdos114_prs_by_bigdegenenergy"),
                "commit_timestamp_utc": c.get("private_backup_git", {}).get("commit_timestamp_utc"),
                "commit_sha1": c.get("private_backup_git", {}).get("commit_sha1"),
            }
        except Exception as e:
            print(f"Warning: could not parse {ERDOS114_COMMITMENT}: {e}", file=sys.stderr)

    fam_order = [k for k, _ in fam_counts.most_common()]
    families = [
        {
            "name": k,
            "count": fam_counts[k],
            "proofs": fam_proofs[k],
            "disproofs": fam_disproofs[k],
            "points": fam_points[k],
        }
        for k in fam_order
    ]

    models = [
        {
            "name": k,
            "count": model_counts[k],
            "points": model_points[k],
        }
        for k, _ in model_counts.most_common()
        if k != "unlabeled"
    ]
    unlabeled_count = model_counts.get("unlabeled", 0)
    if unlabeled_count:
        models.append(
            {
                "name": "unlabeled / tree",
                "count": unlabeled_count,
                "points": model_points.get("unlabeled", 0),
            }
        )

    daily = [{"date": d, "count": daily_counts[d]} for d in sorted(daily_counts.keys())]

    stats = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source_fetched_at": raw.get("fetched_at"),
        "source_handle": raw.get("handle"),
        "upstream": raw.get("upstream"),
        "lean_version": "v4.33.1",
        "axioms": ["propext", "Classical.choice", "Quot.sound"],
        "total_solves": len(problems),
        "proofs": proofs_total,
        "disproofs": disproofs_total,
        "total_points": total_points,
        "avg_points": round(total_points / len(problems), 1) if problems else 0.0,
        "max_points": max_points,
        "families": families,
        "models": models,
        "daily": daily,
        "erdos114": erdos114,
    }

    (OUT_DIR / "stats.json").write_text(json.dumps(stats, separators=(",", ":")), encoding="utf-8")
    (OUT_DIR / "proofs.json").write_text(json.dumps(compact, separators=(",", ":")), encoding="utf-8")

    print(
        f"Wrote {OUT_DIR / 'stats.json'} ({(OUT_DIR / 'stats.json').stat().st_size} bytes) "
        f"and {OUT_DIR / 'proofs.json'} ({len(compact)} rows, {(OUT_DIR / 'proofs.json').stat().st_size} bytes)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
