/*!
 * 스마트스토어 배송비 누수 진단 — 진단 코어 (audit-core.js)
 * 씨드랩 (seed labs) · 100% 브라우저 로컬 처리. 이 파일은 네트워크 요청을 하지 않습니다.
 *
 * 브라우저에서는 window.ShippingAuditCore, Node/QuickJS에서는 module.exports 로 쓸 수 있습니다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module && module.exports) {
    module.exports = factory();
  } else {
    root.ShippingAuditCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var VERSION = '1.0.0';

  var DEFAULT_PARAMS = {
    combineWindowDays: 3,      // 같은 주소 재주문 합배송 묶음 기간(일)
    jejuFee: 3000,             // 제주 추가배송비 기준
    remoteFee: 5000,           // 도서산간 추가배송비 기준
    standardCourierFee: 3000,  // 실제 배송비 지출 컬럼이 없을 때 표준 택배비
    freeShippingRatioPct: 10,  // 무료배송 주문의 배송비 비중 기준(%)
    returnFeeBasis: 3000       // 반품·교환 배송비 회수 기준액(편도)
  };

  var TYPE_ORDER = ['dup', 'remote', 'margin', 'return'];

  var TYPE_META = {
    dup: {
      label: '합배송 중복 배송비',
      short: '합배송 중복',
      icon: '①',
      desc: '같은 주문(여러 상품 줄) 또는 같은 수취인·주소의 가까운 재주문에 배송비가 각각 청구·지출된 건',
      action: '중복 청구분 환불 또는 다음 주문에서 차감 안내 · 같은 주소 주문은 합배송(묶음배송)으로 처리하고 배송비는 가장 큰 1회만 부과'
    },
    remote: {
      label: '제주·도서산간 추가비 누락',
      short: '도서산간 누락',
      icon: '②',
      desc: '제주·도서산간 주소인데 추가배송비가 청구되지 않았거나 기준보다 적게 청구된 건',
      action: '제주·도서산간 추가배송비를 재청구하거나 스마트스토어 배송비 정책에 지역별 추가배송비 설정'
    },
    margin: {
      label: '무료배송 배송비 과다·역마진',
      short: '무료배송 과다',
      icon: '③',
      desc: '고객 배송비 없이 무료배송이 적용된 주문 중 배송비 지출 비중이 기준을 넘거나 원가 차감 시 역마진인 건',
      action: '무료배송 기준 금액을 올리거나 배송비 별도 부과·묶음 구매 유도 · 저가 상품은 조건부 무료배송으로 전환'
    },
    return: {
      label: '반품·교환 배송비 미회수',
      short: '반품배송비 누락',
      icon: '④',
      desc: '반품·교환 건인데 반품·교환 배송비가 청구되지 않았거나 회수 기준보다 적게 차감된 건',
      action: '반품·교환 수령 시 고객에게 배송비 차감(회수) 적용 · 반품 사유별 배송비 부담 기준을 정책에 반영'
    }
  };

  /* ── 진단에 쓸 수 있는 컬럼 정의 (자동 매핑 + 수동 변경용) ───────── */
  var FIELDS = [
    { key: 'orderNo', label: '주문번호', hint: '같은 주문·같은 주소 묶음 판단', syn: ['주문번호', '상품주문번호', '주문ID', '주문코드', 'orderNo', 'order id'] },
    { key: 'orderDate', label: '주문일시', hint: '합배송 묶음 기간(기본 3일) 판단', syn: ['주문일시', '주문일자', '주문일', '결제일시', '결제일자', '결제일', '주문시간', '날짜'] },
    { key: 'recipient', label: '수취인', hint: '같은 수취인 판별', syn: ['수취인명', '수취인', '수령인', '받는분', '받는사람', '받는분성명', '주문자명', '주문자'] },
    { key: 'address', label: '배송지 주소', hint: '제주·도서산간 판별 + 같은 주소 판별', syn: ['배송지주소', '배송지', '도로명주소', '기본주소', '수령인주소', '배송주소', '받는주소', '주소'] },
    { key: 'product', label: '상품명', hint: '결과 표시용', syn: ['상품명', '상품이름', '대표상품명', '품명'] },
    { key: 'quantity', label: '수량', hint: '결과 표시용', syn: ['수량', '구매수량', '주문수량', '수량합계'] },
    { key: 'amount', label: '상품 결제금액', hint: '배송비 제외 상품 결제액(판매가)', syn: ['상품결제금액', '결제금액', '상품금액', '판매금액', '판매가', '주문금액', '금액'] },
    { key: 'productCost', label: '상품 원가 (선택)', hint: '있으면 역마진 판정에 사용', syn: ['상품원가', '사입원가', '매입단가', '매입가', '원가'] },
    { key: 'shippingFee', label: '배송비 (고객 청구)', hint: '고객에게 청구한 기본 배송비', syn: ['기본배송비', '고객배송비', '청구배송비', '배송비', '배송료'] },
    { key: 'extraFee', label: '추가배송비 (선택)', hint: '제주·도서산간 등 추가 청구액', syn: ['추가배송비', '도서산간배송비', '제주배송비', '지역추가비', '지역별추가비', '추가배송료'] },
    { key: 'returnFee', label: '반품·교환배송비 (선택)', hint: '반품·교환 시 고객에게 청구한 배송비', syn: ['반품교환배송비', '반품및교환배송비', '반품배송비', '교환배송비'] },
    { key: 'claimType', label: '반품·교환 여부/사유 (선택)', hint: '값에 반품·교환이 있으면 반품·교환 건으로 판정', syn: ['반품교환여부', '반품교환', '반품여부', '반품사유', '교환사유', '클레임유형', '클레임', '반품상태', '교환여부'] },
    { key: 'shippingCost', label: '실제 배송비 지출 (선택)', hint: '없으면 표준 택배비 기준으로 계산', syn: ['실제배송비', '배송비지출', '실제택배비', '택배요금', '택배비', '배송원가', '운임'] },
    { key: 'tracking', label: '송장번호 (선택)', hint: '결과 표시용', syn: ['운송장번호', '송장번호', '운송장'] },
    { key: 'courier', label: '택배사 (선택)', hint: '결과 표시용', syn: ['택배사', '택배회사', '배송업체', '운송사'] }
  ];

  function add(a, b) { return a + b; }
  function roundWon(n) { return Math.round(Number(n) || 0); }
  function toNum(v, fallback) {
    var n = Number(v);
    return isFinite(n) ? n : fallback;
  }
  function mergeParams(p) {
    var out = {};
    Object.keys(DEFAULT_PARAMS).forEach(function (k) { out[k] = toNum(p && p[k], DEFAULT_PARAMS[k]); });
    out.combineWindowDays = Math.max(0, out.combineWindowDays);
    out.freeShippingRatioPct = Math.max(0, out.freeShippingRatioPct);
    out.jejuFee = Math.max(0, out.jejuFee);
    out.remoteFee = Math.max(0, out.remoteFee);
    out.standardCourierFee = Math.max(0, out.standardCourierFee);
    out.returnFeeBasis = Math.max(0, out.returnFeeBasis);
    return out;
  }

  /* ── 문자열·숫자·날짜 정규화 ─────────────────────────────────── */
  function cleanText(v) {
    if (v == null) return '';
    return String(v).replace(/\u00a0/g, ' ').trim();
  }

  function normalizeHeader(s) {
    var t = String(s == null ? '' : s).toLowerCase();
    t = t.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
    t = t.replace(/[\s_\-·.,:;'"`~!@#$%^&*+\/\\|?<>]/g, '');
    return t;
  }

  function normalizeText(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[\s\u00a0]/g, '');
  }

  function normalizeAddress(s) {
    var t = String(s == null ? '' : s).toLowerCase();
    t = t.replace(/\([^)]*\)/g, ' ').replace(/[\s\u00a0,.\-]/g, '');
    return t;
  }

  function parseNumber(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (v == null) return null;
    var s = String(v).replace(/[\s\u00a0]/g, '').replace(/[₩원,]/g, '');
    if (!s) return null;
    var neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (/-$/.test(s)) { neg = true; s = s.replace(/-$/, ''); }
    if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(s)) return null;
    var n = Number(s);
    if (!isFinite(n)) return null;
    return neg ? -Math.abs(n) : n;
  }

  function numOrZero(v) {
    var n = parseNumber(v);
    return n == null ? 0 : Math.abs(n);
  }

  function parseDate(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date) return isNaN(v.getTime()) ? null : v;
    if (typeof v === 'number') {
      if (v > 20000 && v < 80000) { // Excel 일련번호(1900 체계)
        var ms = Math.round((v - 25569) * 86400 * 1000);
        return new Date(ms);
      }
      return null;
    }
    var s = String(v).trim();
    if (!s) return null;
    var m = s.match(/^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    var d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function formatDate(d) {
    if (!(d instanceof Date) || isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function formatWon(n) {
    var v = Math.round(Number(n) || 0);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* ── 컬럼 자동 매핑 ─────────────────────────────────────────── */
  function autoMapColumns(headers) {
    var hs = (headers || []).map(normalizeHeader);
    var fieldIndex = {};
    FIELDS.forEach(function (f, i) { fieldIndex[f.key] = i; });
    var best = {};
    FIELDS.forEach(function (f) {
      f.syn.forEach(function (s0) {
        var s = normalizeHeader(s0);
        if (!s) return;
        hs.forEach(function (h, ci) {
          if (!h) return;
          var score = 0;
          if (h === s) score = 100;
          else if (h.indexOf(s) >= 0) score = 50 + Math.min(s.length, 12);
          else if (h.length >= 2 && s.indexOf(h) >= 0) score = 40 + Math.min(h.length, 12);
          if (score <= 0) return;
          var k = f.key + '|' + ci;
          if (!best[k] || score > best[k].score) best[k] = { field: f.key, col: ci, score: score };
        });
      });
    });
    var list = Object.keys(best).map(function (k) { return best[k]; });
    list.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (a.col !== b.col) return a.col - b.col;
      return fieldIndex[a.field] - fieldIndex[b.field];
    });
    var mapping = {};
    FIELDS.forEach(function (f) { mapping[f.key] = -1; });
    var used = {};
    list.forEach(function (p) {
      if (mapping[p.field] !== -1 || used[p.col]) return;
      mapping[p.field] = p.col;
      used[p.col] = true;
    });
    return mapping;
  }

  /* ── CSV 파서(따옴표·줄바꿈·BOM 지원) ─────────────────────────── */
  function parseCSV(text) {
    var t = String(text == null ? '' : text);
    if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1);
    var firstLine = t.split(/\r?\n/)[0] || '';
    var counts = { ',': 0, '\t': 0, ';': 0 };
    Object.keys(counts).forEach(function (d) {
      counts[d] = firstLine.split(d).length - 1;
    });
    var delim = ',';
    if (counts['\t'] > counts[delim]) delim = '\t';
    if (counts[';'] > counts[delim]) delim = ';';
    var rows = [];
    var row = [];
    var cell = '';
    var inQuotes = false;
    var i = 0;
    while (i < t.length) {
      var ch = t[i];
      if (inQuotes) {
        if (ch === '"') {
          if (t[i + 1] === '"') { cell += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        cell += ch; i++; continue;
      }
      if (ch === '"' && cell === '') { inQuotes = true; i++; continue; }
      if (ch === delim) { row.push(cell); cell = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i++; continue; }
      cell += ch; i++;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function cellText(v) { return v == null ? '' : String(v).trim(); }
  function rowIsEmpty(row) {
    return !row || !row.some(function (c) { return cellText(c) !== ''; });
  }

  function headerRowScore(row) {
    var score = 0;
    (row || []).forEach(function (cell) {
      var h = normalizeHeader(cell);
      if (!h) return;
      for (var i = 0; i < FIELDS.length; i++) {
        var syn = FIELDS[i].syn;
        for (var j = 0; j < syn.length; j++) {
          var s = normalizeHeader(syn[j]);
          if (!s) continue;
          if (h === s) { score += 10; return; }
          if (h.indexOf(s) >= 0 || (h.length >= 2 && s.indexOf(h) >= 0)) { score += 3; return; }
        }
      }
    });
    return score;
  }

  /**
   * 2차원 배열(엑셀 시트/CSV) → { headers, rows, headerRowIndex }
   * 상단에 제목·기간 안내 행이 있는 스마트스토어 내보내기 파일도 헤더 행을 찾아냅니다.
   */
  function tableFromMatrix(matrix) {
    var m = (matrix || []).filter(function (r) { return Array.isArray(r); });
    var scan = Math.min(12, m.length);
    var bestIdx = -1;
    var bestScore = -1;
    for (var i = 0; i < scan; i++) {
      if (rowIsEmpty(m[i])) continue;
      var sc = headerRowScore(m[i]);
      if (sc > bestScore) { bestScore = sc; bestIdx = i; }
    }
    if (bestIdx < 0 || bestScore < 10) {
      bestIdx = 0;
      while (bestIdx < m.length && rowIsEmpty(m[bestIdx])) bestIdx++;
      if (bestIdx >= m.length) return { headers: [], rows: [], headerRowIndex: -1 };
    }
    var headerRaw = m[bestIdx] || [];
    var maxCols = headerRaw.length;
    for (var r = bestIdx + 1; r < m.length; r++) maxCols = Math.max(maxCols, (m[r] || []).length);
    var headers = [];
    var seen = {};
    for (var c = 0; c < maxCols; c++) {
      var name = cellText(headerRaw[c]);
      if (!name) name = '열' + (c + 1);
      var uniq = name;
      var n = 2;
      while (seen[uniq]) { uniq = name + ' (' + n + ')'; n++; }
      seen[uniq] = true;
      headers.push(uniq);
    }
    var rows = [];
    for (var r2 = bestIdx + 1; r2 < m.length; r2++) {
      var src = m[r2] || [];
      if (rowIsEmpty(src)) continue;
      var firstText = cellText(src[0]);
      var secondText = cellText(src[1]);
      if (/^(합\s*계|총\s*계|소\s*계)$/.test(firstText) || /^(합\s*계|총\s*계)$/.test(secondText)) continue;
      var out = [];
      for (var k = 0; k < maxCols; k++) out.push(k < src.length ? src[k] : '');
      rows.push(out);
    }
    return { headers: headers, rows: rows, headerRowIndex: bestIdx };
  }

  /* ── 지역 판별 ──────────────────────────────────────────────── */
  var REMOTE_KEYS = ['울릉', '독도', '추자', '백령', '대청도', '소청도', '연평', '흑산', '홍도', '가거도', '도서산간'];

  function detectRegion(address, params) {
    var p = mergeParams(params);
    var a = String(address == null ? '' : address).replace(/\s+/g, '');
    if (!a) return { code: 'none', label: '주소 없음', expected: 0 };
    if (a.indexOf('제주') >= 0) return { code: 'jeju', label: '제주', expected: p.jejuFee };
    for (var i = 0; i < REMOTE_KEYS.length; i++) {
      if (a.indexOf(REMOTE_KEYS[i]) >= 0) return { code: 'remote', label: '도서산간', expected: p.remoteFee };
    }
    return { code: 'main', label: '일반', expected: 0 };
  }

  /* ── 레코드·주문 만들기 ─────────────────────────────────────── */
  function buildRecords(table, mapping) {
    var out = [];
    var rows = (table && table.rows) || [];
    for (var i = 0; i < rows.length; i++) {
      var raw = rows[i] || [];
      var get = function (key) {
        var col = mapping ? mapping[key] : -1;
        return (col != null && col >= 0 && col < raw.length) ? raw[col] : '';
      };
      var rec = {
        idx: i,
        rowNumber: i + 2,
        raw: raw,
        orderNo: cleanText(get('orderNo')),
        date: parseDate(get('orderDate')),
        recipient: cleanText(get('recipient')),
        address: cleanText(get('address')),
        product: cleanText(get('product')),
        quantity: parseNumber(get('quantity')),
        amount: numOrZero(get('amount')),
        productCost: parseNumber(get('productCost')),
        shippingFee: numOrZero(get('shippingFee')),
        extraFee: numOrZero(get('extraFee')),
        returnFee: numOrZero(get('returnFee')),
        claimType: cleanText(get('claimType')),
        shippingCost: parseNumber(get('shippingCost')),
        tracking: cleanText(get('tracking')),
        courier: cleanText(get('courier'))
      };
      if (!rec.orderNo && !rec.recipient && !rec.address && !rec.product && rec.amount === 0 && rec.shippingFee === 0 && rec.extraFee === 0 && rec.returnFee === 0) continue;
      out.push(rec);
    }
    return out;
  }

  function buildOrders(records) {
    var map = {};
    var list = [];
    (records || []).forEach(function (r) {
      var key = r.orderNo ? ('no:' + r.orderNo) : ('row:' + r.idx);
      var o = map[key];
      if (!o) {
        o = {
          key: key, orderNo: r.orderNo || ('행 ' + r.rowNumber), rows: [],
          amount: 0, chargedBase: 0, chargedExtra: 0, returnFee: 0,
          shippingCost: 0, hasCost: false, productCost: 0, hasProductCost: false,
          recipient: '', address: '', date: null, products: [], claimValues: []
        };
        map[key] = o;
        list.push(o);
      }
      o.rows.push(r);
      o.amount += r.amount;
      o.chargedBase += r.shippingFee;
      o.chargedExtra += r.extraFee;
      o.returnFee += r.returnFee;
      if (r.shippingCost != null) { o.shippingCost += Math.abs(r.shippingCost); o.hasCost = true; }
      if (r.productCost != null) { o.productCost += r.productCost; o.hasProductCost = true; }
      if (!o.recipient && r.recipient) o.recipient = r.recipient;
      if (!o.address && r.address) o.address = r.address;
      if (r.date && (!o.date || r.date < o.date)) o.date = r.date;
      if (r.product && o.products.indexOf(r.product) < 0) o.products.push(r.product);
      if (r.claimType) o.claimValues.push(r.claimType);
    });
    list.forEach(function (o) {
      o.chargedTotal = o.chargedBase + o.chargedExtra;
      o.dateText = formatDate(o.date);
      o.productText = o.products.slice(0, 3).join(', ') + (o.products.length > 3 ? ' 외' : '');
    });
    return list;
  }

  function isClaimText(s) {
    var t = cleanText(s);
    if (!t) return false;
    if (/^(없음|정상|해당\s*없음|해당없음|미접수|없습니다|n|no|0|-|—)$/i.test(t)) return false;
    if (/(없음|해당없음|미접수|없습니다)/.test(t)) return false;
    return /반품|교환/.test(t);
  }

  function claimLabel(o) {
    var parts = [];
    o.claimValues.forEach(function (v) {
      if (isClaimText(v)) {
        var m = String(v).match(/반품|교환/);
        if (m && parts.indexOf(m[0]) < 0) parts.push(m[0]);
      }
    });
    return parts.length ? parts.join('·') : '반품·교환';
  }

  /* ── 핵심: 진단 실행 ────────────────────────────────────────── */
  function analyze(records, userParams) {
    var params = mergeParams(userParams);
    var orders = buildOrders(records);
    var findings = [];
    var winMs = params.combineWindowDays * 86400000;

    /* ①-a 같은 주문번호에 여러 줄 → 배송비 중복 청구 */
    var dupOrderKeys = {};
    orders.forEach(function (o) {
      if (o.rows.length < 2) return;
      var chargedRows = o.rows.filter(function (r) { return r.shippingFee > 0; });
      if (chargedRows.length < 2) return;
      var feeMax = Math.max.apply(null, chargedRows.map(function (r) { return r.shippingFee; }));
      var over = roundWon(o.chargedBase - feeMax);
      if (over <= 0) return;
      var wasted = null;
      if (o.hasCost) {
        var costs = o.rows.map(function (r) { return r.shippingCost || 0; });
        var cSum = costs.reduce(add, 0);
        var cMax = Math.max.apply(null, costs);
        if (cSum - cMax > 0) wasted = roundWon(cSum - cMax);
      }
      var loss = Math.max(over, wasted || 0);
      dupOrderKeys[o.key] = true;
      findings.push({
        type: 'dup',
        severity: '중복 청구',
        title: '같은 주문에 배송비 ' + chargedRows.length + '회 청구 — 합배송 중복',
        loss: loss,
        overcharged: over,
        wasted: wasted,
        orderNos: [o.orderNo],
        date: o.dateText,
        recipient: o.recipient,
        address: o.address,
        product: o.productText,
        rows: o.rows.map(function (r) { return r.rowNumber; }),
        basisText: '한 주문(' + o.rows.length + '개 상품 줄)에 배송비가 각각 청구되어 합계 ' + formatWon(o.chargedBase) + '원 · 합배송이면 최대 ' + formatWon(feeMax) + '원만 부과 → 과다 청구 ' + formatWon(over) + '원' + (wasted ? ' · 실제 배송비도 ' + formatWon(wasted) + '원 중복 지출 추정' : ''),
        action: TYPE_META.dup.action
      });
    });

    /* ①-b 같은 수취인·같은 주소의 가까운 재주문(기본 3일 내)에 배송비 각각 청구 */
    var addrGroups = {};
    orders.forEach(function (o) {
      if (dupOrderKeys[o.key]) return;
      if (!o.date) return;
      var addr = normalizeAddress(o.address);
      if (!addr) return;
      var gk = normalizeText(o.recipient) + '|' + addr;
      if (!addrGroups[gk]) addrGroups[gk] = [];
      addrGroups[gk].push(o);
    });
    Object.keys(addrGroups).forEach(function (gk) {
      var list = addrGroups[gk].slice().sort(function (a, b) {
        if (a.date - b.date) return a.date - b.date;
        return a.orderNo < b.orderNo ? -1 : a.orderNo > b.orderNo ? 1 : 0;
      });
      var cluster = [];
      function flush() {
        if (cluster.length >= 2) {
          var sum = cluster.reduce(function (s, o) { return s + o.chargedBase; }, 0);
          var feeMax = Math.max.apply(null, cluster.map(function (o) { return o.chargedBase; }));
          var over = roundWon(sum - feeMax);
          if (over > 0) {
            var wasted = null;
            var withCost = cluster.filter(function (o) { return o.hasCost && o.shippingCost > 0; });
            if (withCost.length >= 2) {
              var cSum = withCost.reduce(function (s, o) { return s + o.shippingCost; }, 0);
              var cMax = Math.max.apply(null, withCost.map(function (o) { return o.shippingCost; }));
              if (cSum - cMax > 0) wasted = roundWon(cSum - cMax);
            }
            var loss = Math.max(over, wasted || 0);
            var first = cluster[0];
            var last = cluster[cluster.length - 1];
            var gapDays = Math.round((last.date - first.date) / 86400000);
            findings.push({
              type: 'dup',
              severity: '합배송 가능',
              title: '같은 주소 ' + gapDays + '일 내 재주문 ' + cluster.length + '건 — 배송비 각각 청구',
              loss: loss,
              overcharged: over,
              wasted: wasted,
              orderNos: cluster.map(function (o) { return o.orderNo; }),
              date: last.dateText,
              dateFrom: first.dateText,
              recipient: last.recipient,
              address: last.address,
              product: last.productText,
              rows: cluster.reduce(function (a, o) { return a.concat(o.rows.map(function (r) { return r.rowNumber; })); }, []),
              basisText: '같은 수취인·같은 주소로 ' + first.dateText + ' ~ ' + last.dateText + ' 사이 ' + cluster.length + '건 주문에 배송비가 각각 청구(합계 ' + formatWon(sum) + '원) → 1건으로 묶으면 최대 ' + formatWon(feeMax) + '원만 부과 → 중복 ' + formatWon(over) + '원' + (wasted ? ' · 실제 배송비 중복 지출 ' + formatWon(wasted) + '원 추정' : ''),
              action: TYPE_META.dup.action
            });
          }
        }
        cluster = [];
      }
      list.forEach(function (o) {
        if (o.chargedBase <= 0) return;
        if (cluster.length && (o.date - cluster[0].date) > winMs) flush();
        cluster.push(o);
      });
      flush();
    });

    /* ② 제주·도서산간 추가배송비 미청구·부족 */
    orders.forEach(function (o) {
      var region = detectRegion(o.address, params);
      if (region.code !== 'jeju' && region.code !== 'remote') return;
      var expected = region.expected;
      if (expected <= 0) return;
      var charged = o.chargedExtra;
      var includedBase = false;
      if (charged <= 0 && o.chargedBase >= expected + params.standardCourierFee) {
        charged = expected;
        includedBase = true;
      }
      var short = roundWon(expected - charged);
      if (short <= 0) return;
      findings.push({
        type: 'remote',
        severity: charged <= 0 ? '미청구' : '청구 부족',
        title: region.label + ' 추가배송비 ' + (charged <= 0 ? '미청구' : formatWon(charged) + '원만 청구'),
        loss: short,
        overcharged: 0,
        wasted: null,
        orderNos: [o.orderNo],
        date: o.dateText,
        recipient: o.recipient,
        address: o.address,
        product: o.productText,
        rows: o.rows.map(function (r) { return r.rowNumber; }),
        basisText: region.label + ' 주소 · 기준 추가배송비 ' + formatWon(expected) + '원 · 청구 ' + formatWon(charged) + '원' + (includedBase ? '(기본 배송비에 포함된 것으로 간주)' : '') + ' → ' + formatWon(short) + '원 누락',
        action: TYPE_META.remote.action
      });
    });

    /* ③ 무료배송 주문의 배송비 비중 과다·역마진 */
    orders.forEach(function (o) {
      if (o.chargedTotal > 0) return;
      if (!(o.amount > 0)) return;
      var assumed = false;
      var actual = 0;
      if (o.hasCost && o.shippingCost > 0) actual = o.shippingCost;
      else { actual = params.standardCourierFee; assumed = true; }
      if (!(actual > 0)) return;
      var ratio = (actual / o.amount) * 100;
      if (ratio < params.freeShippingRatioPct) return;
      var excess = roundWon(actual - (o.amount * params.freeShippingRatioPct / 100));
      if (excess <= 0) return;
      var margin = null;
      var severity = '비중 과다';
      if (o.hasProductCost) {
        margin = roundWon(o.amount - o.productCost - actual);
        if (margin < 0) severity = '역마진';
      } else if (ratio >= 20) {
        severity = '역마진 의심';
      }
      var detail = '무료배송(고객 배송비 0원) · 상품 결제금액 ' + formatWon(o.amount) + '원 · ' + (assumed ? '표준 택배비 가정 ' : '실제 배송비 ') + formatWon(actual) + '원(결제액의 ' + ratio.toFixed(1) + '%) · 기준 ' + params.freeShippingRatioPct + '% 초과분 ' + formatWon(excess) + '원';
      if (margin != null) detail += ' · 원가 ' + formatWon(o.productCost) + '원 차감 마진 ' + (margin < 0 ? '−' + formatWon(Math.abs(margin)) : formatWon(margin)) + '원';
      findings.push({
        type: 'margin',
        severity: severity,
        title: '무료배송인데 배송비 비중 ' + ratio.toFixed(1) + '%' + (severity === '역마진' ? ' — 역마진' : severity === '역마진 의심' ? ' — 역마진 의심' : ' — 기준 초과'),
        loss: excess,
        overcharged: 0,
        wasted: null,
        orderNos: [o.orderNo],
        date: o.dateText,
        recipient: o.recipient,
        address: o.address,
        product: o.productText,
        rows: o.rows.map(function (r) { return r.rowNumber; }),
        basisText: detail,
        action: TYPE_META.margin.action
      });
    });

    /* ④ 반품·교환 배송비 미차감·회수 누락 */
    orders.forEach(function (o) {
      var claimFlag = o.claimValues.some(isClaimText) || o.returnFee > 0;
      if (!claimFlag) return;
      var basis = params.returnFeeBasis;
      if (o.returnFee >= basis) return;
      var short = roundWon(basis - o.returnFee);
      var label = claimLabel(o);
      findings.push({
        type: 'return',
        severity: o.returnFee > 0 ? '회수 부족' : '회수 누락',
        title: label + ' 건인데 반품·교환배송비 ' + (o.returnFee > 0 ? formatWon(o.returnFee) + '원만 청구' : '0원 — 회수 누락 의심'),
        loss: short,
        overcharged: 0,
        wasted: null,
        orderNos: [o.orderNo],
        date: o.dateText,
        recipient: o.recipient,
        address: o.address,
        product: o.productText,
        rows: o.rows.map(function (r) { return r.rowNumber; }),
        basisText: label + ' 건 · 반품·교환배송비 청구액 ' + formatWon(o.returnFee) + '원 · 회수 기준 ' + formatWon(basis) + '원 → ' + formatWon(short) + '원 미회수 추정',
        action: TYPE_META.return.action
      });
    });

    /* 정렬 · 번호 · 요약 */
    var typeIdx = {};
    TYPE_ORDER.forEach(function (t, i) { typeIdx[t] = i; });
    findings.sort(function (a, b) {
      if (b.loss !== a.loss) return b.loss - a.loss;
      if (typeIdx[a.type] !== typeIdx[b.type]) return typeIdx[a.type] - typeIdx[b.type];
      var ao = a.orderNos[0] || '', bo = b.orderNos[0] || '';
      return ao < bo ? -1 : ao > bo ? 1 : 0;
    });
    var byType = {};
    TYPE_ORDER.forEach(function (t) {
      byType[t] = { count: 0, amount: 0, label: TYPE_META[t].label };
    });
    var totalLeak = 0;
    var flaggedOrders = {};
    findings.forEach(function (f, i) {
      f.id = 'F-' + pad2(i + 1);
      f.typeLabel = TYPE_META[f.type].label;
      f.icon = TYPE_META[f.type].icon;
      byType[f.type].count += 1;
      byType[f.type].amount += f.loss;
      totalLeak += f.loss;
      (f.orderNos || []).forEach(function (n) { flaggedOrders[n] = true; });
    });

    return {
      version: VERSION,
      params: params,
      rowCount: (records || []).length,
      orderCount: orders.length,
      totalAmount: roundWon(orders.reduce(function (s, o) { return s + o.amount; }, 0)),
      totalLeak: totalLeak,
      totalFindings: findings.length,
      flaggedOrderCount: Object.keys(flaggedOrders).length,
      byType: byType,
      typeOrder: TYPE_ORDER.slice(),
      typeMeta: TYPE_META,
      findings: findings
    };
  }

  /* ── 리포트 내보내기용 ─────────────────────────────────────── */
  function sanitizeExcelText(s) {
    var t = cleanText(s);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return t;
  }

  function csvEscape(v) {
    var s = v == null ? '' : String(v);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  var REPORT_COLUMNS = [
    { key: 'id', label: '번호' },
    { key: 'typeLabel', label: '유형' },
    { key: 'severity', label: '판정' },
    { key: 'title', label: '요약' },
    { key: 'orderNos', label: '주문번호' },
    { key: 'date', label: '주문일' },
    { key: 'recipient', label: '수취인' },
    { key: 'address', label: '배송지' },
    { key: 'product', label: '상품' },
    { key: 'loss', label: '누수 추정액(원)' },
    { key: 'basisText', label: '계산 근거' },
    { key: 'action', label: '권장 조치' }
  ];

  function findingToRow(f) {
    return {
      id: f.id,
      typeLabel: f.typeLabel,
      severity: f.severity,
      title: f.title,
      orderNos: (f.orderNos || []).join(' / '),
      date: f.date || '',
      recipient: f.recipient || '',
      address: f.address || '',
      product: f.product || '',
      loss: f.loss,
      basisText: f.basisText || '',
      action: f.action || ''
    };
  }

  function findingsToCSV(report) {
    var lines = [];
    lines.push(REPORT_COLUMNS.map(function (c) { return csvEscape(c.label); }).join(','));
    (report.findings || []).forEach(function (f) {
      var row = findingToRow(f);
      lines.push(REPORT_COLUMNS.map(function (c) {
        var v = row[c.key];
        if (c.key !== 'loss') v = sanitizeExcelText(v);
        return csvEscape(v);
      }).join(','));
    });
    lines.push('');
    lines.push(['총계', '', '', '', '', '', '', '', '', report.totalLeak, '누수 ' + report.totalFindings + '건 · 진단 주문 ' + report.orderCount + '건', ''].map(csvEscape).join(','));
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  function summaryLines(report) {
    var lines = [];
    lines.push(['진단일', formatDate(new Date())]);
    lines.push(['진단 버전', report.version]);
    lines.push(['진단한 주문(행) 수', report.rowCount]);
    lines.push(['진단한 주문번호 수', report.orderCount]);
    lines.push(['총 누수 예상 금액(원)', report.totalLeak]);
    lines.push(['누수 발견 건수', report.totalFindings]);
    lines.push(['누수 연루 주문 수', report.flaggedOrderCount]);
    lines.push([]);
    lines.push(['유형', '건수', '누수 예상액(원)']);
    TYPE_ORDER.forEach(function (t) {
      lines.push([TYPE_META[t].label, report.byType[t].count, report.byType[t].amount]);
    });
    lines.push([]);
    lines.push(['진단 기준', '값']);
    lines.push(['합배송 묶음 기간(일)', report.params.combineWindowDays]);
    lines.push(['제주 추가배송비 기준(원)', report.params.jejuFee]);
    lines.push(['도서산간 추가배송비 기준(원)', report.params.remoteFee]);
    lines.push(['표준 택배비(원)', report.params.standardCourierFee]);
    lines.push(['무료배송 배송비 비중 기준(%)', report.params.freeShippingRatioPct]);
    lines.push(['반품·교환 회수 기준(원)', report.params.returnFeeBasis]);
    return lines;
  }

  /** 무료 미리보기: 유형별 대표 1건씩 + 남은 자리는 누수 큰 순으로 채웁니다. */
  function pickPreview(report, limit) {
    limit = Math.max(1, limit || 5);
    var findings = (report && report.findings) || [];
    var picked = [];
    var pickedIds = {};
    TYPE_ORDER.forEach(function (t) {
      for (var i = 0; i < findings.length; i++) {
        if (findings[i].type === t) { picked.push(findings[i]); pickedIds[findings[i].id] = true; break; }
      }
    });
    picked.sort(function (a, b) { return b.loss - a.loss; });
    picked = picked.slice(0, limit);
    pickedIds = {};
    picked.forEach(function (f) { pickedIds[f.id] = true; });
    for (var j = 0; j < findings.length && picked.length < limit; j++) {
      if (!pickedIds[findings[j].id]) { picked.push(findings[j]); pickedIds[findings[j].id] = true; }
    }
    picked.sort(function (a, b) {
      if (b.loss !== a.loss) return b.loss - a.loss;
      return TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type);
    });
    return picked;
  }

  return {
    VERSION: VERSION,
    DEFAULT_PARAMS: DEFAULT_PARAMS,
    FIELDS: FIELDS,
    TYPE_META: TYPE_META,
    TYPE_ORDER: TYPE_ORDER,
    REPORT_COLUMNS: REPORT_COLUMNS,
    cleanText: cleanText,
    normalizeHeader: normalizeHeader,
    normalizeAddress: normalizeAddress,
    parseNumber: parseNumber,
    parseDate: parseDate,
    formatDate: formatDate,
    formatWon: formatWon,
    autoMapColumns: autoMapColumns,
    parseCSV: parseCSV,
    tableFromMatrix: tableFromMatrix,
    detectRegion: detectRegion,
    buildRecords: buildRecords,
    buildOrders: buildOrders,
    isClaimText: isClaimText,
    analyze: analyze,
    pickPreview: pickPreview,
    findingToRow: findingToRow,
    findingsToCSV: findingsToCSV,
    sanitizeExcelText: sanitizeExcelText,
    summaryLines: summaryLines,
    roundWon: roundWon
  };
});
