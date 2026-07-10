// modal 里的 spine 小猫：跑 Front idle 循环，复用 assets/spine/skeleton 资源
(() => {
  const canvas = document.getElementById("cartFocusCat");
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

  let skeleton = null;
  let animState = null;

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
        skeleton = new spine.Skeleton(data);
        const stateData = new spine.AnimationStateData(data);
        stateData.defaultMix = 0.2;
        animState = new spine.AnimationState(stateData);

        const names = data.animations.map((a) => a.name);
        const front =
          names.find((n) => /^front$/i.test(n)) ||
          names.find((n) => /idle|stand|front/i.test(n)) ||
          names[0];
        animState.setAnimation(0, front, true);
      },
      update(c, delta) {
        if (!animState || !skeleton) return;
        animState.update(delta);
        animState.apply(skeleton);
        skeleton.update(delta);
        skeleton.updateWorldTransform(spine.Physics.update);
      },
      render(c) {
        if (!skeleton) return;
        resizeBacking();
        const r = c.renderer;
        const cw = canvas.width;
        const ch = canvas.height;

        // 用 cat-spine.js 同样的骨架边界（保证两个 canvas 渲染比例一致）
        const skelW = 150.84;
        const skelH = 276;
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
        r.drawSkeleton(skeleton, true);
        r.end();
      },
      error(c, msg) {
        console.warn("[modal-cat-spine]", msg);
      },
    },
  });
})();
