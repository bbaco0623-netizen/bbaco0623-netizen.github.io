/* FanTone — deployment config.
 * 배포할 때 이 파일 하나만 수정하면 됩니다.
 *
 *   API_BASE              : Cloudflare Worker 주소 (예: "https://fantone-api.seedworks.workers.dev").
 *                           비워 두면 100% 브라우저 로컬 데모 엔진으로 동작합니다.
 *   POLAR_CREDIT_URL      : Polar 체크아웃 링크 — 크레딧 팩 50회 $1.99
 *   POLAR_MONTHLY_URL     : Polar 체크아웃/구독 링크 — Pro 월 구독 $2.99/월
 *   (비워 두면 업그레이드 모달이 "Polar 연결 준비 중" 상태로 표시됩니다.)
 */
window.FANTONE_CONFIG = {
  API_BASE: "",
  POLAR_CREDIT_URL: "",
  POLAR_MONTHLY_URL: "",
  SITE_URL: "https://seedworks.kr/fantone/",
  DAILY_FREE_LIMIT: 3,
  CONTACT_EMAIL: "bbaco0623@gmail.com"
};
