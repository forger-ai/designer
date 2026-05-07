const runtimeSource = String.raw`
(() => {
  const canvas = document.querySelector(".designer-runtime-canvas");
  const stage = document.getElementById("designer-stage");
  if (!canvas || !stage) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const state = {
    width: 1,
    height: 1,
    dpr: 1,
    scene: null,
    objects: new Map(),
    children: new Map(),
    timelines: new Map(),
    handlers: new Map(),
    imageCache: new Map(),
    customRenderer: null,
    active: false,
    raf: 0,
    startedAt: performance.now(),
    frameCount: 0,
    drawnObjects: 0,
    debugReported: false
  };

  const clampDpr = (value) => Math.max(1, Math.min(3, value || window.devicePixelRatio || 1));
  const nowSeconds = () => (performance.now() - state.startedAt) / 1000;
  const asArray = (value) => Array.isArray(value) ? value : [value];
  const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const getId = (value) => value && typeof value.id === "string" ? value.id : "";
  const styleOf = (object) => object && isObject(object.style) ? object.style : {};
  const objectOpacity = (object) => number(object.opacity, 1) * number(styleOf(object).opacity, 1);
  const cloneValue = (value) => {
    if (typeof structuredClone === "function") return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  };

  function resize(nextDpr, nextWidth, nextHeight) {
    const rect = stage.getBoundingClientRect();
    const stageWidth = Number(stage.dataset.designerWidth) || 0;
    const stageHeight = Number(stage.dataset.designerHeight) || 0;
    const previewDpr = stage.dataset.designerPreview === "true" ? 1 : undefined;
    state.dpr = clampDpr(nextDpr || previewDpr);
    state.width = Math.max(1, Math.round(nextWidth || stageWidth || rect.width));
    state.height = Math.max(1, Math.round(nextHeight || stageHeight || rect.height));
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.opacity = "1";
    canvas.style.visibility = "visible";
    canvas.style.position = "absolute";
    canvas.style.left = "0";
    canvas.style.top = "0";
    canvas.style.zIndex = "10";
    canvas.width = Math.max(1, Math.floor(state.width * state.dpr));
    canvas.height = Math.max(1, Math.floor(state.height * state.dpr));
    canvas.dataset.designerDpr = String(state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  }

  function ease(name, t) {
    if (name === "linear") return t;
    if (name === "easeIn") return t * t;
    if (name === "easeOut") return 1 - Math.pow(1 - t, 2);
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function parseHex(value) {
    if (typeof value !== "string") return null;
    const hex = value.trim();
    if (/^#[0-9a-f]{6}$/i.test(hex)) {
      return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    }
    return null;
  }

  function mix(from, to, amount) {
    if (typeof from === "number" && typeof to === "number") return from + (to - from) * amount;
    const a = parseHex(from);
    const b = parseHex(to);
    if (a && b) {
      const r = Math.round(a[0] + (b[0] - a[0]) * amount);
      const g = Math.round(a[1] + (b[1] - a[1]) * amount);
      const bl = Math.round(a[2] + (b[2] - a[2]) * amount);
      return "rgb(" + r + ", " + g + ", " + bl + ")";
    }
    return amount < 1 ? from : to;
  }

  function getPath(target, path) {
    return String(path || "").split(".").reduce((current, key) => current == null ? undefined : current[key], target);
  }

  function setPath(target, path, value) {
    const parts = String(path || "").split(".").filter(Boolean);
    if (!parts.length) return;
    let current = target;
    for (const part of parts.slice(0, -1)) {
      if (!isObject(current[part])) current[part] = {};
      current = current[part];
    }
    current[parts[parts.length - 1]] = value;
  }

  function emit(name, detail) {
    const handlers = state.handlers.get(name) || [];
    for (const handler of handlers) {
      try { handler(detail); } catch (error) { console.error(error); }
    }
    for (const event of state.scene?.events || []) {
      if (event.on !== name) continue;
      if (event.play) for (const id of asArray(event.play)) play(id);
      if (event.pause) for (const id of asArray(event.pause)) pause(id);
      if (event.stop) for (const id of asArray(event.stop)) stop(id);
      if (event.restart) for (const id of asArray(event.restart)) restart(id);
      if (event.set) {
        const object = state.objects.get(event.set.target);
        if (object) setPath(object, event.set.property, event.set.value);
      }
    }
  }

  function adaptLegacyItems(scene) {
    if (!Array.isArray(scene?.items) || Array.isArray(scene?.objects)) return scene;
    return {
      ...scene,
      objects: scene.items.map((item, index) => {
        const style = {
          fill: item.fill,
          stroke: item.stroke,
          strokeWidth: item.lineWidth,
          opacity: item.opacity,
          fontSize: item.fontSize,
          fontWeight: item.fontWeight,
          fontFamily: item.fontFamily,
          align: item.align,
          baseline: item.baseline
        };
        return {
          id: item.id || "legacy-" + index,
          type: item.type,
          x: item.x,
          y: item.y,
          x2: item.x2,
          y2: item.y2,
          width: item.width,
          height: item.height,
          radius: item.radius,
          rotation: item.rotation,
          scale: item.scale,
          opacity: item.opacity,
          text: item.text,
          src: item.src,
          asset: item.asset,
          fit: item.fit,
          style
        };
      }),
      timelines: [{
        id: "legacy",
        autoplay: true,
        loop: true,
        tracks: scene.items.flatMap((item, index) => {
          const id = item.id || "legacy-" + index;
          return Object.entries(item)
            .filter(([, value]) => isObject(value) && "from" in value && "to" in value)
            .map(([property, value]) => ({
              id: id + "-" + property,
              target: id,
              property,
              from: value.from,
              to: value.to,
              duration: value.duration,
              delay: value.delay,
              loop: value.loop,
              alternate: value.alternate,
              easing: value.easing
            }));
        })
      }]
    };
  }

  function setScene(nextScene) {
    const scene = adaptLegacyItems(nextScene || {});
    state.scene = scene;
    state.customRenderer = null;
    resetObjectsFromScene();
    resetTimelinesFromScene();
    state.active = true;
    console.info("[Designer animation] setScene", {
      width: state.width,
      height: state.height,
      objects: state.objects.size,
      timelines: state.timelines.size
    });
    start();
  }

  function resetObjectsFromScene() {
    state.objects = new Map();
    state.children = new Map();
    state.imageCache = new Map();
    for (const object of state.scene?.objects || []) {
      if (!getId(object)) continue;
      state.objects.set(object.id, cloneValue(object));
    }
    for (const object of state.objects.values()) {
      if (!object.parent) continue;
      if (!state.children.has(object.parent)) state.children.set(object.parent, []);
      state.children.get(object.parent).push(object.id);
    }
  }

  function resetTimelinesFromScene() {
    state.timelines = new Map();
    for (const timeline of state.scene?.timelines || []) {
      state.timelines.set(timeline.id, {
        ...timeline,
        active: timeline.autoplay !== false,
        startedAt: nowSeconds(),
        pausedAt: 0,
        emittedStart: false,
        trackState: new Map()
      });
    }
  }

  function play(id) {
    const timeline = state.timelines.get(id);
    if (!timeline) return;
    timeline.active = true;
    timeline.startedAt = nowSeconds() - (timeline.pausedAt || 0);
    timeline.pausedAt = 0;
    timeline.emittedStart = false;
  }

  function pause(id) {
    const timeline = state.timelines.get(id);
    if (!timeline) return;
    timeline.pausedAt = Math.max(0, nowSeconds() - timeline.startedAt);
    timeline.active = false;
  }

  function stop(id) {
    const timeline = state.timelines.get(id);
    if (!timeline) return;
    timeline.active = false;
    timeline.startedAt = nowSeconds();
    timeline.pausedAt = 0;
    timeline.emittedStart = false;
    timeline.trackState = new Map();
  }

  function restart(id) {
    const timeline = state.timelines.get(id);
    if (!timeline) return;
    timeline.active = true;
    timeline.startedAt = nowSeconds();
    timeline.pausedAt = 0;
    timeline.emittedStart = false;
    timeline.trackState = new Map();
  }

  function keyframeValue(track, progress) {
    const frames = [...(track.keyframes || [])].sort((a, b) => a.at - b.at);
    if (!frames.length) return undefined;
    if (progress <= frames[0].at) return frames[0].value;
    for (let index = 0; index < frames.length - 1; index += 1) {
      const left = frames[index];
      const right = frames[index + 1];
      if (progress <= right.at) {
        const span = Math.max(0.0001, right.at - left.at);
        return mix(left.value, right.value, (progress - left.at) / span);
      }
    }
    return frames[frames.length - 1].value;
  }

  function localTransform(object) {
    const radians = (number(object?.rotation) * Math.PI) / 180;
    const scaleX = number(object?.scaleX, number(object?.scale, 1));
    const scaleY = number(object?.scaleY, number(object?.scale, 1));
    return { x: number(object?.x), y: number(object?.y), radians, scaleX, scaleY };
  }

  function transformPoint(point, transform) {
    const x = point[0] * transform.scaleX;
    const y = point[1] * transform.scaleY;
    const cos = Math.cos(transform.radians);
    const sin = Math.sin(transform.radians);
    return [x * cos - y * sin + transform.x, x * sin + y * cos + transform.y];
  }

  function worldPosition(id) {
    const object = state.objects.get(id);
    if (!object) return [0, 0];
    const point = [0, 0];
    const chain = [];
    let current = object;
    while (current) {
      chain.unshift(current);
      current = current.parent ? state.objects.get(current.parent) : null;
    }
    return chain.reduce((currentPoint, item) => transformPoint(currentPoint, localTransform(item)), point);
  }

  function motionPoint(track, progress) {
    const path = track.motionPath || {};
    let points = path.points;
    if ((!points || points.length < 2) && path.from && path.to) {
      points = [worldPosition(path.from), worldPosition(path.to)];
    }
    if (!points || points.length === 0) return null;
    if (points.length === 1) return points[0];
    const scaled = Math.max(0, Math.min(0.999999, progress)) * (points.length - 1);
    const index = Math.floor(scaled);
    const local = scaled - index;
    const from = points[index];
    const to = points[index + 1];
    return [mix(number(from[0]), number(to[0]), local), mix(number(from[1]), number(to[1]), local)];
  }

  function applyTrack(track, timelineTime) {
    const object = state.objects.get(track.target);
    if (!object) return;
    const duration = Math.max(0.001, number(track.duration, 1));
    const delay = number(track.delay, 0);
    const raw = (timelineTime - delay) / duration;
    const trackKey = track.id || track.target + "-" + (track.property || "track");
    const timeline = [...state.timelines.values()].find((candidate) => candidate.tracks.includes(track));
    const trackState = timeline?.trackState.get(trackKey) || { started: false, loops: 0, ended: false, fromValues: {} };
    if (raw < 0) return;
    if (!trackState.started) {
      trackState.started = true;
      if (isObject(track.to) && !Array.isArray(track.to)) {
        for (const path of Object.keys(track.to)) trackState.fromValues[path] = getPath(object, path);
      } else if (track.property) {
        trackState.fromValues[track.property] = getPath(object, track.property);
      }
      emit(trackKey + ".start", { track, object });
    }
    const loopIndex = Math.floor(raw);
    if (track.loop && loopIndex > trackState.loops) {
      trackState.loops = loopIndex;
      emit(trackKey + ".loop", { track, object, loop: loopIndex });
    }
    if (!track.loop && raw >= 1 && !trackState.ended) {
      trackState.ended = true;
      emit(trackKey + ".end", { track, object });
    }
    timeline?.trackState.set(trackKey, trackState);
    let progress = track.loop ? raw - Math.floor(raw) : Math.max(0, Math.min(1, raw));
    if (track.alternate && Math.floor(raw) % 2 === 1) progress = 1 - progress;
    progress = ease(track.easing, progress);
    const point = motionPoint(track, progress);
    if (point) {
      object.x = point[0];
      object.y = point[1];
    }
    if (track.keyframes) {
      setPath(object, track.property, keyframeValue(track, progress));
    } else if (isObject(track.to) && !Array.isArray(track.to)) {
      for (const [path, to] of Object.entries(track.to)) {
        const from = track.from && isObject(track.from) ? track.from[path] : trackState.fromValues[path];
        setPath(object, path, mix(from, to, progress));
      }
    } else if (track.property) {
      const from = track.from !== undefined ? track.from : trackState.fromValues[track.property];
      setPath(object, track.property, mix(from, track.to, progress));
    }
  }

  function applyTimelines(time) {
    for (const timeline of state.timelines.values()) {
      if (!timeline.active) continue;
      if (!timeline.emittedStart) {
        timeline.emittedStart = true;
        emit(timeline.id + ".start", { timeline });
      }
      const local = time - timeline.startedAt;
      let maxDuration = 0;
      for (const track of timeline.tracks || []) {
        maxDuration = Math.max(maxDuration, number(track.delay, 0) + number(track.duration, 0));
        applyTrack(track, local);
      }
      if (!timeline.loop && maxDuration > 0 && local >= maxDuration) {
        timeline.active = false;
        emit(timeline.id + ".end", { timeline });
      } else if (timeline.loop && maxDuration > 0 && local >= maxDuration) {
        timeline.startedAt = time;
        timeline.trackState = new Map();
        emit(timeline.id + ".loop", { timeline });
      }
    }
  }

  function applyVisualStyle(object) {
    const style = styleOf(object);
    ctx.globalAlpha *= number(style.opacity, 1);
    if (style.blur) ctx.filter = "blur(" + number(style.blur) + "px)";
    const glow = style.glow;
    const shadow = style.shadow;
    if (glow) {
      ctx.shadowColor = glow.color || style.fill || "#fff";
      ctx.shadowBlur = number(glow.blur, 0);
      ctx.globalAlpha *= number(glow.alpha, 1);
    } else if (shadow) {
      ctx.shadowColor = shadow.color || "#000";
      ctx.shadowBlur = number(shadow.blur, 0);
      ctx.shadowOffsetX = number(shadow.offsetX, 0);
      ctx.shadowOffsetY = number(shadow.offsetY, 0);
      ctx.globalAlpha *= number(shadow.alpha, 1);
    }
    ctx.fillStyle = style.fill || "transparent";
    ctx.strokeStyle = style.stroke || "transparent";
    ctx.lineWidth = number(style.strokeWidth, 1);
  }

  function imageFor(object) {
    const src = object.asset || object.src;
    if (!src) return null;
    const cached = state.imageCache.get(src);
    if (cached) return cached.complete ? cached : null;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = src;
    state.imageCache.set(src, image);
    return null;
  }

  function drawObjectShape(object) {
    const style = styleOf(object);
    if (object.type === "circle") {
      ctx.beginPath();
      ctx.arc(0, 0, number(object.radius, 24), 0, Math.PI * 2);
      if (style.fill) ctx.fill();
      if (style.stroke) ctx.stroke();
    } else if (object.type === "rect") {
      const w = number(object.width, 80);
      const h = number(object.height, 80);
      const r = number(object.radius, 0);
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(-w / 2, -h / 2, w, h, r);
      } else {
        ctx.rect(-w / 2, -h / 2, w, h);
      }
      if (style.fill) ctx.fill();
      if (style.stroke) ctx.stroke();
    } else if (object.type === "line") {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(number(object.x2, 100) - number(object.x), number(object.y2, 100) - number(object.y));
      ctx.stroke();
    } else if (object.type === "text") {
      ctx.font = [
        style.fontWeight || 700,
        number(style.fontSize, 48) + "px",
        style.fontFamily || "Inter, system-ui, sans-serif"
      ].join(" ");
      ctx.textAlign = style.align || "left";
      ctx.textBaseline = style.baseline || "alphabetic";
      if (style.fill) ctx.fillText(String(object.text || ""), 0, 0);
      if (style.stroke) ctx.strokeText(String(object.text || ""), 0, 0);
    } else if (object.type === "image") {
      const image = imageFor(object);
      if (!image) return;
      const w = number(object.width, image.naturalWidth || 100);
      const h = number(object.height, image.naturalHeight || 100);
      const fit = object.fit || "contain";
      if (fit === "fill") {
        ctx.drawImage(image, -w / 2, -h / 2, w, h);
        return;
      }
      const scale = fit === "cover" ? Math.max(w / image.naturalWidth, h / image.naturalHeight) : Math.min(w / image.naturalWidth, h / image.naturalHeight);
      const sw = image.naturalWidth * scale;
      const sh = image.naturalHeight * scale;
      ctx.drawImage(image, -sw / 2, -sh / 2, sw, sh);
    }
  }

  function drawObject(object) {
    if (!object || object.visible === false) return;
    ctx.save();
    ctx.translate(number(object.x), number(object.y));
    ctx.rotate((number(object.rotation) * Math.PI) / 180);
    ctx.scale(number(object.scaleX, number(object.scale, 1)), number(object.scaleY, number(object.scale, 1)));
    ctx.globalAlpha *= objectOpacity(object);
    applyVisualStyle(object);
    if (object.type !== "group") {
      drawObjectShape(object);
      state.drawnObjects += 1;
    }
    for (const childId of state.children.get(object.id) || []) drawObject(state.objects.get(childId));
    ctx.restore();
  }

  function pixelAt(logicalX, logicalY) {
    const x = Math.max(0, Math.min(canvas.width - 1, Math.round(logicalX * state.dpr)));
    const y = Math.max(0, Math.min(canvas.height - 1, Math.round(logicalY * state.dpr)));
    const data = ctx.getImageData(x, y, 1, 1).data;
    return [data[0], data[1], data[2], data[3]].join(",");
  }

  function sampleCanvas() {
    const background = pixelAt(0, 0);
    const points = [
      { name: "title", x: 140, y: 205 },
      { name: "subtitle", x: 140, y: 300 },
      { name: "network-top", x: 600, y: 760 },
      { name: "network-center", x: 600, y: 1100 },
      { name: "network-bottom", x: 600, y: 1450 },
      { name: "right-edge", x: 950, y: 1100 }
    ].map((point) => ({ ...point, pixel: pixelAt(point.x, point.y) }));
    const hits = [];
    const columns = 16;
    const rows = 16;
    for (let row = 0; row <= rows; row += 1) {
      for (let column = 0; column <= columns; column += 1) {
        const x = (state.width * column) / columns;
        const y = (state.height * row) / rows;
        const pixel = pixelAt(x, y);
        if (pixel !== background) hits.push({ x: Math.round(x), y: Math.round(y), pixel });
        if (hits.length >= 12) break;
      }
      if (hits.length >= 12) break;
    }
    return { background, points, nonBackgroundHits: hits };
  }

  function draw(time) {
    try {
      state.frameCount += 1;
      state.drawnObjects = 0;
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      ctx.clearRect(0, 0, state.width, state.height);
      if (state.customRenderer) {
        state.customRenderer({ ctx, canvas, width: state.width, height: state.height, dpr: state.dpr, time, elapsed: time });
      } else if (state.scene) {
        if (state.scene.background) {
          ctx.fillStyle = state.scene.background;
          ctx.fillRect(0, 0, state.width, state.height);
        }
        applyTimelines(time);
        for (const object of state.objects.values()) {
          if (!object.parent) drawObject(object);
        }
      }
      if (!state.debugReported && state.frameCount >= 3) {
        state.debugReported = true;
        console.info("[Designer animation] frame", {
          frame: state.frameCount,
          drawnObjects: state.drawnObjects,
          canvasWidth: canvas.width,
          canvasHeight: canvas.height,
          cssWidth: canvas.style.width,
          cssHeight: canvas.style.height,
          sample: sampleCanvas()
        });
      }
    } catch (error) {
      console.error("[Designer animation] draw failed", error);
      stopFrame();
    }
  }

  function frame() {
    draw(nowSeconds());
    state.raf = requestAnimationFrame(frame);
  }

  function start() {
    cancelAnimationFrame(state.raf);
    state.startedAt = performance.now();
    state.raf = requestAnimationFrame(frame);
  }

  function stopFrame() {
    cancelAnimationFrame(state.raf);
  }

  function renderAt(time) {
    cancelAnimationFrame(state.raf);
    if (state.scene && !state.customRenderer) {
      resetObjectsFromScene();
      resetTimelinesFromScene();
      for (const timeline of state.timelines.values()) {
        timeline.startedAt = 0;
        timeline.emittedStart = true;
      }
    }
    draw(Math.max(0, number(time, 0)));
  }

  function renderFrame(renderer) {
    state.customRenderer = renderer;
    state.scene = null;
    state.active = true;
    start();
  }

  function on(name, handler) {
    if (!state.handlers.has(name)) state.handlers.set(name, []);
    state.handlers.get(name).push(handler);
    return () => {
      state.handlers.set(name, (state.handlers.get(name) || []).filter((item) => item !== handler));
    };
  }

  resize();
  window.addEventListener("resize", () => resize());
  window.designerAnimationCanvas = canvas;
  window.designerAnimationContext = ctx;
  console.info("[Designer animation] runtime ready", { width: state.width, height: state.height, dpr: state.dpr });
  window.designerAnimation = {
    canvas,
    context: ctx,
    setScene,
    renderFrame,
    play,
    pause,
    stop: stop,
    restart,
    on,
    start,
    stopFrame,
    renderAt,
    resize,
    get active() { return state.active; },
    get width() { return state.width; },
    get height() { return state.height; },
    get dpr() { return state.dpr; }
  };
})();
`;

export function animationRuntimeScript() {
  return runtimeSource;
}
