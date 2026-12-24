(function () {
  "use strict";

  const DATA = window.MENGMIAO_V2_DATA;
  const BUNDLE = window.MENGMIAO_V2_BUNDLE || window.MENGMIAO_WEB_MANIFEST || {};
  const AUDIO = window.MengmiaoAudio;
  const PORTAL3D = window.MengmiaoPortal3D;

  const sundialCursor = document.getElementById("sundial-cursor");
  const cursorCore = sundialCursor.querySelector(".cursor-core");
  const cursorRing = sundialCursor.querySelector(".cursor-ring-svg");

  const loadingScreen = document.getElementById("loading-screen");
  const loadingCanvas = document.getElementById("loading-canvas");
  const loadingSlicesWrap = document.getElementById("loading-slices-wrap");
  const loadingHud = document.getElementById("loading-hud");
  const ldNum = document.getElementById("ld-num");
  const ldTrackFill = document.getElementById("ld-track-fill");
  const ldStatusText = document.getElementById("ld-status-text");

  const homePanorama = document.getElementById("home-panorama");
  const panoColumnsEl = document.getElementById("pano-columns");
  const homeKvBlock = document.getElementById("home-kv-block");
  const kvHeroSealImg = document.getElementById("kv-hero-seal-img");
  const smokeDisp = document.getElementById("smoke-disp");

  const webglContainer = document.getElementById("webgl-stage");
  const detailUI = document.getElementById("detail-ui");
  const reliefAngleHud = document.getElementById("relief-angle-hud");
  const btnReturnHome = document.getElementById("btn-return-home");
  const btnToggleArchive = document.getElementById("btn-toggle-archive");
  const btnToggleSound = document.getElementById("btn-toggle-sound");
  const archiveDrawer = document.getElementById("archive-drawer");
  const hudActiveCode = document.getElementById("hud-active-code");

  const laserTop = document.getElementById("laser-top");
  const laserBot = document.getElementById("laser-bot");
  const laserLeft = document.getElementById("laser-left");
  const laserRight = document.getElementById("laser-right");
  const shockwaveRing = document.getElementById("shockwave-ring");

  let appState = "LOADING";
  let activeIdx = 0;
  let isFlipped = false;
  let cameraShakeAmp = 0;

  const images = {};
  const textures = {};

  // =========================================================================
  // 1. MAGNETIC SUNDIAL CURSOR & BUTTON MAGNETIC PULL
  // =========================================================================
  const mousePos = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const ringPos = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  window.addEventListener("pointermove", (e) => {
    mousePos.x = e.clientX;
    mousePos.y = e.clientY;
    cursorCore.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
  });

  function updateMagneticCursor() {
    ringPos.x += (mousePos.x - ringPos.x) * 0.16;
    ringPos.y += (mousePos.y - ringPos.y) * 0.16;
    cursorRing.style.transform = `translate3d(${ringPos.x}px, ${ringPos.y}px, 0)`;
  }

  function bindMagneticElements() {
    document.querySelectorAll(".magnetic").forEach((el) => {
      // Side bookmark switchers & fixed top-right buttons stay strictly locked in position (zero magnetic float!)
      if (el.classList.contains("side-ghost-switcher") || el.classList.contains("btn-fixed-scale")) return;
      el.addEventListener("pointerenter", () => {
        sundialCursor.classList.add("is-hover");
        AUDIO.playHoverTick();
      });
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * 0.28;
        const dy = (e.clientY - (r.top + r.height / 2)) * 0.28;
        gsap.to(el, {
          x: dx,
          y: dy,
          duration: 0.28,
          ease: "power2.out",
          overwrite: "auto"
        });
      });
      el.addEventListener("pointerleave", () => {
        sundialCursor.classList.remove("is-hover");
        gsap.to(el, {
          x: 0,
          y: 0,
          duration: 0.65,
          ease: "elastic.out(1, 0.45)",
          overwrite: "auto"
        });
      });
    });
  }

  function initSplitStaggerTitle() {
    document.querySelectorAll(".split-stagger").forEach((el) => {
      const txt = el.dataset.text || el.textContent;
      el.innerHTML = txt
        .split("")
        .map((c) => `<span class="char-wrap"><span class="char-inner">${c}</span></span>`)
        .join("");
    });
  }

  function playHeroTitleStagger() {
    gsap.fromTo(
      ".kv-main-title .char-inner",
      { yPercent: 115, opacity: 0 },
      { yPercent: 0, opacity: 1, duration: 0.88, stagger: 0.065, ease: "expo.out" }
    );
  }

  function scrambleDecodeText(el, finalStr, durationMs) {
    if (!el) return;
    const glyphs = "0123456789°//SOLARGUYUDASHJNGZHI甲乙丙丁子丑寅卯";
    const start = performance.now();
    const dur = durationMs || 460;
    function step(now) {
      const p = Math.min(1, (now - start) / dur);
      const locked = Math.floor(p * finalStr.length);
      let out = finalStr.slice(0, locked);
      for (let i = locked; i < finalStr.length; i++) {
        out += finalStr[i] === " " ? " " : glyphs[(Math.random() * glyphs.length) | 0];
      }
      el.textContent = out;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  const FALLBACK_IMG_CANVAS = (function () {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 4;
    const cx = c.getContext("2d");
    if (cx) {
      cx.fillStyle = "#181614";
      cx.fillRect(0, 0, 4, 4);
    }
    return c;
  })();

  const TIER1_KEYS = [
    "loading_gold",
    "loading_full",
    "seal_hero",
    "full_spring",
    "full_summer",
    "full_autumn",
    "full_winter",
    "petal_spring_0", "petal_spring_1", "petal_spring_2",
    "petal_summer_0", "petal_summer_1", "petal_summer_2",
    "petal_autumn_0", "petal_autumn_1", "petal_autumn_2",
    "petal_winter_0", "petal_winter_1", "petal_winter_2"
  ];

  const imageLoadPromises = {};
  const loadQueue = [];
  let activeImageLoads = 0;
  const MAX_CONCURRENT_IMAGE_LOADS = 6;
  let threeStageInitialized = false;

  function onAssetImageReady(k, img) {
    images[k] = img;
    if (textures[k]) {
      textures[k].image = img;
      textures[k].needsUpdate = true;
    }
    if (k === "seal_hero" && kvHeroSealImg && BUNDLE["seal_hero"]) {
      kvHeroSealImg.src = BUNDLE["seal_hero"];
    }
  }

  function pumpImageLoadQueue() {
    while (activeImageLoads < MAX_CONCURRENT_IMAGE_LOADS && loadQueue.length > 0) {
      const job = loadQueue.shift();
      if (images[job.key]) {
        job.resolve(images[job.key]);
        continue;
      }
      const src = BUNDLE[job.key];
      if (!src) {
        onAssetImageReady(job.key, FALLBACK_IMG_CANVAS);
        job.resolve(FALLBACK_IMG_CANVAS);
        continue;
      }

      activeImageLoads++;
      let settled = false;
      const img = new Image();
      img.decoding = "async";

      const finish = (resultImg) => {
        if (settled) return;
        settled = true;
        clearTimeout(timerId);
        activeImageLoads = Math.max(0, activeImageLoads - 1);
        onAssetImageReady(job.key, resultImg);
        job.resolve(resultImg);
        pumpImageLoadQueue();
      };

      const timerId = setTimeout(() => {
        finish(FALLBACK_IMG_CANVAS);
      }, 11000);

      img.onload = () => finish(img);
      img.onerror = () => finish(FALLBACK_IMG_CANVAS);
      img.src = src;
    }
  }

  function requestAssetKey(k, highPriority) {
    if (images[k]) return Promise.resolve(images[k]);
    if (imageLoadPromises[k]) {
      if (highPriority) {
        const idx = loadQueue.findIndex((j) => j.key === k);
        if (idx > 0) {
          const [job] = loadQueue.splice(idx, 1);
          loadQueue.unshift(job);
        }
      }
      return imageLoadPromises[k];
    }
    imageLoadPromises[k] = new Promise((resolve) => {
      const job = { key: k, resolve };
      if (highPriority) loadQueue.unshift(job);
      else loadQueue.push(job);
      pumpImageLoadQueue();
    });
    return imageLoadPromises[k];
  }

  function getSeasonRequiredKeys(idx) {
    const item = DATA[idx];
    if (!item) return [];
    const sk = item.key;
    const prevKey = DATA[(idx + DATA.length - 1) % DATA.length].key;
    const nextKey = DATA[(idx + 1) % DATA.length].key;
    return [
      "book_stack",
      "book_cover",
      `full_${sk}`,
      `card_${sk}`,
      `matte_${sk}`,
      `sky_${sk}`,
      `scene_${sk}`,
      `sway_${sk}`,
      `sprigM_${sk}`,
      `sprigN_${sk}`,
      `seal_${sk}`,
      `bookL_${sk}`,
      `bookR_${sk}`,
      `card_${prevKey}`,
      `card_${nextKey}`
    ];
  }

  function areKeysLoaded(keyList) {
    for (let i = 0; i < keyList.length; i++) {
      if (BUNDLE[keyList[i]] && !images[keyList[i]]) return false;
    }
    return true;
  }

  function ensureKeysLoaded(keyList, highPriority, onProgress) {
    const valid = keyList.filter((k) => !!BUNDLE[k]);
    if (valid.length === 0 || areKeysLoaded(valid)) {
      if (onProgress) onProgress(valid.length, valid.length);
      return Promise.resolve();
    }
    let doneCount = 0;
    const total = valid.length;
    return Promise.all(
      valid.map((k) =>
        requestAssetKey(k, highPriority).then((res) => {
          doneCount++;
          if (onProgress) onProgress(doneCount, total);
          return res;
        })
      )
    );
  }

  function startBackgroundTier2Streaming() {
    const tier1Set = new Set(TIER1_KEYS);
    // Order Tier-2 smartly: Season 0 first, then Season 1, 2, 3 so whichever bookmark is tapped first is ready!
    const orderedTier2 = ["book_stack", "book_cover"];
    DATA.forEach((it) => {
      ["card", "matte", "scene", "sky", "sway", "sprigM", "sprigN", "seal", "bookL", "bookR"].forEach((p) => {
        orderedTier2.push(`${p}_${it.key}`);
      });
    });
    Object.keys(BUNDLE).forEach((k) => {
      if (!tier1Set.has(k) && orderedTier2.indexOf(k) === -1) orderedTier2.push(k);
    });
    orderedTier2.forEach((k) => {
      if (!tier1Set.has(k)) requestAssetKey(k, false);
    });
  }

  // =========================================================================
  // 2. STAGE 0: LIVE STREAMING PROGRESS -> GILDED LINEWORK -> 4-SLICE SHUTTER EXIT
  // =========================================================================
  function runLoadingSequence(onComplete) {
    const ctx = loadingCanvas.getContext("2d");
    const capScale = window.innerWidth > 1440 ? 1440 / window.innerWidth : 1.0;
    let w = (loadingCanvas.width = Math.max(320, Math.round(window.innerWidth * capScale)));
    let h = (loadingCanvas.height = Math.max(320, Math.round(window.innerHeight * capScale)));

    const sparks = Array.from({ length: 72 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 1.8 + 0.5,
      vy: -(0.3 + Math.random() * 0.7),
      vx: (Math.random() - 0.5) * 0.4,
      a: Math.random() * 0.8 + 0.2
    }));

    const state = { progress: 1 };
    let realLoadedRatio = 0.04;
    let tier1Finished = false;
    let exitStarted = false;
    let animActive = true;
    const bootStartMs = performance.now();
    const MIN_SHOW_MS = 1750;

    // Immediately begin streaming Tier-1 first-screen WebP assets (~2.4 MB total) with live per-file progress!
    requestAssetKey("loading_gold", true);
    requestAssetKey("loading_full", true);
    ensureKeysLoaded(TIER1_KEYS, true, (loaded, total) => {
      realLoadedRatio = total > 0 ? loaded / total : 1.0;
    }).then(() => {
      realLoadedRatio = 1.0;
      tier1Finished = true;
    });

    function drawCover(targetCtx, img, alpha) {
      if (!targetCtx || !img || !img.width || img === FALLBACK_IMG_CANVAS) return;
      const ir = img.width / img.height;
      const sr = w / h;
      let dw = w, dh = h, dx = 0, dy = 0;
      if (sr > ir) {
        dh = w / ir;
        dy = (h - dh) * 0.45;
      } else {
        dw = h * ir;
        dx = (w - dw) * 0.5;
      }
      targetCtx.save();
      targetCtx.globalAlpha = alpha;
      targetCtx.drawImage(img, dx, dy, dw, dh);
      targetCtx.restore();
    }

    function finishAndShutterExit() {
      if (exitStarted) return;
      exitStarted = true;
      ldNum.textContent = "100";
      ldTrackFill.style.width = "100%";

      const sliceEls = loadingSlicesWrap.querySelectorAll(".ld-slice");
      const sw = Math.ceil(w / 4);
      sliceEls.forEach((sl, idx) => {
        const scv = sl.querySelector("canvas");
        if (!scv) return;
        scv.width = sw;
        scv.height = h;
        const sctx = scv.getContext("2d");
        if (sctx && ctx) {
          sctx.drawImage(loadingCanvas, idx * sw, 0, sw, h, 0, 0, sw, h);
        }
      });

      loadingSlicesWrap.style.display = "flex";
      loadingCanvas.style.display = "none";
      // Free main loadingCanvas backing store immediately before Three.js allocates WebGL buffers!
      loadingCanvas.width = 1;
      loadingCanvas.height = 1;
      animActive = false;
      loadingHud.style.opacity = "0";

      onComplete();

      gsap.to(sliceEls, {
        yPercent: (i) => (i % 2 === 0 ? -105 : 105),
        duration: 0.85,
        stagger: 0.055,
        ease: "expo.inOut",
        onComplete: () => {
          loadingScreen.style.display = "none";
          // Free all 4 shutter slice canvas backing stores (reclaims ~35-45 MB on iOS WebKit!)
          sliceEls.forEach((sl) => {
            const scv = sl.querySelector("canvas");
            if (scv) {
              scv.width = 1;
              scv.height = 1;
            }
          });
        }
      });
    }

    function renderFrame() {
      if (!animActive) return;

      const elapsed = performance.now() - bootStartMs;
      const timePacePct = Math.min(100, (elapsed / MIN_SHOW_MS) * 100);
      const netCapPct = tier1Finished ? 100 : Math.min(96, Math.max(3, realLoadedRatio * 96));
      const desiredPct = Math.min(timePacePct, netCapPct);
      state.progress += (desiredPct - state.progress) * (tier1Finished ? 0.22 : 0.14);
      if (tier1Finished && elapsed >= MIN_SHOW_MS && state.progress > 98.6) {
        state.progress = 100;
      }

      const val = Math.max(1, Math.min(100, Math.round(state.progress)));
      ldNum.textContent = String(val).padStart(3, "0");
      ldTrackFill.style.width = `${state.progress.toFixed(1)}%`;
      if (val > 50) {
        ldStatusText.textContent = "水墨丹青浸染重檐翠瓦 · 四时镜中画卷就绪";
      }

      if (ctx) {
        ctx.fillStyle = "#08080a";
        ctx.fillRect(0, 0, w, h);

        const p = state.progress;
        const linePhase = Math.min(1, p / 56);
        const inkPhase = Math.max(0, (p - 42) / 58);
        const goldImg = images["loading_gold"];
        const fullImg = images["loading_full"];

        if (linePhase > 0.01) {
          const curR = Math.hypot(w, h) * 0.58 * Math.pow(linePhase, 0.8);
          if (goldImg && goldImg !== FALLBACK_IMG_CANVAS) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(w * 0.5, h * 0.5, curR, 0, Math.PI * 2);
            ctx.clip();
            drawCover(ctx, goldImg, Math.min(1, linePhase * 1.25));
            ctx.restore();
          }

          if (linePhase < 0.99) {
            ctx.save();
            ctx.strokeStyle = `rgba(232, 199, 132, ${(1 - linePhase) * 0.72})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(w * 0.5, h * 0.5, curR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }

        if (inkPhase > 0.01 && fullImg && fullImg !== FALLBACK_IMG_CANVAS) {
          ctx.save();
          const inkR = Math.hypot(w, h) * 0.62 * Math.pow(inkPhase, 0.88);
          ctx.beginPath();
          ctx.arc(w * 0.5, h * 0.5, inkR, 0, Math.PI * 2);
          ctx.clip();
          drawCover(ctx, fullImg, Math.min(0.94, inkPhase * 1.06));
          ctx.restore();
        }

        const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.18, w * 0.5, h * 0.5, Math.max(w, h) * 0.68);
        vg.addColorStop(0, "rgba(8,8,10,0)");
        vg.addColorStop(1, "rgba(8,8,10,0.78)");
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, w, h);

        ctx.fillStyle = "#e8c784";
        sparks.forEach((sp) => {
          sp.x += sp.vx;
          sp.y += sp.vy;
          if (sp.y < 0) sp.y = h;
          ctx.globalAlpha = sp.a * 0.55;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
      }

      if (tier1Finished && state.progress >= 99.8) {
        finishAndShutterExit();
        return;
      }
      requestAnimationFrame(renderFrame);
    }

    renderFrame();
  }

  // =========================================================================
  // 3. STAGE 1: FOUR SEAMLESS DYNAMIC PANORAMA PANELS
  // =========================================================================
  const panoCanvases = [];

  function buildHomePanorama() {
    if (kvHeroSealImg && BUNDLE["seal_hero"]) {
      kvHeroSealImg.src = BUNDLE["seal_hero"];
    }
    panoColumnsEl.innerHTML = "";
    const phaseIcons = ["● ○ ○", "● ◑ ○", "● ● ◑", "● ● ●"];

    DATA.forEach((item, idx) => {
      const col = document.createElement("div");
      col.className = "pano-col";
      col.dataset.index = idx;

      const img = document.createElement("img");
      img.className = "pano-bg";
      img.src = BUNDLE[`full_${item.key}`];
      img.alt = item.title;

      const pCanvas = document.createElement("canvas");
      pCanvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;";

      const shade = document.createElement("div");
      shade.className = "pano-shade";

      const tag = document.createElement("div");
      tag.className = "pano-col-tag";
      tag.innerHTML = `
        <svg class="pano-tag-eave" width="38" height="10"><use href="#eave-crown-symbol" /></svg>
        <div class="pano-term-lock">
          <div class="pano-vert-term">${item.solarTerm}</div>
          <div class="pano-vert-latin">${item.latinVert || ""}</div>
        </div>
        <div class="pano-phase-dots">${phaseIcons[idx]}</div>
        <div class="pano-vert-loc">${item.plaque}</div>
      `;

      const reticle = document.createElement("div");
      reticle.className = "pano-reticle";

      const hint = document.createElement("div");
      hint.className = "pano-enter-hint";
      hint.textContent = "入卷浏览 ›";

      col.appendChild(img);
      col.appendChild(pCanvas);
      col.appendChild(shade);
      col.appendChild(tag);
      col.appendChild(reticle);
      col.appendChild(hint);

      col.addEventListener("mouseenter", () => {
        if (appState === "HOME") {
          sundialCursor.classList.add("is-hover");
          AUDIO.playPanoramaColumnHover(idx);
        }
      });
      col.addEventListener("mouseleave", () => {
        sundialCursor.classList.remove("is-hover");
      });
      col.addEventListener("click", () => {
        if (appState !== "HOME") return;
        enterBookmarkFromPanorama(idx, col);
      });

      panoColumnsEl.appendChild(col);

      const flakes = Array.from({ length: 16 }, (_, fIdx) => ({
        x: Math.random() * 400,
        y: Math.random() * 900,
        s: 0.76 + Math.random() * 0.52,
        vy: 0.42 + Math.random() * 0.76,
        vx: (Math.random() - 0.5) * 0.42,
        rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 0.024,
        tumble: Math.random() * 6.28,
        vt: 0.015 + Math.random() * 0.022,
        alpha: 0.78 + Math.random() * 0.20,
        variant: (item.key === "winter" && fIdx % 4 >= 2) ? 2 : (fIdx % 3)
      }));
      panoCanvases.push({ canvas: pCanvas, key: item.key, flakes });
    });
  }

  function playHomeEntranceChoreography() {
    homePanorama.classList.remove("is-hidden");
    gsap.fromTo(
      ".pano-col",
      { yPercent: (i) => (i % 2 === 0 ? 22 : -22), opacity: 0.4 },
      { yPercent: 0, opacity: 1, duration: 0.92, stagger: 0.055, ease: "expo.out" }
    );
    gsap.fromTo(
      ".seam-line",
      { strokeDashoffset: 1000, opacity: 1 },
      {
        strokeDashoffset: 0,
        duration: 0.95,
        stagger: 0.09,
        delay: 0.25,
        ease: "expo.out",
        onComplete: () => gsap.to(".seam-line", { opacity: 0.22, duration: 0.6 })
      }
    );
    playHeroTitleStagger();
    scrambleDecodeText(
      document.getElementById("kv-scramble-coord"),
      "35°24'N · 116°58'E // ZOUCHENG · YASHENG",
      720
    );
  }

  function updateHomePanoramaParticles() {
    if (appState !== "HOME") return;
    panoCanvases.forEach((pc) => {
      const cv = pc.canvas;
      const rect = cv.getBoundingClientRect();
      if (rect.width < 5) return;
      if (cv.width !== Math.floor(rect.width) || cv.height !== Math.floor(rect.height)) {
        cv.width = Math.floor(rect.width);
        cv.height = Math.floor(rect.height);
      }
      const ctx = cv.getContext("2d");
      ctx.clearRect(0, 0, cv.width, cv.height);
      const baseLeafPx = cv.width < 140 ? 17.5 : 25.5;
      pc.flakes.forEach((f) => {
        f.y += f.vy;
        f.x += f.vx + Math.sin(f.y * 0.014 + f.variant) * 0.36;
        f.rot += f.vr;
        f.tumble += f.vt;
        if (f.y > cv.height + 24) {
          f.y = -22;
          f.x = Math.random() * cv.width;
        }
        const spriteImg = images[`petal_${pc.key}_${f.variant}`];
        const drawSz = baseLeafPx * f.s;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        // Natural 3D tumbling foreshortening as watercolor blossom/leaf drifts in the courtyard breeze!
        ctx.scale(1.0, 0.56 + 0.44 * Math.cos(f.tumble));
        ctx.globalAlpha = f.alpha;
        if (spriteImg) {
          ctx.drawImage(spriteImg, -drawSz * 0.5, -drawSz * 0.5, drawSz, drawSz);
        }
        ctx.restore();
      });
    });
  }

  // =========================================================================
  // 4. THREE.JS PURE WATERCOLOR MULTI-PLANE "镜中世界" + STRICT LOCKED ANGLE CONE!
  // =========================================================================
  let scene, camera, renderer;
  let bookGroup, leftPageMesh, rightPageMesh, flipPivot, flipPageFront, flipPageBack;
  let flipBasePositionsF = null, flipBasePositionsB = null;

  let bookmarkRoot, bookmarkTilt;
  let cardFrontMatteMat, cardBackMat, cardEdgeMat;
  let portalStencilMesh, portalWorldsGroup, portalWorlds = [], portalGlassMesh, portalGlassMat;
  let tasselGroup;

  let rubbingQuad, rubbingMat;
  let dissolveQuad, dissolveMat;
  let ambientParticlesGroup;
  const vortexParticles = [];

  const CARD_W = 1.90;
  const CARD_H = 5.70;
  const CARD_THICK = 0.088;
  const Z_FRONT_BASE = CARD_THICK / 2 + 0.017; // 0.061
  const ROOT_Y = 0.12;

  const TOME_PAGE_W = 5.35;
  const TOME_PAGE_H = 7.15;

  // STRICTLY LOCKED 3D VIEWING CONE (锁死角度限度: Yaw ±13.2°, Pitch ±8.0°!)
  // Guarantees 100% controllable, zero-artifact watercolor depth parallax!
  const MAX_LOCKED_YAW = (13.2 * Math.PI) / 180;   // ±0.2304 rad
  const MAX_LOCKED_PITCH = (8.0 * Math.PI) / 180;  // ±0.1396 rad

  const flipAnimState = { baseRotY: 0.0 }; // 0.0 (front) <-> Math.PI (backside), ONLY changed by Flip button!
  const entrySwing = { rotY: 0.0, rotX: 0.0, rotZ: 0.0, offsetX: 0.0, offsetY: 0.0, tasselZ: 0.0 };
  let dragInputY = 0.0, dragInputX = 0.0;
  let gyroTiltY = 0.0, gyroTiltX = 0.0;
  let gyroBaseGamma = null, gyroBaseBeta = null;
  let gyroPermissionAsked = false;
  let curTiltY = 0.0, curTiltX = 0.0;

  function isMobileDeviceMode() {
    return document.documentElement.classList.contains("is-mobile-device") || window.innerWidth <= 860;
  }

  function isMobilePortraitViewport() {
    return isMobileDeviceMode() && window.innerHeight >= window.innerWidth;
  }

  function getDefaultCameraFraming() {
    // On mobile portrait (e.g. 390x844), pull back slightly to z=13.25 and shift camera look-center to y=-0.34
    // so the 1:3 bookmark & silk tassel frame majestically in the upper-center above the bottom caption & action dock!
    if (isMobilePortraitViewport()) {
      return { z: 13.25, panY: -0.34 };
    }
    return { z: 11.5, panY: 0.0 };
  }

  const initFraming = getDefaultCameraFraming();
  let cardZoomZ = initFraming.z;
  let targetZoomZ = initFraming.z;
  let targetPanX = 0.0, targetPanY = initFraming.panY;
  let curPanX = 0.0, curPanY = initFraming.panY;
  let isInspecting = false;
  let isPinching = false;
  const pointerNDC = new THREE.Vector2(0, 0);
  let isDragging = false, prevPtr = { x: 0, y: 0 };
  let parallaxActiveBlend = 0.0;

  const inspectHud = document.getElementById("inspect-hud");
  const btnInspectCard = document.getElementById("btn-inspect-card");
  const inspectBtnLabel = document.getElementById("inspect-btn-label");
  const inspZoomReadout = document.getElementById("insp-zoom-readout");

  function clampInspectionPan() {
    const defZ = getDefaultCameraFraming().z;
    // Allow generous vertical & horizontal roaming across the 1:3 card whenever zoomed in!
    const zoomInFactor = Math.max(0.0, Math.min(1.0, (defZ - 0.7 - targetZoomZ) / 6.2));
    const maxPanY = isInspecting ? 2.48 : (Math.abs(getDefaultCameraFraming().panY) + 2.38 * zoomInFactor);
    const maxPanX = isInspecting ? 0.96 : 0.85 * zoomInFactor;
    targetPanY = Math.max(-maxPanY, Math.min(maxPanY, targetPanY));
    targetPanX = Math.max(-maxPanX, Math.min(maxPanX, targetPanX));
  }

  function updateInspectHudReadout() {
    if (!inspZoomReadout) return;
    const baseZ = getDefaultCameraFraming().z;
    const mag = (baseZ / Math.max(3.5, targetZoomZ)).toFixed(1);
    inspZoomReadout.textContent = `${mag}×`;
  }

  function setInspectZoneActive(zoneName) {
    if (!inspectHud) return;
    inspectHud.querySelectorAll(".insp-pill").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.zone === zoneName);
    });
  }

  function focusBookmarkZone(zone) {
    if (appState !== "DETAIL") return;
    isInspecting = true;
    detailUI.classList.add("is-inspecting");
    if (inspectHud) inspectHud.classList.remove("is-hidden");
    if (btnInspectCard) btnInspectCard.classList.add("is-active");
    if (inspectBtnLabel) inspectBtnLabel.textContent = isMobileDeviceMode() ? "退出把玩" : "退出把玩 · 全览";

    if (zone === "top") {
      targetZoomZ = 4.65;
      targetPanX = 0.0;
      targetPanY = 1.38;
    } else if (zone === "mid") {
      targetZoomZ = 4.85;
      targetPanX = 0.0;
      targetPanY = -0.18;
    } else if (zone === "bot") {
      // 3.0x macro focus right on the lower-left corner Jinshi seal & lower-right micro-typography!
      targetZoomZ = 3.92;
      targetPanX = 0.0;
      targetPanY = -1.92;
    } else {
      targetZoomZ = 7.85;
      targetPanX = 0.0;
      targetPanY = 0.06;
    }
    clampInspectionPan();
    setInspectZoneActive(zone);
    updateInspectHudReadout();
    if (bookGroup) {
      gsap.to(bookGroup.position, { z: -3.45, duration: 0.65, ease: "power2.out", overwrite: "auto" });
    }
  }

  function exitInspectMode(silent) {
    const def = getDefaultCameraFraming();
    isInspecting = false;
    targetZoomZ = def.z;
    targetPanX = 0.0;
    targetPanY = def.panY;
    detailUI.classList.remove("is-inspecting");
    if (inspectHud) inspectHud.classList.add("is-hidden");
    if (btnInspectCard) btnInspectCard.classList.remove("is-active");
    if (inspectBtnLabel) inspectBtnLabel.textContent = isMobileDeviceMode() ? "观微把玩" : "细致把玩 · 观微";
    if (AUDIO) AUDIO.setInspectFocusAudio(false);
    if (!silent && AUDIO) AUDIO.playInspectToggle(false);
    if (bookGroup && appState === "DETAIL") {
      gsap.to(bookGroup.position, { z: -2.42, duration: 0.68, ease: "power2.out", overwrite: "auto" });
    }
  }

  const particleTexMap = {};
  const cardMaterialsCache = [];

  function softLockAngle(val, maxRad) {
    return Math.tanh(val / maxRad) * maxRad;
  }

  function buildNoiseTexture() {
    const sz = 256;
    const cv = document.createElement("canvas");
    cv.width = sz; cv.height = sz;
    const ctx = cv.getContext("2d");

    function makeOctave(gridSz, alpha) {
      const ocv = document.createElement("canvas");
      ocv.width = gridSz; ocv.height = gridSz;
      const octx = ocv.getContext("2d");
      const oid = octx.createImageData(gridSz, gridSz);
      for (let i = 0; i < gridSz * gridSz; i++) {
        const v = (Math.random() * 255) | 0;
        oid.data[i * 4] = oid.data[i * 4 + 1] = oid.data[i * 4 + 2] = v;
        oid.data[i * 4 + 3] = 255;
      }
      octx.putImageData(oid, 0, 0);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(ocv, 0, 0, sz, sz);
      ctx.restore();
    }

    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, sz, sz);
    makeOctave(8, 0.55);
    makeOctave(18, 0.35);
    makeOctave(42, 0.22);
    makeOctave(96, 0.14);

    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  function buildBookmarkSilhouetteAlpha() {
    const w = 256, h = 768;
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);

    const r = (0.065 / CARD_W) * w;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(w - r, 0);
    ctx.quadraticCurveTo(w, 0, w, r);
    ctx.lineTo(w, h - r);
    ctx.quadraticCurveTo(w, h, w - r, h);
    ctx.lineTo(r, h);
    ctx.quadraticCurveTo(0, h, 0, h - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.fill();

    const holeCy = (0.21 / CARD_H) * h;
    const holeR = (0.063 / CARD_W) * w;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(w / 2, holeCy, holeR, 0, Math.PI * 2);
    ctx.fill();

    return new THREE.CanvasTexture(cv);
  }

  function createParticleSpriteTexture(type) {
    const cv = document.createElement("canvas");
    cv.width = 128; cv.height = 128;
    const ctx = cv.getContext("2d");
    ctx.translate(64, 64);

    if (type === "fringe") {
      // Painterly Spring 流苏 tender willow-green leaf + 4-petal white blossom (high contrast over cream Xuan pages!)
      ctx.save();
      ctx.rotate(-0.4);
      const lg = ctx.createLinearGradient(-34, -12, 24, 16);
      lg.addColorStop(0, "#5a8f62");
      lg.addColorStop(1, "#98c488");
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(-36, 4);
      ctx.quadraticCurveTo(-6, -18, 28, -2);
      ctx.quadraticCurveTo(-4, 18, -36, 4);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = "rgba(255,253,246,0.98)";
      ctx.lineWidth = 5.0;
      ctx.lineCap = "round";
      for (let k = 0; k < 4; k++) {
        ctx.save();
        ctx.rotate((k * Math.PI) / 2 + 0.25);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(9, -20, 3, -42); ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = "#d9ad38";
      ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill();
    } else if (type === "sophora") {
      // Painterly Summer 国槐 emerald pinnate leaflet + cream blossom petal (vivid contrast over Xuan pages!)
      ctx.save();
      ctx.rotate(0.22);
      const sg = ctx.createLinearGradient(-32, -16, 32, 16);
      sg.addColorStop(0, "#3b7550");
      sg.addColorStop(0.65, "#68a372");
      sg.addColorStop(1, "#d9e6b3");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(-4, 2, 34, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(42,74,52,0.55)";
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-36, 2); ctx.lineTo(28, 2); ctx.stroke();
      ctx.fillStyle = "rgba(255,251,226,0.95)";
      ctx.beginPath(); ctx.ellipse(16, -8, 12, 16, 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (type === "ginkgo") {
      // Authentic Wide-Fan Golden Ginkgo Biloba Leaf with crisp V-cleft & warm amber stem
      const lg = ctx.createLinearGradient(0, -44, 0, 44);
      lg.addColorStop(0, "#ffe066");
      lg.addColorStop(0.6, "#eba828");
      lg.addColorStop(1, "#b56e14");
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(-2, 26);
      ctx.lineTo(-6, 46);
      ctx.lineTo(-2, 47);
      ctx.lineTo(2, 26);
      const R = 52;
      ctx.lineTo(Math.cos(-0.48) * R, 24 + Math.sin(-0.48) * R);
      ctx.arc(0, 24, R, -0.48, -1.44, true);
      ctx.lineTo(0, 24 - R * 0.72);
      ctx.lineTo(Math.cos(-1.70) * R, 24 + Math.sin(-1.70) * R);
      ctx.arc(0, 24, R, -1.70, -2.66, true);
      ctx.closePath();
      ctx.fill();
    } else {
      // Snow-dusted emerald cypress leaflet + frost crystal so Winter also dissolves poetically into botanical leaves & snow!
      ctx.save();
      ctx.rotate(-0.35);
      const pg = ctx.createLinearGradient(-32, -14, 32, 18);
      pg.addColorStop(0, "#2f5c47");
      pg.addColorStop(0.58, "#52856d");
      pg.addColorStop(1, "#e8f4f8");
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.moveTo(-38, 4);
      ctx.quadraticCurveTo(-8, -18, 36, -4);
      ctx.quadraticCurveTo(6, 18, -38, 4);
      ctx.fill();
      ctx.fillStyle = "rgba(248,252,255,0.94)";
      ctx.beginPath();
      ctx.ellipse(6, -5, 19, 6.5, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    const t = new THREE.CanvasTexture(cv);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  function setBookPageTexture(pageMesh, tex) {
    if (!pageMesh || !pageMesh.material) return;
    if (pageMesh.material.uniforms && pageMesh.material.uniforms.uMap) {
      pageMesh.material.uniforms.uMap.value = tex;
    } else {
      pageMesh.material.map = tex;
      pageMesh.material.needsUpdate = true;
    }
  }

  function setBookPageRevealAndShadow(pageMesh, inkReveal, shadowPos, shadowAmp) {
    if (!pageMesh || !pageMesh.material || !pageMesh.material.uniforms) return;
    const u = pageMesh.material.uniforms;
    u.uInkReveal.value = inkReveal;
    u.uShadowPos.value = shadowPos;
    u.uShadowAmp.value = shadowAmp;
  }

  function updateWavePageCurl(progress, stepDir) {
    // theta: 0 (resting flush on Right page) -> PI (resting flush on Left page)
    const theta = stepDir > 0 ? progress * Math.PI : (1.0 - progress) * Math.PI;
    const flexAmp = Math.sin(progress * Math.PI);

    [
      [flipPageFront.geometry, flipBasePositionsF],
      [flipPageBack.geometry, flipBasePositionsB]
    ].forEach(([geom, baseArr]) => {
      const pos = geom.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const bx = baseArr[i * 3];       // 0 .. +TOME_PAGE_W
        const by = baseArr[i * 3 + 1];
        const bz = baseArr[i * 3 + 2];   // Exact resting pageArchZ(u) + cornerCurl + 0.014 clearance!
        const u = bx / TOME_PAGE_W;
        const v = (by + TOME_PAGE_H / 2) / TOME_PAGE_H;

        // Top page corner lifts slightly ahead of the bottom corner like real handmade Xuan paper,
        // vanishing cleanly to 0 at both p=0 and p=1 so endpoints sit 100% flush on the resting pages!
        const cornerLead = (1.0 - v) * 0.24 * flexAmp * (stepDir > 0 ? 1.0 : -1.0);
        const locTheta = Math.max(0.0, Math.min(Math.PI, theta + cornerLead * u));
        const bow = Math.sin(u * Math.PI) * 0.42 * flexAmp;

        // Smooth cylindrical + S-wave arch ABOVE bz:
        // - At locTheta = 0 (Right page): rx = +bx, rz = bz (sits +0.008 cleanly above rightPageMesh, ZERO clipping!)
        // - At locTheta = PI (Left page): rx = -bx, rz = bz (sits +0.008 cleanly above leftPageMesh, ZERO clipping!)
        const rx = Math.cos(locTheta) * bx;
        const liftZ = Math.sin(locTheta) * (bx * 0.56 + bow) + bow * 0.35;
        const rz = bz + liftZ;
        const ry = by + Math.sin(u * Math.PI) * 0.11 * flexAmp;

        pos.setXYZ(i, rx, ry, rz);
      }
      pos.needsUpdate = true;
      geom.computeVertexNormals();
    });

    // Synchronize realistic moving cast-shadow & progressive sumi-ink emergence on the pages below!
    if (stepDir > 0) {
      // Uncovering rightPageMesh (new season) as page lifts from outer edge (u=1) toward spine (u=0)
      const revealR = Math.min(1.0, 0.18 + Math.pow(progress, 0.78) * 0.92);
      const shadowCreaseR = 1.05 - progress * 1.25;
      setBookPageRevealAndShadow(rightPageMesh, revealR, shadowCreaseR, flexAmp);
      // Softly cast landing shadow onto leftPageMesh as the turning sheet approaches theta -> PI
      const shadowCreaseL = Math.max(0.0, (progress - 0.45) / 0.55) * 1.1;
      setBookPageRevealAndShadow(leftPageMesh, 1.0, shadowCreaseL, flexAmp * 0.85);
    } else {
      // Uncovering leftPageMesh (new season) as page lifts from left outer edge toward spine
      const revealL = Math.min(1.0, 0.18 + Math.pow(progress, 0.78) * 0.92);
      const shadowCreaseL = 1.05 - progress * 1.25;
      setBookPageRevealAndShadow(leftPageMesh, revealL, shadowCreaseL, flexAmp);
      const shadowCreaseR = Math.max(0.0, (progress - 0.45) / 0.55) * 1.1;
      setBookPageRevealAndShadow(rightPageMesh, 1.0, shadowCreaseR, flexAmp * 0.85);
    }
  }

  function buildPortalWindowPath(hw, hh) {
    const wx = 0.822;
    const wyBot = -1.56; // Extended downward (p6!) behind frontMatteMesh's opaque cotton-paper seal footer!
    const wyTop = hh - 0.39; // +2.46 (cleanly below brass eyelet at +2.64!)

    const p = new THREE.Path();
    p.moveTo(-wx, wyBot);
    p.lineTo(-wx, wyTop);
    p.lineTo(wx, wyTop);
    p.lineTo(wx, wyBot);
    p.closePath();
    return p;
  }

  function buildPortalStencilShape(hw, hh) {
    const wx = 0.826;
    const wyBot = -1.58;
    const wyTop = hh - 0.386;

    const s = new THREE.Shape();
    s.moveTo(-wx, wyBot);
    s.lineTo(wx, wyBot);
    s.lineTo(wx, wyTop);
    s.lineTo(-wx, wyTop);
    s.closePath();
    return s;
  }

  function makeBoundImageTexture(key, isLinear, maxAniso) {
    const srcImg = images[key] || FALLBACK_IMG_CANVAS;
    const t = new THREE.Texture(srcImg);
    if (!isLinear) {
      t.encoding = THREE.sRGBEncoding;
    }
    if (maxAniso) t.anisotropy = maxAniso;
    t.needsUpdate = true;
    textures[key] = t;
    return t;
  }

  function ensureBacksideMaps(idx) {
    const cm = cardMaterialsCache[idx];
    if (!cm) return null;
    if (!cm.backCol) {
      const item = DATA[idx];
      const backMaps = PORTAL3D.buildBlindEmbossedBacksideMaps(item, images[`seal_${item.key}`]);
      cm.backCol = backMaps.colTex;
      cm.backNormal = backMaps.normalTex;
      cm.backRough = backMaps.roughTex;
    }
    return cm;
  }

  function initThreeStage() {
    if (threeStageInitialized) return;
    threeStageInitialized = true;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 0, cardZoomZ);

    renderer = new THREE.WebGLRenderer({
      antialias: !isMobileDeviceMode(),
      alpha: true,
      stencil: true,
      powerPreference: "high-performance"
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobileDeviceMode() ? 1.65 : 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.NoToneMapping; // Preserves 100% pure unshifted watercolor colors!
    webglContainer.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xfff9ee, 0x2a2118, 0.96);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff2da, 0.72);
    keyLight.position.set(4.2, 5.8, 7.6);
    scene.add(keyLight);

    // Raking warm bronze light to accentuate the Backside Blind-Embossed Chinese Damask Relief (中式暗纹浮雕)!
    const goldRimLight = new THREE.PointLight(0xffe0a0, 1.05, 32);
    goldRimLight.position.set(-3.8, 2.2, 5.2);
    scene.add(goldRimLight);
    scene.userData.goldRimLight = goldRimLight;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const typeToSeasonKey = {
      fringe: "spring",
      sophora: "summer",
      ginkgo: "autumn",
      snow: "winter"
    };
    ["fringe", "sophora", "ginkgo", "snow"].forEach((pt) => {
      const sk = typeToSeasonKey[pt];
      const arr = [];
      for (let v = 0; v < 3; v++) {
        const key = `petal_${sk}_${v}`;
        if (BUNDLE[key] || images[key]) {
          arr.push(makeBoundImageTexture(key, false, maxAniso));
        }
      }
      particleTexMap[pt] = arr.length ? arr : [createParticleSpriteTexture(pt)];
    });

    makeBoundImageTexture("book_stack", false, maxAniso);
    textures.book_stack.wrapS = textures.book_stack.wrapT = THREE.RepeatWrapping;
    textures.book_stack.repeat.set(2, 1);

    makeBoundImageTexture("book_cover", false, maxAniso);
    textures.book_cover.wrapS = textures.book_cover.wrapT = THREE.RepeatWrapping;
    textures.book_cover.repeat.set(3, 4);

    DATA.forEach((item, idx) => {
      ["full", "card", "matte", "sky", "scene", "sway", "sprigM", "sprigN", "bookL", "bookR"].forEach((prefix) => {
        const key = `${prefix}_${item.key}`;
        if (!BUNDLE[key] && !images[key]) return;
        makeBoundImageTexture(key, prefix === "sway", maxAniso);
      });
      // Backside 2D Canvas maps are built LAZILY on first flip (saves 117.2 MB of iOS WebKit Canvas RAM at startup!)
      cardMaterialsCache[idx] = {
        cTex: textures[`card_${item.key}`],
        matteTex: textures[`matte_${item.key}`],
        backCol: null,
        backNormal: null,
        backRough: null
      };
    });

    textures.noise = buildNoiseTexture();
    const cardAlphaTex = buildBookmarkSilhouetteAlpha();

    // -----------------------------------------------------------------------
    // A. 100% MATTE HANDMADE MULBERRY-PAPER 3D ANCIENT《孟子》TOME
    // -----------------------------------------------------------------------
    const tomeSys = PORTAL3D.createSculpted3DAncientTome(textures, TOME_PAGE_W, TOME_PAGE_H);
    bookGroup = tomeSys.bookGroup;
    leftPageMesh = tomeSys.leftPageMesh;
    rightPageMesh = tomeSys.rightPageMesh;
    flipPivot = tomeSys.flipPivot;
    flipPageFront = tomeSys.flipPageFront;
    flipPageBack = tomeSys.flipPageBack;
    flipBasePositionsF = tomeSys.flipBasePositionsF;
    flipBasePositionsB = tomeSys.flipBasePositionsB;
    scene.add(bookGroup);

    // -----------------------------------------------------------------------
    // B. PURE WATERCOLOR MULTI-PLANE "镜中世界" PORTAL BOOKMARK
    // -----------------------------------------------------------------------
    bookmarkRoot = new THREE.Group();
    bookmarkRoot.position.y = ROOT_Y;
    bookmarkRoot.visible = false;
    scene.add(bookmarkRoot);

    bookmarkTilt = new THREE.Group();
    bookmarkRoot.add(bookmarkTilt);

    const shape = new THREE.Shape();
    const hw = CARD_W / 2, hh = CARD_H / 2, r = 0.065;
    shape.moveTo(-hw + r, -hh);
    shape.lineTo(hw - r, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
    shape.lineTo(hw, hh - r);
    shape.quadraticCurveTo(hw, hh, hw - r, hh);
    shape.lineTo(-hw + r, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
    shape.lineTo(-hw, -hh + r);
    shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

    const eyeletHole = new THREE.Path();
    eyeletHole.absarc(0, hh - 0.21, 0.062, 0, Math.PI * 2, true);
    shape.holes.push(eyeletHole);
    shape.holes.push(buildPortalWindowPath(hw, hh));

    const extrudeGeom = new THREE.ExtrudeGeometry(shape, {
      depth: CARD_THICK,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.015,
      bevelThickness: 0.015
    });
    extrudeGeom.translate(0, 0, -CARD_THICK / 2);

    // Warm Matte Antique Gold-Paper Bevel Edge (low gloss, zero plastic shine!)
    cardEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xd6be92,
      roughness: 0.58,
      metalness: 0.35,
      transparent: true,
      opacity: 1
    });
    const cardEdgeMesh = new THREE.Mesh(extrudeGeom, cardEdgeMat);
    cardEdgeMesh.renderOrder = 1;
    bookmarkTilt.add(cardEdgeMesh);

    // Backside Face with Blind-Embossed Traditional Chinese Damask Relief (中式暗纹浮雕)!
    const solidBackShape = new THREE.Shape();
    solidBackShape.moveTo(-hw + r, -hh);
    solidBackShape.lineTo(hw - r, -hh);
    solidBackShape.quadraticCurveTo(hw, -hh, hw, -hh + r);
    solidBackShape.lineTo(hw, hh - r);
    solidBackShape.quadraticCurveTo(hw, hh, hw - r, hh);
    solidBackShape.lineTo(-hw + r, hh);
    solidBackShape.quadraticCurveTo(-hw, hh, -hw, hh - r);
    solidBackShape.lineTo(-hw, -hh + r);
    solidBackShape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    const backHole = new THREE.Path();
    backHole.absarc(0, hh - 0.21, 0.062, 0, Math.PI * 2, true);
    solidBackShape.holes.push(backHole);

    const backFaceGeom = new THREE.ShapeGeometry(solidBackShape, 16);
    const bpos = backFaceGeom.attributes.position;
    const fuv = new Float32Array(bpos.count * 2);
    for (let i = 0; i < bpos.count; i++) {
      fuv[i * 2] = (bpos.getX(i) + hw) / CARD_W;
      fuv[i * 2 + 1] = (bpos.getY(i) + hh) / CARD_H;
    }
    backFaceGeom.setAttribute("uv", new THREE.BufferAttribute(fuv, 2));

    const cm0 = cardMaterialsCache[0];
    cardBackMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: cm0.backCol,
      normalMap: cm0.backNormal,
      normalScale: new THREE.Vector2(1.65, 1.65),
      roughnessMap: cm0.backRough,
      roughness: 0.95,
      metalness: 0.24,
      side: THREE.FrontSide,
      transparent: true,
      opacity: 1
    });
    const backMesh = new THREE.Mesh(backFaceGeom, cardBackMat);
    backMesh.rotation.y = Math.PI;
    backMesh.position.z = -(Z_FRONT_BASE + 0.002);
    backMesh.renderOrder = 1;
    bookmarkTilt.add(backMesh);

    // Stencil Portal Mask (renderOrder = 2)
    const stencilGeom = new THREE.ShapeGeometry(buildPortalStencilShape(hw, hh), 16);
    const stencilMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      stencilWrite: true,
      stencilRef: PORTAL3D.STENCIL_REF,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilFail: THREE.KeepStencilOp,
      stencilZFail: THREE.KeepStencilOp,
      stencilZPass: THREE.ReplaceStencilOp
    });
    portalStencilMesh = new THREE.Mesh(stencilGeom, stencilMat);
    portalStencilMesh.position.z = Z_FRONT_BASE;
    portalStencilMesh.renderOrder = 2;
    bookmarkTilt.add(portalStencilMesh);

    // Pure Watercolor Multi-Plane Mirror-Worlds (renderOrder = 3..3.6)
    const zMatte = Z_FRONT_BASE + 0.004;
    const camDist0 = 11.5 - zMatte;
    portalWorldsGroup = new THREE.Group();
    portalWorldsGroup.position.set(0, 0, zMatte);
    bookmarkTilt.add(portalWorldsGroup);

    portalWorlds = PORTAL3D.buildFourSeasonMirrorWorlds(DATA, textures, particleTexMap, camDist0, ROOT_Y);
    portalWorlds.forEach((w) => portalWorldsGroup.add(w));

    // Unlit Pure Cotton-Paper Front Matte (renderOrder = 4: preserves 100% pure paper whiteness, red seal & flanking micro-type!)
    cardFrontMatteMat = new THREE.MeshBasicMaterial({
      map: cm0.matteTex,
      alphaMap: cardAlphaTex,
      transparent: true,
      opacity: 1,
      side: THREE.FrontSide
    });
    const frontMatteMesh = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W, CARD_H), cardFrontMatteMat);
    frontMatteMesh.position.z = zMatte;
    frontMatteMesh.renderOrder = 4;
    bookmarkTilt.add(frontMatteMesh);

    // Whisper-Subtle Silk-Glass Sheen over Mirror-World Window (renderOrder = 5)
    portalGlassMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      stencilWrite: true,
      stencilRef: PORTAL3D.STENCIL_REF,
      stencilFunc: THREE.EqualStencilFunc,
      uniforms: {
        uTilt: { value: new THREE.Vector2(0, 0) },
        uOpacity: { value: 1.0 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec2 uTilt;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float diag = vUv.x * 0.85 + vUv.y * 0.55 - 0.68 + uTilt.x * 1.9 - uTilt.y * 1.1;
          float sheen = exp(-pow(diag * 7.5, 2.0)) * 0.10;
          float innerShadow = (1.0 - smoothstep(0.0, 0.055, vUv.x) * smoothstep(1.0, 0.945, vUv.x) * smoothstep(1.0, 0.93, vUv.y)) * 0.11;
          vec3 col = mix(vec3(0.08, 0.06, 0.05), vec3(1.0, 0.97, 0.90), sheen / max(0.001, sheen + innerShadow));
          gl_FragColor = vec4(col, (sheen + innerShadow) * uOpacity);
        }
      `
    });
    portalGlassMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 4.02), portalGlassMat);
    portalGlassMesh.position.set(0, 0.45, zMatte + 0.002);
    portalGlassMesh.renderOrder = 5;
    bookmarkTilt.add(portalGlassMesh);

    // Brass Eyelet Grommet (Front + Back + Inner Cylindrical Barrel) & True Through-Hole 3D Threaded Silk Cord (p1 fix!)
    const holeY = hh - 0.21; // +2.64
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xcfa65a, roughness: 0.42, metalness: 0.74 });
    const eyeletF = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.013, 14, 32), brassMat);
    eyeletF.position.set(0, holeY, zMatte + 0.003);
    bookmarkTilt.add(eyeletF);
    const eyeletB = eyeletF.clone();
    eyeletB.position.z = -(Z_FRONT_BASE + 0.004);
    bookmarkTilt.add(eyeletB);

    // Inner brass tunnel barrel lining the punched hole
    const eyeletBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.057, 0.057, (Z_FRONT_BASE + 0.005) * 2, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xa8833e, roughness: 0.48, metalness: 0.68, side: THREE.DoubleSide })
    );
    eyeletBarrel.rotation.x = Math.PI / 2;
    eyeletBarrel.position.set(0, holeY, 0);
    bookmarkTilt.add(eyeletBarrel);

    // True 3D Silk Tassel Cord physically threading THROUGH the eyelet hole (front -> through hole -> out back -> up to jade bead knot!)
    tasselGroup = new THREE.Group();
    tasselGroup.position.set(0, holeY, 0); // Pivot directly inside the eyelet hole so sway stays anchored in the grommet!
    bookmarkTilt.add(tasselGroup);

    const cordMat = new THREE.MeshStandardMaterial({ color: DATA[0].cordColor, roughness: 0.68, metalness: 0.05 });
    tasselGroup.userData.cordMat = cordMat;

    const zFrontCord = zMatte + 0.017;
    const zBackCord = -(Z_FRONT_BASE + 0.018);
    const topClearY = (hh - holeY) + 0.025; // +0.235 above holeY (clears top card edge cleanly!)
    const knotY = (hh - holeY) + 0.165;     // +0.375 above holeY (inside decorative knot under jade bead)

    // Left & Right paired silk loop strands threading straight through the eyelet tunnel along Z!
    [-1, 1].forEach((sideSgn) => {
      const sx = sideSgn * 0.014;
      const sxWide = sideSgn * 0.024;
      const loopCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.6, knotY, 0.0),
        new THREE.Vector3(sxWide, topClearY, zFrontCord * 0.92),
        new THREE.Vector3(sxWide, 0.10, zFrontCord),
        new THREE.Vector3(sx, -0.024, zFrontCord * 0.72),
        new THREE.Vector3(sx * 0.5, -0.043, 0.0),              // Resting snugly against the bottom inner brass lip of the hole!
        new THREE.Vector3(sx, -0.024, zBackCord * 0.72),
        new THREE.Vector3(sxWide, 0.10, zBackCord),
        new THREE.Vector3(sxWide, topClearY, zBackCord * 0.92),
        new THREE.Vector3(sx * 0.6, knotY, 0.0)
      ], false, "catmullrom", 0.45);
      const strandMesh = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 44, 0.0115, 10, false), cordMat);
      tasselGroup.add(strandMesh);
    });

    // Decorative silk wrapping knot collar right below the jade bead
    const knotCollar = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.011, 10, 20), cordMat);
    knotCollar.rotation.x = Math.PI / 2;
    knotCollar.position.set(0, knotY - 0.01, 0);
    tasselGroup.add(knotCollar);

    const jadeBead = new THREE.Mesh(
      new THREE.SphereGeometry(0.046, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0xe3cb9b, roughness: 0.36, metalness: 0.08 })
    );
    jadeBead.position.set(0, knotY + 0.042, 0);
    tasselGroup.add(jadeBead);

    const upperCord = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0135, 0.62, 12), cordMat);
    upperCord.position.set(0, knotY + 0.36, 0);
    tasselGroup.add(upperCord);

    // -----------------------------------------------------------------------
    // B2. LEAF-EROSION DISSOLVE SHADER QUAD ("化为叶片消散" Smooth Transition!)
    // -----------------------------------------------------------------------
    dissolveMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uCardTex: { value: textures["card_spring"] },
        uAlphaMap: { value: cardAlphaTex },
        uNoiseTex: { value: textures.noise },
        uDissolve: { value: 0.0 },
        uWindDir: { value: -1.0 }
      },
      vertexShader: `
        uniform float uDissolve;
        uniform float uWindDir;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          // Gentle organic breeze lift as the card erodes into fluttering leaves
          float lift = uDissolve * uDissolve;
          p.x += uWindDir * lift * 0.14 * (1.0 - uv.y * 0.3);
          p.z += lift * 0.08 * sin(uv.y * 4.0 + uDissolve * 3.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uCardTex;
        uniform sampler2D uAlphaMap;
        uniform sampler2D uNoiseTex;
        uniform float uDissolve;
        uniform float uWindDir;
        varying vec2 vUv;

        void main() {
          float sil = texture2D(uAlphaMap, vUv).r;
          if (sil < 0.15) discard;

          // Sweep from trailing side toward wind direction so leaves peel off into the breeze!
          float sweepX = (uWindDir < 0.0) ? (1.0 - vUv.x) : vUv.x;
          float sweepCoord = sweepX * 0.68 + (1.0 - vUv.y) * 0.32;

          float nCoarse = texture2D(uNoiseTex, vUv * vec2(3.2, 8.5)).r;
          float nLeaf = texture2D(uNoiseTex, vUv * vec2(9.5, 25.0)).r;
          float organic = nCoarse * 0.58 + nLeaf * 0.42;

          float front = uDissolve * 1.52 - 0.22;
          float val = sweepCoord + (organic - 0.5) * 0.38;
          if (val < front) discard;

          vec4 col = texture2D(uCardTex, vUv);
          // Delicate warm sunlit botanical rim along the active leaf-detachment frontier
          float rim = 1.0 - smoothstep(front, front + 0.11, val);
          vec3 finalRgb = col.rgb + vec3(0.28, 0.21, 0.09) * rim * 0.85;
          float alpha = sil * smoothstep(front, front + 0.035, val);
          gl_FragColor = vec4(finalRgb, alpha);
        }
      `
    });
    dissolveQuad = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W, CARD_H, 24, 48), dissolveMat);
    dissolveQuad.position.set(0, ROOT_Y, Z_FRONT_BASE + 0.008);
    dissolveQuad.renderOrder = 19;
    dissolveQuad.visible = false;
    scene.add(dissolveQuad);

    // -----------------------------------------------------------------------
    // C. ZERO-DISTORTION GLSL RUBBING SHADER
    // -----------------------------------------------------------------------
    rubbingMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      side: THREE.DoubleSide,
      uniforms: {
        uFullTex: { value: textures["full_spring"] },
        uCardTex: { value: textures["card_spring"] },
        uAlphaMap: { value: cardAlphaTex },
        uNoiseTex: { value: textures.noise },
        uQuadAspect: { value: 1.0 / 3.0 },
        uRubProgress: { value: 0.0 },
        uSoftBloom: { value: 0.0 },
        uBloomReveal: { value: 1.0 },
        uRipple: { value: 0.0 },
        uOpacity: { value: 1.0 },
        uFlash: { value: 0.0 }
      },
      vertexShader: `
        uniform float uSoftBloom;
        uniform float uRubProgress;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          // Subtle organic silk-scroll billow during soft watercolor switch unfurl, flattening smoothly onto the card!
          float billow = uSoftBloom * sin(uRubProgress * 3.14159) * 0.045;
          p.z += sin((uv.y - 0.5) * 3.6 + (uv.x - 0.5) * 2.2) * billow;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uFullTex;
        uniform sampler2D uCardTex;
        uniform sampler2D uAlphaMap;
        uniform sampler2D uNoiseTex;
        uniform float uQuadAspect;
        uniform float uRubProgress;
        uniform float uSoftBloom;
        uniform float uBloomReveal;
        uniform float uRipple;
        uniform float uOpacity;
        uniform float uFlash;
        varying vec2 vUv;

        const float FULL_ASPECT = 900.0 / 2400.0;

        vec2 getCssExactCoverUV(vec2 uv, float qAspect) {
          if (qAspect > FULL_ASPECT) {
            float visH = FULL_ASPECT / qAspect;
            float vTop = 1.0 - 0.14 * (1.0 - visH);
            float vBot = vTop - visH;
            return vec2(uv.x, mix(vBot, vTop, uv.y));
          } else {
            float visW = qAspect / FULL_ASPECT;
            return vec2((uv.x - 0.5) * visW + 0.5, uv.y);
          }
        }

        void main() {
          vec2 uvFull = getCssExactCoverUV(vUv, uQuadAspect);
          vec2 uvCard = vec2((uvFull.x - 0.5) * 1.125 + 0.5, uvFull.y);

          vec4 n = texture2D(uNoiseTex, uvFull * vec2(2.2, 3.2));
          vec4 nFine = texture2D(uNoiseTex, uvFull * vec2(6.5, 11.0));
          float organic = n.r * 0.7 + nFine.r * 0.3;

          vec4 fullCol = texture2D(uFullTex, uvFull);
          vec4 cardCol = texture2D(uCardTex, clamp(uvCard, 0.0, 1.0));

          float inCardWing = smoothstep(-0.02, 0.02, uvCard.x) * (1.0 - smoothstep(0.98, 1.02, uvCard.x));
          float threshold = uRubProgress * 1.48 - (1.0 - uvFull.y) * 0.28;
          float rubMask = smoothstep(threshold - 0.20, threshold + 0.10, organic * 0.36 + uRubProgress * 0.88) * inCardWing;

          float waveEdge = 1.0 - abs(rubMask * 2.0 - 1.0);
          vec3 blended = mix(fullCol.rgb, cardCol.rgb, rubMask);

          vec2 metricDelta = vec2((vUv.x - 0.5) * uQuadAspect, vUv.y - 0.55);
          float dist = length(metricDelta);
          float ring = exp(-pow((dist - uRipple * 0.55) * 22.0, 2.0)) * sin(uRipple * 3.14159);

          blended += vec3(0.20, 0.15, 0.07) * waveEdge * sin(uRubProgress * 3.14159);
          blended += vec3(0.24, 0.19, 0.09) * (uFlash + ring * 0.5);

          // Soft Watercolor Ink-Cloud Edge during season switch (eliminates stiff rectangular box border!),
          // smoothly morphing into the exact rounded-corner + eyelet bookmark silhouette as uRubProgress -> 1.0!
          float alphaMask = 1.0;
          if (uSoftBloom > 0.01) {
            vec2 dBox = abs(vUv - 0.5) * 2.0; // 0 at center -> 1 at quad edges
            float edgeDist = max(dBox.x * 0.92, dBox.y * 0.96) + (organic - 0.5) * 0.26 * (1.0 - uRubProgress);
            float cloudAlpha = (1.0 - smoothstep(0.62, 0.98, edgeDist)) * smoothstep(0.0, 1.0, uBloomReveal * 1.35 - edgeDist * 0.45);
            float cardSil = texture2D(uAlphaMap, clamp(vUv, 0.0, 1.0)).r;
            float toCard = smoothstep(0.55, 0.98, uRubProgress);
            alphaMask = mix(cloudAlpha, cardSil, toCard);
          }

          gl_FragColor = vec4(blended, uOpacity * alphaMask);
        }
      `
    });

    rubbingQuad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 20, 36), rubbingMat);
    rubbingQuad.visible = false;
    rubbingQuad.renderOrder = 20;
    scene.add(rubbingQuad);

    ambientParticlesGroup = new THREE.Group();
    ambientParticlesGroup.visible = false;
    ambientParticlesGroup.renderOrder = 10;
    scene.add(ambientParticlesGroup);

    const initAmbArr = Array.isArray(particleTexMap["fringe"]) ? particleTexMap["fringe"] : [particleTexMap["fringe"]];
    const ambGeo = new THREE.PlaneGeometry(0.18, 0.18);
    for (let i = 0; i < 40; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: initAmbArr[i % initAmbArr.length],
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const m = new THREE.Mesh(ambGeo, mat);
      m.renderOrder = 10;
      m.position.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 2.2 + 0.3);
      m.userData = {
        vx: (Math.random() - 0.5) * 0.007,
        vy: -(0.007 + Math.random() * 0.012),
        rx: (Math.random() - 0.5) * 0.025,
        ry: (Math.random() - 0.5) * 0.025,
        phase: Math.random() * 6.28
      };
      ambientParticlesGroup.add(m);
    }
  }

  function getViewportWorldSizeAtZ(zPlane) {
    const dist = camera.position.z - (zPlane || 0);
    const h = 2 * Math.tan(((camera.fov * Math.PI) / 180) / 2) * dist;
    return { w: h * camera.aspect, h };
  }

  function syncRubbingQuadAspect() {
    rubbingMat.uniforms.uQuadAspect.value = Math.max(0.1, rubbingQuad.scale.x / Math.max(0.1, rubbingQuad.scale.y));
  }

  function fireGildedFramingLasers() {
    gsap.killTweensOf([laserTop, laserBot, laserLeft, laserRight, shockwaveRing]);
    gsap.fromTo(
      [laserTop, laserBot],
      { attr: { x1: 0, x2: 0 }, opacity: 0.95 },
      { attr: { x1: 0, x2: 1440 }, opacity: 0, duration: 0.52, ease: "expo.out" }
    );
    gsap.fromTo(
      [laserLeft, laserRight],
      { attr: { y1: 0, y2: 0 }, opacity: 0.95 },
      { attr: { y1: 0, y2: 900 }, opacity: 0, duration: 0.52, ease: "expo.out" }
    );
    gsap.fromTo(
      shockwaveRing,
      { attr: { r: 16 }, opacity: 0.85 },
      { attr: { r: 360 }, opacity: 0, duration: 0.72, ease: "expo.out" }
    );
  }

  function applyBookmarkSeasonVisuals(idx) {
    const item = DATA[idx];
    const cm = cardMaterialsCache[idx];

    cardFrontMatteMat.map = cm.matteTex;
    cardFrontMatteMat.needsUpdate = true;

    if (cm.backCol) {
      cardBackMat.map = cm.backCol;
      cardBackMat.normalMap = cm.backNormal;
      cardBackMat.roughnessMap = cm.backRough;
      cardBackMat.needsUpdate = true;
    }

    portalWorlds.forEach((w, wIdx) => {
      w.visible = wIdx === idx;
    });

    tasselGroup.userData.cordMat.color.setHex(item.cordColor);

    const pTexRaw = particleTexMap[item.particleType];
    const pTexArr = Array.isArray(pTexRaw) ? pTexRaw : [pTexRaw];
    ambientParticlesGroup.children.forEach((m, mIdx) => {
      const vIdx = (item.particleType === "snow" && mIdx % 4 >= 2) ? 2 : (mIdx % pTexArr.length);
      m.material.map = pTexArr[vIdx % pTexArr.length];
      m.material.needsUpdate = true;
    });

    scrambleDecodeText(hudActiveCode, item.code, 420);
    scrambleDecodeText(document.getElementById("dc-code"), item.code, 460);
    const numEl = document.getElementById("dc-numeral");
    if (numEl) numEl.textContent = item.numeral;
    document.getElementById("dc-term-lishu").textContent = item.solarTerm;
    document.getElementById("dc-latin-word").textContent = item.latinWord || "";
    document.getElementById("dc-title-serif").textContent = item.title;
    document.getElementById("dc-pentads").textContent = item.pentads || "";
    const isMinimalEd = document.documentElement.classList.contains("is-minimal-edition");
    document.getElementById("dc-plaque").textContent = isMinimalEd
      ? (item.shortSummary || `${item.location}`)
      : `${item.location} · ${item.plaqueSpec}`;

    const sealEl = document.getElementById("dc-seal-img");
    if (sealEl && BUNDLE[`seal_${item.key}`]) {
      sealEl.src = BUNDLE[`seal_${item.key}`];
    }
    if (item.couplet) {
      document.getElementById("dc-couplet-r").textContent = item.couplet[0];
      document.getElementById("dc-couplet-l").textContent = item.couplet[1];
    }

    document.getElementById("ar-title").textContent = `${item.season} · ${item.solarTerm} ｜ ${item.title}`;
    document.getElementById("ar-spec").textContent = `${item.plaque} — ${item.plaqueSpec}`;
    document.getElementById("ar-quote").textContent = `“${item.quote}”—— ${item.quoteSource}`;
    document.getElementById("ar-verify").textContent = item.verification;

    const prevIdx = (idx + DATA.length - 1) % DATA.length;
    const nextIdx = (idx + 1) % DATA.length;
    document.getElementById("ghost-prev-img").src = BUNDLE[`card_${DATA[prevIdx].key}`];
    document.getElementById("side-prev-label").textContent = DATA[prevIdx].solarTerm;
    document.getElementById("ghost-next-img").src = BUNDLE[`card_${DATA[nextIdx].key}`];
    document.getElementById("side-next-label").textContent = DATA[nextIdx].solarTerm;
  }

  function setBookmarkOpacity(val) {
    cardFrontMatteMat.opacity = val;
    cardBackMat.opacity = val;
    cardEdgeMat.opacity = val;
    portalGlassMat.uniforms.uOpacity.value = val;
  }

  // =========================================================================
  // 5. SURFACE-PEELING LEAF DISSOLVE & POETIC BREEZE PETAL STREAM
  // =========================================================================
  function spawnCurlVortexStorm(particleType, mode, windDirX, dissolveDuration) {
    const pTexRaw = particleTexMap[particleType];
    const pTexArr = Array.isArray(pTexRaw) ? pTexRaw : [pTexRaw];
    const geo = new THREE.PlaneGeometry(0.28, 0.28);
    const count = mode === "dissolve" ? 185 : 115;
    const dur = dissolveDuration || 1.72;

    for (let i = 0; i < count; i++) {
      const vIdx = (particleType === "snow" && i % 4 >= 2) ? 2 : (i % pTexArr.length);
      const mat = new THREE.MeshBasicMaterial({
        map: pTexArr[vIdx % pTexArr.length],
        transparent: true,
        opacity: 0.96,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 21;
      mesh.scale.setScalar(particleType === "ginkgo" ? 0.78 + Math.random() * 0.82 : 0.68 + Math.random() * 0.78);

      let x, y, z, speed, swirlFreq, swirlRadius, life, delay;
      if (mode === "dissolve") {
        // Place leaf directly on the bookmark surface (u, v in 0..1) and compute exact time when the erosion wave reaches it!
        const u = Math.random();
        const v = Math.random();
        x = (u - 0.5) * CARD_W;
        y = ROOT_Y + (v - 0.5) * CARD_H;
        z = Z_FRONT_BASE + 0.02 + Math.random() * 0.08;

        const sweepX = windDirX < 0 ? (1.0 - u) : u;
        const sweepCoord = sweepX * 0.68 + (1.0 - v) * 0.32;
        // Release leaf right as the GLSL erosion frontier passes (u, v)!
        delay = Math.max(0.0, Math.min(dur * 0.90, ((sweepCoord + 0.12) / 1.38) * dur));
        mesh.visible = delay <= 0.01;

        speed = 1.65 + Math.random() * 2.15; // World units per second (frame-rate independent!)
        swirlFreq = 2.4 + Math.random() * 2.0;
        swirlRadius = 0.55 + Math.random() * 0.85;
        life = 1.45 + Math.random() * 0.65;
      } else {
        const vp = getViewportWorldSizeAtZ(0.6);
        x = -windDirX * (vp.w * 0.52 + Math.random() * 2.8);
        y = (Math.random() - 0.5) * vp.h * 0.82;
        z = 0.30 + Math.random() * 1.2;
        delay = Math.random() * 0.45;
        mesh.visible = delay <= 0.01;

        speed = 3.2 + Math.random() * 2.4;
        swirlFreq = 2.8 + Math.random() * 2.2;
        swirlRadius = 0.70 + Math.random() * 0.95;
        life = 1.55 + Math.random() * 0.65;
      }

      mesh.position.set(x, y, z);
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      scene.add(mesh);

      vortexParticles.push({
        mesh,
        windDirX,
        speed,
        swirlFreq,
        swirlRadius,
        liftY: (Math.random() - 0.38) * 0.55,
        phase: Math.random() * 6.28,
        rx: (Math.random() - 0.5) * 4.2,
        ry: (Math.random() - 0.5) * 4.2,
        rz: (Math.random() - 0.5) * 3.4,
        delay,
        age: 0,
        life
      });
    }
  }

  // =========================================================================
  // 6. SEAMLESS WATERCOLOR TRANSITION -> PURE WATERCOLOR MIRROR-WORLD!
  // =========================================================================
  function enterBookmarkFromPanorama(idx, clickedColEl) {
    // Request iOS 13+ gyroscope permission & wake audio synchronously inside the user's direct tap gesture!
    requestMobileGyroPermissionIfNeeded();
    const item = DATA[idx];
    if (AUDIO && AUDIO.setSeasonAmbience) {
      AUDIO.setSeasonAmbience(item.key, true);
    }

    initThreeStage();
    const reqKeys = getSeasonRequiredKeys(idx);
    if (!areKeysLoaded(reqKeys)) {
      appState = "TRANSITION";
      ensureKeysLoaded(reqKeys, true).then(() => {
        appState = "HOME";
        enterBookmarkFromPanorama(idx, clickedColEl);
      });
      return;
    }

    appState = "TRANSITION";
    activeIdx = idx;
    gsap.killTweensOf(flipAnimState);
    isFlipped = false;
    flipAnimState.baseRotY = 0.0;
    const btnFlipEl0 = document.getElementById("btn-flip-card");
    if (btnFlipEl0) {
      btnFlipEl0.classList.remove("is-active");
      const lbl0 = btnFlipEl0.querySelector(".btn-editorial-text");
      if (lbl0) lbl0.textContent = "翻转碑背题跋";
    }
    exitInspectMode(true);
    const def = getDefaultCameraFraming();
    curPanX = 0.0;
    curPanY = def.panY;
    cardZoomZ = def.z;
    camera.position.set(0, def.panY, def.z);
    dragInputY = 0.0;
    dragInputX = 0.0;
    curTiltY = 0.0;
    curTiltX = 0.0;
    parallaxActiveBlend = 0.0;

    AUDIO.playSmokeWhoosh(0, item.key);
    const rect = clickedColEl.getBoundingClientRect();
    const zHandOff = Z_FRONT_BASE + 0.005;
    const vp = getViewportWorldSizeAtZ(zHandOff);

    const startW = (rect.width / window.innerWidth) * vp.w;
    const startH = (rect.height / window.innerHeight) * vp.h;
    const startX = ((rect.left + rect.width / 2) / window.innerWidth - 0.5) * vp.w;
    const startY = curPanY + (0.5 - (rect.top + rect.height / 2) / window.innerHeight) * vp.h;

    homeKvBlock.classList.add("smoke-dissolving");
    document.querySelectorAll(".pano-col").forEach((col, cIdx) => {
      if (cIdx !== idx) col.classList.add("smoke-dissolving");
      else col.style.opacity = "0";
    });
    gsap.fromTo(smokeDisp, { attr: { scale: 0 } }, { attr: { scale: 85 }, duration: 0.58, ease: "power2.in" });

    rubbingMat.uniforms.uFullTex.value = textures[`full_${item.key}`];
    rubbingMat.uniforms.uCardTex.value = textures[`card_${item.key}`];
    rubbingMat.uniforms.uRubProgress.value = 0.0;
    rubbingMat.uniforms.uSoftBloom.value = 0.0;
    rubbingMat.uniforms.uBloomReveal.value = 1.0;
    rubbingMat.uniforms.uRipple.value = 0.0;
    rubbingMat.uniforms.uOpacity.value = 1.0;
    rubbingMat.uniforms.uFlash.value = 0.0;

    rubbingQuad.rotation.set(0, 0, 0);
    rubbingQuad.position.set(startX, startY, zHandOff);
    rubbingQuad.scale.set(startW, startH, 1);
    syncRubbingQuadAspect();
    rubbingQuad.visible = true;

    applyBookmarkSeasonVisuals(idx);
    setBookmarkOpacity(1);
    setBookPageTexture(leftPageMesh, textures[`bookL_${item.key}`]);
    setBookPageTexture(rightPageMesh, textures[`bookR_${item.key}`]);
    setBookPageRevealAndShadow(leftPageMesh, 1.0, -1.0, 0.0);
    setBookPageRevealAndShadow(rightPageMesh, 1.0, -1.0, 0.0);

    bookmarkRoot.visible = false;
    bookmarkRoot.position.y = ROOT_Y;
    bookGroup.visible = true;
    bookGroup.position.set(0, -0.18, -4.3);

    const tl = gsap.timeline({
      onComplete: () => {
        homePanorama.classList.add("is-hidden");
        rubbingQuad.visible = false;
        ambientParticlesGroup.visible = true;
        detailUI.classList.remove("is-hidden");
        btnReturnHome.classList.remove("is-hidden");
        btnToggleArchive.classList.remove("is-hidden");
        gsap.to({ b: 0 }, {
          b: 1,
          duration: 0.85,
          ease: "power2.out",
          onUpdate: function () { parallaxActiveBlend = this.targets()[0].b; }
        });
        appState = "DETAIL";
      }
    });

    tl.to(rubbingQuad.position, { x: 0, y: curPanY, duration: 0.56, ease: "expo.out" }, 0.02);
    tl.to(rubbingQuad.scale, {
      x: vp.w * 1.008,
      y: vp.h * 1.008,
      duration: 0.56,
      ease: "expo.out",
      onUpdate: syncRubbingQuadAspect
    }, 0.02);

    tl.call(() => fireGildedFramingLasers(), null, 0.72);

    tl.to(rubbingQuad.position, { x: 0, y: ROOT_Y, duration: 0.74, ease: "expo.inOut" }, 0.74);
    tl.to(rubbingMat.uniforms.uRubProgress, { value: 1.0, duration: 0.74, ease: "expo.inOut" }, 0.74);
    tl.to(rubbingQuad.scale, {
      x: CARD_W,
      y: CARD_H,
      duration: 0.74,
      ease: "expo.inOut",
      onUpdate: syncRubbingQuadAspect
    }, 0.74);

    // At rot=(0,0), all 4 pure watercolor layers inside the Mirror-World align 1:1 to 0.00px with uCardTex!
    tl.call(() => {
      AUDIO.playSealStamp(idx);
      cameraShakeAmp = 0.038;
      bookmarkRoot.visible = true;
    }, null, 1.48);

    tl.to(rubbingMat.uniforms.uRipple, { value: 1.0, duration: 0.52, ease: "power2.out" }, 1.46);
    tl.to(rubbingMat.uniforms.uFlash, { value: 0.45, duration: 0.08, yoyo: true, repeat: 1 }, 1.46);
    tl.to(rubbingMat.uniforms.uOpacity, { value: 0.0, duration: 0.22 }, 1.49);

    tl.to(bookGroup.position, { z: -2.42, duration: 0.95, ease: "expo.out" }, 1.24);
  }

  // =========================================================================
  // 7. POETIC LEAF-DISSOLVE SEASON SWITCH ("化为叶片消散 · 舒缓翻卷入签")
  // =========================================================================
  function switchSeasonInDetail(stepDir) {
    if (appState !== "DETAIL") return;
    const nextTargetIdx = (activeIdx + stepDir + DATA.length) % DATA.length;
    const reqKeys = getSeasonRequiredKeys(nextTargetIdx);
    if (!areKeysLoaded(reqKeys)) {
      appState = "TRANSITION";
      ensureKeysLoaded(reqKeys, true).then(() => {
        appState = "DETAIL";
        switchSeasonInDetail(stepDir);
      });
      return;
    }
    exitInspectMode(true);
    appState = "TRANSITION";

    // Capture whether the user is currently viewing the Backside ("碑背题跋") BEFORE resetting flip state!
    const wasShowingBack = isFlipped || (bookmarkTilt && Math.cos(bookmarkTilt.rotation.y) < 0.0);
    gsap.killTweensOf(flipAnimState);
    isFlipped = false;
    flipAnimState.baseRotY = 0.0;
    const btnFlipEl = document.getElementById("btn-flip-card");
    if (btnFlipEl) {
      btnFlipEl.classList.remove("is-active");
      const flbl = btnFlipEl.querySelector(".btn-editorial-text");
      if (flbl) flbl.textContent = "翻转碑背题跋";
    }

    const defSwitch = getDefaultCameraFraming();
    curPanX = 0.0;
    curPanY = defSwitch.panY;
    cardZoomZ = defSwitch.z;
    dragInputY = 0.0;
    dragInputX = 0.0;
    parallaxActiveBlend = 0.0;

    const oldIdx = activeIdx;
    const newIdx = (activeIdx + stepDir + DATA.length) % DATA.length;
    const oldItem = DATA[oldIdx];
    const newItem = DATA[newIdx];
    activeIdx = newIdx;

    const windDirX = stepDir > 0 ? -1 : 1;
    const DISSOLVE_DUR = 1.72;

    if (AUDIO && AUDIO.setSeasonAmbience) {
      AUDIO.setSeasonAmbience(newItem.key, true);
    }
    if (AUDIO && AUDIO.playLeafScatterDissolve) {
      AUDIO.playLeafScatterDissolve(windDirX, oldItem.key);
    } else {
      AUDIO.playSmokeWhoosh(windDirX);
    }

    // Seamlessly hand off from 3D bookmarkRoot (Front OR Backside!) directly to Leaf-Erosion Dissolve Quad:
    // If viewing the Backside, dissolve directly from `backCol` at the exact current tilt (`curTiltX, curTiltY`) — ZERO snap to front!
    const oldMatCache = cardMaterialsCache[oldIdx];
    dissolveMat.uniforms.uCardTex.value = (wasShowingBack && oldMatCache && oldMatCache.backCol)
      ? oldMatCache.backCol
      : textures[`card_${oldItem.key}`];
    dissolveMat.uniforms.uDissolve.value = 0.0;
    dissolveMat.uniforms.uWindDir.value = windDirX;
    dissolveQuad.position.set(0, bookmarkRoot.position.y, Z_FRONT_BASE + 0.008);
    dissolveQuad.rotation.set(curTiltX, curTiltY, 0);
    dissolveQuad.visible = true;
    bookmarkRoot.visible = false;

    // Spawn 165 seasonal leaves that peel directly off the bookmark surface along the moving dissolve frontier!
    spawnCurlVortexStorm(oldItem.particleType, "dissolve", windDirX, DISSOLVE_DUR);

    const tl = gsap.timeline({
      onComplete: () => {
        dissolveQuad.visible = false;
        rubbingQuad.visible = false;
        flipPivot.visible = false;
        gsap.to({ b: 0 }, {
          b: 1,
          duration: 0.95,
          ease: "sine.out",
          onUpdate: function () { parallaxActiveBlend = this.targets()[0].b; }
        });
        appState = "DETAIL";
      }
    });

    // Act I (0.00s -> 1.36s): Current bookmark gracefully erodes into fluttering seasonal leaves/petals!
    tl.to(dissolveMat.uniforms.uDissolve, {
      value: 1.0,
      duration: DISSOLVE_DUR,
      ease: "sine.inOut",
      onComplete: () => {
        dissolveQuad.visible = false;
      }
    }, 0.0);
    tl.to(dissolveQuad.rotation, { x: 0, y: windDirX * 0.10, duration: DISSOLVE_DUR, ease: "sine.out" }, 0.0);

    // Act II (0.64s -> 2.38s): Ancient《孟子》tome turns a curved Xuan-paper page with zero clipping,
    // realistic gliding page shadow, and natural progressive sumi-ink emergence (zero sudden text pop!)
    const curlState = { p: 0 };
    tl.call(() => {
      AUDIO.playPageTurn(stepDir);
      flipPageFront.material.opacity = 1.0;
      flipPageBack.material.opacity = 1.0;
      if (stepDir > 0) {
        flipPageFront.material.map = textures[`bookR_${oldItem.key}`];
        flipPageBack.material.map = textures[`bookL_${newItem.key}`];
        // Position turning sheet flush (+0.008 above rightPageMesh) BEFORE swapping rightPageMesh underneath!
        updateWavePageCurl(0, stepDir);
        flipPivot.visible = true;
        setBookPageTexture(rightPageMesh, textures[`bookR_${newItem.key}`]);
        setBookPageRevealAndShadow(rightPageMesh, 0.18, 1.05, 0.0);
      } else {
        flipPageFront.material.map = textures[`bookR_${newItem.key}`];
        flipPageBack.material.map = textures[`bookL_${oldItem.key}`];
        updateWavePageCurl(0, stepDir);
        flipPivot.visible = true;
        setBookPageTexture(leftPageMesh, textures[`bookL_${newItem.key}`]);
        setBookPageRevealAndShadow(leftPageMesh, 0.18, 1.05, 0.0);
      }
      flipPageFront.material.needsUpdate = true;
      flipPageBack.material.needsUpdate = true;
    }, null, 0.64);

    tl.to(curlState, {
      p: 1,
      duration: 1.72,
      ease: "power2.inOut",
      onUpdate: () => updateWavePageCurl(curlState.p, stepDir),
      onComplete: () => {
        // Flip sheet has landed 1:1 on top of the destination page with identical UV & arch curvature:
        // update the resting page underneath and crossfade the landed sheet out smoothly!
        setBookPageTexture(leftPageMesh, textures[`bookL_${newItem.key}`]);
        setBookPageTexture(rightPageMesh, textures[`bookR_${newItem.key}`]);
        setBookPageRevealAndShadow(leftPageMesh, 1.0, -1.0, 0.0);
        setBookPageRevealAndShadow(rightPageMesh, 1.0, -1.0, 0.0);
        gsap.to([flipPageFront.material, flipPageBack.material], {
          opacity: 0.0,
          duration: 0.22,
          ease: "sine.out",
          onComplete: () => {
            flipPivot.visible = false;
            flipPageFront.material.opacity = 1.0;
            flipPageBack.material.opacity = 1.0;
          }
        });
      }
    }, 0.66);

    // Incoming season's petals swirl gently from the page-turn wind direction toward the bookmark stage
    tl.call(() => {
      spawnCurlVortexStorm(newItem.particleType, "incoming", windDirX);
    }, null, 1.06);

    // Act III (1.42s -> 3.08s): Fluid Single-Arc Watercolor Ink-Bloom & Underdamped Silk-Cord Pendulum Settle!
    // - ZERO stop-and-go freeze, ZERO sharp giant rectangle border, ZERO harsh snap!
    const zHandOff = Z_FRONT_BASE + 0.012;
    const vp = getViewportWorldSizeAtZ(zHandOff);
    tl.call(() => {
      applyBookmarkSeasonVisuals(newIdx);
      curTiltY = 0.0;
      curTiltX = 0.0;
      setBookmarkOpacity(0.0);

      rubbingMat.uniforms.uFullTex.value = textures[`full_${newItem.key}`];
      rubbingMat.uniforms.uCardTex.value = textures[`card_${newItem.key}`];
      rubbingMat.uniforms.uRubProgress.value = 0.0;
      rubbingMat.uniforms.uSoftBloom.value = 1.0;
      rubbingMat.uniforms.uBloomReveal.value = 0.0;
      rubbingMat.uniforms.uRipple.value = 0.0;
      rubbingMat.uniforms.uOpacity.value = 0.0;
      rubbingMat.uniforms.uFlash.value = 0.0;

      rubbingQuad.position.set(-windDirX * 0.92, ROOT_Y + 0.16, zHandOff);
      rubbingQuad.rotation.set(0.035, -windDirX * 0.24, -windDirX * 0.042);
      rubbingQuad.scale.set(vp.w * 0.56, vp.h * 0.78, 1);
      syncRubbingQuadAspect();
      rubbingQuad.visible = true;
    }, null, 1.42);

    // Continuous organic watercolor bloom + 3D silk-ribbon glide directly into card proportions (no mid-air pause!)
    tl.to(rubbingMat.uniforms.uOpacity, { value: 1.0, duration: 0.52, ease: "sine.out" }, 1.44);
    tl.to(rubbingMat.uniforms.uBloomReveal, { value: 1.0, duration: 0.68, ease: "power2.out" }, 1.44);

    tl.to(rubbingQuad.position, {
      x: 0,
      y: ROOT_Y,
      duration: 1.24,
      ease: "power3.out"
    }, 1.44);
    tl.to(rubbingQuad.rotation, {
      x: 0,
      y: windDirX * 0.055,
      z: windDirX * 0.014,
      duration: 1.22,
      ease: "sine.inOut"
    }, 1.44);

    tl.to(rubbingMat.uniforms.uRubProgress, {
      value: 1.0,
      duration: 1.18,
      ease: "sine.inOut"
    }, 1.56);
    tl.to(rubbingQuad.scale, {
      x: CARD_W,
      y: CARD_H,
      duration: 1.22,
      ease: "power3.inOut",
      onUpdate: syncRubbingQuadAspect
    }, 1.52);

    // Soft overlapping cross-dissolve into live 3D Live2D bookmarkRoot while inheriting pendulum momentum!
    const fadeState = { op: 0 };
    tl.call(() => {
      AUDIO.playSealStamp(newIdx);
      entrySwing.rotY = windDirX * 0.085;
      entrySwing.rotX = -0.024;
      entrySwing.rotZ = windDirX * 0.024;
      entrySwing.offsetX = windDirX * 0.035;
      entrySwing.offsetY = -0.045;
      entrySwing.tasselZ = -windDirX * 0.14;
      bookmarkRoot.visible = true;

      gsap.to(entrySwing, {
        rotY: 0,
        rotX: 0,
        rotZ: 0,
        offsetX: 0,
        offsetY: 0,
        duration: 1.18,
        ease: "elastic.out(1, 0.62)"
      });
      gsap.to(entrySwing, {
        tasselZ: 0,
        duration: 1.45,
        ease: "elastic.out(1, 0.42)"
      });
      gsap.to({ b: 0 }, {
        b: 1,
        duration: 0.95,
        ease: "sine.out",
        onUpdate: function () { parallaxActiveBlend = this.targets()[0].b; }
      });
    }, null, 2.48);

    tl.to(fadeState, {
      op: 1,
      duration: 0.36,
      ease: "sine.inOut",
      onUpdate: () => setBookmarkOpacity(fadeState.op)
    }, 2.48);

    tl.to(rubbingQuad.rotation, { y: 0, z: 0, duration: 0.38, ease: "sine.out" }, 2.66);
    tl.to(rubbingMat.uniforms.uRipple, { value: 1.0, duration: 0.56, ease: "power2.out" }, 2.54);
    tl.to(rubbingMat.uniforms.uFlash, { value: 0.18, duration: 0.14, yoyo: true, repeat: 1 }, 2.54);
    tl.to(rubbingMat.uniforms.uOpacity, {
      value: 0.0,
      duration: 0.38,
      ease: "sine.inOut",
      onComplete: () => {
        rubbingQuad.visible = false;
        rubbingQuad.rotation.set(0, 0, 0);
      }
    }, 2.58);
  }

  function returnToHomePanorama() {
    if (appState !== "DETAIL") return;
    exitInspectMode(true);
    appState = "TRANSITION";
    if (AUDIO && AUDIO.setSeasonAmbience) {
      AUDIO.setSeasonAmbience(DATA[activeIdx].key, false);
    }
    AUDIO.playChime(586, 0.06);

    detailUI.classList.add("is-hidden");
    btnReturnHome.classList.add("is-hidden");
    btnToggleArchive.classList.add("is-hidden");
    archiveDrawer.classList.add("is-closed");
    btnToggleArchive.classList.remove("is-active");
    ambientParticlesGroup.visible = false;

    smokeDisp.setAttribute("scale", "0");
    homeKvBlock.classList.remove("smoke-dissolving");
    document.querySelectorAll(".pano-col").forEach((col) => {
      col.classList.remove("smoke-dissolving");
      col.style.opacity = "1";
    });

    playHomeEntranceChoreography();
    gsap.fromTo(homePanorama, { opacity: 0 }, {
      opacity: 1,
      duration: 0.5,
      ease: "power2.out",
      onComplete: () => {
        bookmarkRoot.visible = false;
        bookGroup.visible = false;
        hudActiveCode.textContent = "PANORAMA // FOUR ZHONGQI";
        appState = "HOME";
      }
    });
  }

  function requestMobileGyroPermissionIfNeeded() {
    if (gyroPermissionAsked) return;
    if (typeof window.DeviceOrientationEvent !== "undefined" && typeof window.DeviceOrientationEvent.requestPermission === "function") {
      gyroPermissionAsked = true;
      window.DeviceOrientationEvent.requestPermission()
        .then((res) => {
          if (res === "granted") bindGyroOrientationListener();
        })
        .catch(() => {});
    }
  }

  let gyroListenerBound = false;
  function bindGyroOrientationListener() {
    if (gyroListenerBound || typeof window.DeviceOrientationEvent === "undefined") return;
    gyroListenerBound = true;
    window.addEventListener("deviceorientation", (e) => {
      if (e.gamma == null || e.beta == null) return;
      if (gyroBaseGamma === null) {
        gyroBaseGamma = e.gamma;
        gyroBaseBeta = e.beta;
      } else {
        // Slow auto-centering drift compensation so holding angle changes never peg the tilt at a limit!
        gyroBaseGamma += (e.gamma - gyroBaseGamma) * 0.014;
        gyroBaseBeta += (e.beta - gyroBaseBeta) * 0.014;
      }
      const dGamma = Math.max(-24, Math.min(24, e.gamma - gyroBaseGamma));
      const dBeta = Math.max(-20, Math.min(20, e.beta - gyroBaseBeta));
      gyroTiltY = (dGamma / 22.0) * 0.21;
      gyroTiltX = -(dBeta / 18.0) * 0.13;
    }, { passive: true });
  }

  function syncResponsiveMobileLabels() {
    const isMob = isMobileDeviceMode();
    const hintEl = document.querySelector(".depth-hint-cn");
    if (hintEl) {
      hintEl.textContent = isMob ? "单指轻拂或晃动手机 · 双指捏合观微" : "晃动或拖拽书签 · 窥见镜中立体庭院";
    }
    const inspHintEl = document.querySelector(".insp-hint");
    if (inspHintEl) {
      inspHintEl.textContent = isMob
        ? "双指捏合无级缩放 · 单指拖拽上下漫游倾斜 · 双击退出"
        : "滚轮无级缩放 · 按住拖拽上下漫游并倾斜赏玩 · 按 ESC 退出";
    }
    if (inspectBtnLabel) {
      inspectBtnLabel.textContent = isInspecting
        ? (isMob ? "退出把玩" : "退出把玩 · 全览")
        : (isMob ? "观微把玩" : "细致把玩 · 观微");
    }
  }
  function bindEvents() {
    bindMagneticElements();

    btnReturnHome.addEventListener("click", returnToHomePanorama);
    const sidePrevBtn = document.getElementById("side-prev");
    const sideNextBtn = document.getElementById("side-next");
    sidePrevBtn.addEventListener("mouseenter", () => AUDIO.playHoverTick(-0.52));
    sideNextBtn.addEventListener("mouseenter", () => AUDIO.playHoverTick(0.52));
    sidePrevBtn.addEventListener("click", () => switchSeasonInDetail(-1));
    sideNextBtn.addEventListener("click", () => switchSeasonInDetail(1));

    // Close-Up Tactile Inspection ("细致把玩 · 观微") Toggle & Quick-Focus Pills!
    if (btnInspectCard) {
      btnInspectCard.addEventListener("click", () => {
        if (appState !== "DETAIL") return;
        if (isInspecting) {
          exitInspectMode(false);
        } else {
          AUDIO.playInspectToggle(true);
          focusBookmarkZone("bot");
        }
      });
    }
    if (inspectHud) {
      inspectHud.querySelectorAll(".insp-pill").forEach((pill) => {
        pill.addEventListener("mouseenter", () => AUDIO.playHoverTick(-0.25));
        pill.addEventListener("click", () => {
          if (appState !== "DETAIL") return;
          AUDIO.playZoneFocus(pill.dataset.zone);
          focusBookmarkZone(pill.dataset.zone);
        });
      });
    }
    const btnZoomIn = document.getElementById("btn-zoom-in");
    const btnZoomOut = document.getElementById("btn-zoom-out");
    if (btnZoomIn) {
      btnZoomIn.addEventListener("click", () => {
        if (appState !== "DETAIL") return;
        targetZoomZ = Math.max(3.55, targetZoomZ - 0.85);
        if (!isInspecting && targetZoomZ < 8.8) {
          isInspecting = true;
          detailUI.classList.add("is-inspecting");
          inspectHud.classList.remove("is-hidden");
          if (btnInspectCard) btnInspectCard.classList.add("is-active");
          if (inspectBtnLabel) inspectBtnLabel.textContent = isMobileDeviceMode() ? "退出把玩" : "退出把玩 · 全览";
        }
        clampInspectionPan();
        updateInspectHudReadout();
      });
    }
    if (btnZoomOut) {
      btnZoomOut.addEventListener("click", () => {
        if (appState !== "DETAIL") return;
        targetZoomZ = Math.min(12.8, targetZoomZ + 0.95);
        if (isInspecting && targetZoomZ >= 10.6) {
          exitInspectMode(false);
        } else {
          clampInspectionPan();
          updateInspectHudReadout();
        }
      });
    }
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && isInspecting && appState === "DETAIL") {
        exitInspectMode(false);
      }
    });
    webglContainer.addEventListener("dblclick", () => {
      if (appState !== "DETAIL") return;
      if (isInspecting) {
        exitInspectMode(false);
      } else {
        const zTarget = pointerNDC.y < 0.0 ? "bot" : "full";
        AUDIO.playChime(720, 0.05);
        focusBookmarkZone(zTarget);
      }
    });

    // Dedicated crisp 180° flip animation (thick card air-swish + jade bead clink!)
    const btnFlipCardEl = document.getElementById("btn-flip-card");
    btnFlipCardEl.addEventListener("click", () => {
      if (appState !== "DETAIL") return;
      if (!isFlipped) {
        const cmFlip = ensureBacksideMaps(activeIdx);
        if (cmFlip && cmFlip.backCol) {
          cardBackMat.map = cmFlip.backCol;
          cardBackMat.normalMap = cmFlip.backNormal;
          cardBackMat.roughnessMap = cmFlip.backRough;
          cardBackMat.needsUpdate = true;
        }
      }
      isFlipped = !isFlipped;
      btnFlipCardEl.classList.toggle("is-active", isFlipped);
      const flbl = btnFlipCardEl.querySelector(".btn-editorial-text");
      if (flbl) flbl.textContent = isFlipped ? "翻回正面画境" : "翻转碑背题跋";
      AUDIO.playCardFlip(isFlipped);
      dragInputY = 0;
      dragInputX = 0;
      gsap.to(flipAnimState, {
        baseRotY: isFlipped ? Math.PI : 0.0,
        duration: 0.62,
        ease: "expo.inOut"
      });
    });

    document.getElementById("btn-download-card").addEventListener("click", () => {
      const item = DATA[activeIdx];
      AUDIO.playSealStamp(activeIdx);
      const a = document.createElement("a");
      a.href = BUNDLE[`card_${item.key}`];
      a.download = item.downloadName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });

    btnToggleArchive.addEventListener("click", () => {
      const closed = archiveDrawer.classList.toggle("is-closed");
      btnToggleArchive.classList.toggle("is-active", !closed);
      AUDIO.playDrawerSlide(!closed);
    });

    document.getElementById("btn-close-archive").addEventListener("click", () => {
      archiveDrawer.classList.add("is-closed");
      btnToggleArchive.classList.remove("is-active");
      AUDIO.playDrawerSlide(false);
    });

    // Fixed top-right buttons cursor hover state (strictly fixed position, no magnetic chasing!)
    document.querySelectorAll(".btn-fixed-scale").forEach((el) => {
      el.addEventListener("pointerenter", () => sundialCursor.classList.add("is-hover"));
      el.addEventListener("pointerleave", () => sundialCursor.classList.remove("is-hover"));
    });

    function syncSoundButtonUI(isOn, isPlaying) {
      const barsEl = document.getElementById("sound-bars");
      const labelEl = document.getElementById("sound-label");
      // Animate wave bars ONLY when audio is genuinely audible; keep button armed ("磬音 · 鸣") when enabled!
      if (barsEl) barsEl.classList.toggle("on", !!(isOn && isPlaying));
      if (labelEl) labelEl.textContent = isOn ? "磬音 · 鸣" : "磬音 · 静";
      btnToggleSound.classList.toggle("is-active", !!isOn);
    }

    if (AUDIO && AUDIO.onStateChange) {
      AUDIO.onStateChange(syncSoundButtonUI);
    }

    btnToggleSound.addEventListener("click", () => {
      const on = AUDIO.toggleOrWakeSound ? AUDIO.toggleOrWakeSound() : AUDIO.setEnabled(!AUDIO.isEnabled());
      syncSoundButtonUI(on, AUDIO.isActuallyPlaying ? AUDIO.isActuallyPlaying() : on);
    });

    syncResponsiveMobileLabels();
    if (typeof window.DeviceOrientationEvent !== "undefined" && typeof window.DeviceOrientationEvent.requestPermission !== "function") {
      bindGyroOrientationListener();
    }

    webglContainer.addEventListener("pointerdown", (e) => {
      if (appState !== "DETAIL" || isPinching) return;
      isDragging = true;
      prevPtr.x = e.clientX;
      prevPtr.y = e.clientY;
    });

    window.addEventListener("pointermove", (e) => {
      if (isPinching) return;
      pointerNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;

      if (isDragging && appState === "DETAIL") {
        const dx = e.clientX - prevPtr.x;
        const dy = e.clientY - prevPtr.y;
        prevPtr.x = e.clientX;
        prevPtr.y = e.clientY;

        if (isInspecting || targetZoomZ < 8.8) {
          // Tactile Close-Up Handling: 1:1 smooth panning up/down/across the bookmark + gentle 3D tilt under light!
          const worldPerPx = (2.0 * Math.tan(((camera.fov * Math.PI) / 180) / 2.0) * targetZoomZ) / Math.max(400, window.innerHeight);
          targetPanX -= dx * worldPerPx * 0.95;
          targetPanY += dy * worldPerPx * 0.95;
          clampInspectionPan();
          setInspectZoneActive("");
          dragInputY = Math.max(-0.5, Math.min(0.5, dragInputY + dx * 0.0024));
          dragInputX = Math.max(-0.35, Math.min(0.35, dragInputX + dy * 0.0020));
        } else {
          const sensScale = window.innerWidth <= 860 ? 1.35 : 1.0;
          dragInputY = Math.max(-0.5, Math.min(0.5, dragInputY + dx * 0.0038 * sensScale));
          dragInputX = Math.max(-0.35, Math.min(0.35, dragInputX + dy * 0.0032 * sensScale));
        }
      }
    });

    window.addEventListener("pointerup", () => { isDragging = false; });
    window.addEventListener("pointercancel", () => { isDragging = false; });

    // Multi-Touch Pinch-to-Zoom & Touch Double-Tap for Smartphones / Tablets!
    let pinchStartDist = 0;
    let pinchStartZoomZ = 11.5;
    let pinchPrevMid = { x: 0, y: 0 };
    let lastTouchTapTime = 0;
    let lastTouchTapPos = { x: 0, y: 0 };
    let touchDownPos = { x: 0, y: 0 };
    let touchMovedDist = 0;

    webglContainer.addEventListener("touchstart", (e) => {
      if (appState !== "DETAIL") return;
      requestMobileGyroPermissionIfNeeded();
      if (e.touches.length === 2) {
        isPinching = true;
        isDragging = false;
        const t0 = e.touches[0], t1 = e.touches[1];
        pinchStartDist = Math.max(20, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
        pinchStartZoomZ = targetZoomZ;
        pinchPrevMid.x = (t0.clientX + t1.clientX) * 0.5;
        pinchPrevMid.y = (t0.clientY + t1.clientY) * 0.5;
      } else if (e.touches.length === 1) {
        touchDownPos.x = e.touches[0].clientX;
        touchDownPos.y = e.touches[0].clientY;
        touchMovedDist = 0;
      }
    }, { passive: true });

    webglContainer.addEventListener("touchmove", (e) => {
      if (appState !== "DETAIL") return;
      if (e.touches.length === 2 && isPinching) {
        e.preventDefault();
        const t0 = e.touches[0], t1 = e.touches[1];
        const curDist = Math.max(16, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
        const maxZ = getDefaultCameraFraming().z + 1.2;
        targetZoomZ = Math.max(3.60, Math.min(maxZ, pinchStartZoomZ * (pinchStartDist / curDist)));

        const midX = (t0.clientX + t1.clientX) * 0.5;
        const midY = (t0.clientY + t1.clientY) * 0.5;
        const worldPerPx = (2.0 * Math.tan(((camera.fov * Math.PI) / 180) / 2.0) * targetZoomZ) / Math.max(360, window.innerHeight);
        targetPanX -= (midX - pinchPrevMid.x) * worldPerPx * 0.9;
        targetPanY += (midY - pinchPrevMid.y) * worldPerPx * 0.9;
        pinchPrevMid.x = midX;
        pinchPrevMid.y = midY;

        if (!isInspecting && targetZoomZ < 8.6) {
          isInspecting = true;
          detailUI.classList.add("is-inspecting");
          if (inspectHud) inspectHud.classList.remove("is-hidden");
          if (btnInspectCard) btnInspectCard.classList.add("is-active");
          syncResponsiveMobileLabels();
          setInspectZoneActive("");
          if (bookGroup) gsap.to(bookGroup.position, { z: -3.45, duration: 0.5, overwrite: "auto" });
        } else if (isInspecting && targetZoomZ > getDefaultCameraFraming().z - 0.7) {
          exitInspectMode(true);
        }
        clampInspectionPan();
        updateInspectHudReadout();
      } else if (e.touches.length === 1) {
        touchMovedDist = Math.max(
          touchMovedDist,
          Math.hypot(e.touches[0].clientX - touchDownPos.x, e.touches[0].clientY - touchDownPos.y)
        );
      }
    }, { passive: false });

    webglContainer.addEventListener("touchend", (e) => {
      if (e.touches.length < 2) {
        isPinching = false;
      }
      if (appState === "DETAIL" && e.touches.length === 0 && e.changedTouches.length === 1 && touchMovedDist < 14) {
        const ct = e.changedTouches[0];
        const now = performance.now();
        if (now - lastTouchTapTime < 310 && Math.hypot(ct.clientX - lastTouchTapPos.x, ct.clientY - lastTouchTapPos.y) < 34) {
          lastTouchTapTime = 0;
          if (isInspecting) {
            exitInspectMode(false);
          } else {
            const tapNdcY = -(ct.clientY / window.innerHeight) * 2 + 1;
            const zTarget = tapNdcY < 0.0 ? "bot" : "full";
            AUDIO.playChime(720, 0.04);
            focusBookmarkZone(zTarget);
          }
        } else {
          lastTouchTapTime = now;
          lastTouchTapPos.x = ct.clientX;
          lastTouchTapPos.y = ct.clientY;
        }
      }
    }, { passive: true });

    webglContainer.addEventListener("wheel", (e) => {
      if (appState !== "DETAIL") return;
      e.preventDefault();
      const prevZ = targetZoomZ;
      targetZoomZ = Math.max(3.55, Math.min(13.0, targetZoomZ + e.deltaY * 0.0048));
      if (Math.abs(targetZoomZ - prevZ) > 0.02 && AUDIO && AUDIO.playWheelZoomTick) {
        AUDIO.playWheelZoomTick(e.deltaY < 0);
      }

      // Cursor-targeted zoom: zooming in glides naturally toward the part of the bookmark under the cursor!
      if (e.deltaY < 0 && targetZoomZ < prevZ) {
        const zoomStepRatio = (prevZ - targetZoomZ) / Math.max(3.5, prevZ);
        const vpH = 2.0 * Math.tan(((camera.fov * Math.PI) / 180) / 2.0) * prevZ;
        const cursorWorldY = curPanY + pointerNDC.y * (vpH * 0.5);
        const cursorWorldX = curPanX + pointerNDC.x * (vpH * camera.aspect * 0.35);
        targetPanY += (cursorWorldY - targetPanY) * zoomStepRatio * 0.72;
        targetPanX += (cursorWorldX - targetPanX) * zoomStepRatio * 0.45;
      }

      if (!isInspecting && targetZoomZ < 7.8) {
        isInspecting = true;
        detailUI.classList.add("is-inspecting");
        if (inspectHud) inspectHud.classList.remove("is-hidden");
        if (btnInspectCard) btnInspectCard.classList.add("is-active");
        if (inspectBtnLabel) inspectBtnLabel.textContent = isMobileDeviceMode() ? "退出把玩" : "退出把玩 · 全览";
        setInspectZoneActive("");
        if (bookGroup) gsap.to(bookGroup.position, { z: -3.45, duration: 0.55, overwrite: "auto" });
      } else if (isInspecting && targetZoomZ > 10.9) {
        exitInspectMode(true);
      }
      clampInspectionPan();
      updateInspectHudReadout();
    }, { passive: false });

    window.addEventListener("resize", () => {
      syncResponsiveMobileLabels();
      if (!renderer) return;
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      if (appState === "DETAIL" && !isInspecting) {
        const def = getDefaultCameraFraming();
        targetZoomZ = def.z;
        targetPanY = def.panY;
      }
    });
  }

  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;

    updateMagneticCursor();

    if (appState === "HOME") {
      updateHomePanoramaParticles();
    }

    if (!renderer) return;

    cameraShakeAmp *= 0.84;
    const shakeX = (Math.random() - 0.5) * cameraShakeAmp;
    const shakeY = (Math.random() - 0.5) * cameraShakeAmp;

    // Smooth Close-Up Inspection Pan & Zoom + Locked Subtle Mouse Parallax
    cardZoomZ += (targetZoomZ - cardZoomZ) * 0.12;
    curPanX += (targetPanX - curPanX) * 0.13;
    curPanY += (targetPanY - curPanY) * 0.13;
    const ptrScale = Math.min(1.0, cardZoomZ / 11.5);
    camera.position.z = cardZoomZ;
    camera.position.x += (curPanX + pointerNDC.x * 0.20 * ptrScale - camera.position.x) * 0.12 + shakeX;
    camera.position.y += (curPanY + pointerNDC.y * 0.13 * ptrScale - camera.position.y) * 0.12 + shakeY;
    camera.lookAt(curPanX, curPanY - 0.05 * ptrScale, -0.6 * ptrScale);

    const rim = scene.userData.goldRimLight;
    if (rim) {
      rim.position.x = pointerNDC.x * 5.8;
      rim.position.y = 1.6 + pointerNDC.y * 3.6;
    }

    if (bookmarkRoot && bookmarkRoot.visible) {
      // Gentle elastic return of manual drag offset when pointer released
      if (!isDragging) {
        dragInputY *= 0.94;
        dragInputX *= 0.94;
      }

      // Combine gentle idle breathing (±2.8°) + mouse/touch follow + physical smartphone gyroscope + drag offset,
      // then pass through softLockAngle(MAX_LOCKED_YAW = ±13.2°, MAX_LOCKED_PITCH = ±8.0°)!
      const ptrWeight = window.innerWidth <= 860 ? 0.04 : 1.0;
      const rawLocalYaw =
        (0.058 + Math.sin(t * 1.05) * 0.048 + pointerNDC.x * 0.135 * ptrWeight + gyroTiltY + dragInputY) * parallaxActiveBlend;
      const rawLocalPitch =
        (-0.018 + Math.cos(t * 0.82) * 0.022 - pointerNDC.y * 0.085 * ptrWeight + gyroTiltX + dragInputX) * parallaxActiveBlend;

      const lockedYaw = softLockAngle(rawLocalYaw, MAX_LOCKED_YAW);
      const lockedPitch = softLockAngle(rawLocalPitch, MAX_LOCKED_PITCH);

      curTiltY += (lockedYaw - curTiltY) * 0.12;
      curTiltX += (lockedPitch - curTiltX) * 0.12;

      bookmarkTilt.rotation.y = flipAnimState.baseRotY + curTiltY + entrySwing.rotY;
      bookmarkTilt.rotation.x = curTiltX + entrySwing.rotX;
      bookmarkTilt.rotation.z = entrySwing.rotZ;
      bookmarkRoot.position.x = entrySwing.offsetX;
      bookmarkRoot.position.y = ROOT_Y + Math.sin(t * 1.25) * 0.03 + entrySwing.offsetY;
      tasselGroup.rotation.z = Math.sin(t * 2.0) * 0.04 - curTiltY * 0.18 + entrySwing.tasselZ;

      const facingFront = Math.cos(bookmarkTilt.rotation.y) > 0.02;
      portalStencilMesh.visible = facingFront;
      portalWorldsGroup.visible = facingFront;
      portalGlassMesh.visible = facingFront;

      if (facingFront) {
        const sx = Math.sin(curTiltY);
        const sy = Math.sin(curTiltX);
        portalGlassMat.uniforms.uTilt.value.set(sx, sy);

        const activeWorld = portalWorlds[activeIdx];
        if (activeWorld) {
          const ud = activeWorld.userData;
          // Live2D 2nd-Order Spring-Damper Pendulum Solver (secondary rotational follow-through lag!)
          const tiltVelY = (curTiltY - (ud.prevTiltY || 0)) / Math.max(0.008, dt);
          const tiltVelX = (curTiltX - (ud.prevTiltX || 0)) / Math.max(0.008, dt);
          ud.prevTiltY = curTiltY;
          ud.prevTiltX = curTiltX;

          if (isDragging && Math.hypot(tiltVelY, tiltVelX) > 0.72 && AUDIO && AUDIO.playBoughBreezeRustle) {
            AUDIO.playBoughBreezeRustle(Math.hypot(tiltVelY, tiltVelX), sx);
          }

          const targetPendX = -sx * 1.15 - Math.max(-0.8, Math.min(0.8, tiltVelY * 0.22));
          const targetPendY = sy * 0.95 + Math.max(-0.6, Math.min(0.6, tiltVelX * 0.18));
          ud.velX += ((targetPendX - ud.pendX) * 24.0 - ud.velX * 5.4) * dt;
          ud.velY += ((targetPendY - ud.pendY) * 22.0 - ud.velY * 5.4) * dt;
          ud.pendX += ud.velX * dt;
          ud.pendY += ud.velY * dt;

          if (ud.stageMat) {
            ud.stageMat.uniforms.uTime.value = t;
            ud.stageMat.uniforms.uTilt.value.set(sx, sy);
            ud.stageMat.uniforms.uPendulum.value.set(ud.pendX, ud.pendY);
          }
          if (ud.midMat) {
            ud.midMat.uniforms.uTime.value = t;
            ud.midMat.uniforms.uPendulum.value.set(ud.pendX, ud.pendY);
            if (ud.midMat.uniforms.uTilt) ud.midMat.uniforms.uTilt.value.set(sx, sy);
          }
          if (ud.nearMat) {
            ud.nearMat.uniforms.uTime.value = t;
            ud.nearMat.uniforms.uPendulum.value.set(ud.pendX, ud.pendY);
            if (ud.nearMat.uniforms.uTilt) ud.nearMat.uniforms.uTilt.value.set(sx, sy);
          }
          if (ud.rayMat) {
            ud.rayMat.uniforms.uTime.value = t;
            ud.rayMat.uniforms.uTilt.value.set(sx, sy);
          }

          if (ud.innerParticles) {
            const windGust = Math.max(-0.02, Math.min(0.02, -tiltVelY * 0.0045));
            ud.innerParticles.children.forEach((pm) => {
              const u = pm.userData;
              pm.position.y += u.vy;
              pm.position.x += u.vx + Math.sin(t * 1.4 + u.phase) * 0.002 + windGust * (u.windSens || 1.0);
              pm.rotation.x += u.rx;
              pm.rotation.y += u.ry;
              if (pm.position.y < -1.50) {
                pm.position.y = 2.45;
                pm.position.x = (Math.random() - 0.5) * 1.55;
              }
            });
          }
        }
      }

      if (reliefAngleHud && appState === "DETAIL") {
        const degY = ((curTiltY * 180) / Math.PI).toFixed(1);
        const degX = ((curTiltX * 180) / Math.PI).toFixed(1);
        const sy = curTiltY >= 0 ? "+" : "";
        const sx = curTiltX >= 0 ? "+" : "";
        const modeTag = isFlipped ? "INSCRIPTION" : "LIVE2D ±13°";
        reliefAngleHud.textContent = `${modeTag} // Y: ${sy}${degY}° · X: ${sx}${degX}°`;
      }
    }

    // Locked subtle perspective parallax on Matte Mulberry-Paper 3D Tome (±3.8° yaw, ±2.5° pitch max!)
    if (bookGroup && bookGroup.visible) {
      const lockedBookY = 0.03 + softLockAngle(pointerNDC.x * 0.07 + curTiltY * 0.14, 0.068);
      const lockedBookX = -0.42 + softLockAngle(-pointerNDC.y * 0.048 + curTiltX * 0.12, 0.044);
      bookGroup.rotation.y += (lockedBookY - bookGroup.rotation.y) * 0.08;
      bookGroup.rotation.x += (lockedBookX - bookGroup.rotation.x) * 0.08;
      bookGroup.position.y = -0.18 + Math.sin(t * 0.9 + 1.0) * 0.022;
    }

    if (ambientParticlesGroup && ambientParticlesGroup.visible) {
      ambientParticlesGroup.children.forEach((m) => {
        const u = m.userData;
        m.position.y += u.vy;
        m.position.x += u.vx + Math.sin(t * 1.2 + u.phase) * 0.004;
        m.rotation.x += u.rx;
        m.rotation.y += u.ry;
        if (m.position.y < -4.4) {
          m.position.y = 4.4;
          m.position.x = (Math.random() - 0.5) * 12;
        }
      });
    }

    for (let i = vortexParticles.length - 1; i >= 0; i--) {
      const vp = vortexParticles[i];
      if (vp.delay > 0) {
        vp.delay -= dt;
        if (vp.delay <= 0) vp.mesh.visible = true;
        continue;
      }
      vp.age += dt;
      const swirlAngle = vp.age * vp.swirlFreq + vp.phase;
      vp.mesh.position.x += vp.windDirX * vp.speed * dt;
      vp.mesh.position.y += (Math.sin(swirlAngle) * vp.swirlRadius + (vp.liftY || 0)) * dt;
      vp.mesh.position.z += Math.cos(swirlAngle) * vp.swirlRadius * 0.55 * dt;
      vp.mesh.rotation.x += vp.rx * dt;
      vp.mesh.rotation.y += vp.ry * dt;
      vp.mesh.rotation.z += vp.rz * dt;

      const lr = vp.age / vp.life;
      if (lr >= 1.0) {
        scene.remove(vp.mesh);
        vp.mesh.material.dispose();
        vortexParticles.splice(i, 1);
      } else {
        const fadeIn = Math.min(1.0, vp.age / 0.12);
        const fadeOut = lr > 0.68 ? (1.0 - lr) / 0.32 : 1.0;
        vp.mesh.material.opacity = 0.96 * fadeIn * fadeOut;
      }
    }

    renderer.render(scene, camera);
  }

  // =========================================================================
  // BOOTSTRAP (Instant Mobile-Safe Streaming Boot: <250KB JS -> Live 001..100% Tier-1 -> Lazy WebGL & Backside!)
  // =========================================================================
  initSplitStaggerTitle();
  bindEvents();
  animate();

  runLoadingSequence(() => {
    buildHomePanorama();
    appState = "HOME";
    playHomeEntranceChoreography();
    if (AUDIO && AUDIO.isEnabled()) {
      AUDIO.startBgmSeamlessLoop();
    }
    // Start streaming Tier-2 3D textures quietly in background & warm up WebGL after loading canvases are freed!
    startBackgroundTier2Streaming();
    setTimeout(() => {
      try {
        initThreeStage();
      } catch (err) {
        console.warn("Deferred WebGL stage init:", err);
      }
    }, 140);
  });
})();
