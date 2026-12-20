#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""배송비 누수 진단 코어 단위 테스트 (Python + QuickJS)
실행: python3 tests/run_tests.py  → tests/test_report.json 갱신, 실패 시 exit 1
"""
import json
import os
import sys

import quickjs

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CORE_JS = os.path.join(ROOT, "audit-core.js")
SAMPLE_JS = os.path.join(ROOT, "sample-data.js")

results = []


def check(name, cond, detail=""):
    results.append({"name": name, "ok": bool(cond), "detail": str(detail)[:300]})
    if not cond:
        print("FAIL:", name, "-", detail)


def js(ctx, expr):
    return json.loads(ctx.eval("JSON.stringify(" + expr + ")"))


def main():
    ctx = quickjs.Context()
    ctx.eval(open(CORE_JS, encoding="utf-8").read())
    ctx.eval(open(SAMPLE_JS, encoding="utf-8").read())
    ctx.eval("var C = ShippingAuditCore; var S = ShippingAuditSample;")

    # 1. 숫자 파싱
    check("parseNumber 3,000원", js(ctx, "C.parseNumber('3,000원')") == 3000)
    check("parseNumber ₩29,000", js(ctx, "C.parseNumber('₩29,000')") == 29000)
    check("parseNumber (1,500)", js(ctx, "C.parseNumber('(1,500)')") == -1500)
    check("parseNumber 무료 → null", js(ctx, "C.parseNumber('무료')") is None)
    check("parseNumber 빈값 → null", js(ctx, "C.parseNumber('')") is None)
    check("parseNumber 0", js(ctx, "C.parseNumber('0')") == 0)

    # 2. 날짜
    check("parseDate 2026-12-01 10:12", js(ctx, "C.formatDate(C.parseDate('2026-12-01 10:12'))") == "2026-12-01")
    check("parseDate 2026.12.01", js(ctx, "C.formatDate(C.parseDate('2026.12.01'))") == "2026-12-01")
    check("parseDate 20261201", js(ctx, "C.formatDate(C.parseDate('20261201'))") == "2026-12-01")
    check("parseDate 빈값 → null", js(ctx, "C.parseDate('') === null"))

    # 3. 주소 정규화 (괄호 동/호수 무시)
    check("normalizeAddress 괄호 무시",
          js(ctx, "C.normalizeAddress('서울 송파구 올림픽로 100 (잠실동)') === C.normalizeAddress('서울 송파구 올림픽로 100')"))

    # 4. 샘플 헤더 자동 매핑
    m = js(ctx, "C.autoMapColumns(S.headers)")
    expect_map = {
        "orderNo": 0, "orderDate": 1, "recipient": 2, "address": 3, "product": 4, "quantity": 5,
        "amount": 6, "productCost": 7, "shippingFee": 8, "extraFee": 9, "returnFee": 10,
        "claimType": 11, "shippingCost": 12, "tracking": 13, "courier": -1,
    }
    check("샘플 헤더 자동 매핑", m == expect_map, m)

    # 5. 다른 헤더 이름(스마트스토어 변형) 자동 매핑
    m2 = js(ctx, "C.autoMapColumns(['상품주문번호','결제일시','수령인','도로명주소','상품명','수량','상품금액','배송료','도서산간배송비','교환배송비','반품사유','택배비','운송장번호'])")
    check("변형 헤더 주문번호/주문일시/수취인/주소",
          m2["orderNo"] == 0 and m2["orderDate"] == 1 and m2["recipient"] == 2 and m2["address"] == 3, m2)
    check("변형 헤더 금액/배송비/추가비/반품비/사유/지출",
          m2["amount"] == 6 and m2["shippingFee"] == 7 and m2["extraFee"] == 8 and m2["returnFee"] == 9
          and m2["claimType"] == 10 and m2["shippingCost"] == 11 and m2["tracking"] == 12, m2)

    # 6. CSV 파서
    csv_rows = js(ctx, "C.parseCSV('\\uFEFF주문번호,상품명,금액\\r\\nA-1,\"텀블러, 500ml\",15900\\r\\nA-2,\"따옴표 \"\"강조\"\"\",9900\\r\\n')")
    check("CSV BOM 제거 + 3열 헤더", csv_rows[0] == ["주문번호", "상품명", "금액"], csv_rows[0])
    check("CSV 따옴표 안 쉼표 유지", csv_rows[1][1] == "텀블러, 500ml", csv_rows[1])
    check("CSV 따옴표 이스케이프", csv_rows[2][1] == '따옴표 "강조"', csv_rows[2])

    # 7. 헤더 행 자동 탐지 + 합계행 제외
    matrix = [
        ["2026년 12월 스마트스토어 배송 정산 내역"],
        ["기간: 2026-12-01 ~ 2026-12-15"],
        ["주문번호", "주문일시", "수취인", "배송지", "상품명", "결제금액", "배송비", "추가배송비"],
        ["A-1", "2026-12-01", "홍길동", "서울 어딘가", "상품A", "15,900", "3,000", "0"],
        ["합 계", "", "", "", "", "15,900", "3,000", "0"],
    ]
    t = js(ctx, "C.tableFromMatrix(" + json.dumps(matrix, ensure_ascii=False) + ")")
    check("헤더 행 자동 탐지(3행)", t["headerRowIndex"] == 2, t["headerRowIndex"])
    check("합계행 제외", len(t["rows"]) == 1 and t["rows"][0][0] == "A-1", t["rows"])

    # 8. 지역 판별
    check("지역 제주", js(ctx, "C.detectRegion('제주특별자치도 제주시 연동')")["code"] == "jeju")
    check("지역 서귀포", js(ctx, "C.detectRegion('제주특별자치도 서귀포시 중문로')")["code"] == "jeju")
    check("지역 울릉 도서산간", js(ctx, "C.detectRegion('경북 울릉군 울릉읍')")["code"] == "remote")
    check("지역 백령 도서산간", js(ctx, "C.detectRegion('인천 옹진군 백령면')")["code"] == "remote")
    check("지역 일반", js(ctx, "C.detectRegion('서울 송파구 올림픽로 100')")["code"] == "main")

    # 9. 샘플 데이터 전체 진단
    report = js(ctx, """
      (function(){
        var t = S.toTable();
        var map = C.autoMapColumns(t.headers);
        var recs = C.buildRecords(t, map);
        return C.analyze(recs, C.DEFAULT_PARAMS);
      })()
    """)
    check("샘플 주문(행) 27건", report["rowCount"] == 27, report["rowCount"])
    check("샘플 주문번호 26건", report["orderCount"] == 26, report["orderCount"])
    check("샘플 누수 14건", report["totalFindings"] == 14, report["totalFindings"])
    check("샘플 총 누수 31,270원", report["totalLeak"] == 31270, report["totalLeak"])

    bt = report["byType"]
    check("① 합배송 3건 / 9,000원", bt["dup"]["count"] == 3 and bt["dup"]["amount"] == 9000, bt["dup"])
    check("② 도서산간 4건 / 10,000원", bt["remote"]["count"] == 4 and bt["remote"]["amount"] == 10000, bt["remote"])
    check("③ 무료배송 5건 / 7,770원", bt["margin"]["count"] == 5 and bt["margin"]["amount"] == 7770, bt["margin"])
    check("④ 반품·교환 2건 / 4,500원", bt["return"]["count"] == 2 and bt["return"]["amount"] == 4500, bt["return"])

    got = sorted([(f["type"], "/".join(f["orderNos"]), f["loss"]) for f in report["findings"]])
    expected = sorted([
        ("dup", "20261202-0004", 3000),
        ("dup", "20261201-0001/20261202-0011", 3000),
        ("dup", "20261205-0001/20261206-0001", 3000),
        ("remote", "20261201-0003", 3000),
        ("remote", "20261202-0002", 3000),
        ("remote", "20261206-0002", 3000),
        ("remote", "20261208-0002", 1000),
        ("margin", "20261201-0002", 620),
        ("margin", "20261203-0001", 2010),
        ("margin", "20261203-0002", 1710),
        ("margin", "20261208-0001", 2110),
        ("margin", "20261209-0002", 1320),
        ("return", "20261203-0003", 3000),
        ("return", "20261204-0001", 1500),
    ])
    check("개별 누수 건 목록 일치", got == expected, {"got": got})

    # 경계 사례: 4일/5일 차이 재주문은 묶지 않음, 정상 반품·제주 추가비 청구 건은 미탐지
    flagged = set()
    for f in report["findings"]:
        flagged.update(f["orderNos"])
    for ok_no in ["20261210-0001", "20261204-0002", "20261204-0003", "20261205-0002", "20261206-0003", "20261207-0001", "20261207-0002", "20261209-0001", "20261209-0003"]:
        check("정상 건 미탐지 " + ok_no, ok_no not in flagged)

    # 역마진 판정: 원가 차감 마진이 음수인 20261203-0002
    f_margin = [f for f in report["findings"] if f["orderNos"] == ["20261203-0002"]][0]
    check("역마진 판정", f_margin["severity"] == "역마진", f_margin["severity"])
    # 같은 주문 중복은 과다청구·중복지출 모두 3,000원
    f_dup = [f for f in report["findings"] if f["orderNos"] == ["20261202-0004"]][0]
    check("같은 주문 중복: 과다 3000·지출 3000", f_dup["overcharged"] == 3000 and f_dup["wasted"] == 3000, f_dup)

    # 10. 진단 기준 변경
    r2 = js(ctx, """
      (function(){
        var t = S.toTable(); var recs = C.buildRecords(t, C.autoMapColumns(t.headers));
        var p = Object.assign({}, C.DEFAULT_PARAMS, { combineWindowDays: 0 });
        return C.analyze(recs, p);
      })()
    """)
    check("합배송 기간 0일 → 재주문 묶음 2건 제외(12건/25,270원)", r2["totalFindings"] == 12 and r2["totalLeak"] == 25270, (r2["totalFindings"], r2["totalLeak"]))

    r3 = js(ctx, """
      (function(){
        var t = S.toTable(); var recs = C.buildRecords(t, C.autoMapColumns(t.headers));
        var p = Object.assign({}, C.DEFAULT_PARAMS, { jejuFee: 4000 });
        return C.analyze(recs, p);
      })()
    """)
    # 제주 기준 4,000원: 기존 3건 +1,000원씩, 추가배송비 3,000원만 청구된 서귀포 건(1,000원 부족) 1건 새로 탐지 → 5건 / 14,000원
    check("제주 기준 4,000원 → 도서산간 5건 / 14,000원, 총 35,270원", r3["totalLeak"] == 35270 and r3["byType"]["remote"]["count"] == 5 and r3["byType"]["remote"]["amount"] == 14000, (r3["totalLeak"], r3["byType"]["remote"]))

    r4 = js(ctx, """
      (function(){
        var t = S.toTable(); var recs = C.buildRecords(t, C.autoMapColumns(t.headers));
        var p = Object.assign({}, C.DEFAULT_PARAMS, { returnFeeBasis: 5000 });
        return C.analyze(recs, p);
      })()
    """)
    # 기존 2건(5000, 3500) + 3000원만 청구된 반품·교환 2건(2000씩) 새로 탐지
    check("반품 기준 5,000원 → 4건 / 12,500원", r4["byType"]["return"]["count"] == 4 and r4["byType"]["return"]["amount"] == 12500, r4["byType"]["return"])

    # 11. CSV 리포트
    csv_text = json.loads(ctx.eval("JSON.stringify(C.findingsToCSV(" + json.dumps(report, ensure_ascii=False) + "))"))
    check("CSV BOM 시작", csv_text.startswith("\ufeff"))
    check("CSV 헤더", "유형,판정,요약" in csv_text.replace("\ufeff", ""))
    check("CSV 총계 행", "총계" in csv_text and "31270" in csv_text, csv_text[-160:])
    check("CSV 14건 데이터 행", csv_text.count("\r\n") == 1 + 14 + 2, csv_text.count("\r\n"))

    # 12. 엑셀 수식 주입 방지
    check("수식 주입 방지 (=cmd)", js(ctx, "C.sanitizeExcelText('=cmd|calc')") == "'=cmd|calc")
    check("수식 주입 방지 (-1+1)", js(ctx, "C.sanitizeExcelText('-1+1')") == "'-1+1")
    check("일반 텍스트 유지", js(ctx, "C.sanitizeExcelText('20261201-0001')") == "20261201-0001")

    # 13. 요약 라인
    lines = js(ctx, "C.summaryLines(" + json.dumps(report, ensure_ascii=False) + ")")
    flat = json.dumps(lines, ensure_ascii=False)
    check("요약 라인에 총 누수·기준 포함", "31270" in flat and "합배송 묶음 기간(일)" in flat)

    passed = sum(1 for r in results if r["ok"])
    total = len(results)
    print(f"\n{passed}/{total} passed")
    out = {"passed": passed, "total": total, "ok": passed == total, "results": results}
    with open(os.path.join(ROOT, "tests", "test_report.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    if passed != total:
        sys.exit(1)


if __name__ == "__main__":
    main()
