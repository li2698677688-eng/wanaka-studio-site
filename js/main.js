(() => {
  const stage = document.getElementById("stage");
  const hint = document.getElementById("hint");
  const arrowNext = document.getElementById("arrowNext");
  const arrowPrev = document.getElementById("arrowPrev");
  const stationComputer = document.getElementById("stationComputer");
  const screenVideo = document.getElementById("stationScreenVideo");
  const screenVideo2 = document.getElementById("stationScreenVideo2");
  let videoTriggered = false;
  let computerLockUntil = 0; // 第一次见电脑时锁住推进 2 秒（绝对时间戳）
  const COMPUTER_LOCK_MS = 2000;
  let videoStage = 0; // 0=未触发, 1=播 planet-zoom, 2=播 yulan-preview 循环
  if (screenVideo) {
    screenVideo.addEventListener("ended", () => {
      videoStage = 2;
      stationComputer.classList.add("video-stage-2");
      if (screenVideo2) screenVideo2.play().catch(() => {});
    });
  }
  const hero = document.querySelector(".hero");

  // ---------- 小猫装饰物彩蛋：idle 到指定 progress 锚点附近触发对白 ----------
  const catBubble = document.getElementById("catBubble");
  // 按 marker 标记的 progress 定位。tol = 触发容差（progress 距离），idle = 站立时长
  const decorEggs = [
    { p: 0.1487, line: "A tiny chibi flower. Wana waters it with espresso, somehow it thrives." },
    { p: 0.3163, line: "Wana's playlist: four hours of lo-fi cat purrs and one Skrillex track by mistake." },
    { p: 0.3532, line: "Ugh, this thing is way too heavy. Wana cannot lift it. Wana also will not ask for help." },
    { p: 0.5296, line: "Pen and paper. For when the AI panics and Wana has to remember how brains work." },
    { p: 0.5641, line: "Iced or hot americano? Wana loves both. Twice a day. Each." },
    { p: 0.6002, line: "Page 1 of 'Game Design: The Basics'. Wana has been on page 1 for three months." },
    { p: 0.8278, line: "Wana grew up on this little thing. Wana is still growing up on this little thing." },
    { p: 0.8761, line: "Counting bugs. The number only goes up. Wana finds this deeply spiritual." },
  ];
  const EGG_TOL = 0.012;
  const EGG_IDLE_MS = 2200;
  let eggLastIdx = -1;
  let eggIdleSince = -Infinity;
  let userHasInteracted = false;
  function showEggBubble(text) {
    if (!catBubble) return;
    if (text == null) {
      catBubble.classList.remove("is-visible");
    } else {
      catBubble.textContent = text;
      catBubble.classList.add("is-visible");
    }
  }

  // ---------- 方案 A：1510×765 等比缩放 ----------
  const DESIGN_W = 1510;
  const DESIGN_H = 765;
  function applyStageScale() {
    const w = window.innerWidth || document.documentElement.clientWidth;
    const h = window.innerHeight || document.documentElement.clientHeight;
    const scale = Math.min(w / DESIGN_W, h / DESIGN_H);
    document.documentElement.style.setProperty("--stage-scale", String(scale));
  }
  applyStageScale();
  window.addEventListener("resize", applyStageScale);
  window.addEventListener("orientationchange", applyStageScale);

  // ---------- 移动端竖屏：识别触摸设备 + 竖屏 → 提示横屏 ----------
  function isTouchDevice() {
    return (
      ("ontouchstart" in window) ||
      (navigator.maxTouchPoints || 0) > 0 ||
      window.matchMedia("(pointer: coarse)").matches
    );
  }
  function applyRotateHint() {
    const w = window.innerWidth || document.documentElement.clientWidth;
    const h = window.innerHeight || document.documentElement.clientHeight;
    const isPortrait = h > w;
    const showHint = isTouchDevice() && isPortrait;
    document.body.classList.toggle("show-rotate-hint", showHint);
  }
  applyRotateHint();
  window.addEventListener("resize", applyRotateHint);
  window.addEventListener("orientationchange", applyRotateHint);

  const qs = new URLSearchParams(location.search);
  const initial = parseFloat(qs.get("p") || "0");
  const debugOn = qs.get("debug") === "1";
  const markerOn = qs.get("marker") === "1";

  // ---------- Marker 模式：浮窗显示 progress + M 键标记当前位置 ----------
  let pmProg = null, pmWp = null;
  const markerLog = [];
  if (markerOn) {
    const panel = document.createElement("div");
    panel.id = "progressMarker";
    panel.style.cssText =
      "position:fixed;top:12px;left:12px;z-index:99999;" +
      "background:rgba(0,0,0,0.82);color:#fff;" +
      "font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;" +
      "padding:10px 14px;border-radius:10px;max-width:340px;" +
      "box-shadow:0 6px 20px rgba(0,0,0,0.45);user-select:text";
    panel.innerHTML =
      '<div>progress: <b id="pmProg">0.0000</b></div>' +
      '<div>worldP: &nbsp;<b id="pmWp">0.0000</b></div>' +
      '<div id="pmList" style="margin-top:8px;max-height:240px;overflow:auto"></div>' +
      '<div style="margin-top:8px;color:#9ce;font-size:11px">[M] mark · [Shift+C] copy all · [X] clear</div>';
    document.body.appendChild(panel);
    pmProg = document.getElementById("pmProg");
    pmWp = document.getElementById("pmWp");
    const pmList = document.getElementById("pmList");
    function refreshList() {
      pmList.innerHTML = markerLog
        .map((m, i) => `<div>#${i + 1}: progress=<b>${m}</b></div>`)
        .join("");
    }
    window.addEventListener("keydown", (e) => {
      if (e.target && /input|textarea/i.test(e.target.tagName)) return;
      if (e.key === "m" || e.key === "M") {
        const v = progress.toFixed(4);
        markerLog.push(v);
        refreshList();
        navigator.clipboard?.writeText(v).catch(() => {});
      } else if (e.shiftKey && (e.key === "C" || e.key === "c")) {
        navigator.clipboard
          ?.writeText(markerLog.map((m, i) => `#${i + 1}: ${m}`).join("\n"))
          .catch(() => {});
      } else if (e.key === "x" || e.key === "X") {
        markerLog.length = 0;
        refreshList();
      }
    });
  }
  let progress = isFinite(initial) ? Math.max(0, Math.min(1, initial)) : 0;
  let target = progress;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // 电脑聚焦峰值：希望峰值时 screen_cx ≈ cat-anchor(40vw)
  // world_p = (72 - 40)/500 = 0.064 → progress = 0.064 * 0.85 = 0.054
  const COMPUTER_FOCUS_MIN = 0.045;
  const COMPUTER_FOCUS_MAX = 0.075;

  function setTarget(p) { target = clamp(p, 0, 1); }
  function advance(delta) {
    if (hint && !hint.classList.contains("is-hidden")) hint.classList.add("is-hidden");
    userHasInteracted = true;
    // 第一次见电脑会被强制停住 2 秒，期间所有输入都被吃掉
    if (performance.now() < computerLockUntil) return;
    setTarget(target + delta);
  }

  // 聚焦峰值 ~0.054（cat-anchor 40vw / 电脑 world 12%）
  const F_IN_START = 0.02, F_IN_END = 0.055;
  const F_OUT_START = 0.07, F_OUT_END = 0.11;

  // 场景推进：progress 0→0.85 → world-p 0→1；progress 0.85→1 → world-p 锁 1
  const WORLD_END = 0.85;
  // 终点段小猫额外向右位移（vw）：从 cat-anchor 40vw 走到 ~78vw
  // 留出右侧空间避免 canvas 摇晃/挥手时被视口右边裁切
  const CAT_WALK_MAX = 38;

  function tick() {
    progress += (target - progress) * 0.12;
    if (Math.abs(target - progress) < 0.0004) progress = target;

    const fin  = clamp((progress - F_IN_START)  / (F_IN_END  - F_IN_START), 0, 1);
    const fout = clamp((progress - F_OUT_START) / (F_OUT_END - F_OUT_START), 0, 1);
    const amp = Math.max(0, fin - fout);

    // 场景推进 vs 终点段小猫独立前进
    const worldP = Math.min(progress, WORLD_END) / WORLD_END;
    const catWalk = Math.max(0, progress - WORLD_END) / (1 - WORLD_END);
    const catOffsetX = catWalk * CAT_WALK_MAX;

    const root = document.documentElement.style;
    root.setProperty("--progress", progress.toFixed(4));
    root.setProperty("--focus-amp", amp.toFixed(4));
    root.setProperty("--world-p", worldP.toFixed(4));
    root.setProperty("--cat-offset-x", catOffsetX.toFixed(2));

    const inComputerFocus = progress >= COMPUTER_FOCUS_MIN && progress <= COMPUTER_FOCUS_MAX;
    if (inComputerFocus) {
      stationComputer.classList.add("is-focused");
    } else {
      stationComputer.classList.remove("is-focused");
    }
    // 视频：进入聚焦时播放当前阶段，离开时暂停停在当前进度
    if (screenVideo) {
      const active = videoStage === 2 ? screenVideo2 : screenVideo;
      if (inComputerFocus) {
        if (!videoTriggered) {
          videoTriggered = true;
          videoStage = 1;
          computerLockUntil = performance.now() + COMPUTER_LOCK_MS;
          target = 0.055; // 钳到聚焦峰值，避免 lerp 飘出 focus 区
          stationComputer.classList.add("has-played");
        }
        if (active && active.paused && !active.ended) {
          active.play().catch(() => {});
        }
      } else if (videoTriggered && active && !active.paused) {
        active.pause();
      }
    }

    // hero 透明后会盖住后面 station 的热区（z-index: 50），同步关掉 hit-test
    if (hero) hero.classList.toggle("is-faded", progress > 0.04);

    // moving 信号：广播给 cat-spine（避免它自己 polling --progress 误判）
    const isMoving = Math.abs(target - progress) > 0.0008;
    document.documentElement.style.setProperty("--cat-moving", isMoving ? "1" : "0");

    // Marker 浮窗实时更新
    if (pmProg) pmProg.textContent = progress.toFixed(4);
    if (pmWp) pmWp.textContent = worldP.toFixed(4);

    // 小猫站在装饰物旁的彩蛋：滚动停止 + idle 满 EGG_IDLE_MS 后按 progress 锚点触发
    if (catBubble) {
      const now = performance.now();
      if (isMoving) {
        eggIdleSince = now;
        if (eggLastIdx !== -1) {
          eggLastIdx = -1;
          showEggBubble(null);
        }
      } else if (
        userHasInteracted &&
        progress > 0.04 &&
        now - eggIdleSince > EGG_IDLE_MS
      ) {
        let nearest = -1, nearDist = Infinity;
        for (let i = 0; i < decorEggs.length; i++) {
          const d = Math.abs(decorEggs[i].p - progress);
          if (d < EGG_TOL && d < nearDist) {
            nearest = i;
            nearDist = d;
          }
        }
        if (nearest !== eggLastIdx) {
          eggLastIdx = nearest;
          showEggBubble(nearest >= 0 ? decorEggs[nearest].line : null);
        }
      }
    }

    if (debugOn) {
      dbgProgress.textContent = progress.toFixed(4);
      dbgWorldP.textContent = worldP.toFixed(4);
      dbgFocus.textContent = amp.toFixed(4);
      if (!sliderDragging) dbgSlider.value = progress.toFixed(4);
    }

    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // Debug 面板
  const debugPanel = document.getElementById("debugPanel");
  const dbgProgress = document.getElementById("debugProgress");
  const dbgWorldP = document.getElementById("debugWorldP");
  const dbgFocus = document.getElementById("debugFocus");
  const dbgSlider = document.getElementById("debugSlider");
  let sliderDragging = false;
  if (debugOn && debugPanel) {
    debugPanel.classList.add("is-on");
    debugPanel.setAttribute("aria-hidden", "false");
    dbgSlider.value = progress.toFixed(4);
    dbgSlider.addEventListener("pointerdown", () => { sliderDragging = true; });
    dbgSlider.addEventListener("pointerup",   () => { sliderDragging = false; });
    dbgSlider.addEventListener("input", (e) => {
      const v = parseFloat(e.target.value);
      progress = v; setTarget(v);
    });
    debugPanel.querySelectorAll(".debug-jumps button").forEach(btn => {
      btn.addEventListener("click", () => {
        const v = parseFloat(btn.dataset.jump);
        progress = v; setTarget(v); dbgSlider.value = v;
      });
    });
  }

  const isModalOpen = () =>
    document.getElementById("cartFocus")?.classList.contains("is-open") ||
    document.getElementById("authModal")?.classList.contains("is-open") ||
    document.getElementById("pricingModal")?.classList.contains("is-open") ||
    document.getElementById("portalModal")?.classList.contains("is-open");

  // 传送门弹窗：点 Start free / Start Creating / Get Started Free 触发
  const portalModal = document.getElementById("portalModal");
  const closePortal = () => {
    portalModal?.classList.remove("is-open");
    portalModal?.setAttribute("aria-hidden", "true");
  };
  document.querySelectorAll("[data-portal]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      portalModal?.classList.add("is-open");
      portalModal?.setAttribute("aria-hidden", "false");
    });
  });
  portalModal?.querySelectorAll("[data-portal-close]").forEach((el) => {
    el.addEventListener("click", closePortal);
  });

  // Wheel / trackpad（速度减半，让小猫"走"得更悠闲）
  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (isModalOpen()) return;
    const delta = (e.deltaY + e.deltaX) * 0.00022;
    advance(delta);
  }, { passive: false });

  // 箭头：电脑聚焦 → 中段 → 终点
  arrowNext.addEventListener("click", () => {
    userHasInteracted = true;
    if (performance.now() < computerLockUntil) return;
    if (target < 0.04)      setTarget(0.055);
    else if (target < 0.5)  setTarget(0.7);
    else                    setTarget(1);
  });
  arrowPrev.addEventListener("click", () => {
    userHasInteracted = true;
    if (performance.now() < computerLockUntil) return;
    if (target > 0.5)       setTarget(0.35);
    else                    setTarget(0);
  });

  // Touch / swipe
  let touchX = 0, touchY = 0, touching = false;
  stage.addEventListener("touchstart", (e) => {
    const t = e.touches[0]; touchX = t.clientX; touchY = t.clientY; touching = true;
  }, { passive: true });
  stage.addEventListener("touchmove", (e) => {
    if (!touching) return;
    if (isModalOpen()) return;
    const t = e.touches[0];
    const dx = touchX - t.clientX;
    const dy = touchY - t.clientY;
    advance((dx + dy) * 0.00044);
    touchX = t.clientX; touchY = t.clientY;
  }, { passive: true });
  stage.addEventListener("touchend", () => { touching = false; }, { passive: true });

  // 拉取 test.wanaka.fun 的 template 列表，按 name 匹配 5 个游戏 → 填入 data-play
  // 对应关系来自 GDevelop_Wanaka/newIDE/app/src/WanakaIDE/index.js: CARD_TO_TEMPLATE_NAME
  const TEMPLATE_NAME_MAP = {
    horror: "Fortress of Horror",
    island: "Top-Down Base",
    bunny: "Amusement Park",
    restaurant: "Space Builder",
    racing: "Coin Rush Drive",
  };
  fetch("https://test.wanaka.fun/api/templates/?limit=100")
    .then((r) => r.json())
    .then((json) => {
      const list = (json && json.data) || [];
      const findId = (wantName) => {
        const tpl = list.find((t) => {
          const n = (t.template_info && t.template_info.name) || t.name || "";
          return n === wantName;
        });
        return tpl && (tpl.id || tpl.template_id);
      };
      document.querySelectorAll(".cart-hotspot").forEach((btn) => {
        const want = TEMPLATE_NAME_MAP[btn.dataset.game];
        if (!want) return;
        const id = findId(want);
        if (id) btn.dataset.play = `https://test.wanaka.fun/templates/${id}/game_preview/index.html`;
      });
    })
    .catch((err) => console.warn("templates fetch failed:", err));

  // 卡带点击 → 打开聚焦层（对齐 Figma frame 1437256180~185）
  const cartFocus = document.getElementById("cartFocus");
  // cart-focus 必须挂到 body 下，否则受 main.stage 的 transform/overflow 影响 fixed 定位
  if (cartFocus && cartFocus.parentNode !== document.body) {
    document.body.appendChild(cartFocus);
  }
  const cartFocusCart = document.getElementById("cartFocusCart");
  const cartFocusVideo = document.getElementById("cartFocusVideo");
  const cartFocusTitle = document.getElementById("cartFocusTitle");
  const cartFocusBubbleTitle = document.getElementById("cartFocusBubbleTitle");
  const cartFocusBubbleDesc = document.getElementById("cartFocusBubbleDesc");
  const cartFocusPlay = document.getElementById("cartFocusPlay");
  document.querySelectorAll(".cart-hotspot").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!cartFocus) return;
      cartFocus.dataset.game = btn.dataset.game || "";
      if (cartFocusCart && btn.dataset.cart) cartFocusCart.src = btn.dataset.cart;
      if (cartFocusVideo && btn.dataset.video) {
        if (btn.dataset.poster) cartFocusVideo.poster = btn.dataset.poster;
        cartFocusVideo.src = btn.dataset.video;
        cartFocusVideo.load();
        cartFocusVideo.play().catch(() => {});
      }
      if (cartFocusTitle) cartFocusTitle.textContent = btn.dataset.displayTitle || btn.dataset.title || "";
      if (cartFocusBubbleTitle) cartFocusBubbleTitle.textContent = btn.dataset.bubble || "";
      if (cartFocusBubbleDesc) cartFocusBubbleDesc.textContent = btn.dataset.desc || "";
      if (cartFocusPlay) cartFocusPlay.dataset.url = btn.dataset.play || "";
      cartFocus.classList.add("is-open");
      cartFocus.setAttribute("aria-hidden", "false");
    });
  });
  cartFocusPlay?.addEventListener("click", () => {
    const url = cartFocusPlay.dataset.url;
    if (url) window.open(url, "_blank", "noopener");
  });
  if (cartFocus) {
    const closeFocus = () => {
      cartFocus.classList.remove("is-open");
      cartFocus.setAttribute("aria-hidden", "true");
    };
    document.getElementById("cartFocusClose")?.addEventListener("click", closeFocus);
    // 点击 stage 外的空白 → 关闭；stage 内容（除关闭按钮）不关闭
    cartFocus.addEventListener("click", (e) => {
      if (e.target.closest(".cart-focus-close")) return;
      if (e.target.closest(".cart-focus-stage")) return;
      closeFocus();
    });
  }

  // 弹窗关闭：× 按钮 / 点击 backdrop
  const authModal = document.getElementById("authModal");
  if (authModal) {
    const closeModal = () => {
      authModal.classList.remove("is-open");
      authModal.setAttribute("aria-hidden", "true");
    };
    document.getElementById("authModalClose")?.addEventListener("click", closeModal);
    authModal.querySelector(".auth-modal-backdrop")?.addEventListener("click", closeModal);
  }

  // Pricing 弹窗
  const pricingModal = document.getElementById("pricingModal");
  const navPricing = document.getElementById("navPricing");
  if (pricingModal && navPricing) {
    const openPricing = (e) => {
      e.preventDefault();
      pricingModal.classList.add("is-open");
      pricingModal.setAttribute("aria-hidden", "false");
    };
    const closePricing = () => {
      pricingModal.classList.remove("is-open");
      pricingModal.setAttribute("aria-hidden", "true");
    };
    navPricing.addEventListener("click", openPricing);
    pricingModal.querySelectorAll('[data-close="pricing"]').forEach(el =>
      el.addEventListener("click", closePricing)
    );
  }

  // Keyboard
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isModalOpen()) {
      // 传送门弹窗不可关闭
      if (portalModal?.classList.contains("is-open")) return;
      cartFocus?.classList.remove("is-open");
      cartFocus?.setAttribute("aria-hidden", "true");
      authModal?.classList.remove("is-open");
      authModal?.setAttribute("aria-hidden", "true");
      pricingModal?.classList.remove("is-open");
      pricingModal?.setAttribute("aria-hidden", "true");
      return;
    }
    if (isModalOpen()) return;
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || e.target?.isContentEditable) return;
    const fwd = ["ArrowRight", "ArrowDown", "d", "D", "s", "S"];
    const back = ["ArrowLeft", "ArrowUp", "a", "A", "w", "W"];
    if (fwd.includes(e.key)) { e.preventDefault(); advance(0.0036); }
    else if (back.includes(e.key)) { e.preventDefault(); advance(-0.0036); }
  });

  // 平台气泡：点击展开/收起描述（任意时刻只展开一个）
  const platformBubbles = document.querySelectorAll(".platform-bubble");
  platformBubbles.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const wasOpen = btn.classList.contains("is-expanded");
      platformBubbles.forEach((b) => {
        b.classList.remove("is-expanded");
        b.setAttribute("aria-expanded", "false");
      });
      if (!wasOpen) {
        btn.classList.add("is-expanded");
        btn.setAttribute("aria-expanded", "true");
      }
    });
  });
  document.addEventListener("click", (e) => {
    if (!(e.target instanceof Element) || !e.target.closest(".platform-bubble")) {
      platformBubbles.forEach((b) => {
        b.classList.remove("is-expanded");
        b.setAttribute("aria-expanded", "false");
      });
    }
  });

  // Prompt 输入框：注入 3 个随机预设 chip；input + Create 复用 portalModal 传送门
  const PROMPT_PRESETS = [
    "Design a city builder",
    "Make a 2D pixel platformer",
    "Build a cozy farming game",
    "A horror exploration adventure",
    "Multiplayer obstacle race",
    "An open-world sandbox",
    "A fast-paced racing game",
    "A puzzle game with cats",
    "A restaurant cooking sim",
    "A roguelike dungeon crawler",
    "A relaxing fishing game",
    "A rhythm music game",
    "Switch to Cyberpunk style",
    "Turn-based RPG with magic",
    "A side-scrolling shooter",
  ];
  const promptChips = document.getElementById("promptChips");
  const promptInput = document.getElementById("promptInput");
  if (promptInput) {
    promptInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        portalModal?.classList.add("is-open");
        portalModal?.setAttribute("aria-hidden", "false");
      }
    });
  }
  if (promptChips) {
    const pool = [...PROMPT_PRESETS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    pool.slice(0, 3).forEach((text) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "prompt-chip";
      chip.textContent = text;
      chip.addEventListener("click", (e) => {
        e.stopPropagation();
        if (promptInput) promptInput.value = text;
      });
      promptChips.appendChild(chip);
    });
  }

  // 随机分配社区作者头像（每次刷新洗牌）
  const avatarIds = [4325, 4326, 4327, 4328, 4329, 4330, 4331, 4332, 4333, 4334];
  for (let i = avatarIds.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [avatarIds[i], avatarIds[j]] = [avatarIds[j], avatarIds[i]];
  }
  document.querySelectorAll(".cart-focus-avatar").forEach((el, idx) => {
    const id = avatarIds[idx % avatarIds.length];
    el.style.backgroundImage = `url("assets/images/figma/avatars/avatar-${id}.png")`;
  });
})();
