// Regression suite for the UIDirector runtime (src/runtime/instance.js).
//
// Runs the real instance class against a small fake of the Construct runtime: layers, world
// instances with scene-graph propagation, behaviours, and a deterministic clock. It covers the
// transition bugs fixed in v1.3.0.x so they cannot quietly come back.
//
// Run: npm test   (or: node tests/runtime.test.mjs). Exits non-zero on any failure.

import createInstanceClass from "../src/runtime/instance.js";
import { getUIHub } from "../src/runtime/uiHub.js";
import canGoBack from "../src/aces/Navigation/c.CanGoBack.js";
import lastChangedLayer from "../src/aces/Transitions/e.LastChangedLayer.js";
import lastChangedState from "../src/aces/Transitions/e.LastChangedState.js";

// ── Fake Construct environment ─────────────────────────────────────────────────────

globalThis.self = globalThis;
globalThis.C3 = { Plugins: { salmanshh_uidirector: { Cnds: new Proxy({}, { get: () => () => true }) } } };

// The plugin times UI transitions with performance.now(); drive it deterministically.
let clock = 0;
Object.defineProperty(globalThis, "performance", { value: { now: () => clock }, configurable: true, writable: true });
const FRAME = 1000 / 60;

function mkLayer(name, subs = []) {
  const l = {
    name, isVisible: true, isInteractive: true, opacity: 1, scrollX: 320, scrollY: 200, parentLayer: null, _subs: subs,
    subLayers() { return this._subs[Symbol.iterator](); },
    allSubLayers() { const o = []; (function w(ls) { ls.forEach((x) => { o.push(x); w(x._subs); }); })(this._subs); return o[Symbol.iterator](); },
    getLayer(k) { return this._subs.find((x) => x.name === k) ?? null; },
  };
  for (const s of subs) s.parentLayer = l;
  return l;
}

let uid = 1;
// A world instance. Writing a parent's x/y propagates the delta to children that opted in,
// the way Construct's scene graph does.
function mkInst(layer, x, name, behaviors, { y = 200, w = 40, h = 40 } = {}) {
  return {
    uid: uid++, layer, width: w, height: h, opacity: 1, collisionsEnabled: true, timeScale: 1,
    objectType: { name }, behaviors, _x: x, _y: y, _parent: null, _children: [], _opts: null,
    getParent() { return this._parent; },
    *parents() { let p = this._parent; while (p) { yield p; p = p._parent; } },
    getHierarchyOpts() { return this._opts; },
    addChild(c, o) { c._parent = this; c._opts = o; this._children.push(c); },
    get x() { return this._x; },
    set x(v) { const d = v - this._x; this._x = v; for (const c of this._children) if (c._opts?.transformX) c.x = c.x + d; },
    get y() { return this._y; },
    set y(v) { const d = v - this._y; this._y = v; for (const c of this._children) if (c._opts?.transformY) c.y = c.y + d; },
  };
}

function world({ props, layers, instances, onSweep }) {
  const flat = [];
  (function w(ls) { ls.forEach((l) => { flat.push(l); w(l._subs); }); })(layers);
  const runtime = {
    dt: 1 / 60, timeScale: 1,
    // Live view of `instances`, so tests can spawn objects mid-transition.
    objects: new Proxy({}, {
      ownKeys: () => instances.map((_, i) => `T${i}`),
      getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
      get: (_, k) => {
        const i = instances[Number(String(k).slice(1))];
        return i && { getAllInstances: () => { onSweep?.(); return [i]; } };
      },
    }),
    getInstanceByUid: (u) => instances.find((i) => i.uid === u) ?? null,
    getViewportSize: () => [640, 400],
    layout: { name: "L1", width: 640, height: 400, getAllLayers: () => flat, getLayer: (n) => flat.find((l) => l.name === n) ?? null, moveLayerToIndex: () => {} },
    _listeners: {},
    addEventListener(ev, cb) { (this._listeners[ev] ??= []).push(cb); },
  };
  class FakeBase {
    constructor() { this._ticking = false; }
    _getInitProperties() { return props; }
    _setTicking(v) { this._ticking = v; }
    _trigger() {}
    _release() {}
    get runtime() { return runtime; }
  }
  const inst = new (createInstanceClass(FakeBase))();
  inst.onCreate();
  return { inst, runtime };
}

function tick(inst, frames, each) {
  for (let f = 0; f < frames; f++) { clock += FRAME; each?.(f); if (inst._ticking) inst._tick(); }
}

// Property values: container, animType, duration, easing, anchorMode, dimLayer, dimOpacity, persist, debug.
// animType: 0 fade, 1 slideLeft, 2 slideRight, 3 slideUp, 4 slideDown, 5 none, 6 scaleDown, 7 scaleUp.
// anchorMode: 0 animate ("Move with layer"), 1 hold ("Stay in place").
const P = (anim, dur, anchor = 0) => ["!UI", anim, dur, 0, anchor, "", 0.5, false, false];

const anchorBehavior = () => ({ isEnabled: true, behaviorType: { name: "Anchor" } });

// A per-object animation behaviour following the FlourishCue contract. Starting a new animation
// replaces the pending callback, exactly like FlourishCue does.
function motionBehavior({ autoOpen = true, autoClose = true, onOpen } = {}) {
  return {
    behaviorType: { name: "Cue" }, cb: null,
    _playOpen(cb) { this.cb = cb; onOpen?.(); if (autoOpen) this.finish(); },
    _playClose(cb) { this.cb = cb; if (autoClose) this.finish(); },
    finish() { const c = this.cb; this.cb = null; c?.(); },
  };
}

// ── Test runner ────────────────────────────────────────────────────────────────────

const tests = [];
const test = (name, fn) => tests.push({ name, fn });
function assert(cond, msg) { if (!cond) throw new Error(msg); }

// ── Baseline ───────────────────────────────────────────────────────────────────────

test("every animation type displaces its objects and lands them on their authored transform", () => {
  for (let t = 0; t < 8; t++) {
    const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
    const btn = mkInst(L, 300, "Btn");
    const { inst } = world({ props: P(t, 300), layers: [root], instances: [btn] });
    inst._actTrackLayer("UI - Game", "normal", true, false);
    const before = { x: btn.x, y: btn.y, w: btn.width };
    inst._actFocusLayer("UI - Game");
    const moved = btn.x !== before.x || btn.y !== before.y || btn.width !== before.w || L.opacity !== 1;
    tick(inst, 40);
    assert(t === 5 ? !moved : moved, `type ${t} displaced=${moved}`);
    assert(btn.x === before.x && btn.y === before.y && Math.abs(btn.width - before.w) < 1e-9 && Math.abs(L.opacity - 1) < 1e-9,
      `type ${t} did not land home`);
  }
});

// ── Anchor, hierarchy and external movers ──────────────────────────────────────────

test("Anchor re-asserting every tick does not throw an anchored parent's children off-screen", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const anchor = anchorBehavior();
  const bar = mkInst(L, 0, "Bar", { Anchor: anchor });
  const trash = mkInst(L, 36, "Trash");
  bar.addChild(trash, { transformX: true, transformY: true });
  const { inst } = world({ props: P(2, 1000, 0), layers: [root], instances: [bar, trash] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actFocusLayer("UI - Game");
  tick(inst, 70, () => { if (anchor.isEnabled) bar.x = 0; });   // Anchor writes its home each tick
  assert(bar.x === 0 && trash.x === 36, `bar=${bar.x} trash=${trash.x}`);
  assert(anchor.isEnabled === true, "Anchor not handed back");
});

test("an instance released every transition does not drift over repeated open/close cycles", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const btn = mkInst(L, 36, "Btn");
  const { inst } = world({ props: P(1, 300), layers: [root], instances: [btn] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  for (let c = 0; c < 20; c++) {
    inst._actSetLayerState("UI - Game", "visible");
    tick(inst, 25, (f) => { if (f === 2) btn.x += 1; });          // nudged by something else
    inst._actSetLayerState("UI - Game", "hidden");
    tick(inst, 25);
  }
  assert(Math.abs(btn.x - 36) < 60, `drifted to ${btn.x}`);
});

// ── Code review round 1 ────────────────────────────────────────────────────────────

test("a screen that freezes the game (timescale 0) still finishes its own opening transition", () => {
  const L = mkLayer("Pause"); const root = mkLayer("!UI", [L]);
  const btn = mkInst(L, 300, "Btn");
  const { inst, runtime } = world({ props: P(1, 300), layers: [root], instances: [btn] });
  inst._actTrackLayer("Pause", "normal", true, false);
  inst._actSetLayerTimescale("Pause", -1, 0);
  let opened = false;
  inst.on("OnLayerOpened", () => { opened = true; });
  inst._actFocusLayer("Pause");
  runtime.dt = 0;                                                  // scaled dt is 0 while frozen
  tick(inst, 40);
  assert(runtime.timeScale === 0 && inst._animatingLayers.size === 0 && btn.x === 300 && opened, "transition froze");
});

test("a mid-transition savegame records suspended Anchors and loading hands them back", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const a = mkInst(L, 300, "Anch", { Anchor: anchorBehavior() });
  const { inst } = world({ props: P(1, 300, 0), layers: [root], instances: [a] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actFocusLayer("UI - Game");
  tick(inst, 3);
  const save = JSON.parse(JSON.stringify(inst._saveToJson()));
  assert(save.pendingSettle?.owners?.some((o) => o.key === "Anchor" && o.kind === "enabled"), "owner not recorded");

  const L2 = mkLayer("UI - Game"); const root2 = mkLayer("!UI", [L2]);
  const anchor2 = { isEnabled: false, behaviorType: { name: "Anchor" } };   // as C3 saved it
  const a2 = mkInst(L2, 300, "Anch", { Anchor: anchor2 }); a2.uid = a.uid;
  const { inst: inst2, runtime: rt2 } = world({ props: P(1, 300, 0), layers: [root2], instances: [a2] });
  inst2._loadFromJson(save);
  rt2._listeners.afterload?.forEach((cb) => cb());
  assert(anchor2.isEnabled === true, "Anchor still disabled after load");
});

test("closing: objects stay at the closed pose until per-object animations finish and the layer hides", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const motion = motionBehavior({ autoClose: false });
  const host = mkInst(L, 100, "Host", { Cue: motion });
  const plain = mkInst(L, 300, "Plain");
  const { inst } = world({ props: P(1, 300), layers: [root], instances: [host, plain] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actSetLayerState("UI - Game", "visible"); tick(inst, 40);
  inst._actSetLayerState("UI - Game", "hidden"); tick(inst, 40);
  assert(L.isVisible === true && plain.x !== 300, "objects popped back while the layer was visible");
  motion.finish();
  assert(L.isVisible === false && plain.x === 300, "not hidden / not reset after motions finished");
});

test("each transition captures the current layer opacity, respecting changes made in between", () => {
  const sub = mkLayer("Sub"); const L = mkLayer("UI - Game", [sub]); const root = mkLayer("!UI", [L]);
  const btn = mkInst(sub, 300, "Btn");
  const { inst } = world({ props: P(0, 200), layers: [root], instances: [btn] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actSetLayerState("UI - Game", "visible"); tick(inst, 30);
  sub.opacity = 0.5;
  inst._actSetLayerState("UI - Game", "visible"); tick(inst, 30);
  assert(Math.abs(sub.opacity - 0.5) < 1e-9, `opacity ${sub.opacity}`);
});

test("a position owner exposing only _setPositionOwnership is suspended, not just animated", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const owner = { isEnabled: true, behaviorType: { name: "VirtualCursor" }, active: true,
                  _setPositionOwnership(v) { this.active = !!v; } };
  const cur = mkInst(L, 300, "Cursor", { VirtualCursor: owner });
  const { inst } = world({ props: P(1, 300), layers: [root], instances: [cur] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actFocusLayer("UI - Game");
  assert(owner.active === false, "not suspended");
  tick(inst, 40);
  assert(owner.active === true && cur.x === 300, "not resumed / not home");
});

test("nested tracked layers keep Anchor suspended until the last transition ends", () => {
  const inner = mkLayer("Inner"); const outer = mkLayer("Outer", [inner]); const root = mkLayer("!UI", [outer]);
  const anchor = anchorBehavior();
  const a = mkInst(inner, 300, "Anch", { Anchor: anchor });
  const { inst } = world({ props: P(1, 200, 0), layers: [root], instances: [a] });
  inst._actTrackLayer("Outer", "normal", true, false);
  inst._actTrackLayer("Inner", "normal", true, false);
  inst._actSetLayerAnimation("Inner", "slideLeft", 800, "linear");
  inst._actSetLayerState("Outer", "visible");
  tick(inst, 2);
  inst._actSetLayerState("Inner", "visible");
  let early = false;
  tick(inst, 70, () => { if (inst._animatingLayers.has("Inner") && anchor.isEnabled) early = true; });
  assert(!early && anchor.isEnabled === true, "Anchor re-enabled mid inner transition");
});

test("a fade does not carry pins over from an earlier slide", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const btn = mkInst(L, 300, "Btn");
  const { inst } = world({ props: P(1, 200), layers: [root], instances: [btn] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actSetLayerState("UI - Game", "visible"); tick(inst, 3);
  const entry = inst._getEntry("UI - Game");
  entry.animPinned.set(btn, { uid: btn.uid });
  tick(inst, 30);
  inst._actSetLayerAnimation("UI - Game", "fade", 200, "linear");
  inst._actSetLayerState("UI - Game", "visible");
  assert(entry.animPinned === null, "pins survived into a fade");
});

test("untracking a layer mid-motion stops its barrier from firing triggers or changing it", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const motion = motionBehavior({ autoOpen: false });
  const host = mkInst(L, 100, "Host", { Cue: motion });
  const { inst } = world({ props: P(0, 200), layers: [root], instances: [host] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actFocusLayer("UI - Game");
  tick(inst, 20);
  inst._actUntrackLayer("UI - Game");
  let opened = false;
  inst.on("OnLayerOpened", () => { opened = true; });
  L.isInteractive = false;
  motion.finish();
  assert(!opened && L.isInteractive === false, "barrier fired for an untracked layer");
});

test("the Anchored Objects fallback matches the declared default (hold)", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const { inst } = world({ props: ["!UI", 0, 200, 0, undefined, "", 0.5, false, false], layers: [root], instances: [] });
  assert(inst._getProperty("anchorMode") === "hold", inst._getProperty("anchorMode"));
});

test("a transition start sweeps the project's objects once", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const btn = mkInst(L, 300, "Btn");
  let sweeps = 0;
  const { inst } = world({ props: P(1, 200), layers: [root], instances: [btn], onSweep: () => sweeps++ });
  inst._actTrackLayer("UI - Game", "normal", true, true);          // collision sync: 4th consumer
  sweeps = 0;
  inst._actFocusLayer("UI - Game");
  assert(sweeps === 1, `swept ${sweeps} times`);
});

// ── Code review round 2 ────────────────────────────────────────────────────────────

test("a transition starting while the motion watchdog waits does not jump in its first frame", () => {
  const A = mkLayer("A"); const B = mkLayer("B"); const root = mkLayer("!UI", [A, B]);
  const stuck = motionBehavior({ autoOpen: false });
  const host = mkInst(A, 100, "Host", { Cue: stuck });
  const anch = mkInst(A, 200, "Anch", { Anchor: anchorBehavior() });  // suspended → watchdog waits
  const btn = mkInst(B, 300, "Btn");
  const { inst } = world({ props: P(1, 300, 0), layers: [root], instances: [host, anch, btn] });
  inst._actTrackLayer("A", "normal", true, false);
  inst._actTrackLayer("B", "normal", true, false);
  inst._actSetLayerState("A", "visible");
  tick(inst, 20 + 15);                                             // tween done, then ~250 ms idle-waiting
  assert(inst._ticking && inst._animatingLayers.size === 0, "precondition: watchdog should be waiting");
  inst._actSetLayerState("B", "visible");
  tick(inst, 1);
  const progress = inst._getEntry("B").animProgress;
  assert(progress < 0.2, `first frame progressed ${progress.toFixed(2)}`);
});

test("loading a savegame mid-transition does not keep driving the replaced entry", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const btn = mkInst(L, 300, "Btn");
  const { inst } = world({ props: P(0, 300), layers: [root], instances: [btn] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actSetLayerState("UI - Game", "visible");
  tick(inst, 3);
  inst._loadFromJson(JSON.parse(JSON.stringify(inst._saveToJson())));
  assert(inst._animatingLayers.size === 0, "stale name left in _animatingLayers");
  tick(inst, 10);
  assert(L.opacity > 0.99, `layer driven to opacity ${L.opacity}`);
});

test("when the watchdog gives up on a closing transition it hides the layer before putting objects back", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const stuck = motionBehavior({ autoClose: false });
  const host = mkInst(L, 100, "Host", { Cue: stuck });
  const plain = mkInst(L, 300, "Plain");
  const anchor = anchorBehavior();
  const anch = mkInst(L, 200, "Anch", { Anchor: anchor });
  const { inst } = world({ props: P(1, 300, 0), layers: [root], instances: [host, plain, anch] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actSetLayerState("UI - Game", "visible"); tick(inst, 40);
  inst._actSetLayerState("UI - Game", "hidden");
  let poppedBackOpen = false;
  tick(inst, 700, () => {
    if (inst._animatingLayers.size === 0 && L.isVisible && plain.x === 300) poppedBackOpen = true;
  });
  assert(!poppedBackOpen, "closing layer reappeared fully open");
  assert(L.isVisible === false && inst._getEntry("UI - Game").state === "hidden", "layer never hidden");
  assert(plain.x === 300 && anchor.isEnabled === true && inst._ticking === false, "not settled after give-up");
});

test("reopening a screen mid-close does not leave a stale hidden state for Finish animation", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const motion = motionBehavior({ autoClose: false });
  const host = mkInst(L, 100, "Host", { Cue: motion });
  const { inst } = world({ props: P(1, 300), layers: [root], instances: [host] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actSetLayerState("UI - Game", "visible"); tick(inst, 40);
  inst._actSetLayerState("UI - Game", "hidden"); tick(inst, 40);   // close waiting on the motion
  inst._actSetLayerState("UI - Game", "visible"); tick(inst, 40);  // reopened; close callback dropped
  inst._actCompleteTransition("UI - Game");
  assert(L.isVisible === true && inst._getEntry("UI - Game").state === "visible", "reopened screen got hidden");
});

test("objects spawned by a per-object animation's open trigger are still animated", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const instances = [];
  let spawned = null;
  const motion = motionBehavior({ onOpen: () => { spawned = mkInst(L, 500, "Spawned"); instances.push(spawned); } });
  instances.push(mkInst(L, 100, "Host", { Cue: motion }));
  const { inst } = world({ props: P(1, 300), layers: [root], instances });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actFocusLayer("UI - Game");
  const entry = inst._getEntry("UI - Game");
  assert(spawned && entry.animBaseTransforms.has(spawned), "spawned object was not captured");
  tick(inst, 40);
  assert(spawned.x === 500, `spawned object ended at ${spawned.x}`);
});

// ── Code review round 3 ────────────────────────────────────────────────────────────

test("the motion watchdog waits in real time, so a long close is not cut short on a 240 Hz display", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const motion = motionBehavior({ autoClose: false });
  const host = mkInst(L, 100, "Host", { Cue: motion });
  const anch = mkInst(L, 200, "Anch", { Anchor: anchorBehavior() });
  const { inst } = world({ props: P(1, 300, 0), layers: [root], instances: [host, anch] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actSetLayerState("UI - Game", "visible"); tick(inst, 40);
  inst._actSetLayerState("UI - Game", "hidden");
  const at240 = (frames) => { for (let f = 0; f < frames; f++) { clock += 1000 / 240; if (inst._ticking) inst._tick(); } };
  at240(240 * 5);                                                  // 5 s: 1200 frames, well past 600
  assert(L.isVisible === true, "watchdog hid the layer while its per-object animation was still running");
  motion.finish();
  assert(L.isVisible === false, "close did not complete when the motion finished");
});

test("per-object animations are asked to run on unscaled time", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  let options = null;
  const motion = motionBehavior();
  const play = motion._playOpen;
  motion._playOpen = function (cb, opts) { options = opts; return play.call(this, cb); };
  const { inst } = world({ props: P(0, 200), layers: [root], instances: [mkInst(L, 100, "Host", { Cue: motion })] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actFocusLayer("UI - Game");
  assert(options?.unscaled === true, `options were ${JSON.stringify(options)}`);
});

test("a close started from a synchronous On layer opened keeps its pending hidden state", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const motion = motionBehavior({ autoClose: false });
  const { inst } = world({ props: P(5, 300), layers: [root], instances: [mkInst(L, 100, "Host", { Cue: motion })] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  L.isVisible = false;
  let reclosed = false;
  inst.on("OnLayerOpened", () => {
    if (reclosed) return;
    reclosed = true;
    inst._actSetLayerAnimation("UI - Game", "fade", 200, "linear");
    inst._actSetLayerState("UI - Game", "hidden");
  });
  inst._actFocusLayer("UI - Game");                                // type None: opens synchronously
  tick(inst, 30);
  motion.finish();
  assert(reclosed && L.isVisible === false && inst._getEntry("UI - Game").state === "hidden", "re-close never hid the layer");
});

test("showing a layer directly while its close waits on per-object animations disarms that close", () => {
  const L = mkLayer("UI - Game"); const root = mkLayer("!UI", [L]);
  const motion = motionBehavior({ autoClose: false });
  const plain = mkInst(L, 300, "Plain");
  const anchor = anchorBehavior();
  const { inst } = world({ props: P(1, 300, 0), layers: [root],
    instances: [mkInst(L, 100, "Host", { Cue: motion }), plain, mkInst(L, 200, "Anch", { Anchor: anchor })] });
  inst._actTrackLayer("UI - Game", "normal", true, false);
  inst._actSetLayerState("UI - Game", "visible"); tick(inst, 40);
  inst._actSetLayerState("UI - Game", "hidden"); tick(inst, 40);   // tween done, held at closed pose
  inst._actSetLayerAnimation("UI - Game", "none", 0, "linear");
  inst._actSetLayerState("UI - Game", "visible");
  assert(L.isVisible === true && plain.x === 300 && anchor.isEnabled === true, "objects not put back on direct show");
  motion.finish();                                                 // the old close's motion reports late
  assert(L.isVisible === true && inst._getEntry("UI - Game").state === "visible", "stale close hid the layer");
});

// ── Shared UI hub: stack publishing (v1.4.0.0) ─────────────────────────────────────

const HUB_KEY = "__salmanshh_ui_hub__";

// A tracked UI: screens A, B, C and popups P, Q, all inside the "!UI" container. Every case
// starts from a fresh hub (the runner also clears it) and records what is emitted after setup.
function hubWorld(anim = 5, dur = 200) {
  delete globalThis[HUB_KEY];
  const names = ["A", "B", "C", "P", "Q"];
  const layers = Object.fromEntries(names.map((n) => [n, mkLayer(n)]));
  const root = mkLayer("!UI", names.map((n) => layers[n]));
  const w = world({ props: P(anim, dur), layers: [root], instances: [] });
  for (const n of ["A", "B", "C"]) w.inst._actTrackLayer(n, "normal", true, false);
  for (const n of ["P", "Q"]) w.inst._actTrackLayer(n, "popup", true, false);
  const hub = getUIHub();
  const events = [];
  hub.on("stack", (s) => events.push({ topic: "stack", ...s }));
  hub.on("ready", (r) => events.push({ topic: "ready", ...r }));
  const stacks = () => events.filter((e) => e.topic === "stack");
  const readies = () => events.filter((e) => e.topic === "ready").map((e) => e.layer);
  const clear = () => { events.length = 0; };
  return { ...w, layers, hub, api: hub.getSlot("director"), events, stacks, readies, clear };
}

const popupsOf = (s) => s.popups.map((p) => `${p.name}${p.closing ? ":closing" : ""}${p.timed ? ":timed" : ""}`).join(",");

test("hub: the director slot is claimed on creation, announced with a snapshot, and cleared on release", () => {
  const hub = getUIHub();                                          // a subscriber that got there first
  const seen = [];
  const slots = [];
  hub.on("stack", (s) => seen.push(s));
  hub.on("slot:director", (api) => slots.push(api));
  const { inst } = world({ props: P(5, 0), layers: [mkLayer("!UI", [mkLayer("A")])], instances: [] });
  const api = hub.getSlot("director");
  assert(api && ["getSnapshot", "goBack", "closePopup", "screenDepth"].every((k) => typeof api[k] === "function"),
    "director API missing");
  assert(slots.length === 1 && slots[0] === api, "slot:director not announced once");
  assert(seen.length === 1 && seen[0].reason === "register" && seen[0].screens.length === 0, `register emits: ${JSON.stringify(seen)}`);
  const snap = api.getSnapshot();
  assert(JSON.stringify(Object.keys(snap)) === JSON.stringify(["screens", "popups", "layout", "reason"]) && snap.layout === "L1",
    `snapshot shape ${JSON.stringify(snap)}`);
  inst._tick();                                                    // lazy re-assert is a no-op while owner
  assert(seen.length === 1 && slots.length === 1, "re-registered while still the owner");
  hub.setSlot("director", { other: true });                        // someone else took it...
  inst._release();                                                 // ...so releasing must not clear theirs
  assert(hub.getSlot("director")?.other === true, "release cleared another owner's slot");
  hub.setSlot("director", api);
  inst._release();
  assert(hub.getSlot("director") === null, "slot not cleared on release");
});

test("hub: push emits one stack snapshot listing the screen", () => {
  const h = hubWorld();
  h.inst._actFocusLayer("A");
  const s = h.stacks();
  assert(s.length === 1, `${s.length} emits`);
  assert(JSON.stringify(s[0].screens) === '["A"]' && s[0].popups.length === 0 && s[0].layout === "L1" && s[0].reason === "push",
    JSON.stringify(s[0]));
  assert(h.api.screenDepth() === 1 && h.api.getSnapshot().screens[0] === "A", "API out of sync");
});

test("hub: push then Go back shrinks the screens with one emit each", () => {
  const h = hubWorld(0, 200);
  h.inst._actFocusLayer("A"); tick(h.inst, 30);
  h.inst._actFocusLayer("B"); tick(h.inst, 30);
  h.clear();
  h.inst._actPopFocusStack();
  assert(h.stacks().length === 1 && JSON.stringify(h.stacks()[0].screens) === '["A"]' && h.stacks()[0].reason === "back",
    JSON.stringify(h.stacks()));
  assert(h.readies().length === 0, "ready before the close finished");
  tick(h.inst, 30);                                                // close completes: nothing new to publish
  assert(h.stacks().length === 1, `${h.stacks().length} emits after the close completed`);
  assert(h.readies().join() === "A", `ready ${h.readies()}`);
});

test("hub: Replace publishes exactly one snapshot", () => {
  const h = hubWorld();
  h.inst._actFocusLayer("A");
  h.inst._actFocusLayer("B");
  h.clear();
  h.inst._actReplaceScreen("C");
  const s = h.stacks();
  assert(s.length === 1 && JSON.stringify(s[0].screens) === '["A","C"]' && s[0].reason === "replace", JSON.stringify(s));
});

test("hub: Go to first screen publishes exactly one snapshot and reports the root ready", () => {
  const h = hubWorld(0, 200);
  for (const n of ["A", "B", "C"]) { h.inst._actFocusLayer(n); tick(h.inst, 30); }
  h.clear();
  h.inst._actNavigateBackToRoot();
  const s = h.stacks();
  assert(s.length === 1 && JSON.stringify(s[0].screens) === '["A"]' && s[0].reason === "root", JSON.stringify(s));
  assert(h.events.map((e) => e.topic).join() === "stack,ready" && h.readies().join() === "A", JSON.stringify(h.events));
});

test("hub: Return to unwinds several screens with one snapshot", () => {
  const h = hubWorld();
  for (const n of ["A", "B", "C"]) h.inst._actFocusLayer(n);
  h.clear();
  h.inst._actPopFocusToLayer("A");
  const s = h.stacks();
  assert(s.length === 1 && JSON.stringify(s[0].screens) === '["A"]' && s[0].reason === "returnTo", JSON.stringify(s));
});

test("hub: Close all popups publishes one snapshot (instant and animated)", () => {
  const instant = hubWorld();
  instant.inst._actShowPopup("P"); instant.inst._actShowPopup("Q");
  instant.clear();
  instant.inst._actCloseAllPopups();
  assert(instant.stacks().length === 1 && instant.stacks()[0].popups.length === 0 && instant.stacks()[0].reason === "closeAllPopups",
    JSON.stringify(instant.stacks()));

  const h = hubWorld(0, 200);
  h.inst._actShowPopup("P"); h.inst._actShowPopup("Q"); tick(h.inst, 30);
  h.clear();
  h.inst._actCloseAllPopups();
  assert(h.stacks().length === 1 && popupsOf(h.stacks()[0]) === "P:closing,Q:closing", JSON.stringify(h.stacks()));
  tick(h.inst, 30);                                                // both closes finish in the same frame
  assert(h.stacks().length === 2 && h.stacks()[1].popups.length === 0, JSON.stringify(h.stacks()));
});

test("hub: popup show/hide reports closing, and a second close never restarts the animation", () => {
  const h = hubWorld(0, 400);
  h.inst._actShowPopup("P");
  assert(h.stacks().length === 1 && popupsOf(h.stacks()[0]) === "P" && h.stacks()[0].reason === "showPopup" &&
    h.readies().length === 0, JSON.stringify(h.events));
  tick(h.inst, 40);
  assert(h.readies().join() === "P", `ready ${h.readies()}`);
  h.clear();

  assert(h.api.closePopup("P") === true, "closePopup refused an open popup");
  assert(h.stacks().length === 1 && popupsOf(h.stacks()[0]) === "P:closing" && h.stacks()[0].reason === "hidePopup",
    JSON.stringify(h.stacks()));
  tick(h.inst, 6);
  const entry = h.inst._getEntry("P");
  const progress = entry.animProgress;
  assert(entry.animating && progress > 0, "precondition: close animating");
  let closings = 0;
  h.inst.on("OnLayerClosing", () => { closings++; });
  assert(h.api.closePopup("P") === false, "closePopup accepted an already-closing popup");
  h.inst._actHidePopup("P");                                       // the Popup "hide" action too
  h.inst._actCloseAllPopups();
  assert(closings === 0 && entry.animProgress === progress, `close restarted (closing triggers ${closings})`);
  assert(h.stacks().length === 1, `${h.stacks().length} emits`);
  tick(h.inst, 40);
  assert(h.stacks().length === 2 && h.stacks()[1].popups.length === 0 && !h.inst._popupStack.includes("P"),
    JSON.stringify(h.stacks()));
  assert(h.api.closePopup("P") === false && h.api.closePopup("Nope") === false && h.api.closePopup("A") === false,
    "closePopup on a closed / unknown / non-popup layer");
  h.inst._actShowPopup("P");                                       // reopens normally after closing
  tick(h.inst, 40);
  assert(popupsOf(h.api.getSnapshot()) === "P" && h.api.closePopup("P") === true, "could not close a reopened popup");
});

test("hub: a popup reopened from its own On popup closed is not reported as closing", () => {
  const h = hubWorld();                                            // type None: the close completes synchronously
  h.inst._actShowPopup("P");
  let reopened = false;
  h.inst.on("OnPopupClosed", () => { if (!reopened) { reopened = true; h.inst._actShowPopup("P"); } });
  h.inst._actHidePopup("P");
  assert(reopened && popupsOf(h.api.getSnapshot()) === "P", popupsOf(h.api.getSnapshot()));
  assert(h.api.closePopup("P") === true && h.api.getSnapshot().popups.length === 0, "reopened popup could not be closed");
});

test("hub: a timed popup is flagged", () => {
  const h = hubWorld();
  h.inst._actShowPopupFor("P", 60000);
  const s = h.stacks();
  assert(s.length === 1 && popupsOf(s[0]) === "P:timed" && s[0].reason === "showPopupTimed", JSON.stringify(s));
  h.inst._actHidePopup("P");                                       // also cancels the real timer
  assert(h.api.getSnapshot().popups.length === 0, "popup still open");
});

test("hub: ready fires once the opening transition has finished, after the snapshot", () => {
  const h = hubWorld(0, 200);
  h.inst._actFocusLayer("A");
  assert(h.readies().length === 0, "ready before the transition finished");
  tick(h.inst, 30);
  assert(h.readies().join() === "A" && h.stacks().length === 1, JSON.stringify(h.events));

  const instant = hubWorld();
  instant.inst._actFocusLayer("A");                                // type None completes synchronously
  assert(instant.events.map((e) => e.topic).join() === "stack,ready", JSON.stringify(instant.events));
});

test("hub: loading a savegame publishes the loaded stack once, after afterload", () => {
  const h = hubWorld();
  h.inst._actFocusLayer("A"); h.inst._actFocusLayer("B"); h.inst._actShowPopup("P");
  const save = JSON.parse(JSON.stringify(h.inst._saveToJson()));
  const h2 = hubWorld();
  h2.inst._loadFromJson(save);
  assert(h2.stacks().length === 0, "published before afterload");
  h2.runtime._listeners.afterload.forEach((cb) => cb());
  const s = h2.stacks();
  assert(s.length === 1 && JSON.stringify(s[0].screens) === '["A","B"]' && popupsOf(s[0]) === "P" && s[0].reason === "load",
    JSON.stringify(s));
});

test("hub: a new layout starting republishes the stack", () => {
  const h = hubWorld();
  h.inst._actFocusLayer("A");
  h.clear();
  h.runtime.layout.name = "L2";
  h.runtime._listeners.afteranylayoutstart.forEach((cb) => cb());
  const s = h.stacks();
  assert(s.length === 1 && s[0].layout === "L2" && s[0].reason === "layoutStart" && s[0].screens[0] === "A", JSON.stringify(s));
});

test("hub: goBack runs Go back only when there is a screen, and actions that change nothing stay quiet", () => {
  const h = hubWorld();
  assert(h.api.goBack() === false && h.stacks().length === 0, "goBack on an empty stack");
  h.inst._actSetLayerData("A", "k", 1);
  h.inst._actFocusLayer("Nope");
  h.inst._actHidePopup("Nope");
  assert(h.stacks().length === 0, "emitted for a no-op");
  h.inst._actFocusLayer("A");
  h.clear();
  assert(h.api.goBack() === true && h.api.screenDepth() === 0 && h.stacks().length === 1 && h.stacks()[0].reason === "back",
    JSON.stringify(h.stacks()));
});

test("hub: a listener calling back into the director is published in order, not recursively", () => {
  const h = hubWorld();
  h.inst._actFocusLayer("A"); h.inst._actFocusLayer("B");
  h.clear();
  let once = false;
  h.hub.on("stack", (s) => { if (!once && s.screens.length === 3) { once = true; h.api.goBack(); } });
  h.inst._actFocusLayer("C");
  const screens = h.stacks().map((s) => s.screens.join(""));
  assert(JSON.stringify(screens) === '["ABC","AB"]', JSON.stringify(screens));
});

test("hub: CanGoBack and LastChanged* behave exactly as before", () => {
  const h = hubWorld(0, 200);
  const read = () => [canGoBack.call(h.inst), lastChangedLayer.call(h.inst), lastChangedState.call(h.inst)].join("|");
  const seen = [read()];
  h.inst._actFocusLayer("A"); seen.push(read()); tick(h.inst, 30); seen.push(read());
  h.inst._actFocusLayer("B"); tick(h.inst, 30); seen.push(read());
  h.inst._actShowPopup("P"); tick(h.inst, 30); seen.push(read());
  h.inst._actHidePopup("P"); seen.push(read()); tick(h.inst, 30); seen.push(read());
  h.inst._actPopFocusStack(); seen.push(read()); tick(h.inst, 30); seen.push(read());
  h.inst._actPopFocusStack(); tick(h.inst, 30); seen.push(read());
  h.inst._actFocusLayer("A"); h.inst._actFocusLayer("B"); h.inst._actNavigateBackToRoot(); seen.push(read());
  h.inst._actReplaceScreen("C"); tick(h.inst, 30); seen.push(read());
  h.inst._actPopFocusToLayer(""); tick(h.inst, 30); seen.push(read());
  // Recorded by running this exact sequence against v1.3.1.0 (before the hub existed).
  const expected = [
    "false||", "true|A|focused", "true|A|focused", "true|B|focused", "true|P|visible", "true|P|hidden", "true|P|hidden",
    "true|B|hidden", "true|B|hidden", "false|A|hidden", "true|A|focused", "true|C|focused", "false|C|focused",
  ];
  assert(JSON.stringify(seen) === JSON.stringify(expected), `\n      got      ${JSON.stringify(seen)}\n      expected ${JSON.stringify(expected)}`);
});

// ── Savegames taken mid-transition (found by the c3cli editor tests) ────────────────

// C3 restores each layer's saved isVisible / isInteractive itself; this mimics that before
// "afterload" runs.
function loadAsC3Would(save, w, layerSnapshot) {
  w.inst._loadFromJson(save);
  for (const [layer, saved] of layerSnapshot) { layer.isVisible = saved.isVisible; layer.isInteractive = saved.isInteractive; }
  w.runtime._listeners.afterload?.forEach((cb) => cb());
  return w;
}
function twoLayerWorld(n1, n2) {
  const a = mkLayer(n1); const b = mkLayer(n2); const root = mkLayer("!UI", [a, b]);
  const w = world({ props: P(0, 300), layers: [root], instances: [] });
  return { ...w, a, b };
}

test("load: a screen saved while opening comes back focused and interactive", () => {
  const w1 = twoLayerWorld("A", "B");
  w1.inst._actTrackLayer("A", "normal", true, false);
  w1.inst._actFocusLayer("A");
  tick(w1.inst, 3); // mid-fade: A is not interactive yet
  assert(w1.a.isInteractive === false, "precondition: A non-interactive mid-open");
  const save = JSON.parse(JSON.stringify(w1.inst._saveToJson()));
  const w2 = twoLayerWorld("A", "B");
  loadAsC3Would(save, w2, [[w2.a, { isVisible: true, isInteractive: false }]]);
  assert(w2.a.isInteractive === true, "A still non-interactive after load");
  assert(w2.inst._layers.get("A").state === "focused", `state ${w2.inst._layers.get("A").state}`);
});

test("load: a screen saved while closing (Go back) leaves the one below interactive", () => {
  const w1 = twoLayerWorld("A", "B");
  w1.inst._actTrackLayer("A", "normal", true, false);
  w1.inst._actTrackLayer("B", "normal", true, false);
  w1.inst._actFocusLayer("A"); tick(w1.inst, 40);
  w1.inst._actFocusLayer("B"); tick(w1.inst, 40);
  w1.inst._actPopFocusStack(); tick(w1.inst, 3); // B mid-close, A still blocked by the modal snapshot
  const save = JSON.parse(JSON.stringify(w1.inst._saveToJson()));
  const w2 = twoLayerWorld("A", "B");
  loadAsC3Would(save, w2, [[w2.a, { isVisible: true, isInteractive: false }], [w2.b, { isVisible: true, isInteractive: false }]]);
  assert(w2.a.isInteractive === true, "A blocked after load");
  // A finished Go back puts B back in the state it had before it was pushed.
  const expected = save.layers.find((l) => l.name === "B").prevState;
  assert(w2.inst._layers.get("B").state === expected, `B state ${w2.inst._layers.get("B").state}, expected ${expected}`);
});

test("load: a popup saved while closing is removed from the popup stack", () => {
  const w1 = twoLayerWorld("S", "P");
  w1.inst._actTrackLayer("S", "normal", true, false);
  w1.inst._actTrackLayer("P", "popup", true, false);
  w1.inst._actFocusLayer("S"); tick(w1.inst, 40);
  w1.inst._actShowPopup("P"); tick(w1.inst, 40);
  w1.inst._actHidePopup("P"); tick(w1.inst, 3);
  const save = JSON.parse(JSON.stringify(w1.inst._saveToJson()));
  const w2 = twoLayerWorld("S", "P");
  loadAsC3Would(save, w2, [[w2.b, { isVisible: true, isInteractive: false }]]);
  assert(!w2.inst._popupStack.includes("P"), `popup stack ${w2.inst._popupStack}`);
  assert(w2.b.isVisible === false, "popup still visible");
});

test("load: a savegame taken with nothing animating records no pending settle", () => {
  const w1 = twoLayerWorld("A", "B");
  w1.inst._actTrackLayer("A", "normal", true, false);
  w1.inst._actFocusLayer("A"); tick(w1.inst, 40);
  const save = JSON.parse(JSON.stringify(w1.inst._saveToJson()));
  assert(!save.pendingSettle, "no pending settle expected when idle");
});

// ── Run ────────────────────────────────────────────────────────────────────────────

const quiet = console.log;
let failed = 0;
for (const { name, fn } of tests) {
  console.log = () => {};                                          // silence the plugin's own logging
  console.warn = () => {};
  delete globalThis.__salmanshh_ui_hub__;                           // every case starts with no hub
  let error = null;
  try { fn(); } catch (e) { error = e; }
  console.log = quiet;
  if (error) { failed++; console.log(`FAIL  ${name}\n      ${error.message}`); }
  else console.log(`pass  ${name}`);
}
console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
