"""One-off: correct WBC / platelet rows whose value is on a different scale
than the unit they are labelled with, then recompute normalization, status and
previous_value. Dry run by default; pass --apply to write.

  WBC  labelled 10^3/µL but value >= 1000  -> it is cells/µL: value / 1000
  PLT  labelled 10^3/µL but value < 20     -> it is lakhs/µL: value * 100
"""
# ruff: noqa: E501
import sqlite3
import sys

sys.path.insert(0, ".")
from app.core.clinical_rules import compute_clinical_status  # noqa: E402
from app.core.unit_normalization import normalize  # noqa: E402

apply = "--apply" in sys.argv
db = sqlite3.connect("healthy_dev.db")
db.row_factory = sqlite3.Row
rows = db.execute(
    "select * from lab_results where canonical_code in ('WBC','PLT') order by user_id, canonical_code, collection_date, created_at"
).fetchall()
canon = "10^3/µL"
for r in rows:
    value, unit = r["value"], r["unit"]
    if unit == canon and r["canonical_code"] == "WBC" and value >= 1000:
        value = round(value / 1000, 4)
    elif unit == canon and r["canonical_code"] == "PLT" and value < 20:
        value = round(value * 100, 4)
    n = normalize(r["canonical_code"], value, unit)
    st = compute_clinical_status(n.value, r["reference_low"], r["reference_high"]) if unit == canon else compute_clinical_status(value, r["reference_low"], r["reference_high"])
    print(f'{r["canonical_code"]} {r["collection_date"]} {r["value"]} {unit} -> {value} (norm {n.value} {n.unit}) {r["status_direction"]} -> {st.direction}')
    if apply:
        db.execute(
            "update lab_results set value=?, normalized_value=?, normalized_unit=?, status_direction=?, status_severity=?, status_label=? where id=?",
            (value, n.value, n.unit, st.direction, st.severity, st.label, r["id"]),
        )
if apply:
    prev = {}
    for r in db.execute("select id,user_id,canonical_code,collection_date,value from lab_results where canonical_code in ('WBC','PLT') order by user_id, canonical_code, collection_date, created_at"):
        k = (r["user_id"], r["canonical_code"])
        p = prev.get(k)
        db.execute("update lab_results set previous_value=?, previous_collection_date=? where id=?", (None if not p else p[0], None if not p else p[1], r["id"]))
        prev[k] = (r["value"], r["collection_date"])
    db.commit()
    print("applied")
