# GitHub Pages 배포용 docs (16호 — 지도 저장 목록 백업)

이 폴더는 Chrome Web Store에 제출하는 **개인정보처리방침 공개 URL**과 제품 안내 랜딩을 담고 있습니다. 정적 HTML만 있어 별도 빌드가 필요 없습니다.

## 배포 상태 — ✅ 완료 (2026-12-20)

- 배포 위치: 루트 사이트 저장소 `bbaco0623-netizen/bbaco0623-netizen.github.io`의 **`/naver-map-exporter/`** 하위 경로
  - Pages 설정: `main` 브랜치 / `/` (root) 빌드 (기존 루트 사이트와 같은 저장소)
  - 이 폴더의 파일 `index.html`, `privacy.html`, `privacy_en.html`, `.nojekyll`, `README.md`를 `company-projects/naver-map-exporter/docs/`에서 그대로 복사해 push했습니다.
  - 랜딩 `index.html`의 Pro 요금 카드에는 Polar Checkout Link(상품 `Naver Map Exporter Pro`, ₩4,900 단건 결제)가 연결되어 있습니다.

## 공개 URL

- 랜딩: https://seedworks.kr/naver-map-exporter/
- 한국어 방침: https://seedworks.kr/naver-map-exporter/privacy.html
- English policy: https://seedworks.kr/naver-map-exporter/privacy_en.html

## 수정·재배포 방법

1. `company-projects/naver-map-exporter/docs/`의 파일을 고칩니다(원본).
2. `bbaco0623-netizen/bbaco0623-netizen.github.io` 저장소를 clone/pull 해 `naver-map-exporter/`에 같은 파일을 덮어쓰고 commit·push합니다.
3. 1~2분 뒤 위 세 URL이 HTTP 200인지 확인합니다.

URL이 바뀌면 `extension/src/config.js`(`PRIVACY_URL`·`PRIVACY_URL_EN`), `store/listing_ko.md`, `store/listing_en.md`, `store/privacy_practices_ko.md`, `store/submission_checklist_ko.md`를 함께 고치고 `scripts/build_zip.py`로 ZIP을 다시 만드세요.

## 확인

배포 후 세 주소가 모두 HTTP 200인지 확인하고, CWS Privacy practices 탭의 개인정보처리방침 URL에 한국어 주소를 넣습니다.
