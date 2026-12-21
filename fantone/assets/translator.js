/* FanTone — offline engine: Hangul romanization, address terms, curated preset matching,
 * fandom-term detection, and the demo phrasebook for free-form input.
 * No network, no dependencies. Works from file:// as well as seedworks.kr/fantone/. */
(function () {
  "use strict";

  var D = window.FANTONE_DATA;

  /* ── Hangul tables (Revised Romanization, simplified liaison) ─────────── */
  var CHO = ["g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t", "p", "h"];
  var JUNG = ["a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i"];
  var JONG_FINAL = ["", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "p", "l", "m", "p", "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t"];
  var JONG_NEXT = ["", "g", "kk", "gs", "n", "nj", "nh", "d", "r", "lg", "lm", "lb", "ls", "lt", "lp", "lh", "m", "b", "bs", "s", "ss", "ng", "j", "ch", "k", "t", "p", "h"];
  /* before ㄴ/ㅁ (nasalization): 감사합니다 → gamsahamnida, 설렜는지 → seollenneunji */
  var JONG_NASAL = ["", "ng", "ng", "ng", "n", "n", "n", "n", "l", "ng", "m", "m", "l", "n", "m", "l", "m", "m", "m", "n", "n", "ng", "n", "n", "ng", "n", "m", "n"];

  function splitSyllable(ch) {
    var code = ch.codePointAt(0);
    if (code < 0xAC00 || code > 0xD7A3) return null;
    var n = code - 0xAC00;
    return { cho: Math.floor(n / 588), jung: Math.floor((n % 588) / 28), jong: n % 28 };
  }
  function isHangul(ch) {
    var c = ch.codePointAt(0);
    return c >= 0xAC00 && c <= 0xD7A3;
  }
  function hasHangul(s) { return /[\uAC00-\uD7A3]/.test(s || ""); }
  function hasKana(s) { return /[\u3040-\u30FF\u31F0-\u31FF]/.test(s || ""); }
  function hasLatin(s) { return /[A-Za-z]{2,}/.test(s || ""); }

  function detectLang(s) {
    if (hasKana(s)) return "ja";
    if (hasHangul(s) && !hasLatin(s)) return "ko";
    if (hasHangul(s)) return "ko";
    return "en";
  }

  function countChars(s) { return Array.from(s || "").length; }

  /* Korean → Revised Romanization (pronunciation helper).
   * Words are romanized syllable by syllable, with final consonants moving to a
   * following vowel-initial syllable (있어요 → isseoyo, 좋아요 → johayo). */
  function romanize(text) {
    var chars = Array.from(String(text || ""));
    var out = "";
    var pending = "";
    var absorb = false; /* previous ㅎ merged into this onset (ㅎ+ㄱ → ㅋ) */
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      var syl = splitSyllable(ch);
      if (syl) {
        out += pending;
        pending = "";
        var nextSyl = null;
        if (i + 1 < chars.length) nextSyl = splitSyllable(chars[i + 1]);
        if (absorb) {
          absorb = false;
          out += JUNG[syl.jung];
          if (syl.jong > 0 && nextSyl && nextSyl.cho === 11) pending = JONG_NEXT[syl.jong];
          else out += JONG_FINAL[syl.jong];
        } else if (syl.jong > 0 && nextSyl && nextSyl.cho === 11) {
          out += CHO[syl.cho] + JUNG[syl.jung];
          pending = JONG_NEXT[syl.jong];
        } else if (syl.jong === 27 && nextSyl && (nextSyl.cho === 0 || nextSyl.cho === 3 || nextSyl.cho === 12)) {
          /* ㅎ + ㄱ/ㄷ/ㅈ → ㅋ/ㅌ/ㅊ (어떻게 → eotteoke) */
          out += CHO[syl.cho] + JUNG[syl.jung];
          pending = nextSyl.cho === 0 ? "k" : nextSyl.cho === 3 ? "t" : "ch";
          absorb = true;
        } else if (syl.jong > 0 && nextSyl && (nextSyl.cho === 2 || nextSyl.cho === 6) && JONG_NASAL[syl.jong]) {
          out += CHO[syl.cho] + JUNG[syl.jung] + JONG_NASAL[syl.jong];
        } else {
          out += CHO[syl.cho] + JUNG[syl.jung] + JONG_FINAL[syl.jong];
        }
      } else if (/\s/.test(ch)) {
        out += pending;
        pending = "";
        out += " ";
      } else {
        out += pending;
        pending = "";
        if (ch === "…") out += "...";
        else if (ch === "·") out += " ";
        else if (/[A-Za-z0-9]/.test(ch) || /[.,!?~'"()\-:;]/.test(ch)) out += ch;
        /* emoji and other symbols are dropped from the pronunciation line */
      }
    }
    out += pending;
    out = out.replace(/\s+/g, " ");
    out = out.replace(/\s+([.,!?])/g, "$1");
    out = out.replace(/,\s*\./g, ".");
    out = out.replace(/,{2,}/g, ",");
    out = out.replace(/\.{2,}/g, "...");
    out = out.replace(/^[\s.,!?~]+/, "").trim();
    out = out.replace(/(^|[.!?]\s+)([a-z])/g, function (m, p1, p2) { return p1 + p2.toUpperCase(); });
    return out;
  }

  /* ── Address terms ────────────────────────────────────────────────────── */
  function endsWithBatchim(name) {
    var chars = Array.from(name || "");
    if (!chars.length) return false;
    var last = chars[chars.length - 1];
    var syl = splitSyllable(last);
    if (syl) return syl.jong > 0;
    if (/[A-Za-z]/.test(last)) return !/[aeiouyAEIOUY]/.test(last);
    return false;
  }

  function sanitizeName(raw) {
    var s = String(raw || "").normalize("NFKC");
    s = s.replace(/<[^>]*>/g, " ");
    try { s = s.replace(/[^\p{L}\p{N} ._-]/gu, " "); }
    catch (e) { s = s.replace(/[^가-힣A-Za-z0-9 ._-]/g, " "); }
    s = s.replace(/\s+/g, " ").trim();
    s = Array.from(s).slice(0, 16).join("");
    return s;
  }

  function buildCall(addressId, rawName, honorific) {
    if (addressId === "name") {
      var name = sanitizeName(rawName);
      if (!name) return { vocative: "", prefix: "", display: "" };
      if (honorific === "casual") {
        var v = name + (endsWithBatchim(name) ? "아" : "야");
        return { vocative: v, prefix: v + ", ", display: v };
      }
      return { vocative: name + " 님", prefix: name + " 님, ", display: name + " 님" };
    }
    var map = { oppa: "오빠", unnie: "언니", hyung: "형", nuna: "누나" };
    var fixed = map[addressId];
    if (!fixed) return { vocative: "", prefix: "", display: "" };
    return { vocative: fixed, prefix: fixed + ", ", display: fixed };
  }

  /* ── Canonical matching (for curated examples) ────────────────────────── */
  function canon(s) {
    var t = String(s || "").normalize("NFKC").toLowerCase();
    t = t.replace(/\s+/g, "");
    try { t = t.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, ""); } catch (e) {}
    t = t.replace(/[!?.,'"“”‘’~:;()\[\]{}\-–—…。、！？]/g, "");
    return t;
  }

  function findPreset(text) {
    var c = canon(text);
    if (!c) return null;
    for (var i = 0; i < D.PRESETS.length; i++) {
      if (canon(D.PRESETS[i].text) === c) return D.PRESETS[i];
    }
    return null;
  }

  /* ── Fandom-term detection ────────────────────────────────────────────── */
  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

  function detectTerms(text) {
    var src = String(text || "");
    var lower = src.toLowerCase();
    var hits = [];
    for (var i = 0; i < D.GLOSSARY.length; i++) {
      var g = D.GLOSSARY[i];
      var enHit = false, jaHit = false;
      if (g.en && g.en.length >= 2) {
        var re = new RegExp("\\b" + escapeRe(g.en.toLowerCase()) + "\\b", "i");
        enHit = re.test(lower);
      }
      if (!enHit && g.ja && g.ja.length >= 2 && /[぀-ヿ]/.test(g.ja)) {
        jaHit = src.indexOf(g.ja) !== -1;
      }
      if (enHit || jaHit) hits.push({ en: g.en, ja: g.ja, ko: g.ko, len: g.en.length });
    }
    hits.sort(function (a, b) { return b.len - a.len; });
    var picked = [];
    for (var k = 0; k < hits.length && picked.length < 5; k++) {
      var h = hits[k];
      var covered = picked.some(function (p) {
        return new RegExp("\\b" + escapeRe(h.en.toLowerCase()) + "\\b", "i").test(p.en);
      });
      if (covered) continue;
      if (picked.some(function (p) { return p.ko === h.ko && p.en === h.en; })) continue;
      picked.push({ from: h.en, to: h.ko });
    }
    return picked;
  }

  /* ── Clause helpers for the demo phrasebook ───────────────────────────── */
  function dedupeClauses(list) {
    var seen = {};
    var uniq = [];
    list.forEach(function (c) {
      if (!c || seen[c]) return;
      seen[c] = true;
      uniq.push(c);
    });
    return uniq.filter(function (c) {
      return !uniq.some(function (other) {
        return other !== c && other.length > c.length && other.slice(-c.length) === c;
      });
    });
  }

  function applyTemplate(tpl, callPrefix) {
    return String(tpl || "").replace(/\{call\}/g, callPrefix || "").trim();
  }

  function endSentence(s) {
    s = String(s || "").trim();
    if (!s) return s;
    return /[.!?~ㅋㅎ]$/.test(s) || /[.!?。！？]$/.test(s) ? s : s + ".";
  }

  function clipChars(s, max) {
    var arr = Array.from(s);
    if (arr.length <= max) return s;
    return arr.slice(0, max - 1).join("").replace(/[\s,]+$/, "") + "…";
  }

  /* ── Local translation (offline demo) ─────────────────────────────────── */
  function localTranslate(opts) {
    var text = String(opts.text || "").trim();
    var honorific = opts.honorific === "casual" ? "casual" : "polite";
    var addressId = opts.addressId || "none";
    var situationId = D.SITUATION_BASE[opts.situationId] ? opts.situationId : "anytime";
    var call = buildCall(addressId, opts.name, honorific);
    var isPolite = honorific === "polite";

    var preset = findPreset(text);
    var results = {};
    var terms = [];
    var notice = null;

    if (preset) {
      var src = preset.out[honorific] || preset.out.polite;
      D.TONES.forEach(function (t) {
        results[t.id] = {
          ko: applyTemplate(src[t.id], call.prefix),
          meaning: preset.meanings[t.id] || ""
        };
      });
      terms = (preset.terms || []).map(function (x) { return { from: x.from, to: x.to }; });
      return {
        ok: true, mode: "demo", presetId: preset.id, results: results, terms: terms,
        notice: { type: "preset", text: "Curated example — human-written Korean for this exact message." }
      };
    }

    var lang = detectLang(text);
    var base = D.SITUATION_BASE[situationId] || D.SITUATION_BASE.anytime;
    var genericMeaning = {
      letter: "Built from your message with the heart of a sincere Korean fan letter.",
      cheesy: "Playful, over-the-top praise in the style Korean fans post for fun.",
      comment: "A short comment you can paste on Weverse or Bubble."
    };

    /* Already Korean: keep the fan's words, just adjust the wrapping. */
    if (lang === "ko") {
      var cleanKo = text.replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim();
      var firstLine = cleanKo.split(/\n/)[0].trim();
      var mSent = firstLine.match(/^.*?[.!?。！？](?:\s|$)/);
      var firstSent = (mSent ? mSent[0] : firstLine).trim();
      var letterBody = endSentence(cleanKo);
      var hasCheer = /응원/.test(cleanKo);
      results.letter = {
        ko: call.prefix + letterBody + (hasCheer ? "" : (isPolite ? " 항상 응원할게요!" : " 항상 응원할게!")),
        meaning: genericMeaning.letter
      };
      results.cheesy = {
        ko: call.prefix + letterBody + (isPolite
          ? " 진짜 이 마음 어떻게 해야 할지 모르겠어요… 역시 내 최애는 최고예요! 🫠"
          : " 진짜 이 마음 어떻게 해야 할지 모르겠어… 역시 내 최애는 최고야! 🫠"),
        meaning: genericMeaning.cheesy
      };
      results.comment = {
        ko: clipChars(call.prefix + firstSent + " " + base.emoji, 80),
        meaning: genericMeaning.comment
      };
      return {
        ok: true, mode: "demo", presetId: null, results: results, terms: detectTerms(cleanKo),
        notice: { type: "korean", text: "Your message is already Korean, so FanTone only styled the tone lightly." }
      };
    }

    /* Phrasebook (English + Japanese). */
    var matched = [];
    if (lang !== "ja" || hasLatin(text)) {
      D.EN_RULES.forEach(function (r) { if (r.re.test(text)) matched.push(r); });
    }
    if (hasKana(text)) {
      D.JA_RULES.forEach(function (r) { if (r.re.test(text)) matched.push(r); });
    }
    if (matched.length) {
      var matchedIds = {};
      matched.forEach(function (r) { matchedIds[r.id] = true; });
      matched = matched.filter(function (r) {
        return !(r.skipIf && r.skipIf.some(function (id) { return matchedIds[id]; }));
      });
    }
    var clauses = dedupeClauses(matched.map(function (r) { return r.ko[honorific]; })).slice(0, 5);
    var fallbackUsed = false;
    if (!clauses.length) {
      clauses = [base[honorific]];
      fallbackUsed = true;
    }
    var core = clauses.join(". ");
    var coreEnded = endSentence(core);
    var hasSupport = clauses.some(function (c) { return c.indexOf("응원") !== -1; });
    var closing = hasSupport ? "" : (isPolite ? " 항상 응원할게요!" : " 항상 응원할게!");

    results.letter = {
      ko: call.prefix + coreEnded + closing,
      meaning: genericMeaning.letter
    };
    results.cheesy = {
      ko: call.prefix + coreEnded + (isPolite
        ? " 진짜 이 마음 어떻게 해야 할지 모르겠어요… 역시 내 최애는 최고예요! 🫠"
        : " 진짜 이 마음 어떻게 해야 할지 모르겠어… 역시 내 최애는 최고야! 🫠"),
      meaning: genericMeaning.cheesy
    };
    var commentFirst = clauses[0];
    results.comment = {
      ko: clipChars(call.prefix + commentFirst + " " + base.emoji, 80),
      meaning: genericMeaning.comment
    };

    return {
      ok: true, mode: "demo", presetId: null, results: results, terms: detectTerms(text),
      notice: {
        type: fallbackUsed ? "fallback" : "phrasebook",
        text: fallbackUsed
          ? "The offline phrasebook couldn't find this wording, so it used a " + base.emoji + " situation template. Connect the AI endpoint for full free-form translation."
          : "Offline phrasebook matched " + matched.length + " phrase" + (matched.length > 1 ? "s" : "") + ". Connect the AI endpoint for full free-form translation."
      }
    };
  }

  window.FanToneEngine = {
    romanize: romanize,
    countChars: countChars,
    detectLang: detectLang,
    hasHangul: hasHangul,
    hasKana: hasKana,
    buildCall: buildCall,
    sanitizeName: sanitizeName,
    endsWithBatchim: endsWithBatchim,
    canon: canon,
    findPreset: findPreset,
    detectTerms: detectTerms,
    localTranslate: localTranslate
  };
})();
