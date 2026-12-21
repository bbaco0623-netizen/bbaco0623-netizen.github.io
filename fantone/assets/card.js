/* FanTone — share card renderer (HTML5 Canvas → PNG, 1080 × 1440).
 * Draws the fan's original message plus all three Korean tones with romanization,
 * and a small "FanTone · seedworks.kr" watermark. No external images, no artist likeness. */
(function () {
  "use strict";

  var W = 1080, H = 1440;
  var PLEX = '"FanTonePlex", "Jua", "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  var JUA = '"Jua", "FanTonePlex", "Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  var EMOJI = '"Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';

  var THEMES = {
    sunset: {
      name: "Sunset Pink",
      bg: ["#1b0a35", "#5b1670", "#e83e8c", "#ff9a76"],
      card: "rgba(255, 250, 252, 0.95)",
      ink: "#23102f", sub: "#7b5c88", accent: "#ff4d94", accent2: "#7b4dff", accentDeep: "#c2185b",
      sectionBg: "rgba(255, 77, 148, 0.07)", pillBg: "rgba(255, 77, 148, 0.12)",
      pillBorder: "rgba(255, 77, 148, 0.38)", bar: ["#ff4d94", "#7b4dff"], light: false,
      swatch: ["#5b1670", "#e83e8c", "#ff9a76"]
    },
    midnight: {
      name: "Midnight Violet",
      bg: ["#050818", "#1a1361", "#4b24d9", "#8b5bff"],
      card: "rgba(250, 251, 255, 0.95)",
      ink: "#0f0c33", sub: "#5a5a9a", accent: "#5b6cff", accent2: "#00c2ff", accentDeep: "#3b3bd6",
      sectionBg: "rgba(91, 108, 255, 0.07)", pillBg: "rgba(91, 108, 255, 0.12)",
      pillBorder: "rgba(91, 108, 255, 0.38)", bar: ["#5b6cff", "#00c2ff"], light: false,
      swatch: ["#1a1361", "#4b24d9", "#8b5bff"]
    },
    cream: {
      name: "Cream Letter",
      bg: ["#ffe6d2", "#ffc7dc", "#d8c5ff", "#bfe2ff"],
      card: "rgba(255, 255, 255, 0.9)",
      ink: "#35213b", sub: "#88698f", accent: "#ff5c8a", accent2: "#8f6bff", accentDeep: "#d63f74",
      sectionBg: "rgba(255, 255, 255, 0.74)", pillBg: "rgba(255, 92, 138, 0.13)",
      pillBorder: "rgba(255, 92, 138, 0.42)", bar: ["#ff5c8a", "#8f6bff"], light: true,
      swatch: ["#ffc7dc", "#d8c5ff", "#bfe2ff"]
    }
  };
  var THEME_LIST = ["sunset", "midnight", "cream"].map(function (id) {
    return { id: id, name: THEMES[id].name, swatch: THEMES[id].swatch };
  });

  /* ── small drawing helpers ────────────────────────────────────────────── */
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function font(ctx, size, family, weight) {
    ctx.font = (weight || 400) + " " + size + "px " + (family || PLEX);
  }
  function spacedWidth(ctx, text, spacing) {
    var w = 0;
    var arr = Array.from(text);
    for (var i = 0; i < arr.length; i++) w += ctx.measureText(arr[i]).width + (i < arr.length - 1 ? spacing : 0);
    return w;
  }
  function drawSpaced(ctx, text, x, y, spacing, align) {
    var total = spacedWidth(ctx, text, spacing);
    var cx = align === "center" ? x - total / 2 : x;
    var arr = Array.from(text);
    for (var i = 0; i < arr.length; i++) {
      ctx.fillText(arr[i], cx, y);
      cx += ctx.measureText(arr[i]).width + spacing;
    }
    return total;
  }

  /* Word-aware wrapping: breaks Korean/English at spaces (Korean "keep-all" feel),
   * and falls back to character breaks only for tokens that are wider than a line
   * (e.g. Japanese sentences without spaces). */
  function wrapLines(ctx, text, maxWidth) {
    var paragraphs = String(text || "").split("\n");
    var lines = [];
    paragraphs.forEach(function (p) {
      var words = p.trim().split(/\s+/).filter(Boolean);
      var line = "";
      words.forEach(function (word) {
        var candidate = line ? line + " " + word : word;
        if (ctx.measureText(candidate).width <= maxWidth) { line = candidate; return; }
        if (line) { lines.push(line); line = ""; }
        if (ctx.measureText(word).width <= maxWidth) { line = word; return; }
        var chars = Array.from(word);
        var buf = "";
        chars.forEach(function (ch) {
          if (buf && ctx.measureText(buf + ch).width > maxWidth) { lines.push(buf); buf = ch; }
          else buf += ch;
        });
        line = buf;
      });
      if (line) lines.push(line);
    });
    return lines;
  }

  function ellipsize(ctx, line, maxWidth) {
    var arr = Array.from(line);
    while (arr.length > 1 && ctx.measureText(arr.join("") + "…").width > maxWidth) arr.pop();
    return arr.join("").replace(/[\s,]+$/, "") + "…";
  }

  /* Largest font size whose wrapped text fits in maxLines. */
  function fitBlock(ctx, text, opt) {
    var sizes = opt.sizes;
    var best = null;
    for (var i = 0; i < sizes.length; i++) {
      var size = Math.round(sizes[i]);
      font(ctx, size, opt.family || PLEX, opt.weight || 700);
      var lines = wrapLines(ctx, text, opt.maxWidth);
      if (lines.length <= opt.maxLines) {
        best = { size: size, lines: lines, truncated: false };
        break;
      }
    }
    if (!best) {
      var minSize = Math.round(sizes[sizes.length - 1]);
      font(ctx, minSize, opt.family || PLEX, opt.weight || 700);
      var l = wrapLines(ctx, text, opt.maxWidth);
      var cut = l.length > opt.maxLines;
      if (cut) {
        l = l.slice(0, opt.maxLines);
        l[l.length - 1] = ellipsize(ctx, l[l.length - 1], opt.maxWidth);
      }
      best = { size: minSize, lines: l, truncated: cut };
    }
    best.lineHeight = Math.round(best.size * (opt.lineHeight || 1.32));
    best.height = best.lines.length * best.lineHeight;
    return best;
  }

  function drawBlock(ctx, block, x, y, color) {
    ctx.fillStyle = color;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    for (var i = 0; i < block.lines.length; i++) {
      ctx.fillText(block.lines[i], x, y + block.size + i * block.lineHeight - Math.round(block.size * 0.08));
    }
  }

  /* ── decorations ──────────────────────────────────────────────────────── */
  function drawSparkle(ctx, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.2, -r * 0.2, r, 0);
    ctx.quadraticCurveTo(r * 0.2, r * 0.2, 0, r);
    ctx.quadraticCurveTo(-r * 0.2, r * 0.2, -r, 0);
    ctx.quadraticCurveTo(-r * 0.2, -r * 0.2, 0, -r);
    ctx.fill();
    ctx.restore();
  }
  function drawHeart(ctx, x, y, s, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.35);
    ctx.bezierCurveTo(-s * 1.1, -s * 0.35, -s * 0.45, -s * 1.05, 0, -s * 0.4);
    ctx.bezierCurveTo(s * 0.45, -s * 1.05, s * 1.1, -s * 0.35, 0, s * 0.35);
    ctx.fill();
    ctx.restore();
  }

  function drawBackground(ctx, theme) {
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, theme.bg[0]);
    g.addColorStop(0.36, theme.bg[1]);
    g.addColorStop(0.72, theme.bg[2]);
    g.addColorStop(1, theme.bg[3]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    var glow1 = ctx.createRadialGradient(W - 120, 140, 10, W - 120, 140, 420);
    glow1.addColorStop(0, theme.light ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.28)");
    glow1.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, W, H);

    var glow2 = ctx.createRadialGradient(80, H - 80, 10, 80, H - 80, 460);
    glow2.addColorStop(0, theme.light ? "rgba(255,255,255,0.6)" : "rgba(0,0,0,0.22)");
    glow2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);

    var deco = theme.light ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.72)";
    drawSparkle(ctx, 30, 56, 18, deco);
    drawSparkle(ctx, 1042, 88, 15, deco);
    drawSparkle(ctx, 1050, 1340, 20, deco);
    drawSparkle(ctx, 36, 1330, 13, deco);
    drawHeart(ctx, 1052, 640, 15, theme.light ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.6)");
    drawHeart(ctx, 26, 760, 13, theme.light ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.6)");
    drawHeart(ctx, 1036, 1010, 11, theme.light ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.5)");
  }

  function drawCardBase(ctx, theme) {
    ctx.save();
    ctx.shadowColor = "rgba(10, 0, 30, 0.38)";
    ctx.shadowBlur = 60;
    ctx.shadowOffsetY = 24;
    rr(ctx, 56, 56, 968, 1328, 52);
    ctx.fillStyle = theme.card;
    ctx.fill();
    ctx.restore();

    rr(ctx, 56, 56, 968, 1328, 52);
    var edge = ctx.createLinearGradient(56, 56, 1024, 1384);
    edge.addColorStop(0, "rgba(255,255,255,0.9)");
    edge.addColorStop(1, "rgba(255,255,255,0.15)");
    ctx.strokeStyle = edge;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function drawPill(ctx, text, rightX, top, h, size, theme, strong) {
    font(ctx, size, PLEX, 700);
    var w = ctx.measureText(text).width + 36;
    var x = rightX - w;
    rr(ctx, x, top, w, h, h / 2);
    ctx.fillStyle = strong ? theme.accent : theme.pillBg;
    ctx.fill();
    if (!strong) {
      ctx.strokeStyle = theme.pillBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = strong ? "#ffffff" : theme.accentDeep;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + 18, top + h / 2 + 1);
    ctx.textBaseline = "alphabetic";
    return w;
  }

  function gradientBar(ctx, x, y, w, h, theme, r) {
    var g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, theme.bar[0]);
    g.addColorStop(1, theme.bar[1]);
    rr(ctx, x, y, w, h, r == null ? w / 2 : r);
    ctx.fillStyle = g;
    ctx.fill();
  }

  function computeLayout(ctx, data, theme, scale, force) {
    var x0 = 112, innerW = 856;
    var toneOrder = (window.FANTONE_DATA && window.FANTONE_DATA.TONES) || [
      { id: "letter", num: "01", name: "Warm fan letter", ko: "다정한 팬레터", emoji: "💌" },
      { id: "cheesy", num: "02", name: "Cheesy simp", ko: "주접 멘트", emoji: "🫠" },
      { id: "comment", num: "03", name: "Short comment", ko: "위버스·버블 댓글", emoji: "💬" }
    ];
    var s = scale;

    /* Original message */
    var quote = fitBlock(ctx, data.original || "", {
      sizes: [32 * s, 30 * s, 28 * s, 26 * s], maxLines: 3, maxWidth: innerW - 26, lineHeight: 1.34, family: PLEX, weight: 700
    });

    /* Sections */
    var secPadTop = Math.round(16 * s), secPadBottom = Math.round(14 * s);
    var secX = x0, secW = innerW;
    var secInnerX = secX + 36, secInnerW = secW - 68;
    var sections = toneOrder.map(function (t) {
      var res = (data.results && data.results[t.id]) || { ko: "", roman: "" };
      var ko = fitBlock(ctx, res.ko || "", {
        sizes: [36 * s, 34 * s, 32 * s, 30 * s, 28 * s, 26 * s, 24 * s],
        maxLines: t.id === "comment" ? 2 : 4, maxWidth: secInnerW, lineHeight: 1.3, family: PLEX, weight: 700
      });
      var roman = fitBlock(ctx, res.roman || "", {
        sizes: [21 * s, 19 * s, 18 * s, 17 * s], maxLines: 3, maxWidth: secInnerW, lineHeight: 1.28, family: PLEX, weight: 400
      });
      var headerH = Math.round(36 * s);
      var gap1 = Math.round(6 * s), gap2 = Math.round(6 * s);
      var height = secPadTop + headerH + gap1 + ko.height + gap2 + roman.height + secPadBottom;
      return { tone: t, ko: ko, roman: roman, headerH: headerH, gap1: gap1, gap2: gap2, height: height, y: 0 };
    });

    var headerBottom = 204;
    var quoteTop = 250;
    var quoteBlockBottom = quoteTop + quote.height;
    var bridgeY = quoteBlockBottom + 26;
    var secTop = quoteBlockBottom + 52;
    var secBottomMax = 1288;

    var gap = 14;
    var total = sections.reduce(function (a, b) { return a + b.height; }, 0) + gap * (sections.length - 1);
    var avail = secBottomMax - secTop;
    if (total > avail && !force) return null; /* caller retries with smaller scale */

    var extra = avail - total;
    var extraGap = Math.min(28, extra / (sections.length - 1 + 1)); /* spread some between + above */
    var gapAdj = gap + extraGap * 0.55;
    var startY = secTop + Math.min(48, (extra - extraGap * (sections.length - 1)) / 2 + 12);
    if (startY < secTop) startY = secTop;
    var y = startY;
    sections.forEach(function (sec) {
      sec.y = y;
      y += sec.height + gapAdj;
    });

    return {
      x0: x0, innerW: innerW, quoteTop: quoteTop, quote: quote, bridgeY: bridgeY,
      sections: sections, secX: secX, secW: secW, secInnerX: secInnerX, secInnerW: secInnerW,
      secPadTop: secPadTop, headerFont: Math.round(29 * s), labelFont: Math.round(18 * s),
      meta: {
        scale: s,
        quoteTruncated: !!quote.truncated,
        truncated: !!quote.truncated || sections.some(function (sec) { return sec.ko.truncated || sec.roman.truncated; }),
        tones: sections.map(function (sec) {
          return { id: sec.tone.id, koSize: sec.ko.size, koLines: sec.ko.lines.length, koTruncated: !!sec.ko.truncated,
            romanLines: sec.roman.lines.length, romanTruncated: !!sec.roman.truncated, height: sec.height };
        })
      }
    };
  }

  function render(ctx, data, theme) {
    var layout = null;
    var scales = [1, 0.93, 0.86, 0.8, 0.74, 0.68, 0.62, 0.56];
    for (var i = 0; i < scales.length; i++) {
      layout = computeLayout(ctx, data, theme, scales[i]);
      if (layout) break;
    }
    if (!layout) layout = computeLayout(ctx, data, theme, 0.56, true);

    var x0 = layout.x0, innerW = layout.innerW, themeInk = theme.ink;

    /* ── Header ──────────────────────────────────────────────────────── */
    var logoG = ctx.createLinearGradient(x0, 112, x0 + 64, 176);
    logoG.addColorStop(0, theme.bar[0]);
    logoG.addColorStop(1, theme.bar[1]);
    ctx.beginPath();
    ctx.arc(x0 + 32, 144, 32, 0, Math.PI * 2);
    ctx.fillStyle = logoG;
    ctx.fill();
    ctx.font = "30px " + EMOJI;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.fillText("🎤", x0 + 32, 146);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    font(ctx, 56, JUA, 400);
    ctx.fillStyle = themeInk;
    ctx.fillText("FanTone", x0 + 80, 150);
    font(ctx, 15, PLEX, 700);
    ctx.fillStyle = theme.sub;
    drawSpaced(ctx, "KOREAN FAN TONE TRANSLATOR", x0 + 83, 180, 3.2, "left");

    /* pills (right) */
    var rightX = x0 + innerW;
    drawPill(ctx, "To. " + (data.addressLabel || "you"), rightX, 104, 44, 22, theme, true);
    var metaBits = [];
    metaBits.push(data.honorific === "casual" ? "반말 Casual" : "존댓말 Polite");
    if (data.situationLabel) metaBits.push(data.situationLabel);
    drawPill(ctx, metaBits.join("  ·  "), rightX, 156, 36, 18, theme, false);

    /* divider */
    ctx.strokeStyle = theme.light ? "rgba(60,30,70,0.12)" : "rgba(35,16,47,0.10)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, 204);
    ctx.lineTo(x0 + innerW, 204);
    ctx.stroke();

    /* ── Original message ────────────────────────────────────────────── */
    font(ctx, 15, PLEX, 700);
    ctx.fillStyle = theme.accentDeep;
    drawSpaced(ctx, "YOU WROTE", x0, 238, 3, "left");

    var quoteTop = layout.quoteTop;
    gradientBar(ctx, x0, quoteTop + 4, 6, layout.quote.height - 6, theme, 3);
    drawBlock(ctx, layout.quote, x0 + 26, quoteTop, "rgba(35,16,47,0.86)");
    if (theme.light) drawBlock(ctx, layout.quote, x0 + 26, quoteTop, "rgba(53,33,59,0.86)");

    /* bridge row: — 3 KOREAN WAYS TO SAY IT — */
    var by = layout.bridgeY;
    font(ctx, 14, PLEX, 700);
    var bridgeText = "3 KOREAN WAYS TO SAY IT";
    var bw = spacedWidth(ctx, bridgeText, 2.6) + 28;
    ctx.fillStyle = theme.sub;
    drawSpaced(ctx, bridgeText, x0 + innerW / 2 - bw / 2 + 14, by + 5, 2.6, "left");
    ctx.strokeStyle = theme.light ? "rgba(60,30,70,0.14)" : "rgba(35,16,47,0.12)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, by);
    ctx.lineTo(x0 + innerW / 2 - bw / 2 - 6, by);
    ctx.moveTo(x0 + innerW / 2 + bw / 2 + 6, by);
    ctx.lineTo(x0 + innerW, by);
    ctx.stroke();

    /* ── Tone sections ───────────────────────────────────────────────── */
    layout.sections.forEach(function (sec) {
      var t = sec.tone;
      rr(ctx, layout.secX, sec.y, layout.secW, sec.height, 28);
      ctx.fillStyle = theme.sectionBg;
      ctx.fill();
      if (theme.light) {
        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      /* left accent bar */
      gradientBar(ctx, layout.secX + 14, sec.y + 16, 6, sec.height - 32, theme, 3);

      var iy = sec.y + layout.secPadTop;
      var ix = layout.secInnerX;
      /* emoji disc */
      var discG = ctx.createLinearGradient(ix, iy, ix + 40, iy + 40);
      discG.addColorStop(0, theme.bar[0]);
      discG.addColorStop(1, theme.bar[1]);
      ctx.beginPath();
      ctx.arc(ix + 20, iy + sec.headerH / 2, sec.headerH / 2, 0, Math.PI * 2);
      ctx.fillStyle = discG;
      ctx.fill();
      ctx.font = Math.round(sec.headerH * 0.56) + "px " + EMOJI;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(t.emoji, ix + 20, iy + sec.headerH / 2 + 1);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";

      font(ctx, layout.headerFont, JUA, 400);
      ctx.fillStyle = themeInk;
      ctx.fillText(t.num + "  ·  " + t.name, ix + 52, iy + sec.headerH / 2 + Math.round(layout.headerFont * 0.38));

      font(ctx, layout.labelFont, PLEX, 700);
      ctx.fillStyle = theme.sub;
      ctx.textAlign = "right";
      ctx.fillText(t.ko, ix + layout.secInnerW, iy + sec.headerH / 2 + Math.round(layout.labelFont * 0.42));
      ctx.textAlign = "left";

      /* Korean text */
      var koY = iy + sec.headerH + sec.gap1;
      drawBlock(ctx, sec.ko, ix, koY, themeInk);

      /* Romanization */
      var roY = koY + sec.ko.height + sec.gap2;
      var roBlock = sec.roman;
      font(ctx, roBlock.size, PLEX, 700);
      ctx.fillStyle = theme.accentDeep;
      ctx.fillText("→", ix, roY + roBlock.size - Math.round(roBlock.size * 0.08));
      var arrowW = ctx.measureText("→").width + 10;
      font(ctx, roBlock.size, PLEX, 400);
      for (var li = 0; li < roBlock.lines.length; li++) {
        ctx.fillStyle = theme.sub;
        ctx.fillText(roBlock.lines[li], ix + arrowW, roY + roBlock.size + li * roBlock.lineHeight - Math.round(roBlock.size * 0.08));
      }
    });

    /* ── Footer watermark ────────────────────────────────────────────── */
    font(ctx, 28, JUA, 400);
    ctx.fillStyle = themeInk;
    ctx.textAlign = "center";
    ctx.fillText("FanTone · seedworks.kr", W / 2, 1336);
    font(ctx, 14, PLEX, 700);
    ctx.fillStyle = theme.sub;
    drawSpaced(ctx, "UNOFFICIAL FAN TOOL  ·  AI DRAFT — CHECK BEFORE SENDING", W / 2, 1360, 1.8, "center");
    ctx.textAlign = "left";
    return layout.meta;
  }

  function draw(canvas, data, themeId) {
    var theme = THEMES[themeId] || THEMES.sunset;
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    var ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, W, H);
    drawBackground(ctx, theme);
    drawCardBase(ctx, theme);
    var meta = render(ctx, data, theme);
    try { canvas.dataset.renderMeta = JSON.stringify(meta); } catch (e) {}
    return canvas;
  }

  var fontsPromise = null;
  function ready() {
    if (fontsPromise) return fontsPromise;
    if (!document.fonts || !document.fonts.load) { fontsPromise = Promise.resolve(); return fontsPromise; }
    fontsPromise = Promise.all([
      document.fonts.load('400 40px "Jua"', "FanTone 한국 팬 말투"),
      document.fonts.load('700 40px "FanTonePlex"', "FanTone 한국 팬 말투"),
      document.fonts.load('700 40px "FanTonePlex"', "Hello fan letter"),
      document.fonts.load('400 40px "FanTonePlex"', "bogo sipeosseoyo")
    ]).catch(function () { return []; }).then(function () {
      if (document.fonts.ready) return document.fonts.ready.catch(function () {});
    });
    return fontsPromise;
  }

  window.FanToneCard = {
    WIDTH: W, HEIGHT: H,
    themes: THEME_LIST,
    ready: ready,
    draw: draw
  };
})();
