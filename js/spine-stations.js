(() => {
  if (typeof spine === "undefined") return;

  const canvases = document.querySelectorAll("canvas[data-spine]");
  if (!canvases.length) return;

  function resizeBacking(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(2, Math.round(rect.width * dpr));
    const h = Math.max(2, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  // generators 段：rAF winner-takes-all —— 只有离猫屏幕 x 最近的那个才动
  // templates 段（data-spine-static）：默认静止，点击触发，慢速循环
  const apps = new WeakMap();
  const STATIC_TIMESCALE = 0.45;
  const FLOWING_TIMESCALE = 0.5;
  const generatorCanvases = [];
  const catEl = document.getElementById("catRunner");

  // 传送门：默认 trackTime=0、timeScale=0；等 cat-spine 派发 wanaka:portal-open 时播一次
  window.addEventListener("wanaka:portal-open", () => {
    document.querySelectorAll("canvas[data-spine-portal]").forEach((c) => {
      const ref = apps.get(c);
      if (!ref || !ref.state) return;
      const tr = ref.state.tracks[0];
      if (tr) tr.trackTime = 0;
      ref.state.timeScale = 1;
      ref.activated = true;
    });
  });

  // ?edit=1 时锁定手动激活的 platform，避免被 gateLoop 覆盖
  const EDIT_MODE = new URLSearchParams(location.search).get("edit") === "1";
  let lockedActiveBubble = null;

  if (EDIT_MODE) {
    const bubbleKeys = { "1": "moxing", "2": "guge", "3": "caizhi", "4": "dixing" };
    window.addEventListener("keydown", (e) => {
      if (e.target && /^(input|textarea)$/i.test(e.target.tagName)) return;
      if (e.key in bubbleKeys) {
        const name = bubbleKeys[e.key];
        lockedActiveBubble = lockedActiveBubble === name ? null : name;
        document.querySelectorAll(".platform").forEach((p) => {
          p.classList.toggle("is-active", p.getAttribute("data-bubble") === lockedActiveBubble);
        });
        console.log("[edit] active platform =", lockedActiveBubble || "(none)");
      } else if (e.key === "0") {
        lockedActiveBubble = null;
        document.querySelectorAll(".platform").forEach((p) => p.classList.remove("is-active"));
      }
    });
  }

  // generator spine 默认全部循环播放；这里只用猫的横向位置切换 .is-active
  // （控制小/大气泡展示）。timeScale 不再随距离改，保持 1 一直动。
  function gateLoop() {
    if (catEl && generatorCanvases.length) {
      const catRect = catEl.getBoundingClientRect();
      const catX = catRect.left + catRect.width / 2;
      const vw = window.innerWidth;
      let winner = null;
      let bestDist = Infinity;
      for (const c of generatorCanvases) {
        const rect = c.getBoundingClientRect();
        if (rect.right < 0 || rect.left > vw) continue;
        const cx = rect.left + rect.width / 2;
        const d = Math.abs(cx - catX);
        if (catX < rect.left || catX > rect.right) continue;
        if (d < bestDist) { bestDist = d; winner = c; }
      }
      if (!EDIT_MODE) {
        for (const c of generatorCanvases) {
          const platform = c.closest(".platform");
          if (platform) platform.classList.toggle("is-active", c === winner);
        }
      }
    }
    requestAnimationFrame(gateLoop);
  }
  requestAnimationFrame(gateLoop);

  canvases.forEach((canvas) => {
    const name = canvas.getAttribute("data-spine");
    if (!name) return;
    const isStatic = canvas.hasAttribute("data-spine-static");
    const isPortal = canvas.hasAttribute("data-spine-portal");

    resizeBacking(canvas);
    window.addEventListener("resize", () => resizeBacking(canvas));

    // generator / portal 默认就播放；只有 templates 段静态卡（data-spine-static）需要点击触发
    const ref = { state: null, activated: !isStatic, isStatic, isPortal };
    apps.set(canvas, ref);
    if (isStatic) {
      canvas.addEventListener("click", () => {
        if (ref.state) {
          ref.state.timeScale = STATIC_TIMESCALE;
          ref.activated = true;
        }
      });
    } else if (!isPortal) {
      generatorCanvases.push(canvas);
    }

    new spine.SpineCanvas(canvas, {
      pathPrefix: `assets/spine/${name}/`,
      app: {
        loadAssets(c) {
          c.assetManager.loadJson("skeleton.json");
          c.assetManager.loadTextureAtlas("skeleton.atlas");
        },
        initialize(c) {
          const am = c.assetManager;
          const atlas = am.require("skeleton.atlas");
          const atlasLoader = new spine.AtlasAttachmentLoader(atlas);
          const json = new spine.SkeletonJson(atlasLoader);
          const data = json.readSkeletonData(am.require("skeleton.json"));
          this.skeleton = new spine.Skeleton(data);
          this.skeleton.setToSetupPose();

          const stateData = new spine.AnimationStateData(data);
          stateData.defaultMix = 0.2;
          this.state = new spine.AnimationState(stateData);
          const animations = data.animations.map((a) => a.name);
          const pick = animations.length
            ? animations.find((n) => /idle|loop|run|default/i.test(n)) ||
              animations[0]
            : null;
          if (pick) this.state.setAnimation(0, pick, true);

          const offset = new spine.Vector2();
          const size = new spine.Vector2();
          const track = this.state.tracks[0];
          const dur = track && track.animation ? track.animation.duration : 0;

          // 统一用 setup pose AABB 算包围盒——视觉中心稳定，不受动画里的甩臂/位移污染
          this.skeleton.setToSetupPose();
          this.skeleton.updateWorldTransform(spine.Physics.update);
          this.skeleton.getBounds(offset, size, []);
          const w = size.x, h = size.y;
          this.bounds = {
            x: offset.x - w * 0.18,
            y: offset.y - h * 0.05,
            width: w * 1.36,
            height: h * 1.28,
          };
          if (!isStatic && !isPortal && track && dur > 0) {
            // 静止时定格在动画 50% 时间点（让角色已经"出现"）
            track.trackTime = dur * 0.5;
            this.state.apply(this.skeleton);
            this.skeleton.updateWorldTransform(spine.Physics.update);
          }
          if (isPortal && track) {
            // 传送门：起始定格在第 0 帧，等触发再播
            track.trackTime = 0;
            this.state.apply(this.skeleton);
            this.skeleton.updateWorldTransform(spine.Physics.update);
          }

          // 默认静止；点击 / IntersectionObserver 激活后才播放
          if (ref.activated) {
            this.state.timeScale = isStatic ? STATIC_TIMESCALE : FLOWING_TIMESCALE;
          } else {
            this.state.timeScale = 0;
          }
          ref.state = this.state;
        },
        update(c, delta) {
          this.state.update(delta);
          this.state.apply(this.skeleton);
          this.skeleton.update(delta);
          this.skeleton.updateWorldTransform(spine.Physics.update);
        },
        render(c) {
          resizeBacking(canvas);
          const r = c.renderer;
          const cw = canvas.width;
          const ch = canvas.height;
          const b = this.bounds;
          if (b && b.width > 0 && b.height > 0) {
            const scale = Math.min(cw / b.width, ch / b.height);
            const vpW = cw / scale;
            const vpH = ch / scale;
            // 横向：bounds 中心；纵向：让 bounds 底边贴 canvas 底（模型脚踩底边，label 直接在脚下方）
            r.camera.position.x = b.x + b.width / 2;
            r.camera.position.y = b.y + vpH / 2;
            r.camera.viewportWidth = vpW;
            r.camera.viewportHeight = vpH;
            r.camera.update();
            r.context.gl.viewport(0, 0, cw, ch);
          } else {
            r.resize(spine.ResizeMode.Fit);
          }
          c.clear(0, 0, 0, 0);
          r.begin();
          r.drawSkeleton(this.skeleton, true);
          r.end();
        },
        error(c, msg) {
          console.warn(`[spine:${name}]`, msg);
        },
      },
    });
  });
})();
