/* FanTone — app controller: renders the studio, handles the free-try counter,
 * talks to the optional Cloudflare Worker API (Gemini) with offline demo fallback,
 * and drives the PNG share-card and upgrade modals. */
(function () {
  "use strict";

  var CFG = window.FANTONE_CONFIG || {};
  var D = window.FANTONE_DATA;
  var E = window.FanToneEngine;
  var CARD = window.FanToneCard;

  var USAGE_KEY = "fantone_usage_v1";
  var COMMENT_LIMIT = 300; /* Weverse / Bubble input limit reference */
  var X_LIMIT = 280;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  var state = {
    addressId: "oppa",
    name: "",
    honorific: "polite",
    situationId: "anytime",
    activePresetId: null,
    result: null,
    cardTheme: "sunset",
    usage: { date: "", count: 0 },
    limit: Number(CFG.DAILY_FREE_LIMIT) || 3,
    busy: false,
    apiConfigured: Boolean(String(CFG.API_BASE || "").trim())
  };

  /* ── usage (free 3/day, browser-local; server counts by IP when API is on) ── */
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function loadUsage() {
    state.usage = { date: todayKey(), count: 0 };
    try {
      var raw = localStorage.getItem(USAGE_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && o.date === state.usage.date && typeof o.count === "number") {
          state.usage.count = Math.max(0, Math.min(state.limit, Math.floor(o.count)));
        }
      }
    } catch (e) {}
  }
  function saveUsage() {
    try { localStorage.setItem(USAGE_KEY, JSON.stringify(state.usage)); } catch (e) {}
  }
  function remaining() { return Math.max(0, state.limit - state.usage.count); }

  function updateUsageUI() {
    var rem = remaining();
    $("freeLeft").textContent = String(rem);
    $("freeLimit").textContent = String(state.limit);
    $("freePill").classList.toggle("is-empty", rem <= 0);
    var sub;
    if (rem > 0) sub = rem + " free " + (rem === 1 ? "try" : "tries") + " left today";
    else sub = "Free tries used up — upgrade or come back tomorrow";
    $("btnSub").textContent = sub;
  }

  /* ── render static controls ─────────────────────────────────────────── */
  function renderExamples() {
    $("exampleChips").innerHTML = D.PRESETS.map(function (p) {
      return '<button type="button" class="chip" data-preset="' + esc(p.id) + '" title="' + esc(p.text) + '">' +
        '<span class="flag" aria-hidden="true">' + p.flag + '</span>' + esc(p.tag) + "</button>";
    }).join("");
  }

  function renderAddresses() {
    $("addrGrid").innerHTML = D.ADDRESSES.map(function (a) {
      return '<button type="button" class="addr' + (a.id === state.addressId ? " is-active" : "") + '" data-addr="' + a.id +
        '" role="radio" aria-checked="' + (a.id === state.addressId) + '">' +
        '<span class="addr-emoji" aria-hidden="true">' + a.emoji + "</span>" +
        '<span class="addr-txt"><span class="addr-ko">' + esc(a.label) + '</span><span class="addr-sub">' + esc(a.sub) + "</span></span></button>";
    }).join("");
  }

  function renderSituations() {
    $("situationChips").innerHTML = D.SITUATIONS.map(function (s) {
      return '<button type="button" class="chip' + (s.id === state.situationId ? " is-active" : "") + '" data-sit="' + s.id +
        '" role="radio" aria-checked="' + (s.id === state.situationId) + '">' +
        '<span aria-hidden="true">' + s.emoji + "</span> " + esc(s.label) + "</button>";
    }).join("");
  }

  function renderDictionary() {
    var previewIds = ["bias", "my bias", "ult bias", "bias wrecker", "comeback", "debut", "fansign", "photocard",
      "lightstick", "selca", "aegyo", "maknae", "full group", "ending fairy", "weverse", "bubble", "fan letter", "fandom"];
    var preview = D.GLOSSARY.filter(function (g) { return previewIds.indexOf(g.en) !== -1; });
    $("dictPreview").innerHTML = preview.map(function (g) {
      return '<span class="dict-pill"><b>' + esc(g.en) + '</b> <i>→</i> ' + esc(g.ko) + "</span>";
    }).join("");
    $("dictAll").innerHTML = D.GLOSSARY.map(function (g) {
      return '<span class="dict-pill"><b>' + esc(g.en) + '</b> <i>→</i> ' + esc(g.ko) + "</span>";
    }).join("");
    $("dictCount").textContent = String(D.GLOSSARY.length);
  }

  function renderThemes() {
    $("themeSwatches").innerHTML = CARD.themes.map(function (t) {
      var grad = "linear-gradient(135deg," + t.swatch.join(",") + ")";
      return '<button type="button" class="theme-swatch' + (t.id === state.cardTheme ? " is-active" : "") + '" data-theme="' + t.id +
        '" role="radio" aria-checked="' + (t.id === state.cardTheme) + '"><span class="dot" style="background:' + grad + '"></span>' + esc(t.name) + "</button>";
    }).join("");
  }

  function syncChoiceUI() {
    Array.prototype.forEach.call(document.querySelectorAll("#exampleChips .chip"), function (b) {
      b.classList.toggle("is-active", b.dataset.preset === state.activePresetId);
    });
    Array.prototype.forEach.call(document.querySelectorAll("#addrGrid .addr"), function (b) {
      var on = b.dataset.addr === state.addressId;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-checked", String(on));
    });
    Array.prototype.forEach.call(document.querySelectorAll("#honorificSeg button"), function (b) {
      var on = b.dataset.hon === state.honorific;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    Array.prototype.forEach.call(document.querySelectorAll("#situationChips .chip"), function (b) {
      var on = b.dataset.sit === state.situationId;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-checked", String(on));
    });
    $("nameRow").hidden = state.addressId !== "name";
  }

  /* ── toast ──────────────────────────────────────────────────────────── */
  var toastTimer = null;
  function toast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("is-show"); }, 2800);
  }

  /* ── translation ────────────────────────────────────────────────────── */
  function setLoading(on) {
    var btn = $("translateBtn");
    btn.disabled = on;
    btn.querySelector(".btn-label").textContent = on ? "✨ Translating…" : "✨ Translate into Korean fan tone";
    if (!on) updateUsageUI();
    else $("btnSub").textContent = "Crafting your Korean fan tones";
  }

  function callWorker(payload) {
    var base = String(CFG.API_BASE || "").replace(/\/+$/, "");
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 20000);
    return fetch(base + "/api/fantone/translate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal
    }).then(function (res) {
      clearTimeout(timer);
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok) {
          var err = new Error((data && data.message) || ("HTTP " + res.status));
          err.code = (data && data.error) || ("http_" + res.status);
          err.status = res.status;
          throw err;
        }
        if (!data || !data.results) {
          var err2 = new Error("Unexpected response from the FanTone API");
          err2.code = "bad_response";
          throw err2;
        }
        return data;
      });
    }, function () {
      clearTimeout(timer);
      var err3 = new Error("Network error");
      err3.code = "network";
      throw err3;
    });
  }

  async function handleTranslate(ev) {
    if (ev && ev.preventDefault) ev.preventDefault();
    var inputEl = $("inputText");
    var text = inputEl.value.replace(/\r/g, "").trim();
    if (!text) {
      inputEl.classList.add("is-error");
      inputEl.focus();
      toast("Write your message first ✍️");
      return;
    }
    inputEl.classList.remove("is-error");
    if (E.countChars(text) > 500) { toast("Please keep it under 500 characters"); return; }
    if (state.busy) return;
    if (remaining() <= 0) { openUpgradeModal("limit"); return; }

    state.busy = true;
    setLoading(true);
    var payload = {
      text: text,
      addressId: state.addressId,
      name: state.addressId === "name" ? E.sanitizeName(state.name) : "",
      honorific: state.honorific,
      situationId: state.situationId
    };

    var out = null;
    var apiError = null;
    if (state.apiConfigured) {
      try {
        out = await callWorker(payload);
      } catch (err) {
        if (err && err.code === "rate_limited") {
          state.usage.count = state.limit;
          saveUsage(); updateUsageUI();
          state.busy = false; setLoading(false);
          openUpgradeModal("limit");
          return;
        }
        apiError = err;
        out = null;
      }
    }

    if (out) {
      out.mode = "ai";
      if (typeof out.remaining === "number") {
        state.usage.count = Math.max(0, state.limit - out.remaining);
        saveUsage(); updateUsageUI();
      } else {
        state.usage.count = Math.min(state.limit, state.usage.count + 1);
        saveUsage(); updateUsageUI();
      }
    } else {
      if (!state.apiConfigured) await sleep(420);
      out = E.localTranslate(payload);
      if (apiError) {
        out.notice = {
          type: "fallback_error",
          text: "AI server could not be reached (" + (apiError.message || "connection error") + "). Used the built-in demo engine instead — this try was counted locally."
        };
      }
      state.usage.count = Math.min(state.limit, state.usage.count + 1);
      saveUsage(); updateUsageUI();
    }

    var results = {};
    D.TONES.forEach(function (t) {
      var r = (out.results && out.results[t.id]) || {};
      var ko = String(r.ko || "").trim();
      results[t.id] = { ko: ko, roman: E.romanize(ko), meaning: String(r.meaning || "").trim() };
    });

    state.result = {
      text: text,
      results: results,
      terms: Array.isArray(out.terms) ? out.terms.slice(0, 6) : [],
      mode: out.mode || "demo",
      notice: out.notice || null,
      addressId: state.addressId,
      name: state.name,
      honorific: state.honorific,
      situationId: state.situationId,
      presetId: out.presetId || null
    };

    renderResults();
    state.busy = false;
    setLoading(false);
    revealResults();
  }

  /* Bring the result panel into view: always on narrow screens, and on desktop
   * when the panel header has scrolled above the viewport. */
  function revealResults() {
    var panel = document.querySelector(".output-panel");
    if (!panel || !panel.scrollIntoView) return;
    if (window.innerWidth <= 980) {
      panel.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    var top = panel.getBoundingClientRect().top;
    if (top < 130) panel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderResults() {
    var r = state.result;
    if (!r) return;
    $("emptyState").hidden = true;
    $("resultsWrap").hidden = false;

    var badge = $("modeBadge");
    if (r.mode === "ai") { badge.textContent = "AI · GEMINI"; badge.classList.add("is-ai"); }
    else { badge.textContent = "DEMO ENGINE"; badge.classList.remove("is-ai"); }

    var notice = $("engineNotice");
    if (r.notice && r.notice.text) {
      notice.hidden = false;
      notice.textContent = r.notice.text;
      notice.classList.toggle("is-ok", r.notice.type === "phrasebook" || r.notice.type === "preset");
    } else {
      notice.hidden = true;
    }

    $("resultsList").innerHTML = D.TONES.map(function (t, i) {
      var res = r.results[t.id] || { ko: "", roman: "", meaning: "" };
      var n = E.countChars(res.ko);
      var overW = n > COMMENT_LIMIT;
      var overX = n > X_LIMIT;
      return '<article class="result-card" data-tone="' + t.id + '" style="animation-delay:' + (i * 70) + 'ms">' +
        '<div class="result-head">' +
          '<div class="result-num" aria-hidden="true">' + t.num + "</div>" +
          '<div class="result-title"><b>' + t.emoji + " " + esc(t.name) + "</b><small>" + esc(t.ko) + " · " + esc(t.desc) + "</small></div>" +
          '<button type="button" class="copy-btn" data-copy="' + t.id + '" aria-label="Copy ' + esc(t.name) + '">Copy</button>' +
        "</div>" +
        '<p class="result-ko" lang="ko">' + esc(res.ko) + "</p>" +
        '<p class="result-roman" lang="ko-Latn">' + esc(res.roman) + "</p>" +
        (res.meaning ? '<p class="result-meaning">' + esc(res.meaning) + "</p>" : "") +
        '<div class="result-meta">' +
          '<span class="cc' + (overW ? " is-over" : "") + '">Weverse · Bubble <b>' + n + "</b> / " + COMMENT_LIMIT + "</span>" +
          '<span class="cc' + (overX ? " is-over" : "") + '">X <b>' + n + "</b> / " + X_LIMIT + "</span>" +
        "</div>" +
      "</article>";
    }).join("");

    var termsRow = $("termsRow");
    if (r.terms && r.terms.length) {
      termsRow.hidden = false;
      termsRow.innerHTML = '<span class="terms-label">FANDOM TERMS SWAPPED</span>' + r.terms.map(function (x) {
        return '<span class="term-chip"><b>' + esc(x.from) + "</b> <span>→ " + esc(x.to) + "</span></span>";
      }).join("");
    } else {
      termsRow.hidden = true;
      termsRow.innerHTML = "";
    }
  }

  /* ── copy ───────────────────────────────────────────────────────────── */
  function legacyCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  function copyTone(toneId, btn) {
    if (!state.result) return;
    var text = (state.result.results[toneId] || {}).ko || "";
    if (!text) return;
    var done = function () {
      if (btn) {
        var old = btn.textContent;
        btn.textContent = "Copied ✓";
        btn.classList.add("is-copied");
        setTimeout(function () { btn.textContent = old; btn.classList.remove("is-copied"); }, 1600);
      }
      toast("Copied ✓ — paste it on Weverse or Bubble");
    };
    var fail = function () {
      if (legacyCopy(text)) done();
      else toast("Could not copy automatically — select the text and copy it.");
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fail);
    } else {
      fail();
    }
  }

  /* ── share card ─────────────────────────────────────────────────────── */
  function currentCardData() {
    var r = state.result;
    if (!r) return null;
    var call = E.buildCall(r.addressId, r.name, r.honorific);
    var sit = D.SITUATIONS.filter(function (s) { return s.id === r.situationId; })[0] || D.SITUATIONS[0];
    return {
      original: r.text,
      addressLabel: call.display || "you",
      situationLabel: sit.emoji + " " + sit.label,
      honorific: r.honorific,
      results: r.results
    };
  }

  async function drawCardPreview() {
    if (!state.result) return;
    await CARD.ready();
    CARD.draw($("cardCanvas"), currentCardData(), state.cardTheme);
  }

  async function openCardModal() {
    if (!state.result) { toast("Translate a message first ✨"); return; }
    await drawCardPreview();
    openModal($("cardModal"));
  }

  function downloadCard() {
    if (!state.result) return;
    drawCardPreview().then(function () {
      var fname = "fantone-card-" + todayKey() + ".png";
      var canvas = $("cardCanvas");
      var saveUrl = function (url, revoke) {
        var a = document.createElement("a");
        a.href = url;
        a.download = fname;
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (revoke) setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
        toast("PNG downloaded — post it on X with #Kpop 💜");
      };
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (!blob) { toast("Could not create the PNG — press and hold the preview to save it."); return; }
          saveUrl(URL.createObjectURL(blob), true);
        }, "image/png");
      } else {
        saveUrl(canvas.toDataURL("image/png"), false);
      }
    });
  }

  function shareOnX() {
    if (!state.result) return;
    var r = state.result;
    var txt = "My fan letter in Korean, 3 ways ✨\n\n" +
      "💌 " + r.results.letter.ko + "\n" +
      "🫠 " + r.results.cheesy.ko + "\n" +
      "💬 " + r.results.comment.ko + "\n\nKorean fan-tone translator:";
    var url = "https://twitter.com/intent/tweet?text=" + encodeURIComponent(txt) + "&url=" + encodeURIComponent(CFG.SITE_URL || "https://seedworks.kr/fantone/");
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function reportResult() {
    if (state.apiConfigured) {
      var base = String(CFG.API_BASE || "").replace(/\/+$/, "");
      fetch(base + "/api/fantone/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: "inappropriate_output", mode: state.result ? state.result.mode : "demo" })
      }).catch(function () {});
    }
    toast("Thanks — reported. We review these to keep FanTone safe.");
  }

  /* ── modals ─────────────────────────────────────────────────────────── */
  var lastFocus = null;
  function openModal(el) {
    lastFocus = document.activeElement;
    el.classList.add("is-open");
    el.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    var btn = el.querySelector(".modal-close");
    if (btn) btn.focus();
  }
  function closeModal(el) {
    el.classList.remove("is-open");
    el.setAttribute("aria-hidden", "true");
    if (!document.querySelector(".modal-backdrop.is-open")) document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }

  function updatePolarStatus() {
    var el = $("polarStatus");
    if (CFG.POLAR_CREDIT_URL || CFG.POLAR_MONTHLY_URL) {
      el.textContent = "Secure checkout via Polar · $1.99 credit pack / $2.99 per month · taxes & receipts handled by Polar.";
      el.classList.remove("is-warn");
    } else {
      el.textContent = "Polar checkout links are not connected yet — they will open right here as soon as payments go live.";
      el.classList.add("is-warn");
    }
  }

  function openUpgradeModal(reason) {
    if (reason === "limit") {
      $("upgradeTitle").textContent = "You've used all 3 free tries today 💫";
      $("upgradeSub").textContent = "Come back tomorrow for 3 more free tries — or keep going right now with a credit pack or Pro.";
    } else {
      $("upgradeTitle").textContent = "Unlock unlimited Korean fan tones";
      $("upgradeSub").textContent = "No account needed. Payments are handled by Polar — cancel anytime.";
    }
    updatePolarStatus();
    openModal($("upgradeModal"));
  }

  function handlePlanClick(plan) {
    var url = plan === "credit" ? CFG.POLAR_CREDIT_URL : CFG.POLAR_MONTHLY_URL;
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    if (!$("upgradeModal").classList.contains("is-open")) openUpgradeModal("default");
    toast("Polar checkout is coming soon — payments are not live yet 💜");
  }

  /* ── init ───────────────────────────────────────────────────────────── */
  function init() {
    loadUsage();
    renderExamples();
    renderAddresses();
    renderSituations();
    renderDictionary();
    renderThemes();
    syncChoiceUI();
    updateUsageUI();

    var modeNote = $("modeNote");
    modeNote.hidden = false;
    if (state.apiConfigured) {
      modeNote.innerHTML = "<b>AI mode:</b> connected to the FanTone API (Gemini Flash-Lite). Free " + state.limit + " tries a day per IP — the server counts them.";
      $("modeBadge").textContent = "AI · GEMINI";
      $("modeBadge").classList.add("is-ai");
    } else {
      modeNote.innerHTML = "<b>Demo mode:</b> curated examples and the built-in phrasebook work offline in your browser, right now. To switch on free-form AI translation, set <b>API_BASE</b> in <b>assets/config.js</b> to your Cloudflare Worker URL.";
      $("modeBadge").textContent = "DEMO ENGINE";
    }

    /* textarea */
    var inputEl = $("inputText");
    inputEl.addEventListener("input", function () {
      var n = E.countChars(inputEl.value);
      var c = $("inputCount");
      c.textContent = n + " / 500";
      c.classList.toggle("is-over", n > 500);
      inputEl.classList.remove("is-error");
      if (state.activePresetId) {
        var p = D.PRESETS.filter(function (x) { return x.id === state.activePresetId; })[0];
        if (!p || E.canon(inputEl.value) !== E.canon(p.text)) {
          state.activePresetId = null;
          syncChoiceUI();
        }
      }
    });

    /* example chips */
    $("exampleChips").addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-preset]");
      if (!btn) return;
      var p = D.PRESETS.filter(function (x) { return x.id === btn.dataset.preset; })[0];
      if (!p) return;
      state.activePresetId = p.id;
      state.situationId = p.situation;
      inputEl.value = p.text;
      inputEl.classList.remove("is-error");
      $("inputCount").textContent = E.countChars(p.text) + " / 500";
      $("inputCount").classList.remove("is-over");
      syncChoiceUI();
      inputEl.focus();
    });

    /* address chips */
    $("addrGrid").addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-addr]");
      if (!btn) return;
      state.addressId = btn.dataset.addr;
      syncChoiceUI();
      if (state.addressId === "name") $("biasName").focus();
    });
    $("biasName").addEventListener("input", function () { state.name = this.value; });

    /* honorific segmented control */
    $("honorificSeg").addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-hon]");
      if (!btn) return;
      state.honorific = btn.dataset.hon;
      syncChoiceUI();
    });

    /* situation chips */
    $("situationChips").addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-sit]");
      if (!btn) return;
      state.situationId = btn.dataset.sit;
      syncChoiceUI();
    });

    /* translate */
    $("translateForm").addEventListener("submit", handleTranslate);

    /* result actions */
    $("resultsList").addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-copy]");
      if (!btn) return;
      copyTone(btn.dataset.copy, btn);
    });
    $("cardBtn").addEventListener("click", openCardModal);
    $("shareXBtn").addEventListener("click", shareOnX);
    $("reportBtn").addEventListener("click", reportResult);

    /* card modal */
    $("themeSwatches").addEventListener("click", function (ev) {
      var btn = ev.target.closest("[data-theme]");
      if (!btn) return;
      state.cardTheme = btn.dataset.theme;
      renderThemes();
      drawCardPreview();
    });
    $("downloadBtn").addEventListener("click", downloadCard);

    /* upgrade triggers */
    $("upgradeBtn").addEventListener("click", function () { openUpgradeModal("default"); });
    document.querySelectorAll("[data-open-upgrade]").forEach(function (b) {
      b.addEventListener("click", function () { openUpgradeModal("default"); });
    });
    document.querySelectorAll("[data-plan]").forEach(function (b) {
      b.addEventListener("click", function () { handlePlanClick(b.dataset.plan); });
    });

    /* modal closing */
    document.querySelectorAll(".modal-backdrop").forEach(function (bd) {
      bd.addEventListener("click", function (ev) { if (ev.target === bd) closeModal(bd); });
    });
    document.querySelectorAll("[data-close-modal]").forEach(function (b) {
      b.addEventListener("click", function () { closeModal(b.closest(".modal-backdrop")); });
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        document.querySelectorAll(".modal-backdrop.is-open").forEach(closeModal);
      }
    });
  }

  /* Small public hook for QA / console testing */
  window.FanTone = {
    state: state,
    resetUsage: function () { state.usage = { date: todayKey(), count: 0 }; saveUsage(); updateUsageUI(); },
    redrawCard: drawCardPreview
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
