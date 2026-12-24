/**
 * MENGMIAO V12 — EAGER AUTOPLAY-SYNCED GUQIN BGM, 4-SEASON WHITE-NOISE AMBIENCE & LEAF-SCATTER FOLEY
 * 1) True Initial Autoplay & Honest UI Sync:
 *    - Attempts immediate playback on load (`t = 0`) via Web Audio + HTMLAudioElement M4A probe
 *      (leveraging browser Media Engagement Index so BGM starts right on entry whenever permitted).
 *    - Tracks live audible state (`isActuallyPlaying()`) and notifies UI (`onStateChange`), so if
 *      strict first-visit browser policy holds audio until first gesture, clicking `#btn-toggle-sound`
 *      WAKES & PLAYS the BGM instead of accidentally muting it to off!
 * 2) Subtle 4-Season Courtyard White-Noise Ambiences ("浅浅的一点季节白噪音"):
 *    - `spring` (谷雨): Whisper-soft spring drizzle & occasional distant eave waterdrop (`~0.017`)
 *    - `summer` (大暑): Warm mid-summer槐荫 leafy breeze & faint sunlit air shimmer (`~0.016`)
 *    - `autumn` (霜降): Crisp autumn wind brushing dry golden ginkgo fan-leaves (`~0.017`)
 *    - `winter` (冬至): Serene snow-muffled winter pine-wind resonance (`~0.018`)
 * 3) Tactile Falling-Leaves Dissolve Foley (`playLeafScatterDissolve`):
 *    - Multi-grain fluttering dry-leaf & petal rustles drifting across stereo as the bookmark erodes into leaves.
 */
window.MengmiaoAudio = (function () {
  "use strict";

  let ctx = null;
  let masterOut = null;

  // BGM Web Audio + HTML5 Media Engagement Autoplay Fallback
  let bgmBuffer = null;
  let bgmDecodePromise = null;
  let bgmMasterGain = null;
  let bgmDuckGain = null;
  let bgmFilter = null;
  let htmlBgmEl = null;
  let htmlBgmPlaying = false;

  let enabled = true;
  let bgmRunning = false;
  let loopGeneration = 0;
  let nextChainTimer = null;
  let activeVoices = [];
  let stateListeners = [];
  let lastAutoUnlockTime = -9999;

  const BGM_BASE_VOL = 0.14;
  const TAIL_XFADE = 1.15;

  // 4-Season Subtle Courtyard White-Noise Ambience State ("浅浅的一点就行")
  const seasonBuffers = {};
  let currentSeasonKey = "spring";
  let activeAmbience = null; // { key, src, gain }
  const AMBIENCE_VOLS = {
    spring: 0.017, // 谷雨 · 细雨润檐
    summer: 0.015, // 大暑 · 槐荫微风与幽远夏气
    autumn: 0.017, // 霜降 · 秋风拂杏叶
    winter: 0.018  // 冬至 · 寒松晴雪静风
  };
  let ambienceModeScale = 0.65; // 0.65 on Home Panorama, 1.0 inside Detail Mirror-World

  // Exact B-minor / D-major Pentatonic Scale matching the Guqin BGM
  const PENTA = {
    B3: 246.94,
    D4: 293.66,
    E4: 329.63,
    Fs4: 369.99,
    A4: 440.00,
    B4: 493.88,
    D5: 587.33,
    E5: 659.25,
    Fs5: 739.99,
    A5: 880.00
  };
  const SEASON_ROOTS = [PENTA.D4, PENTA.E4, PENTA.Fs4, PENTA.B3];

  const cooldowns = {};
  function allowTrigger(tag, minGapMs) {
    const now = performance.now();
    if (cooldowns[tag] && now - cooldowns[tag] < minGapMs) return false;
    cooldowns[tag] = now;
    return true;
  }

  function notifyStateListeners() {
    const playing = isActuallyPlaying();
    stateListeners.forEach((fn) => {
      try { fn(enabled, playing); } catch (_) {}
    });
  }

  function onStateChange(fn) {
    if (typeof fn === "function") {
      stateListeners.push(fn);
      fn(enabled, isActuallyPlaying());
    }
  }

  function isActuallyPlaying() {
    const webPlaying = !!(ctx && ctx.state === "running" && bgmRunning && activeVoices.length > 0);
    const elPlaying = !!(htmlBgmEl && htmlBgmPlaying && !htmlBgmEl.paused);
    return enabled && (webPlaying || elPlaying);
  }

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();

      masterOut = ctx.createGain();
      masterOut.gain.value = 1.0;
      masterOut.connect(ctx.destination);

      bgmFilter = ctx.createBiquadFilter();
      bgmFilter.type = "lowpass";
      bgmFilter.frequency.value = 10800;
      bgmFilter.Q.value = 0.5;

      bgmDuckGain = ctx.createGain();
      bgmDuckGain.gain.value = 1.0;

      bgmMasterGain = ctx.createGain();
      bgmMasterGain.gain.value = 0.0001;

      bgmFilter.connect(bgmDuckGain).connect(bgmMasterGain).connect(masterOut);

      ctx.onstatechange = () => {
        notifyStateListeners();
      };
    }
    return ctx;
  }

  function base64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function ensureBgmDecoded() {
    if (bgmBuffer) return Promise.resolve(bgmBuffer);
    if (bgmDecodePromise) return bgmDecodePromise;
    if (!ensureCtx()) return Promise.reject(new Error("No AudioContext"));

    const decodeBuf = (arrBuf) =>
      new Promise((resolve, reject) => {
        ctx.decodeAudioData(
          arrBuf,
          (decoded) => {
            bgmBuffer = decoded;
            resolve(decoded);
          },
          (err) => reject(err || new Error("decodeAudioData failed"))
        );
      });

    if (window.MENGMIAO_BGM_B64) {
      try {
        bgmDecodePromise = decodeBuf(base64ToArrayBuffer(window.MENGMIAO_BGM_B64));
      } catch (e) {
        bgmDecodePromise = null;
      }
    }
    if (!bgmDecodePromise) {
      bgmDecodePromise = fetch("./assets/mengmiao_bgm.m4a")
        .then((r) => r.arrayBuffer())
        .then(decodeBuf);
    }
    bgmDecodePromise.catch(() => {
      bgmDecodePromise = null;
    });
    return bgmDecodePromise;
  }

  function stopHtmlFallbackImmediate() {
    htmlBgmPlaying = false;
    if (htmlBgmEl) {
      const el = htmlBgmEl;
      htmlBgmEl = null;
      try {
        el.pause();
        el.removeAttribute("src");
        el.load();
      } catch (_) {}
    }
  }

  function tryHtmlAudioAutoplayFallback() {
    if (!enabled || isActuallyPlaying() || htmlBgmEl) return;
    const srcUri = window.MENGMIAO_BGM_B64
      ? "data:audio/mp4;base64," + window.MENGMIAO_BGM_B64
      : "./assets/mengmiao_bgm.m4a";
    try {
      const el = new Audio(srcUri);
      el.loop = true;
      el.preload = "auto";
      el.volume = BGM_BASE_VOL;
      htmlBgmEl = el;
      const p = el.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          if (!enabled || (ctx && ctx.state === "running" && activeVoices.length > 0)) {
            stopHtmlFallbackImmediate();
            return;
          }
          htmlBgmPlaying = true;
          notifyStateListeners();
        }).catch(() => {
          stopHtmlFallbackImmediate();
          notifyStateListeners();
        });
      }
    } catch (_) {
      stopHtmlFallbackImmediate();
    }
  }

  function killAllActiveVoicesImmediate() {
    if (nextChainTimer) {
      clearTimeout(nextChainTimer);
      nextChainTimer = null;
    }
    const list = activeVoices.slice();
    activeVoices = [];
    list.forEach((v) => {
      try { v.src.onended = null; } catch (_) {}
      try { v.src.stop(); } catch (_) {}
      try { v.src.disconnect(); } catch (_) {}
      try { v.gain.disconnect(); } catch (_) {}
    });
  }

  function playSingleChainIteration(genToken, isInitialStart, startOffsetSec) {
    if (!enabled || !bgmRunning || genToken !== loopGeneration || !ctx || !bgmBuffer || ctx.state !== "running") return;

    const dur = bgmBuffer.duration;
    const offset = Math.max(0.0, Math.min(dur - 3.0, startOffsetSec || 0.0));
    const playDur = Math.max(4.0, dur - 0.04 - offset);
    const xf = Math.min(TAIL_XFADE, playDur * 0.18);
    const now = ctx.currentTime;
    const t0 = now + 0.025;

    const src = ctx.createBufferSource();
    src.buffer = bgmBuffer;

    const voiceGain = ctx.createGain();
    const fadeInDur = isInitialStart ? (offset > 0.1 ? 0.45 : 1.35) : xf;
    voiceGain.gain.setValueAtTime(0.0001, t0);
    voiceGain.gain.linearRampToValueAtTime(1.0, t0 + fadeInDur);

    const fadeOutStart = t0 + playDur - xf;
    voiceGain.gain.setValueAtTime(1.0, fadeOutStart);
    voiceGain.gain.linearRampToValueAtTime(0.0001, t0 + playDur);

    src.connect(voiceGain).connect(bgmFilter);
    src.start(t0, offset, playDur);

    const entry = { src, gain: voiceGain };
    activeVoices.push(entry);
    notifyStateListeners();

    src.onended = () => {
      const idx = activeVoices.indexOf(entry);
      if (idx !== -1) activeVoices.splice(idx, 1);
      try { src.disconnect(); voiceGain.disconnect(); } catch (_) {}
    };

    if (nextChainTimer) clearTimeout(nextChainTimer);
    const nextDelayMs = Math.max(800, (playDur - xf) * 1000);
    nextChainTimer = setTimeout(() => {
      if (!enabled || !bgmRunning || genToken !== loopGeneration) return;
      playSingleChainIteration(genToken, false, 0.0);
    }, nextDelayMs);
  }

  function startBgmSeamlessLoop() {
    if (!enabled || !ensureCtx()) return;
    if (ctx.state === "running" && bgmRunning && activeVoices.length > 0) {
      stopHtmlFallbackImmediate();
      syncSeasonAmbiencePlayback();
      notifyStateListeners();
      return;
    }

    const myGen = ++loopGeneration;

    const bootWebAudio = () => {
      if (!enabled || myGen !== loopGeneration || !ctx || ctx.state !== "running" || !bgmBuffer) return;
      // Seamlessly inherit playback offset if HTML5 audio autoplay probe was already playing!
      let resumeOffset = 0.0;
      if (htmlBgmEl && htmlBgmPlaying && !htmlBgmEl.paused) {
        resumeOffset = htmlBgmEl.currentTime || 0.0;
      }
      stopHtmlFallbackImmediate();
      killAllActiveVoicesImmediate();
      bgmRunning = true;

      const now = ctx.currentTime;
      bgmMasterGain.gain.cancelScheduledValues(now);
      bgmMasterGain.gain.setValueAtTime(Math.max(0.0001, bgmMasterGain.gain.value), now);
      bgmMasterGain.gain.linearRampToValueAtTime(BGM_BASE_VOL, now + (resumeOffset > 0.1 ? 0.35 : 1.35));

      playSingleChainIteration(myGen, true, resumeOffset);
      syncSeasonAmbiencePlayback();
      notifyStateListeners();
    };

    ensureBgmDecoded()
      .then(() => {
        if (!enabled || myGen !== loopGeneration || !ctx) return;
        if (ctx.state === "running") {
          bootWebAudio();
        } else {
          // Attempt immediate AudioContext resume (succeeds on load when browser Media Engagement permits!)
          ctx.resume()
            .then(() => {
              if (ctx.state === "running") bootWebAudio();
              else tryHtmlAudioAutoplayFallback();
            })
            .catch(() => {
              // If AudioContext is held by first-visit policy, probe HTMLAudioElement autoplay & wait for gesture
              bgmRunning = false;
              tryHtmlAudioAutoplayFallback();
              notifyStateListeners();
            });
          // If ctx.resume() promise hangs pending without rejecting (common in Chromium before first gesture!):
          setTimeout(() => {
            if (enabled && ctx && ctx.state !== "running" && !htmlBgmPlaying) {
              bgmRunning = false;
              tryHtmlAudioAutoplayFallback();
              notifyStateListeners();
            }
          }, 180);
        }
      })
      .catch(() => {
        if (myGen === loopGeneration) bgmRunning = false;
        tryHtmlAudioAutoplayFallback();
      });
  }

  function stopBgmSmoothly() {
    bgmRunning = false;
    loopGeneration++;
    stopHtmlFallbackImmediate();
    stopSeasonAmbienceSmoothly();
    if (nextChainTimer) {
      clearTimeout(nextChainTimer);
      nextChainTimer = null;
    }
    if (ctx && bgmMasterGain && ctx.state === "running") {
      const now = ctx.currentTime;
      bgmMasterGain.gain.cancelScheduledValues(now);
      bgmMasterGain.gain.setValueAtTime(Math.max(0.0001, bgmMasterGain.gain.value), now);
      bgmMasterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      const stopGen = loopGeneration;
      setTimeout(() => {
        if (loopGeneration === stopGen && !bgmRunning) {
          killAllActiveVoicesImmediate();
          notifyStateListeners();
        }
      }, 460);
    } else {
      killAllActiveVoicesImmediate();
    }
    notifyStateListeners();
  }

  // =========================================================================
  // 4-SEASON SUBTLE COURTYARD WHITE-NOISE AMBIENCE ("浅浅的一点季节白噪音")
  // =========================================================================
  function buildSeamlessSeasonBuffer(seasonKey) {
    if (seasonBuffers[seasonKey]) return seasonBuffers[seasonKey];
    if (!ensureCtx()) return null;

    const sr = ctx.sampleRate;
    const loopSec = 5.2;
    const xfSec = 0.5;
    const rawLen = Math.floor(sr * (loopSec + xfSec));
    const outLen = Math.floor(sr * loopSec);
    const xfLen = rawLen - outLen;

    const rawL = new Float32Array(rawLen);
    const rawR = new Float32Array(rawLen);

    let b0L = 0, b1L = 0, b2L = 0;
    let b0R = 0, b1R = 0, b2R = 0;
    let lpL = 0, lpR = 0;

    for (let i = 0; i < rawLen; i++) {
      const t = i / sr;
      const wL = Math.random() * 2 - 1;
      const wR = Math.random() * 2 - 1;
      // Smooth pink/brown noise base
      b0L = 0.997 * b0L + wL * 0.028; b1L = 0.982 * b1L + wL * 0.036; b2L = 0.940 * b2L + wL * 0.052;
      b0R = 0.997 * b0R + wR * 0.028; b1R = 0.982 * b1R + wR * 0.036; b2R = 0.940 * b2R + wR * 0.052;
      const pinkL = b0L + b1L + b2L;
      const pinkR = b0R + b1R + b2R;

      if (seasonKey === "spring") {
        // 谷雨 · 细雨润檐: Velvet spring drizzle mist
        lpL = 0.72 * lpL + 0.28 * (pinkL * 0.75 + wL * 0.045);
        lpR = 0.72 * lpR + 0.28 * (pinkR * 0.75 + wR * 0.045);
        const swell = 0.88 + 0.12 * Math.sin(t * Math.PI * 2 / loopSec);
        rawL[i] = lpL * swell * 0.65;
        rawR[i] = lpR * swell * 0.65;
      } else if (seasonKey === "summer") {
        // 大暑 · 槐荫微风与幽远夏鸣: Warm breathing leafy breeze + ultra-faint distant summer canopy air
        lpL = 0.84 * lpL + 0.16 * pinkL;
        lpR = 0.84 * lpR + 0.16 * pinkR;
        const breeze = 0.65 + 0.35 * Math.sin(t * Math.PI * 2 / loopSec + 0.6);
        const shimmerEnv = 0.5 + 0.5 * Math.sin(t * Math.PI * 4 / loopSec);
        const distantCicadaAir = Math.sin(2 * Math.PI * 3880 * t + Math.sin(t * 34) * 1.4) * (0.008 * shimmerEnv) * (0.6 + 0.4 * wL);
        rawL[i] = lpL * breeze * 0.78 + distantCicadaAir;
        rawR[i] = lpR * breeze * 0.78 + distantCicadaAir * 0.85;
      } else if (seasonKey === "autumn") {
        // 霜降 · 银杏秋风拂干叶: Airy crisp autumn breeze + gentle dry-leaf silk whisper
        const hpL = pinkL - (lpL = 0.91 * lpL + 0.09 * pinkL);
        const hpR = pinkR - (lpR = 0.91 * lpR + 0.09 * pinkR);
        const gust = 0.55 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * 2 / loopSec), 1.4);
        rawL[i] = (hpL * 0.85 + wL * 0.025) * gust * 0.76;
        rawR[i] = (hpR * 0.85 + wR * 0.025) * gust * 0.76;
      } else {
        // 冬至 · 寒松晴雪静风: Deep hollow snow-muffled winter temple-courtyard pine wind
        lpL = 0.935 * lpL + 0.065 * b0L * 2.4;
        lpR = 0.935 * lpR + 0.065 * b0R * 2.4;
        const pineSigh = 0.62 + 0.38 * Math.sin(t * Math.PI * 2 / loopSec + 1.2);
        rawL[i] = lpL * pineSigh * 1.05;
        rawR[i] = lpR * pineSigh * 1.05;
      }
    }

    // Add microscopic organic texture details per season (eave raindrops for Spring, dry ginkgo rustles for Autumn)
    if (seasonKey === "spring") {
      [0.65, 1.82, 2.95, 4.18].forEach((dtSec, idx) => {
        const s0 = Math.floor(dtSec * sr);
        const dLen = Math.floor(0.055 * sr);
        const fDrop = 1040 + (idx % 3) * 190;
        const panL = idx % 2 === 0 ? 0.8 : 0.35;
        const panR = 1.15 - panL;
        for (let k = 0; k < dLen && s0 + k < rawLen; k++) {
          const u = k / dLen;
          const env = Math.exp(-u * 6.5) * Math.sin(u * Math.PI);
          const sig = Math.sin(2 * Math.PI * fDrop * (1 + u * 0.18) * (k / sr)) * env * 0.055;
          rawL[s0 + k] += sig * panL;
          rawR[s0 + k] += sig * panR;
        }
      });
    } else if (seasonKey === "autumn") {
      [0.85, 2.15, 3.45, 4.40].forEach((dtSec, idx) => {
        const s0 = Math.floor(dtSec * sr);
        const dLen = Math.floor(0.11 * sr);
        let rl = 0;
        for (let k = 0; k < dLen && s0 + k < rawLen; k++) {
          const u = k / dLen;
          const env = Math.sin(u * Math.PI) * (0.6 + 0.4 * Math.sin(k * 0.06));
          const n = (Math.random() * 2 - 1) - (rl = 0.75 * rl + 0.25 * (Math.random() * 2 - 1));
          rawL[s0 + k] += n * env * (idx % 2 === 0 ? 0.055 : 0.025);
          rawR[s0 + k] += n * env * (idx % 2 === 0 ? 0.025 : 0.055);
        }
      });
    }

    // Crossfade tail `xfLen` into head `0..xfLen` so the 5.2s buffer loops with 0.00% seam or click!
    const buf = ctx.createBuffer(2, outLen, sr);
    const outL = buf.getChannelData(0);
    const outR = buf.getChannelData(1);
    for (let i = 0; i < outLen; i++) {
      if (i < xfLen) {
        const a = i / xfLen;
        const wHead = Math.sin(a * Math.PI * 0.5);
        const wTail = Math.cos(a * Math.PI * 0.5);
        outL[i] = rawL[i] * wHead + rawL[outLen + i] * wTail;
        outR[i] = rawR[i] * wHead + rawR[outLen + i] * wTail;
      } else {
        outL[i] = rawL[i];
        outR[i] = rawR[i];
      }
    }
    seasonBuffers[seasonKey] = buf;
    return buf;
  }

  function syncSeasonAmbiencePlayback() {
    if (!enabled || !ctx || ctx.state !== "running") return;
    const key = currentSeasonKey || "spring";
    const targetVol = (AMBIENCE_VOLS[key] || 0.016) * ambienceModeScale;

    if (activeAmbience && activeAmbience.key === key) {
      const now = ctx.currentTime;
      activeAmbience.gain.gain.cancelScheduledValues(now);
      activeAmbience.gain.gain.setValueAtTime(activeAmbience.gain.gain.value, now);
      activeAmbience.gain.gain.linearRampToValueAtTime(targetVol, now + 0.85);
      return;
    }

    const oldAmb = activeAmbience;
    activeAmbience = null;
    const now = ctx.currentTime;
    if (oldAmb) {
      oldAmb.gain.gain.cancelScheduledValues(now);
      oldAmb.gain.gain.setValueAtTime(Math.max(0.0001, oldAmb.gain.gain.value), now);
      oldAmb.gain.gain.linearRampToValueAtTime(0.0001, now + 1.25);
      setTimeout(() => {
        try { oldAmb.src.stop(); oldAmb.src.disconnect(); oldAmb.gain.disconnect(); } catch (_) {}
      }, 1320);
    }

    const buf = buildSeamlessSeasonBuffer(key);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(targetVol, now + 1.35);
    src.connect(g).connect(masterOut);
    src.start(now + 0.02);
    activeAmbience = { key, src, gain: g };
  }

  function stopSeasonAmbienceSmoothly() {
    if (!activeAmbience) return;
    const oldAmb = activeAmbience;
    activeAmbience = null;
    if (ctx && ctx.state === "running") {
      const now = ctx.currentTime;
      oldAmb.gain.gain.cancelScheduledValues(now);
      oldAmb.gain.gain.setValueAtTime(Math.max(0.0001, oldAmb.gain.gain.value), now);
      oldAmb.gain.gain.linearRampToValueAtTime(0.0001, now + 0.42);
      setTimeout(() => {
        try { oldAmb.src.stop(); oldAmb.src.disconnect(); oldAmb.gain.disconnect(); } catch (_) {}
      }, 460);
    } else {
      try { oldAmb.src.stop(); oldAmb.src.disconnect(); oldAmb.gain.disconnect(); } catch (_) {}
    }
  }

  function setSeasonAmbience(seasonKey, inDetailStage) {
    if (seasonKey && AMBIENCE_VOLS[seasonKey]) {
      currentSeasonKey = seasonKey;
    }
    if (typeof inDetailStage === "boolean") {
      ambienceModeScale = inDetailStage ? 1.0 : 0.62;
    }
    syncSeasonAmbiencePlayback();
  }

  // =========================================================================
  // TRANSITION DUCKING & SOUND BUTTON TOGGLE (SMART AUTOPLAY WAKE!)
  // =========================================================================
  function duckBgmForTransition(holdSec) {
    if (!enabled || !ctx || !bgmDuckGain || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const dur = holdSec || 1.6;
    bgmDuckGain.gain.cancelScheduledValues(now);
    bgmDuckGain.gain.setValueAtTime(bgmDuckGain.gain.value, now);
    bgmDuckGain.gain.linearRampToValueAtTime(0.82, now + 0.28);
    bgmDuckGain.gain.linearRampToValueAtTime(1.0, now + dur);
  }

  function setInspectFocusAudio(isInspect) {
    if (!enabled || !ctx || !bgmFilter || ctx.state !== "running") return;
    const now = ctx.currentTime;
    bgmFilter.frequency.cancelScheduledValues(now);
    bgmFilter.frequency.setValueAtTime(Math.max(600, bgmFilter.frequency.value), now);
    bgmFilter.frequency.exponentialRampToValueAtTime(isInspect ? 7400 : 10800, now + 0.55);
  }

  function toggleOrWakeSound() {
    // CRITICAL UX FIX:
    // 1) If enabled === true ("磬音 · 鸣"), yet browser autoplay policy held audio silent before first click,
    //    clicking `#btn-toggle-sound` WAKES & PLAYS the BGM instead of muting it!
    // 2) Guard against the `pointerdown -> click` race where `bindFirstGestureUnlock()` woke `ctx` on
    //    `pointerdown` ~80ms before `click` fired on `#btn-toggle-sound`!
    if (enabled && (!isActuallyPlaying() || (performance.now() - lastAutoUnlockTime < 650))) {
      ensureCtx();
      if (ctx && ctx.state !== "running") {
        ctx.resume().then(() => {
          startBgmSeamlessLoop();
          playGuqinHarmonic(PENTA.Fs4, 0.026, 0);
        }).catch(() => {});
      } else {
        startBgmSeamlessLoop();
        playGuqinHarmonic(PENTA.Fs4, 0.026, 0);
      }
      notifyStateListeners();
      return true;
    }
    return setEnabled(!enabled);
  }

  function setEnabled(val) {
    enabled = !!val;
    if (enabled) {
      ensureCtx();
      if (ctx && ctx.state !== "running") {
        ctx.resume().then(() => {
          startBgmSeamlessLoop();
          playGuqinHarmonic(PENTA.Fs4, 0.026, 0);
        }).catch(() => {
          startBgmSeamlessLoop();
        });
      } else {
        startBgmSeamlessLoop();
        playGuqinHarmonic(PENTA.Fs4, 0.026, 0);
      }
    } else {
      stopBgmSmoothly();
    }
    notifyStateListeners();
    return enabled;
  }

  function isEnabled() {
    return enabled;
  }

  // Unlock Web Audio BGM + 4-Season White Noise on the earliest browser-accepted user gesture!
  function bindFirstGestureUnlock() {
    const events = ["pointerdown", "pointerup", "click", "keydown", "wheel", "touchstart"];
    const unlock = () => {
      if (!enabled) return;
      if (!ensureCtx()) return;
      const onReady = () => {
        if (ctx && ctx.state === "running") {
          lastAutoUnlockTime = performance.now();
          events.forEach((ev) => window.removeEventListener(ev, unlock, true));
          startBgmSeamlessLoop();
        }
      };
      if (ctx.state === "running") {
        onReady();
      } else {
        ctx.resume().then(onReady).catch(() => {});
      }
    };
    events.forEach((ev) => window.addEventListener(ev, unlock, { capture: true, passive: true }));
  }
  bindFirstGestureUnlock();

  // Attempt eager autoplay immediately on script initialization (`t = 0`, right during the loading screen!)
  setTimeout(() => {
    if (enabled) startBgmSeamlessLoop();
  }, 20);

  function connectWithPan(node, panVal) {
    if (ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.78, Math.min(0.78, panVal || 0)), ctx.currentTime);
      node.connect(panner).connect(masterOut);
    } else {
      node.connect(masterOut);
    }
  }

  // =========================================================================
  // SPARSE SCHOLARLY FOLEY & REALISTIC FALLING-LEAVES SCATTER SOUND
  // =========================================================================
  function playGuqinHarmonic(freq, vol, pan) {
    if (!enabled || !ensureCtx() || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const f0 = freq || PENTA.Fs4;
    const v0 = Math.min(0.040, vol || 0.025);

    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2600;
    connectWithPan(lp, pan || 0);

    [1.0, 2.0].forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f0 * ratio, now);
      const amp = v0 / (1 + idx * 2.4);
      const dur = 1.22 - idx * 0.34;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(amp, now + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g).connect(lp);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    });
  }

  function playHoverTick() {
    // Silent: moving the cursor across buttons stays tranquil and non-distracting
  }

  function playPanoramaColumnHover(seasonIdx) {
    const keys = ["spring", "summer", "autumn", "winter"];
    const idx = Math.max(0, Math.min(3, seasonIdx | 0));
    setSeasonAmbience(keys[idx], false);
    if (!enabled || !allowTrigger("pano_col", 420) || !ensureCtx() || ctx.state !== "running") return;
    const pan = -0.36 + idx * 0.24;
    playGuqinHarmonic(SEASON_ROOTS[idx] * 2.0, 0.015, pan);
  }

  function playChime(baseFreq, vol, pan) {
    if (!enabled || !allowTrigger("chime", 180) || !ensureCtx() || ctx.state !== "running") return;
    const pool = [PENTA.B3, PENTA.D4, PENTA.E4, PENTA.Fs4, PENTA.A4, PENTA.B4, PENTA.D5];
    const f0 = baseFreq
      ? pool.reduce((best, cur) => (Math.abs(cur - baseFreq) < Math.abs(best - baseFreq) ? cur : best), PENTA.Fs4)
      : PENTA.Fs4;
    playGuqinHarmonic(f0, Math.min(0.032, vol || 0.024), pan || 0);
  }

  /**
   * Realistic Fluttering Falling-Leaves & Petals Scatter Foley ("书签消散时落叶散去的声音")!
   * Combines a soft courtyard breeze sweep with 16 staggered organic dry-leaf / petal flutter
   * brush grains drifting across stereo as the bookmark erodes into seasonal leaves.
   */
  function playLeafScatterDissolve(windDirX, seasonKey) {
    if (!enabled || !allowTrigger("leaf_scatter", 320) || !ensureCtx() || ctx.state !== "running") return;
    duckBgmForTransition(1.65);

    const now = ctx.currentTime;
    const dir = windDirX || -1;

    // 1) Soft carrying courtyard breeze (1.35s)
    const breezeDur = 1.35;
    const bLen = Math.floor(ctx.sampleRate * breezeDur);
    const bBuf = ctx.createBuffer(1, bLen, ctx.sampleRate);
    const bData = bBuf.getChannelData(0);
    let p0 = 0, p1 = 0;
    for (let i = 0; i < bLen; i++) {
      const u = i / bLen;
      const w = Math.random() * 2 - 1;
      p0 = 0.994 * p0 + w * 0.034;
      p1 = 0.972 * p1 + w * 0.042;
      const flutter = 0.78 + 0.22 * Math.sin(i * 0.0055);
      bData[i] = (p0 + p1) * Math.sin(u * Math.PI) * 0.34 * flutter;
    }
    const bSrc = ctx.createBufferSource();
    bSrc.buffer = bBuf;
    const bBp = ctx.createBiquadFilter();
    bBp.type = "bandpass";
    bBp.frequency.setValueAtTime(340, now);
    bBp.frequency.exponentialRampToValueAtTime(840, now + 0.45);
    bBp.frequency.exponentialRampToValueAtTime(280, now + breezeDur);
    bBp.Q.value = 1.25;

    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.0001, now);
    bGain.gain.linearRampToValueAtTime(0.032, now + 0.28);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + breezeDur);
    bSrc.connect(bBp).connect(bGain);
    connectWithPan(bGain, dir * 0.28);
    bSrc.start(now);

    // 2) 16 Staggered Organic Falling-Leaf / Petal Rustle Grains ("簌簌落叶散去声", 0.03s .. 1.38s)!
    const baseFreq = seasonKey === "autumn" ? 2350 : (seasonKey === "winter" ? 2750 : 1950);
    const grainCount = 16;
    for (let g = 0; g < grainCount; g++) {
      const progress = g / (grainCount - 1);
      const tStart = now + 0.03 + progress * 1.26 + (Math.random() - 0.5) * 0.045;
      const gDur = 0.055 + Math.random() * 0.055;
      const gLen = Math.floor(ctx.sampleRate * gDur);
      const gBuf = ctx.createBuffer(1, gLen, ctx.sampleRate);
      const gd = gBuf.getChannelData(0);

      let prev = 0;
      const wingRate = 32 + Math.random() * 28;
      for (let i = 0; i < gLen; i++) {
        const u = i / gLen;
        const env = Math.sin(u * Math.PI) * (0.55 + 0.45 * Math.sin(u * wingRate));
        const wn = Math.random() * 2 - 1;
        // High-passed crisp botanical leaf-edge brush texture
        const crisp = wn - (prev = 0.62 * prev + 0.38 * wn);
        gd[i] = crisp * env;
      }

      const gSrc = ctx.createBufferSource();
      gSrc.buffer = gBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(baseFreq * (0.76 + Math.random() * 0.52), tStart);
      bp.Q.value = 1.8 + Math.random() * 1.1;

      // Leaves peel from center (-dir*0.15) and scatter outward with the wind (dir*0.68), fading into the distance!
      const distanceFade = 1.0 - progress * 0.52;
      const amp = (0.022 + Math.random() * 0.016) * distanceFade;
      const gg = ctx.createGain();
      gg.gain.setValueAtTime(0.0001, tStart);
      gg.gain.linearRampToValueAtTime(amp, tStart + gDur * 0.28);
      gg.gain.exponentialRampToValueAtTime(0.0001, tStart + gDur);

      const panPos = (-dir * 0.16) + (dir * 0.82 * progress) + (Math.random() - 0.5) * 0.18;
      gSrc.connect(bp).connect(gg);
      connectWithPan(gg, panPos);
      gSrc.start(tStart);
    }
  }

  function playSmokeWhoosh(windDirX, seasonKey) {
    playLeafScatterDissolve(windDirX || 0, seasonKey || currentSeasonKey);
  }

  function playSealStamp(seasonIdx) {
    if (!enabled || !allowTrigger("seal", 260) || !ensureCtx() || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(108, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    gain.gain.setValueAtTime(0.052, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain).connect(masterOut);
    osc.start(now);
    osc.stop(now + 0.18);

    const root = SEASON_ROOTS[(seasonIdx >= 0 ? seasonIdx : 2) % 4];
    playGuqinHarmonic(root * 2.0, 0.022, 0);
  }

  function playPageTurn(stepDir) {
    if (!enabled || !allowTrigger("page", 300) || !ensureCtx() || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const dur = 0.68;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const u = i / len;
      data[i] = (Math.random() * 2 - 1) * Math.pow(Math.sin(u * Math.PI), 0.9) * 0.22;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(980, now);
    bp.frequency.linearRampToValueAtTime(1650, now + 0.28);
    bp.frequency.linearRampToValueAtTime(820, now + dur);
    bp.Q.value = 1.25;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.034, now + 0.20);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp).connect(gain);
    connectWithPan(gain, (stepDir || 1) * -0.22);
    src.start(now);
  }

  function playCardFlip(toBack) {
    if (!enabled || !allowTrigger("flip", 220) || !ensureCtx() || ctx.state !== "running") return;
    playGuqinHarmonic(toBack ? PENTA.Fs4 : PENTA.B4, 0.024, toBack ? 0.14 : -0.14);
  }

  function playInspectToggle(entering) {
    if (!enabled || !ensureCtx()) return;
    setInspectFocusAudio(entering);
    playGuqinHarmonic(entering ? PENTA.B4 : PENTA.Fs4, 0.024, 0);
  }

  function playZoneFocus(zoneName) {
    if (!enabled || !allowTrigger("zone", 140) || !ensureCtx() || ctx.state !== "running") return;
    const map = { top: PENTA.D5, mid: PENTA.B4, bot: PENTA.A4, full: PENTA.Fs4 };
    playGuqinHarmonic(map[zoneName] || PENTA.B4, 0.022, 0);
  }

  function playWheelZoomTick() {}

  function playDrawerSlide(opening) {
    if (!enabled || !allowTrigger("drawer", 180) || !ensureCtx() || ctx.state !== "running") return;
    playGuqinHarmonic(opening ? PENTA.A4 : PENTA.E4, 0.020, 0.22);
  }

  function playBoughBreezeRustle() {}

  return {
    setEnabled,
    isEnabled,
    isActuallyPlaying,
    toggleOrWakeSound,
    onStateChange,
    startBgmSeamlessLoop,
    setSeasonAmbience,
    duckBgmForTransition,
    setInspectFocusAudio,
    playHoverTick,
    playPanoramaColumnHover,
    playChime,
    playGuqinHarmonic,
    playSmokeWhoosh,
    playLeafScatterDissolve,
    playSealStamp,
    playPageTurn,
    playCardFlip,
    playInspectToggle,
    playZoneFocus,
    playWheelZoomTick,
    playDrawerSlide,
    playBoughBreezeRustle
  };
})();
