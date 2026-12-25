(function () {
  "use strict";

  // 1. Theme toggle (defaults to OS preference; persists only if user clicks)
  var root = document.documentElement;
  var toggleBtn = document.querySelector(".theme-toggle");

  function effectiveTheme() {
    var explicit = root.getAttribute("data-theme");
    if (explicit === "dark" || explicit === "light") return explicit;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function syncToggleLabel() {
    if (!toggleBtn) return;
    var current = effectiveTheme();
    var next = current === "dark" ? "light" : "dark";
    toggleBtn.setAttribute("aria-label", "Switch to " + next + " theme");
    toggleBtn.setAttribute("title", "Switch to " + next + " theme");
  }

  if (toggleBtn) {
    syncToggleLabel();
    toggleBtn.addEventListener("click", function () {
      var next = effectiveTheme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try {
        localStorage.setItem("theme", next);
      } catch (e) {
        // Ignore storage errors in restricted contexts
      }
      syncToggleLabel();
      window.dispatchEvent(new CustomEvent("themechange", { detail: { theme: next } }));
    });
  }

  // 2. Obfuscated email + click-to-copy on Home pill
  document.querySelectorAll(".js-email").forEach(function (el) {
    var addr = el.dataset.u + "@" + el.dataset.d;
    el.setAttribute("href", "mailto:" + addr);
    el.setAttribute("title", "Click to copy " + addr);
    var label = el.querySelector(".js-email-label");
    var resetTimer = null;

    el.addEventListener("click", function (ev) {
      if (!navigator.clipboard || !navigator.clipboard.writeText) return;
      ev.preventDefault();
      navigator.clipboard.writeText(addr).then(function () {
        el.classList.add("is-copied");
        if (label) label.textContent = "Copied";
        clearTimeout(resetTimer);
        resetTimer = setTimeout(function () {
          el.classList.remove("is-copied");
          if (label) label.textContent = "Email";
        }, 1600);
      }).catch(function () {
        window.location.href = "mailto:" + addr;
      });
    });
  });

  document.querySelectorAll(".js-email-text").forEach(function (el) {
    var addr = el.dataset.u + "@" + el.dataset.d;
    el.setAttribute("href", "mailto:" + addr);
    el.textContent = addr;
  });

  // 3. Subtle animated topographic contour backdrop (Home hero only)
  var canvas = document.getElementById("topo-canvas");
  if (canvas && canvas.getContext) {
    var ctx = canvas.getContext("2d");
    var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Deterministic permutation table for smooth 2D gradient noise
    var perm = new Uint8Array(512);
    var p = [
      151,160,137,91,90,15,131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,
      8,99,37,240,21,10,23,190,6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,
      35,11,32,57,177,33,88,237,149,56,87,174,20,125,136,171,168,68,175,74,165,71,
      134,139,48,27,166,77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,
      55,46,245,40,244,102,143,54,65,25,63,161,1,216,80,73,209,76,132,187,208,89,
      18,169,200,196,135,130,116,188,159,86,164,100,109,198,173,186,3,64,52,217,226,
      250,124,123,5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,
      189,28,42,223,183,170,213,119,248,152,2,44,154,163,70,221,153,101,155,167,43,
      172,9,129,22,39,253,19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,
      228,251,34,242,193,238,210,144,12,191,179,162,241,81,51,145,235,249,14,239,
      107,49,192,214,31,181,199,106,157,184,84,204,176,115,121,50,45,127,4,150,254,
      138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180
    ];
    for (var i = 0; i < 512; i++) perm[i] = p[i & 255];

    var gradX = [1, -1, 1, -1, 1, -1, 0, 0];
    var gradY = [0, 0, 1, 1, -1, -1, 1, -1];

    function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
    function lerp(a, b, t) { return a + t * (b - a); }

    function noise2(x, y) {
      var X = Math.floor(x) & 255;
      var Y = Math.floor(y) & 255;
      var xf = x - Math.floor(x);
      var yf = y - Math.floor(y);
      var u = fade(xf);
      var v = fade(yf);

      var aa = perm[perm[X] + Y] & 7;
      var ab = perm[perm[X] + Y + 1] & 7;
      var ba = perm[perm[X + 1] + Y] & 7;
      var bb = perm[perm[X + 1] + Y + 1] & 7;

      var x1 = lerp(gradX[aa] * xf + gradY[aa] * yf, gradX[ba] * (xf - 1) + gradY[ba] * yf, u);
      var x2 = lerp(gradX[ab] * xf + gradY[ab] * (yf - 1), gradX[bb] * (xf - 1) + gradY[bb] * (yf - 1), u);
      return lerp(x1, x2, v);
    }

    var width = 0;
    var height = 0;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cell = 14;
    var cols = 0;
    var rows = 0;
    var field = null;

    var pointer = { x: -999, y: -999, tx: -999, ty: -999, strength: 0, targetStrength: 0 };
    var time = 1.4;
    var rafId = null;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(width / cell) + 2;
      rows = Math.ceil(height / cell) + 2;
      field = new Float32Array(cols * rows);
    }

    function isoPos(v1, v2, level) {
      var denom = v2 - v1;
      if (Math.abs(denom) < 1e-6) return 0.5;
      return (level - v1) / denom;
    }

    function drawFrame() {
      if (!field) return;
      ctx.clearRect(0, 0, width, height);

      pointer.x += (pointer.tx - pointer.x) * 0.08;
      pointer.y += (pointer.ty - pointer.y) * 0.08;
      pointer.strength += (pointer.targetStrength - pointer.strength) * 0.06;

      var scale = 0.0029;
      var driftX = time * 0.12;
      var driftY = time * 0.07;

      for (var r = 0; r < rows; r++) {
        var py = r * cell;
        var ny = py * scale + driftY;
        var rowOffset = r * cols;
        for (var c = 0; c < cols; c++) {
          var px = c * cell;
          var nx = px * scale + driftX;
          var val = noise2(nx, ny) * 0.68 + noise2(nx * 2.05 + 11.3, ny * 2.05 - 7.1 + time * 0.09) * 0.32;

          if (pointer.strength > 0.002) {
            var dx = px - pointer.x;
            var dy = py - pointer.y;
            var d2 = dx * dx + dy * dy;
            if (d2 < 90000) {
              val += pointer.strength * 0.19 * Math.exp(-d2 / 26000);
            }
          }
          field[rowOffset + c] = val;
        }
      }

      var isDark = effectiveTheme() === "dark";
      var minorStroke = isDark ? "rgba(242, 240, 236, 0.068)" : "rgba(28, 25, 23, 0.075)";
      var majorStroke = isDark ? "rgba(229, 169, 59, 0.165)" : "rgba(154, 91, 19, 0.17)";

      var levels = [-0.52, -0.39, -0.26, -0.13, 0.0, 0.13, 0.26, 0.39, 0.52];

      for (var li = 0; li < levels.length; li++) {
        var lv = levels[li];
        var isMajor = (li % 3 === 1);
        ctx.beginPath();
        ctx.strokeStyle = isMajor ? majorStroke : minorStroke;
        ctx.lineWidth = isMajor ? 1.15 : 0.85;

        for (var y = 0; y < rows - 1; y++) {
          var y0 = y * cell;
          var y1 = y0 + cell;
          var r0 = y * cols;
          var r1 = r0 + cols;
          for (var x = 0; x < cols - 1; x++) {
            var a = field[r0 + x];
            var b = field[r0 + x + 1];
            var cVal = field[r1 + x + 1];
            var d = field[r1 + x];

            var state =
              (a > lv ? 8 : 0) |
              (b > lv ? 4 : 0) |
              (cVal > lv ? 2 : 0) |
              (d > lv ? 1 : 0);

            if (state === 0 || state === 15) continue;

            var x0 = x * cell;
            var x1 = x0 + cell;

            var topX = x0 + isoPos(a, b, lv) * cell;
            var rightY = y0 + isoPos(b, cVal, lv) * cell;
            var bottomX = x0 + isoPos(d, cVal, lv) * cell;
            var leftY = y0 + isoPos(a, d, lv) * cell;

            switch (state) {
              case 1: case 14:
                ctx.moveTo(x0, leftY); ctx.lineTo(bottomX, y1); break;
              case 2: case 13:
                ctx.moveTo(bottomX, y1); ctx.lineTo(x1, rightY); break;
              case 3: case 12:
                ctx.moveTo(x0, leftY); ctx.lineTo(x1, rightY); break;
              case 4: case 11:
                ctx.moveTo(topX, y0); ctx.lineTo(x1, rightY); break;
              case 5:
                ctx.moveTo(x0, leftY); ctx.lineTo(topX, y0);
                ctx.moveTo(bottomX, y1); ctx.lineTo(x1, rightY); break;
              case 6: case 9:
                ctx.moveTo(topX, y0); ctx.lineTo(bottomX, y1); break;
              case 7: case 8:
                ctx.moveTo(x0, leftY); ctx.lineTo(topX, y0); break;
              case 10:
                ctx.moveTo(topX, y0); ctx.lineTo(x1, rightY);
                ctx.moveTo(x0, leftY); ctx.lineTo(bottomX, y1); break;
            }
          }
        }
        ctx.stroke();
      }
    }

    function tick() {
      if (!document.hidden) {
        time += 0.0045;
        drawFrame();
      }
      rafId = requestAnimationFrame(tick);
    }

    resize();
    drawFrame();

    if (!reducedMotion) {
      rafId = requestAnimationFrame(tick);
      window.addEventListener("mousemove", function (ev) {
        pointer.tx = ev.clientX;
        pointer.ty = ev.clientY;
        pointer.targetStrength = 1;
      }, { passive: true });
      document.addEventListener("mouseleave", function () {
        pointer.targetStrength = 0;
      });
    }

    window.addEventListener("resize", function () {
      resize();
      drawFrame();
    });

    window.addEventListener("themechange", function () {
      drawFrame();
    });

    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
      syncToggleLabel();
      drawFrame();
    });
  }

  // 4. Horizontal Fieldwork slider controls + click-and-drag scrolling
  var track = document.getElementById("fieldwork-track");
  var slidePrev = document.querySelector(".slider-prev");
  var slideNext = document.querySelector(".slider-next");
  var suppressPhotoClick = false;
  if (track && slidePrev && slideNext) {
    function syncSliderBtns() {
      var maxScroll = track.scrollWidth - track.clientWidth;
      slidePrev.disabled = track.scrollLeft <= 2;
      slideNext.disabled = track.scrollLeft >= maxScroll - 2;
    }

    function scrollByCards(dir) {
      var card = track.querySelector(".fieldwork-item");
      var step = card ? (card.getBoundingClientRect().width + 12) * 2 : 440;
      track.scrollBy({ left: dir * step, behavior: "smooth" });
    }

    slidePrev.addEventListener("click", function () { scrollByCards(-1); });
    slideNext.addEventListener("click", function () { scrollByCards(1); });
    track.addEventListener("scroll", syncSliderBtns, { passive: true });
    window.addEventListener("resize", syncSliderBtns);
    syncSliderBtns();

    // Mouse click-and-drag support (touch/trackpad already scroll natively)
    var isDown = false;
    var startX = 0;
    var startScroll = 0;
    var didDrag = false;

    track.addEventListener("mousedown", function (ev) {
      if (ev.button !== 0) return;
      isDown = true;
      didDrag = false;
      startX = ev.pageX;
      startScroll = track.scrollLeft;
      track.classList.add("is-dragging");
    });

    window.addEventListener("mousemove", function (ev) {
      if (!isDown) return;
      var dx = ev.pageX - startX;
      if (Math.abs(dx) > 6) didDrag = true;
      if (didDrag) {
        ev.preventDefault();
        track.scrollLeft = startScroll - dx;
      }
    });

    window.addEventListener("mouseup", function () {
      if (!isDown) return;
      isDown = false;
      track.classList.remove("is-dragging");
      if (didDrag) {
        suppressPhotoClick = true;
        setTimeout(function () { suppressPhotoClick = false; }, 50);
      }
    });
  }

  // 5. Minimalist lightbox for Fieldwork photos
  var triggers = Array.prototype.slice.call(document.querySelectorAll(".fieldwork-item"));
  var lightbox = document.getElementById("lightbox");
  if (triggers.length && lightbox) {
    var lbImg = lightbox.querySelector(".lightbox-img");
    var lbCaption = lightbox.querySelector(".lightbox-caption");
    var lbClose = lightbox.querySelector(".lightbox-close");
    var lbPrev = lightbox.querySelector(".lightbox-prev");
    var lbNext = lightbox.querySelector(".lightbox-next");
    var activeIndex = 0;

    function showPhoto(idx) {
      activeIndex = (idx + triggers.length) % triggers.length;
      var item = triggers[activeIndex];
      lbImg.src = item.dataset.full;
      lbImg.alt = item.dataset.caption || "";
      lbCaption.textContent = item.dataset.caption || "";
    }

    function openLightbox(idx) {
      showPhoto(idx);
      lightbox.hidden = false;
      document.body.style.overflow = "hidden";
      lbClose.focus();
    }

    function closeLightbox() {
      lightbox.hidden = true;
      document.body.style.overflow = "";
    }

    triggers.forEach(function (btn, idx) {
      btn.addEventListener("click", function (ev) {
        if (suppressPhotoClick) {
          ev.preventDefault();
          return;
        }
        openLightbox(idx);
      });
    });

    lbClose.addEventListener("click", closeLightbox);
    lbPrev.addEventListener("click", function () { showPhoto(activeIndex - 1); });
    lbNext.addEventListener("click", function () { showPhoto(activeIndex + 1); });

    lightbox.addEventListener("click", function (ev) {
      if (ev.target === lightbox) closeLightbox();
    });

    document.addEventListener("keydown", function (ev) {
      if (lightbox.hidden) return;
      if (ev.key === "Escape") closeLightbox();
      if (ev.key === "ArrowLeft") showPhoto(activeIndex - 1);
      if (ev.key === "ArrowRight") showPhoto(activeIndex + 1);
    });
  }
})();
