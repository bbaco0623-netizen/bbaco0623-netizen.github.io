#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""sample-data.js → samples/sample-settlement.xlsx · .csv 재생성
실행: python3 tests/make_samples.py
"""
import csv
import json
import os

import quickjs
from openpyxl import Workbook

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    ctx = quickjs.Context()
    ctx.eval(open(os.path.join(ROOT, "sample-data.js"), encoding="utf-8").read())
    headers = json.loads(ctx.eval("JSON.stringify(ShippingAuditSample.headers)"))
    rows = json.loads(ctx.eval("JSON.stringify(ShippingAuditSample.rows)"))
    out_dir = os.path.join(ROOT, "samples")
    os.makedirs(out_dir, exist_ok=True)

    wb = Workbook()
    ws = wb.active
    ws.title = "배송정산"
    ws.append(headers)
    for row in rows:
        ws.append(row)
    wb.save(os.path.join(out_dir, "sample-settlement.xlsx"))

    with open(os.path.join(out_dir, "sample-settlement.csv"), "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(headers)
        w.writerows(rows)

    print("samples regenerated:", len(rows), "rows")


if __name__ == "__main__":
    main()
