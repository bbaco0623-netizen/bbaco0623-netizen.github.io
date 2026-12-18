# GitHub Pages 배포용 docs

이 폴더는 Chrome Web Store에 제출하는 **개인정보처리방침 공개 URL**과 제품 안내 랜딩을 담고 있습니다. 정적 HTML만 있어 별도 빌드가 필요 없습니다.

## 배포 방법 (어느 하나)

### 방법 A — 저장소 `/docs` 폴더 (권장, 현재 URL과 일치)
1. 공개 저장소 `bbaco0623-netizen/clova-exporter` 생성.
2. 이 폴더의 파일 전부를 저장소의 `docs/` 폴더로 push (`privacy.html`, `privacy_en.html`, `index.html`, `.nojekyll`).
3. 저장소 Settings → Pages → Source: **Deploy from a branch** → Branch `main` / Folder **`/docs`** → Save.

### 방법 B — 저장소 루트
1. 같은 저장소 루트에 이 폴더의 파일을 그대로 push.
2. Settings → Pages → Branch `main` / `/ (root)`.

## 공개 URL

- 한국어 방침: https://bbaco0623-netizen.github.io/clova-exporter/privacy.html
- English policy: https://bbaco0623-netizen.github.io/clova-exporter/privacy_en.html
- 랜딩: https://bbaco0623-netizen.github.io/clova-exporter/

URL이 바뀌면 `extension/src/config.js`(`PRIVACY_URL`·`PRIVACY_URL_EN`), `store/listing_ko.md`, `store/listing_en.md`, `store/privacy_practices_ko.md`, `store/submission_checklist_ko.md`를 함께 고치고 `scripts/build_zip.py`로 ZIP을 다시 만드세요.

## 확인

배포 후 세 주소가 모두 HTTP 200인지 확인하고, CWS Privacy practices 탭의 개인정보처리방침 URL에 한국어 주소를 넣습니다.
