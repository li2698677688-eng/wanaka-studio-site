(() => {
  const canvas = document.getElementById("catRunner");
  if (!canvas || typeof spine === "undefined") return;

  function resizeBacking() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(2, Math.round(rect.width * dpr));
    const h = Math.max(2, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }
  resizeBacking();
  window.addEventListener("resize", resizeBacking);

  // 状态机：greet → front（idle）→ run（移动中）→ goin（到达终点）
  const state = {
    spineState: null,
    skeleton: null,
    names: [],
    current: null,
    lastProgress: 0,
    lastMoveAt: -Infinity,
    greetDone: false,
    goinTriggered: false,
  };

  function pickName(want, fallbacks) {
    const all = state.names;
    const exact = all.find((n) => n === want);
    if (exact) return exact;
    for (const f of fallbacks) {
      const m = all.find((n) => n.toLowerCase() === f.toLowerCase());
      if (m) return m;
    }
    const fuzzy = all.find((n) => n.toLowerCase().includes(want.toLowerCase()));
    return fuzzy || all[0];
  }

  function setAnim(name, loop) {
    if (!state.spineState || !name || state.current === name) return;
    state.current = name;
    state.spineState.setAnimation(0, name, loop);
  }

  new spine.SpineCanvas(canvas, {
    pathPrefix: "assets/spine/",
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
        const stateData = new spine.AnimationStateData(data);
        stateData.defaultMix = 0.18;
        this.state = new spine.AnimationState(stateData);
        state.spineState = this.state;
        state.skeleton = this.skeleton;
        state.names = data.animations.map((a) => a.name);

        // 开场：先 Greet（不循环）→ 完毕切 Front 循环
        const greetName = pickName("Greet", ["greet", "hi", "wave"]);
        const frontName = pickName("Front", ["idle", "front", "stand"]);
        const goinName  = pickName("Go in", ["goin", "go_in", "jump", "enter"]);
        const greetEntry = this.state.setAnimation(0, greetName, false);
        state.current = greetName;
        this.state.addAnimation(0, frontName, true, 0);
        this.state.addListener({
          complete: (entry) => {
            if (entry === greetEntry) state.greetDone = true;
            if (entry && entry.animation && entry.animation.name === goinName) {
              // Go in 演完：藏猫 + 弹传送门弹窗（不可关）
              canvas.style.opacity = "0";
              canvas.style.pointerEvents = "none";
              const modal = document.getElementById("portalModal");
              if (modal) {
                modal.classList.add("is-open");
                modal.setAttribute("aria-hidden", "false");
              }
            }
          },
        });
      },
      update(c, delta) {
        // 状态机：moving 信号由 main.js 写入 --cat-moving（避免自己 polling 微小抖动）
        const root = document.documentElement;
        const cssProg = parseFloat(getComputedStyle(root).getPropertyValue("--progress")) || 0;
        const movingFlag = (getComputedStyle(root).getPropertyValue("--cat-moving") || "").trim();
        const moving = movingFlag === "1";
        const now = performance.now();
        if (moving) state.lastMoveAt = now;
        state.lastProgress = cssProg;

        const greetName = pickName("Greet", ["greet"]);
        const frontName = pickName("Front", ["idle", "front", "stand"]);
        const runName   = pickName("Run",   ["run", "walk"]);
        const goinName  = pickName("Go in", ["goin", "go_in", "jump", "enter"]);

        // 终点触发 Go in（一次）：同时通知传送门开门
        if (!state.goinTriggered && cssProg >= 0.96) {
          state.goinTriggered = true;
          setAnim(goinName, false);
          window.dispatchEvent(new CustomEvent("wanaka:portal-open"));
        } else if (state.goinTriggered) {
          // 锁定不再切走
        } else if (moving) {
          // 移动 → Run（覆盖 Greet）
          setAnim(runName, true);
        } else if (state.greetDone) {
          // 停下 → Front（Greet 演完后才允许切）
          setAnim(frontName, true);
        }
        // else: Greet 未演完且未移动，保持 Greet 自然演完

        this.state.update(delta);
        this.state.apply(this.skeleton);
        this.skeleton.update(delta);
        this.skeleton.updateWorldTransform(spine.Physics.update);
      },
      render(c) {
        resizeBacking();
        const r = c.renderer;
        const cw = canvas.width;
        const ch = canvas.height;

        // 骨架包围盒：x = [-75.42, 75.42], y = [-81, 195]
        // Go in 跳跃会向上 ~173、向右 ~102，视口按站立边界会裁切；
        // 扩大到 370x460（底边仍锚定脚底 y=-81），CSS 画布按同比例放大保持视觉尺寸不变
        const skelW = 370;
        const skelH = 460;
        const skelCx = 0;
        const skelCy = -81 + skelH / 2;

        const cAspect = cw / ch;
        const sAspect = skelW / skelH;
        let vpW, vpH;
        if (cAspect > sAspect) {
          vpH = skelH;
          vpW = skelH * cAspect;
        } else {
          vpW = skelW;
          vpH = skelW / cAspect;
        }

        const cam = r.camera;
        cam.position.x = skelCx;
        cam.position.y = skelCy;
        cam.viewportWidth = vpW;
        cam.viewportHeight = vpH;
        cam.update();

        c.gl.viewport(0, 0, cw, ch);
        c.clear(0, 0, 0, 0);
        r.begin();
        r.drawSkeleton(this.skeleton, true);
        r.end();
      },
      error(c, msg) {
        console.warn("[spine]", msg);
      },
    },
  });
})();
