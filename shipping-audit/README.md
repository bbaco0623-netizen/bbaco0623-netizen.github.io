# 스마트스토어 배송비 누수 진단 (`/shipping-audit/`)

- 18호 사업 · 씨드랩 (seed labs) 웹툴 · 배포 URL: https://seedworks.kr/shipping-audit/
- 정산 엑셀(`.xlsx`, `.xls`)·CSV를 **브라우저 안에서만** 읽어 배송비 누수 의심 건을 진단합니다. 파일은 어떤 서버로도 전송되지 않습니다.
- 무료: 총 누수 예상 금액 + 유형별 건수 + 상위 5건 상세(유형별 대표 1건 + 누수 큰 순)
- 샘플 공유 링크: https://seedworks.kr/shipping-audit/?demo=1 (샘플 데이터로 바로 진단된 화면)
- Pro(₩29,000 · 1회 결제): 전체 누수 건 목록 + 엑셀(.xlsx)·CSV 리포트 다운로드 + 분쟁·재청구용 요약표
- Polar 상품: `SmartStore Shipping Audit Pro` (One-time · Fixed price · KRW 29,000)
  - product id `a60c0109-4525-4e07-8490-003730b087b5`
  - License Keys 혜택 `SmartStore Shipping Audit Pro 평생 라이선스 키` — key prefix `SND` → `SND-XXXX-XXXX-XXXX`, benefit id `82068f75-c030-4b12-a099-6727200b7a48`
  - Checkout Link `SmartStore Shipping Audit Pro — 평생 라이선스` (id `af998a5d-1937-484d-836a-fe448570d324`)
    https://buy.polar.sh/polar_cl_lOYCEvkkBgZXqTrMGDjp2XPOr1BxAW5Dnc0pz0eMmch
  - 조직 ID `01436116-c64c-4d31-bbb6-f9d09a9a3d03` (Seedworks)
  - 라이선스 키 검증: `POST https://api.polar.sh/v1/customer-portal/license-keys/validate` `{ key, organization_id, benefit_id }` → `200 { status: 'granted' }` 이면 Pro. 코드: `app.js`의 `POLAR`, `activateLicense()` (14호·16호 확장의 `config.js`·`licensing.js` 패턴)
  - 주의: Polar 상품 생성 화면에서 이름에 `Shipping`이 들어가 "This name suggests physical goods..." 안내가 표시되지만 저장·체크아웃 발급은 정상 진행됨. 디지털 진단 리포트 상품임(실물 배송 없음).

## 파일 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 진단기·요금·진단 항목·FAQ 페이지 (공통 스타일 `/assets/style.css` 사용) |
| `audit-core.js` | 진단 코어(순수 JS, 브라우저 `window.ShippingAuditCore` / Node·QuickJS `module.exports`). 컬럼 자동 매핑, CSV 파서, 헤더 행 탐지, 지역 판별, 4개 룰, CSV 리포트 |
| `sample-data.js` | 원클릭 샘플 데이터(가상 주문 27행 · 26개 주문) |
| `app.js` | 파일 읽기(SheetJS), 매핑 UI, 결과 렌더링, Pro 게이트, Polar 키 검증, 엑셀/CSV 다운로드 |
| `vendor/xlsx.full.min.js` | SheetJS Community Edition 0.20.3 (Apache-2.0) 로컬 사본 — 런타임 외부 CDN 의존 없음 |
| `samples/sample-settlement.xlsx` · `.csv` | 내려받아 업로드 테스트용 샘플 파일(가상 데이터) |
| `privacy.html` | 개인정보처리방침 |
| `tests/run_tests.py` · `tests/test_report.json` | 진단 코어 단위 테스트(55개, Python + QuickJS) |

## 진단 룰 (`audit-core.js` · `analyze()`)

기본 기준(`DEFAULT_PARAMS`, 화면의 "진단 기준 설정"에서 변경 가능):

| 기준 | 기본값 |
| --- | --- |
| 합배송 묶음 기간 | 3일 — 같은 수취인 + 같은 주소(괄호·공백·기호 무시) + 주문일 차이 ≤ N일 |
| 제주 추가배송비 | 3,000원 |
| 도서산간 추가배송비 | 5,000원 (울릉·독도·추자·백령·대청도·소청도·연평·흑산·홍도·가거도·도서산간) |
| 표준 택배비 | 3,000원 — '실제 배송비 지출' 컬럼이 없거나 비었을 때 |
| 무료배송 배송비 비중 기준 | 10% |
| 반품·교환 회수 기준 | 3,000원 |

1. **① 합배송 중복 배송비 (`dup`)**
   - (a) 같은 주문번호에 여러 상품 줄이 있고 각 줄에 배송비가 청구됨 → `과다 청구 = 합계 배송비 − 가장 큰 배송비 1회`
   - (b) 서로 다른 주문번호인데 같은 수취인·같은 주소로 묶음 기간 내 재주문해 배송비가 각각 청구됨 → 같은 공식
   - 실제 배송비 지출 컬럼이 있으면 중복 지출 추정액(`실제 배송비 합 − 최대 1회`)도 계산, `누수 추정액 = max(과다 청구, 중복 지출)`
2. **② 제주·도서산간 추가비 누락 (`remote`)** — 주소 판별 후 `누락 = 기준 추가배송비 − 청구 추가배송비`. 추가배송비가 0이어도 기본 배송비가 `기준 추가비 + 표준 택배비` 이상이면 포함된 것으로 간주.
3. **③ 무료배송 배송비 과다·역마진 (`margin`)** — 고객 배송비(배송비+추가배송비) 0원인 주문에서 `비중 = 실제 배송비 ÷ 상품 결제금액`. 기준 이상이면 `과다분 = 실제 배송비 − 결제금액 × 기준%`. 상품 원가 컬럼이 있고 `결제금액 − 원가 − 실제 배송비 < 0` 이면 '역마진', 원가가 없으면 비중 ≥ 20%를 '역마진 의심'으로 표시.
4. **④ 반품·교환 배송비 미회수 (`return`)** — 반품·교환 여부/사유 컬럼에 `반품`·`교환`(‘없음·정상·해당없음’ 제외)이 있거나 반품·교환배송비 > 0인 주문에서 `미회수 = 회수 기준 − 청구된 반품·교환배송비`.

자동 매핑: `FIELDS`의 동의어 사전으로 헤더를 점수화(정확 일치 100 · 부분 50+) 후 점수 높은 순으로 1컬럼=1필드 배정. 매핑 화면에서 드롭다운으로 직접 바꿀 수 있습니다. 상단에 제목·기간 행이 있는 내보내기 파일은 첫 12행 중 점수가 가장 높은 행을 헤더로 자동 인식하고, `합계`·`총계`·`소계` 행은 건너뜁니다. CSV는 UTF-8(실패 시 EUC-KR)로 디코딩합니다.

## 테스트

```bash
cd shipping-audit
python3 tests/run_tests.py     # 55/55 통과 → tests/test_report.json
```

샘플 데이터 기대 결과: 주문 26건(27행) · 누수 14건 · 총 31,270원
- ① 합배송 3건 9,000원 (같은 주문 2줄 중복 1건, 같은 주소 1일 내 재주문 2건 — 4~5일 차이 재주문은 미탐지)
- ② 도서산간 4건 10,000원 (제주 2건, 울릉 1건, 제주 애월 1건)
- ③ 무료배송 5건 7,770원 (역마진 1건 포함)
- ④ 반품·교환 2건 4,500원 (정상 회수 건 미탐지)

## 배포 후 확인

- https://seedworks.kr/shipping-audit/ → HTTP 200
- 라이선스 키 검증(라이브) — 잘못된 키(예: `SND-0000-0000-0000`)는 `404` → "유효하지 않은 라이선스 키" 안내. 실제 키는 Polar 결제 메일로 발급.
- Pro 상태는 `localStorage['seedworks_shipping_audit_pro_v1']`에 `{ key, activatedAt, source: 'polar', productId }`로 저장.

## 수정할 때

- 가격·체크아웃 링크 변경: `index.html`의 `#polar-checkout` href와 `app.js`의 `POLAR.CHECKOUT_URL`
- 라이선스 검증 ID 변경: `app.js`의 `POLAR.ORGANIZATION_ID` · `POLAR.BENEFIT_ID`
- 진단 기준 기본값: `audit-core.js`의 `DEFAULT_PARAMS` + `index.html`의 기준 입력 기본값(`value=`)을 함께 변경
- 샘플 데이터 변경: `sample-data.js` 수정 후 `tests/make_samples.py`로 `samples/` 파일 재생성, `tests/run_tests.py` 기대값 갱신
