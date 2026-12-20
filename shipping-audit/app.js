/*!
 * 스마트스토어 배송비 누수 진단 — 화면 스크립트 (app.js)
 * - 엑셀/CSV 읽기(SheetJS, 로컬), 컬럼 매핑, 진단 결과 렌더링, Pro 잠금/라이선스 키 검증(Polar), 리포트 다운로드
 * - 업로드한 파일은 어떤 서버로도 보내지 않습니다. 외부 요청은 Polar 라이선스 키 검증 1종뿐입니다.
 */
(function () {
  'use strict';

  var C = window.ShippingAuditCore;
  var S = window.ShippingAuditSample;
  var XLSX = window.XLSX;

  /* Polar — SmartStore Shipping Audit Pro (₩29,000, One-time, License Keys SND-) */
  var POLAR = {
    CHECKOUT_URL: 'https://buy.polar.sh/polar_cl_lOYCEvkkBgZXqTrMGDjp2XPOr1BxAW5Dnc0pz0eMmch',
    API_BASE: 'https://api.polar.sh',
    ORGANIZATION_ID: '01436116-c64c-4d31-bbb6-f9d09a9a3d03',
    BENEFIT_ID: '82068f75-c030-4b12-a099-6727200b7a48',
    PRODUCT_ID: 'a60c0109-4525-4e07-8490-003730b087b5',
    PRICE_KRW: 29000
  };

  var PRO_KEY = 'seedworks_shipping_audit_pro_v1';
  var PREVIEW_LIMIT = 5;

  var state = {
    table: null,
    mapping: null,
    report: null,
    fileName: '',
    source: '',   // 'upload' | 'sample'
    pro: null,
    filter: 'all',
    flash: '',
    busy: false
  };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function won(n) { return '₩' + C.formatWon(n); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function ymd() {
    var d = new Date();
    return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate());
  }

  /* ── 진단 기준 입력 ─────────────────────────────────────────── */
  function numInput(id, fallback, min, max) {
    var el = $(id);
    var v = el ? Number(el.value) : NaN;
    if (!isFinite(v) || el.value === '') v = fallback;
    if (v < min) v = min;
    if (v > max) v = max;
    return v;
  }
  function readParams() {
    return {
      combineWindowDays: numInput('p-combine', C.DEFAULT_PARAMS.combineWindowDays, 0, 30),
      jejuFee: numInput('p-jeju', C.DEFAULT_PARAMS.jejuFee, 0, 50000),
      remoteFee: numInput('p-remote', C.DEFAULT_PARAMS.remoteFee, 0, 50000),
      standardCourierFee: numInput('p-courier', C.DEFAULT_PARAMS.standardCourierFee, 0, 50000),
      freeShippingRatioPct: numInput('p-ratio', C.DEFAULT_PARAMS.freeShippingRatioPct, 0, 100),
      returnFeeBasis: numInput('p-return', C.DEFAULT_PARAMS.returnFeeBasis, 0, 50000)
    };
  }

  /* ── Pro 상태 (localStorage) ────────────────────────────────── */
  function loadPro() {
    try {
      var raw = localStorage.getItem(PRO_KEY);
      if (!raw) return;
      var p = JSON.parse(raw);
      if (p && p.key) state.pro = p;
    } catch (e) { /* 저장소를 못 쓰는 환경이면 무료로 동작 */ }
  }
  function savePro(key) {
    state.pro = { key: key, activatedAt: new Date().toISOString(), source: 'polar', productId: POLAR.PRODUCT_ID };
    try { localStorage.setItem(PRO_KEY, JSON.stringify(state.pro)); } catch (e) { /* ignore */ }
  }
  function clearPro() {
    state.pro = null;
    try { localStorage.removeItem(PRO_KEY); } catch (e) { /* ignore */ }
  }
  function isPro() { return !!(state.pro && state.pro.key); }

  /* ── 파일 읽기 ──────────────────────────────────────────────── */
  function decodeBuffer(buf) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch (e) {
      try { return new TextDecoder('euc-kr').decode(buf); }
      catch (e2) { return new TextDecoder('utf-8').decode(buf); }
    }
  }

  function setFileMeta(text) { $('file-meta').innerHTML = text; }

  function showLoadError(msg) {
    setFileMeta('<span style="color:#a12a1c;font-weight:700">' + esc(msg) + '</span>');
  }

  function matrixToTable(matrix) { return C.tableFromMatrix(matrix); }

  function loadFile(file) {
    if (!file || state.busy) return;
    state.busy = true;
    setFileMeta('파일을 읽는 중…');
    var lower = String(file.name || '').toLowerCase();
    if (!/\.(xlsx|xls|csv|tsv)$/.test(lower)) {
      state.busy = false;
      showLoadError('지원하지 않는 형식입니다. .xlsx · .xls · .csv 파일을 올려 주세요.');
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      state.busy = false;
      showLoadError('30MB가 넘는 파일은 한 번에 열기 어렵습니다. 기간을 나눠 내보내 주세요.');
      return;
    }
    file.arrayBuffer().then(function (buf) {
      var table = null;
      if (/\.(csv|tsv)$/.test(lower)) {
        table = matrixToTable(C.parseCSV(decodeBuffer(buf)));
      } else {
        if (!XLSX) throw new Error('엑셀 라이브러리를 불러오지 못했습니다.');
        var wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: true });
        if (!wb.SheetNames || !wb.SheetNames.length) throw new Error('시트가 없습니다.');
        var ws = wb.Sheets[wb.SheetNames[0]];
        var matrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: false });
        table = matrixToTable(matrix);
      }
      if (!table || !table.rows.length || !table.headers.length) throw new Error('읽을 수 있는 행이 없습니다.');
      state.table = table;
      state.fileName = file.name;
      state.source = 'upload';
      state.flash = '';
      setupMapping(false);
    }).catch(function (err) {
      console.error(err);
      showLoadError('파일을 읽지 못했습니다. ' + (err && err.message ? err.message : '다른 파일로 다시 시도해 주세요.'));
    }).then(function () { state.busy = false; });
  }

  function loadSample() {
    state.table = S.toTable();
    state.fileName = S.name;
    state.source = 'sample';
    state.flash = '';
    setupMapping(true);
  }

  /* ── 매핑 화면 ──────────────────────────────────────────────── */
  function setupMapping(autoRun) {
    state.mapping = C.autoMapColumns(state.table.headers);
    state.filter = 'all';
    renderMapping();
    renderPreview();
    $('mapping-card').classList.remove('hidden');
    var res = $('results');
    res.classList.add('hidden');
    res.innerHTML = '';
    state.report = null;
    setFileMeta('<b>' + esc(state.fileName) + '</b> · ' + state.table.rows.length + '행 · ' + state.table.headers.length + '열' + (state.source === 'sample' ? ' · 가상의 샘플 데이터' : ''));
    if (autoRun) {
      runAnalysis(true);
    } else {
      try { $('mapping-card').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* ignore */ }
    }
  }

  function renderMapping() {
    var html = '';
    C.FIELDS.forEach(function (f) {
      var col = state.mapping[f.key];
      var cls = col >= 0 ? 'is-mapped' : 'is-off';
      html += '<label class="map-item ' + cls + '"><span>' + esc(f.label) + (f.hint ? ' <em>' + esc(f.hint) + '</em>' : '') + '</span>';
      html += '<select data-field="' + f.key + '" aria-label="' + esc(f.label) + '에 해당하는 컬럼">';
      html += '<option value="-1">— 사용 안 함 —</option>';
      state.table.headers.forEach(function (h, i) {
        html += '<option value="' + i + '"' + (i === col ? ' selected' : '') + '>' + esc(h) + '</option>';
      });
      html += '</select></label>';
    });
    $('map-grid').innerHTML = html;
    updateMapMeta();
  }

  function updateMapMeta() {
    var m = state.mapping;
    var missing = [];
    if (m.address < 0 && m.extraFee < 0) missing.push('② 제주·도서산간(배송지 주소 없음)');
    if (m.amount < 0) missing.push('③ 무료배송(결제금액 없음)');
    if (m.claimType < 0 && m.returnFee < 0) missing.push('④ 반품·교환(반품/교환 여부·배송비 컬럼 없음)');
    var mappedCount = C.FIELDS.filter(function (f) { return m[f.key] >= 0; }).length;
    var txt = mappedCount + '개 컬럼 매핑됨';
    if (missing.length) txt += ' · 건너뛰는 진단: ' + missing.join(', ');
    $('map-meta').textContent = txt;
  }

  function renderPreview() {
    var cols = C.FIELDS.filter(function (f) { return state.mapping[f.key] >= 0; });
    if (!cols.length) {
      $('preview-table').innerHTML = '<p class="small muted" style="padding:10px;margin:0">매핑된 컬럼이 없습니다.</p>';
      return;
    }
    var html = '<table class="sa-table"><thead><tr>';
    cols.forEach(function (f) { html += '<th>' + esc(f.label) + '</th>'; });
    html += '</tr></thead><tbody>';
    state.table.rows.slice(0, 5).forEach(function (row) {
      html += '<tr>';
      cols.forEach(function (f) {
        var v = row[state.mapping[f.key]];
        if (v instanceof Date) v = C.formatDate(v);
        html += '<td>' + esc(C.cleanText(v)) + '</td>';
      });
      html += '</tr>';
    });
    html += '</tbody></table>';
    $('preview-table').innerHTML = html;
  }

  /* ── 진단 실행 ──────────────────────────────────────────────── */
  function runAnalysis(fromLoad) {
    if (!state.table) return;
    var records = C.buildRecords(state.table, state.mapping);
    if (!records.length) {
      setFileMeta('<span style="color:#a12a1c;font-weight:700">매핑된 컬럼에서 읽을 수 있는 행이 없습니다. 컬럼 매핑을 확인해 주세요.</span>');
      return;
    }
    state.report = C.analyze(records, readParams());
    state.report.sourceName = state.source === 'sample' ? '샘플 데이터 (가상 주문)' : state.fileName;
    state.filter = 'all';
    state.flash = '';
    renderResults();
    if (!fromLoad || state.source === 'sample') {
      try { $('results').scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* ignore */ }
    }
  }

  function recalc() {
    if (!state.table || !state.mapping || !state.report) return;
    var records = C.buildRecords(state.table, state.mapping);
    if (!records.length) return;
    state.report = C.analyze(records, readParams());
    state.report.sourceName = state.source === 'sample' ? '샘플 데이터 (가상 주문)' : state.fileName;
    if (state.filter !== 'all' && !(state.report.byType[state.filter] && state.report.byType[state.filter].count > 0)) state.filter = 'all';
    renderResults();
  }

  /* ── 결과 렌더링 ────────────────────────────────────────────── */
  function criteriaSummary(p) {
    return '합배송 ' + p.combineWindowDays + '일 · 제주 ' + C.formatWon(p.jejuFee) + '원 · 도서산간 ' + C.formatWon(p.remoteFee) +
      '원 · 표준 택배비 ' + C.formatWon(p.standardCourierFee) + '원 · 무료배송 비중 ' + p.freeShippingRatioPct + '% · 반품 회수 ' + C.formatWon(p.returnFeeBasis) + '원';
  }

  function summaryHtml(r) {
    var html = '<div class="res-summary">';
    html += '<span class="res-label">총 누수 예상 금액</span>';
    html += '<strong class="res-total" id="leak-total">' + won(r.totalLeak) + '</strong>';
    html += '<span class="res-sub">진단한 주문 <b>' + r.orderCount + '건</b>(' + r.rowCount + '행) · 누수 <b>' + r.totalFindings + '건</b> · 연루 주문 <b>' + r.flaggedOrderCount + '건</b>' + (r.totalAmount ? ' · 진단 주문 결제액 ' + won(r.totalAmount) : '') + '</span>';
    html += '<div class="type-cards">';
    r.typeOrder.forEach(function (t) {
      var meta = r.typeMeta[t];
      var b = r.byType[t];
      html += '<div class="tcard"><span class="tlabel">' + meta.icon + ' ' + esc(meta.label) + '</span><span class="tcount">' + b.count + '건</span><span class="tamount">' + won(b.amount) + '</span></div>';
    });
    html += '</div>';
    html += '<p class="small" style="color:#c7d4e4;margin:12px 0 0;line-height:1.6">진단 대상: ' + esc(r.sourceName || '') + '<br>기준: ' + esc(criteriaSummary(r.params)) + '</p>';
    html += '</div>';
    return html;
  }

  function sevHot(sev) {
    return sev === '역마진' || sev === '회수 누락' || sev === '미청구' || sev === '역마진 의심';
  }

  function findingCard(f, full) {
    var html = '<article class="finding">';
    html += '<div class="f-top"><span class="tbadge ' + f.type + '">' + f.icon + ' ' + esc(f.typeLabel) + '</span>';
    html += '<span class="sevbadge' + (sevHot(f.severity) ? ' hot' : '') + '">' + esc(f.severity) + '</span>';
    html += '<span class="f-loss">' + won(f.loss) + '</span></div>';
    html += '<div class="f-title">' + esc(f.title) + '</div>';
    html += '<div class="f-orders">' + esc(f.id) + ' · 주문번호 ' + esc((f.orderNos || []).join(' / ')) + (f.date ? ' · ' + esc(f.date) : '') + '</div>';
    html += '<p class="f-basis">' + esc(f.basisText) + '</p>';
    html += '<p class="f-action"><b>권장 조치</b> ' + esc(f.action) + '</p>';
    if (full) {
      html += '<dl class="f-extra">';
      html += '<div><dt>수취인</dt><dd>' + esc(f.recipient || '-') + '</dd></div>';
      html += '<div><dt>상품</dt><dd>' + esc(f.product || '-') + '</dd></div>';
      html += '<div style="grid-column:1/-1"><dt>배송지</dt><dd>' + esc(f.address || '-') + '</dd></div>';
      html += '</dl>';
    }
    html += '</article>';
    return html;
  }

  function proGateHtml(r) {
    return '<div class="pro-gate" id="pro-gate">' +
      '<div>' +
        '<span class="pill-pro">PRO · ₩29,000 1회 결제</span>' +
        '<h3>전체 ' + r.totalFindings + '건 목록 · 분쟁/재청구 요약표 · 엑셀·CSV 리포트</h3>' +
        '<ul class="checklist">' +
          '<li>누수 ' + r.totalFindings + '건 전체 상세 — 수취인·주소·계산 근거·권장 조치</li>' +
          '<li>분쟁·재청구용 요약표 — 주문번호·금액·조치를 한 표로</li>' +
          '<li>엑셀(.xlsx) 리포트 3시트 + CSV 다운로드</li>' +
        '</ul>' +
        '<a class="act act-gold wide" id="polar-checkout-inline" href="' + POLAR.CHECKOUT_URL + '" target="_blank" rel="noopener">Pro 이용권 구매 · 29,000원</a>' +
        '<p class="small muted" style="margin:8px 0 0">Polar(Seedworks) 안전 결제 · 1회 결제, 구독 없음 · 결제 후 라이선스 키(SND-…)가 이메일로 발급됩니다.</p>' +
      '</div>' +
      '<form class="license-box" id="license-form" autocomplete="off" novalidate>' +
        '<h4>이미 Pro를 구매했나요?</h4>' +
        '<label>라이선스 키 (SND-로 시작)' +
          '<input id="license-input" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="SND-XXXX-XXXX-XXXX" maxlength="40">' +
        '</label>' +
        '<button type="submit" class="act act-green wide" id="btn-license">키 인증하고 잠금 해제</button>' +
        '<p id="license-msg" role="status" aria-live="polite"></p>' +
        '<p class="small muted" style="margin:6px 0 0">키는 Polar 라이선스 검증(api.polar.sh)으로 확인만 하며, 이후 이 브라우저 저장소에 보관합니다.</p>' +
      '</form>' +
    '</div>';
  }

  function disputeTableHtml(r) {
    var html = '<div class="sa-table-wrap"><table class="sa-table" id="dispute-table">';
    html += '<thead><tr><th>No</th><th>유형</th><th>주문번호</th><th>주문일</th><th>수취인</th><th>배송지</th><th class="num">누수 추정액</th><th>청구·기준 요약</th><th>요청·조치</th></tr></thead><tbody>';
    r.findings.forEach(function (f) {
      html += '<tr>';
      html += '<td>' + esc(f.id) + '</td>';
      html += '<td>' + esc(f.typeLabel) + '</td>';
      html += '<td>' + esc((f.orderNos || []).join(' / ')) + '</td>';
      html += '<td>' + esc(f.date || '') + '</td>';
      html += '<td>' + esc(f.recipient || '') + '</td>';
      html += '<td class="wrap-cell">' + esc(f.address || '') + '</td>';
      html += '<td class="num money">' + C.formatWon(f.loss) + '</td>';
      html += '<td class="wrap-cell">' + esc(f.basisText) + '</td>';
      html += '<td class="wrap-cell">' + esc(f.action) + '</td>';
      html += '</tr>';
    });
    html += '<tr><td colspan="6"><b>합계</b></td><td class="num money">' + C.formatWon(r.totalLeak) + '</td><td colspan="2">' + r.totalFindings + '건 · 누수 예상 금액 합계</td></tr>';
    html += '</tbody></table></div>';
    return html;
  }

  function proFullHtml(r) {
    var last4 = '';
    if (state.pro && state.pro.key) {
      var digits = String(state.pro.key).replace(/[^A-Za-z0-9]/g, '');
      last4 = digits.slice(-4);
    }
    var html = '<div class="pro-full" id="pro-full">';
    html += '<div class="pro-badge"><span>PRO 활성화됨 ✓' + (last4 ? ' · 키 끝자리 ' + esc(last4) : '') + (state.flash ? ' — ' + esc(state.flash) : '') + '</span><span class="spacer"></span><button type="button" class="linkbtn" id="btn-lock" style="font-size:12.5px">이 브라우저에서 Pro 해제</button></div>';
    html += '<h3>전체 누수 목록 (' + r.totalFindings + '건)</h3>';
    html += '<p class="sub">유형별로 걸러 볼 수 있습니다. 수취인·배송지·계산 근거까지 모두 표시합니다.</p>';
    html += '<div class="filter-row" role="group" aria-label="유형 필터">';
    html += '<button type="button" class="chipbtn" data-filter="all" aria-pressed="' + (state.filter === 'all') + '">전체 ' + r.totalFindings + '</button>';
    r.typeOrder.forEach(function (t) {
      if (!r.byType[t].count) return;
      html += '<button type="button" class="chipbtn" data-filter="' + t + '" aria-pressed="' + (state.filter === t) + '">' + r.typeMeta[t].icon + ' ' + esc(r.typeMeta[t].short) + ' ' + r.byType[t].count + '</button>';
    });
    html += '</div>';
    var list = state.filter === 'all' ? r.findings : r.findings.filter(function (f) { return f.type === state.filter; });
    html += '<div style="margin-top:10px">';
    list.forEach(function (f) { html += findingCard(f, true); });
    html += '</div>';
    html += '<div class="dl-row">';
    html += '<button type="button" class="act act-solid" id="btn-xlsx">⬇ 엑셀 리포트 (.xlsx) 다운로드</button>';
    html += '<button type="button" class="act act-ghost" id="btn-csv">⬇ CSV 리포트 다운로드</button>';
    html += '</div>';
    html += '<p class="pro-note">엑셀 리포트 구성: <b>요약</b> · <b>누수 상세</b> · <b>분쟁·재청구 요약표</b> 3개 시트. CSV는 전체 누수 목록입니다.</p>';
    html += '<h3>분쟁·재청구용 요약표</h3>';
    html += '<p class="sub">주문번호·금액·근거·요청 사항을 한 표로 정리했습니다. 엑셀 리포트에도 같은 시트가 들어갑니다.</p>';
    html += disputeTableHtml(r);
    html += '</div>';
    return html;
  }

  function renderResults() {
    var r = state.report;
    if (!r) return;
    var el = $('results');
    el.classList.remove('hidden');

    var html = summaryHtml(r);
    var total = r.totalFindings;
    state.flash = '';

    if (!total) {
      html += '<div class="res-block"><div class="callout ok" style="border-left:3px solid #5cb894;background:#f2faf6;border-radius:14px;padding:14px 16px">';
      html += '<p style="margin:0"><b>현재 기준으로는 누수 의심 건이 없습니다.</b> 진단한 ' + r.orderCount + '건의 주문에서 ①~④ 유형에 걸리는 건을 찾지 못했습니다. 진단 기준을 바꾸거나 다른 기간의 정산 파일로 다시 확인해 보세요.</p></div></div>';
      el.innerHTML = html;
      bindResultEvents();
      return;
    }

    var preview = C.pickPreview(r, PREVIEW_LIMIT);
    var hiddenCount = Math.max(0, total - preview.length);

    html += '<div class="res-block">';
    html += '<h3>무료 미리보기 — 유형별 대표 · 누수 큰 순 상위 ' + preview.length + '건</h3>';
    if (hiddenCount > 0) {
      html += '<p class="sub">전체 ' + total + '건 중 ' + preview.length + '건만 무료로 보입니다. 나머지 ' + hiddenCount + '건과 리포트는 Pro에서 열립니다.</p>';
    } else {
      html += '<p class="sub">누수 의심 건이 ' + total + '건이라 전체를 보여드립니다. Pro를 구매하면 엑셀·CSV 리포트와 분쟁·재청구용 요약표를 받을 수 있습니다.</p>';
    }
    preview.forEach(function (f) { html += findingCard(f, false); });
    html += '</div>';

    if (isPro()) {
      html += proFullHtml(r);
    } else {
      html += proGateHtml(r);
    }

    el.innerHTML = html;
    bindResultEvents();
  }

  /* ── 라이선스 키 검증 (Polar customer-portal) ───────────────── */
  function setLicenseMsg(text, cls) {
    var m = $('license-msg');
    if (!m) return;
    m.textContent = text || '';
    m.className = cls || '';
  }

  function activateLicense(rawKey) {
    var key = String(rawKey || '').trim();
    if (!key) { setLicenseMsg('라이선스 키를 입력해 주세요.', 'err'); return; }
    var btn = $('btn-license');
    if (btn) btn.disabled = true;
    setLicenseMsg('Polar에서 라이선스 키를 확인하는 중…', 'muted');
    var payload = { key: key, organization_id: POLAR.ORGANIZATION_ID, benefit_id: POLAR.BENEFIT_ID };
    fetch(POLAR.API_BASE + '/v1/customer-portal/license-keys/validate', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
        return { res: res, data: data };
      });
    }).then(function (out) {
      var res = out.res, data = out.data;
      if (res.status === 404 || res.status === 400 || res.status === 422) {
        setLicenseMsg('유효하지 않은 라이선스 키입니다. 구매 확인 메일의 키를 다시 확인해 주세요.', 'err');
        return;
      }
      if (!res.ok) {
        setLicenseMsg('지금은 키를 확인할 수 없습니다(응답 ' + res.status + '). 잠시 후 다시 시도해 주세요.', 'err');
        return;
      }
      if (data && data.status === 'granted') {
        savePro(key);
        state.flash = '라이선스 키가 확인되어 Pro 잠금이 풀렸습니다.';
        renderResults();
        return;
      }
      setLicenseMsg('유효하지 않거나 비활성화된 라이선스 키입니다' + (data && data.status ? ' (상태: ' + data.status + ')' : '') + '.', 'err');
    }).catch(function () {
      setLicenseMsg('네트워크 오류로 키를 확인하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.', 'err');
    }).then(function () {
      var b = $('btn-license');
      if (b) b.disabled = false;
    });
  }

  /* ── 리포트 다운로드 (Pro) ──────────────────────────────────── */
  function safeFileName(base) {
    return base + '_' + ymd();
  }

  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ }
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 2000);
  }

  function downloadCsv() {
    if (!state.report) return;
    var csv = C.findingsToCSV(state.report);
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), safeFileName('배송비누수진단') + '.csv');
  }

  function buildWorkbook(report, sourceName) {
    var wb = XLSX.utils.book_new();

    // 1) 요약
    var sum = C.summaryLines(report);
    sum.unshift(['진단 대상', sourceName || '']);
    sum.unshift(['배송비 누수 진단 리포트', '']);
    var ws1 = XLSX.utils.aoa_to_sheet(sum);
    ws1['!cols'] = [{ wch: 32 }, { wch: 16 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, ws1, '요약');

    // 2) 누수 상세
    var cols = C.REPORT_COLUMNS;
    var aoa = [cols.map(function (c) { return c.label; })];
    report.findings.forEach(function (f) {
      var row = C.findingToRow(f);
      aoa.push(cols.map(function (c) {
        var v = row[c.key];
        return c.key === 'loss' ? v : C.sanitizeExcelText(v);
      }));
    });
    aoa.push([]);
    aoa.push(['총계', '', '', '', '', '', '', '', '', report.totalLeak, '누수 ' + report.totalFindings + '건 · 진단 주문 ' + report.orderCount + '건', '']);
    var ws2 = XLSX.utils.aoa_to_sheet(aoa);
    ws2['!cols'] = [{ wch: 6 }, { wch: 20 }, { wch: 10 }, { wch: 30 }, { wch: 18 }, { wch: 11 }, { wch: 10 }, { wch: 32 }, { wch: 22 }, { wch: 13 }, { wch: 64 }, { wch: 52 }];
    XLSX.utils.book_append_sheet(wb, ws2, '누수 상세');

    // 3) 분쟁·재청구 요약표
    var head = ['No', '유형', '주문번호', '주문일', '수취인', '배송지', '상품', '누수 추정액(원)', '청구·기준 요약', '요청·조치'];
    var disp = [head];
    report.findings.forEach(function (f) {
      disp.push([
        C.sanitizeExcelText(f.id), C.sanitizeExcelText(f.typeLabel), C.sanitizeExcelText((f.orderNos || []).join(' / ')),
        C.sanitizeExcelText(f.date || ''), C.sanitizeExcelText(f.recipient || ''), C.sanitizeExcelText(f.address || ''),
        C.sanitizeExcelText(f.product || ''), f.loss, C.sanitizeExcelText(f.basisText || ''), C.sanitizeExcelText(f.action || '')
      ]);
    });
    disp.push(['합계', '', '', '', '', '', '', report.totalLeak, report.totalFindings + '건 · 참고용 진단', '']);
    var ws3 = XLSX.utils.aoa_to_sheet(disp);
    ws3['!cols'] = [{ wch: 6 }, { wch: 20 }, { wch: 18 }, { wch: 11 }, { wch: 10 }, { wch: 32 }, { wch: 22 }, { wch: 13 }, { wch: 64 }, { wch: 52 }];
    XLSX.utils.book_append_sheet(wb, ws3, '분쟁·재청구 요약표');

    return wb;
  }

  function downloadXlsx() {
    if (!state.report) return;
    var wb = buildWorkbook(state.report, state.source === 'sample' ? '샘플 데이터 (가상 주문)' : state.fileName);
    XLSX.writeFile(wb, safeFileName('배송비누수진단') + '.xlsx');
  }

  /* ── 결과 영역 이벤트 연결 ──────────────────────────────────── */
  function bindResultEvents() {
    var form = $('license-form');
    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var input = $('license-input');
        activateLicense(input ? input.value : '');
      });
    }
    var filters = document.querySelectorAll('#pro-full .chipbtn[data-filter]');
    Array.prototype.forEach.call(filters, function (b) {
      b.addEventListener('click', function () {
        state.filter = b.getAttribute('data-filter') || 'all';
        renderResults();
      });
    });
    var bx = $('btn-xlsx');
    if (bx) bx.addEventListener('click', downloadXlsx);
    var bc = $('btn-csv');
    if (bc) bc.addEventListener('click', downloadCsv);
    var bl = $('btn-lock');
    if (bl) bl.addEventListener('click', function () {
      clearPro();
      renderResults();
    });
  }

  /* ── 초기 바인딩 ────────────────────────────────────────────── */
  function init() {
    loadPro();

    var fi = $('file-input');
    if (fi) fi.addEventListener('change', function () {
      if (fi.files && fi.files[0]) loadFile(fi.files[0]);
      fi.value = '';
    });
    var dz = $('dropzone');
    if (dz) {
      dz.addEventListener('click', function () { if (fi) fi.click(); });
      dz.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); if (fi) fi.click(); }
      });
      ['dragenter', 'dragover'].forEach(function (t) {
        dz.addEventListener(t, function (ev) { ev.preventDefault(); ev.stopPropagation(); dz.classList.add('drag'); });
      });
      ['dragleave', 'dragend'].forEach(function (t) {
        dz.addEventListener(t, function (ev) { ev.preventDefault(); dz.classList.remove('drag'); });
      });
      dz.addEventListener('drop', function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        dz.classList.remove('drag');
        var dt = ev.dataTransfer;
        if (dt && dt.files && dt.files[0]) loadFile(dt.files[0]);
      });
      window.addEventListener('dragover', function (ev) { ev.preventDefault(); });
      window.addEventListener('drop', function (ev) { ev.preventDefault(); });
    }

    ['btn-sample', 'btn-sample-link'].forEach(function (id) {
      var b = $(id);
      if (b) b.addEventListener('click', function () { loadSample(); });
    });
    var heroBtn = $('hero-sample-btn');
    if (heroBtn) heroBtn.addEventListener('click', function () { loadSample(); });

    var mg = $('map-grid');
    if (mg) mg.addEventListener('change', function (ev) {
      var t = ev.target;
      if (!t || !t.getAttribute) return;
      var field = t.getAttribute('data-field');
      if (!field) return;
      var col = parseInt(t.value, 10);
      state.mapping[field] = isFinite(col) ? col : -1;
      var item = t.closest ? t.closest('.map-item') : null;
      if (item) {
        item.classList.toggle('is-mapped', state.mapping[field] >= 0);
        item.classList.toggle('is-off', state.mapping[field] < 0);
      }
      renderPreview();
      updateMapMeta();
    });

    var run = $('btn-run');
    if (run) run.addEventListener('click', function () { runAnalysis(false); });

    ['p-combine', 'p-jeju', 'p-remote', 'p-courier', 'p-ratio', 'p-return'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', recalc);
    });

    // 샘플 공유 링크: https://seedworks.kr/shipping-audit/?demo=1 → 샘플 데이터로 바로 진단
    try {
      if (window.URLSearchParams && new URLSearchParams(window.location.search).get('demo') === '1') loadSample();
    } catch (e) { /* ignore */ }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
