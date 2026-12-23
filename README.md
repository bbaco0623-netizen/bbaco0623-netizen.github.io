# 씨드랩 (seed labs) — 루트 사이트

`https://seedworks.kr/` 의 **루트 사이트**입니다.
기존 계산기(`/lotto-calc/…`)는 별도 저장소(`bbaco0623-netizen/lotto-calc`)에 그대로 두고, 이 저장소는 그 계산기들을 묶는 **허브 + 가이드 + 정책 페이지** 역할만 합니다.

- 운영: 씨드랩 (seed labs) · 대표 박효순 · 사업자등록번호 482-17-03056 · 통신판매업신고 제 2026-화성동탄-4731 호 · 이메일 bbaco0623@gmail.com
- 호스팅: GitHub Pages (main 브랜치 / 루트) + 커스텀 도메인 `seedworks.kr` (CNAME, Let's Encrypt, Enforce HTTPS)
- 외부 의존: 없음 (CDN·폰트·라이브러리 0, JS는 문의 주소 표시용 소량)
- 구 주소 `https://bbaco0623-netizen.github.io/...`는 `https://seedworks.kr/...`로 301 리다이렉트됩니다(Chrome 웹 스토어에 제출한 `/clova-exporter/privacy.html` 포함).

---

## 1. 페이지 구성

| 경로 | 역할 | 내용 |
| --- | --- | --- |
| `/` (`index.html`) | 허브 메인 | 계산기 4종 카드, 2026년 주요 기준 표, 가이드 링크, FAQ(구조화 데이터 포함) |
| `/guides/` | 가이드 목록 | 가이드 4편 소개와 읽는 순서 |
| `/guides/insurance-2026.html` | 가이드 01 | 2026년 4대보험료와 월 실수령액 계산법 |
| `/guides/severance-unemployment.html` | 가이드 02 | 퇴직금·실업급여 수급 조건 총정리 |
| `/guides/year-end-tax-2026.html` | 가이드 03 | 연말정산 구조와 절세 우선순위 |
| `/guides/lotto-tax.html` | 가이드 04 | 로또 당첨금 세금, 200만원과 3억원의 의미 |
| `/about.html` | 소개 | 운영 주체, 제작 방식, 편집 원칙, 문의 |
| `/privacy.html` | 개인정보처리방침 | 계산값 처리, 쿠키, Google AdSense·제3자 광고 안내 |
| `/terms.html` | 이용약관 | 면책, 지적재산권, 제휴 링크 고지 |
| `/clova-exporter/` | 14호 제품 랜딩 | 회의록 전체백업(클로바노트 일괄 내보내기) 소개·무료 5개 vs Pro 평생 4,900원·Polar 결제 자리 |
| `/clova-exporter/privacy.html` | 14호 개인정보처리방침 (한국어) | Chrome 웹 스토어 제출 URL |
| `/clova-exporter/privacy_en.html` | 14호 Privacy Policy (English) | 영문 방침 |
| `/naver-map-exporter/` | 16호 제품 랜딩 | 지도 저장 목록 백업(네이버 지도 → CSV·JSON·KML) 소개·무료 vs Pro 4,900원·Polar 결제 링크 |
| `/shipping-audit/` | 18호 진단 도구 | 스마트스토어 배송비 누수 진단 — 정산 엑셀(.xlsx·.csv) 브라우저 로컬 진단, 무료 요약·상위 5건 vs Pro 29,000원(전체 목록·엑셀/CSV 리포트·분쟁·재청구 요약표). 상세는 `shipping-audit/README.md` |
| `/shipping-audit/privacy.html` | 18호 개인정보처리방침 | 파일 로컬 처리·Polar 라이선스 키 검증 고지 |
| `/404.html` | 오류 페이지 | 홈·계산기로 안내 |
| `/robots.txt` | 크롤러 규칙 | 전체 허용 + sitemap |
| `/sitemap.xml` | 사이트맵 | 루트·가이드·정책·`/clova-exporter/` + `/lotto-calc/…` 5개 URL |
| `/ads.txt` | 애드센스 승인 관리 | `google.com, pub-2560972797723654, DIRECT, f08c47fec0942fa0` |
| `/google980e57127e19c755.html` | Search Console 확인 | 루트 도메인 소유권 확인용 |
| `/assets/style.css` | 공통 스타일 | 모든 페이지 공유 (모바일·PC 반응형) |

계산기 본체는 이 저장소에 없습니다. `/lotto-calc/` 아래 경로는 `lotto-calc` 저장소가 제공합니다.

---

## 2. 수정할 때

- **공통 디자인** — `assets/style.css`의 `:root` 변수(색·그림자)를 고치면 모든 페이지에 반영됩니다.
- **기준값(요율·금액)** — 숫자는 `index.html`의 “2026년, 숫자로 먼저 확인할 것” 표와 각 가이드 표에 들어 있습니다. 법령·고시가 바뀌면 **표 → 가이드 본문 → 계산기(`lotto-calc`)** 순서로 함께 고쳐야 숫자가 어긋나지 않습니다.
- **문의 이메일** — `about.html`, `privacy.html`, `terms.html` 끝의 작은 `<script>` 안 `u = ['bbaco0623','gmail','com']` 배열만 바꾸면 됩니다(주소를 그대로 두지 않아 스팸 수집을 줄이는 방식).
- **새 가이드 추가** — `guides/` 안에 파일을 만들고, `guides/index.html` 목록과 `sitemap.xml`에 URL을 추가합니다.
- **14호 Pro 결제 링크** — `index.html`의 `#clovanote-backup` 섹션과 `clova-exporter/index.html` 요금 카드의 `#polar-checkout`에 Polar 체크아웃 링크(`https://buy.polar.sh/polar_cl_d5VVSOmByLd0T6mYmBHUghUWXWMy1rSeaSaQ13mbjN0`, 상품 `Clova Exporter Pro` ₩4,900 단건 결제)가 연결되어 있습니다(2026-12-19, Polar Account Review 승인 완료). 링크를 바꾸려면 두 파일의 같은 `href`만 고치면 됩니다. 14호는 Chrome 웹 스토어에 공개되어 `index.html`의 `#clovanote-backup`과 `clova-exporter/index.html` 히어로에 설치 버튼(`https://chromewebstore.google.com/detail/jndhlceabpgjbildanhmcmjgbjjfgcen`)이 활성화되어 있습니다(2026-12-20, v1.0.1 Polar 연동 버전 검토 제출).
- **18호 배송비 누수 진단** — 파일은 `shipping-audit/` 전체(진단 코어 `audit-core.js`, 화면 `app.js`, 샘플 `sample-data.js`, 로컬 SheetJS `vendor/xlsx.full.min.js`, 테스트 `tests/`). Polar 상품 `SmartStore Shipping Audit Pro`(₩29,000 · 1회 결제 · 라이선스 키 `SND-` · benefit id `82068f75-c030-4b12-a099-6727200b7a48`) · 체크아웃 `https://buy.polar.sh/polar_cl_lOYCEvkkBgZXqTrMGDjp2XPOr1BxAW5Dnc0pz0eMmch`. 메인 `#shipping-audit` 섹션·`shipping-audit/index.html`의 `#polar-checkout`·`app.js`의 `POLAR` 상수를 함께 맞춥니다. 테스트: `cd shipping-audit && python3 tests/run_tests.py`.
- **네이버 개인 광고주 표기** — 메인 페이지를 포함한 모든 페이지 푸터의 `p.biz`에 운영자(성명·연락처·이메일)가 표시되어 있습니다. 광고주 정보와 일치하게 유지하세요.

---

## 3. 애드센스 붙이는 절차

1. `https://adsense.google.com` 에서 사이트 `seedworks.kr` 추가 → 소유권 확인(사이트에 코드 삽입 또는 `ads.txt`).

> **2026-12-17 반영 완료** — 게시자 ID는 `pub-2560972797723654` (`ca-pub-2560972797723654`).
> 이 저장소의 10개 페이지와 `lotto-calc` 저장소의 5개 페이지 `<head>`에
> `<meta name="google-adsense-account" content="ca-pub-2560972797723654">` 와 자동 광고 스크립트를 넣었고,
> 루트에 `ads.txt`를 두었습니다(커밋 `8a278c4` / `lotto-calc` `b5ebbb9`).
> 남은 일: adsense.google.com에 사이트 등록 → 심사 신청 → 승인 후 광고 슬롯 배치(2번).

2. 승인 후 받은 `ca-pub-XXXXXXXXXXXXXXXX` 값을 아래 세 곳에 넣습니다. (게시자 ID는 이미 위 값으로 반영되어 있으니, 슬롯만 추가하면 됩니다.)
   - 모든 페이지 `</head>` 직전에 공통 스크립트:
     ```html
     <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-XXXXXXXXXXXXXXXX" crossorigin="anonymous"></script>
     ```
   - 광고를 넣을 위치(예: 허브 카드 아래, 가이드 본문 중간, 글 끝)에 슬롯:
     ```html
     <ins class="adsbygoogle" style="display:block"
          data-ad-client="ca-pub-XXXXXXXXXXXXXXXX"
          data-ad-slot="0000000000"
          data-ad-format="auto" data-full-width-responsive="true"></ins>
     <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
     ```
3. 루트에 `ads.txt` 추가: `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`
4. 심사 전에는 광고 슬롯을 넣지 않아도 됩니다. 승인 전 광고 코드를 넣으면 빈 영역만 보입니다.

> `github.io` 같은 무료 하위 도메인은 애드센스 승인이 까다로운 경우가 있습니다. 반려되면 도메인 연결을 검토합니다.

---

## 4. 확인 방법

```bash
python3 -m http.server 8000   # 이 폴더에서 실행 후 http://localhost:8000
```

배포 후에는 아래 주소가 200으로 열리는지 확인합니다.

```
https://seedworks.kr/
https://seedworks.kr/guides/
https://seedworks.kr/guides/insurance-2026.html
https://seedworks.kr/guides/severance-unemployment.html
https://seedworks.kr/guides/year-end-tax-2026.html
https://seedworks.kr/guides/lotto-tax.html
https://seedworks.kr/about.html
https://seedworks.kr/privacy.html
https://seedworks.kr/terms.html
https://seedworks.kr/robots.txt
https://seedworks.kr/sitemap.xml
https://seedworks.kr/ads.txt
https://seedworks.kr/clova-exporter/
https://seedworks.kr/clova-exporter/privacy.html
https://seedworks.kr/clova-exporter/privacy_en.html
https://seedworks.kr/shipping-audit/
https://seedworks.kr/shipping-audit/privacy.html
https://seedworks.kr/lotto-calc/
https://seedworks.kr/lotto-calc/sitemap.xml
```

애드센스 코드가 실제로 내려오는지는 페이지 소스에서 `ca-pub-2560972797723654` 를 찾아 확인합니다(페이지마다 메타 1회·스크립트 1회, 총 2회).

---

## 5. 콘텐츠 원칙

- 계산기와 가이드는 **참고용**이며 세무·법률 자문이 아닙니다. 각 페이지 하단에 면책 문구를 둡니다.
- 요율·고시 출처(4대사회보험 정보연계센터, 국민건강보험공단, 고용노동부, 국세청, 국가법령정보센터)를 본문에 적습니다.
- 가이드 숫자와 계산기 결과가 어긋나지 않도록, 예시 값은 계산기 코어로 검산한 값을 씁니다.
- 복권 관련 페이지에는 “복권위원회·동행복권과 무관, 만 19세 미만 구매 불가”를 명시합니다.
