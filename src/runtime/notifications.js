// Notifications: messages that animate in, stack up and leave by themselves.
//
// The user designs ONE notification on its own layer. Those objects are the design: they are hidden
// and moved out of reach, and every message is a set of copies of them. Copies are placed by
// absolute position each frame (home + place in the stack + animation), never by adding to where
// they are, so an interrupted animation cannot leave them in the wrong place.

// Space between two stacked notifications.
const GAP_PX = 10;
// How quickly the older ones move over (time constant of an exponential approach).
const SHIFT_MS = 70;
// Far enough that no viewport shows the design and no touch reaches it. Invisible objects still
// react to touch, so hiding it is not enough.
const PARK_PX = -100000;
// Extra distance a sliding notification travels past the edge of the screen.
const SLIDE_MARGIN_PX = 20;
const SCALE_OPACITY_MS = 300;
// Give up waiting for a companion addon's animation after this long.
const MOTION_LIMIT_MS = 10000;

// Handled on their own, or not part of how an object looks.
const SKIPPED_PROPERTIES = new Set([
  "x", "y", "width", "height", "opacity", "isVisible", "angleDegrees", "timeScale",
]);

const isPlain = (v) => v === null || ["string", "number", "boolean"].includes(typeof v);
const isCopyable = (v) => isPlain(v) || (Array.isArray(v) && v.every(isPlain));
const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Names of every property that can be read and written: text style, colour, margins and so on.
function* settableProperties(inst) {
  const seen = new Set();
  for (let p = inst; p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
    for (const [name, d] of Object.entries(Object.getOwnPropertyDescriptors(p))) {
      if (seen.has(name) || !d.get || !d.set || name.startsWith("_") || SKIPPED_PROPERTIES.has(name)) continue;
      if (name === "zElevation" && "z" in inst) continue;   // the older name of z, logs a warning
      seen.add(name);
      yield name;
    }
  }
}

// A new copy starts as the object type's default instance, which can look different from the
// design. Everything that can be read is recorded as plain data, so it also fits in a savegame.
function describe(inst) {
  const props = {};
  for (const name of settableProperties(inst)) {
    try { if (isCopyable(inst[name])) props[name] = inst[name]; } catch { /* not readable here */ }
  }
  const vars = {};
  for (const [name, value] of Object.entries(inst.instVars ?? {})) if (isPlain(value)) vars[name] = value;
  const effects = [...(inst.effects ?? [])].map((fx) => {
    const params = [];
    for (let i = 0; i < 32; i++) {
      let value;
      try { value = fx.getParameter(i); } catch { break; }
      if (value === undefined || !isCopyable(value)) break;
      params.push(value);
    }
    return { active: fx.isActive, params };
  });
  return {
    type: inst.objectType.name,
    layer: inst.layer.name,
    props, vars, effects,
    animation: typeof inst.setAnimation === "function" ? inst.animationName : null,
    tags: typeof inst.getAllTags === "function" ? [...inst.getAllTags()] : null,
    opacity: inst.opacity,
    visible: inst.isVisible !== false,
  };
}

function applyDescription(inst, d) {
  const attempt = (fn) => { try { fn(); } catch { /* this object does not take it */ } };
  if (d.animation && inst.animationName !== d.animation) attempt(() => inst.setAnimation(d.animation));
  for (const [name, value] of Object.entries(d.props)) {
    attempt(() => { if (!isSame(inst[name], value)) inst[name] = value; });
  }
  for (const [name, value] of Object.entries(d.vars)) attempt(() => { inst.instVars[name] = value; });
  [...(inst.effects ?? [])].forEach((fx, i) => {
    const saved = d.effects[i];
    if (!saved) return;
    attempt(() => { fx.isActive = saved.active; });
    saved.params.forEach((value, n) => attempt(() => fx.setParameter(n, value)));
  });
  if (d.tags && typeof inst.setAllTags === "function") attempt(() => inst.setAllTags(new Set(d.tags)));
}

export class Notifications {
  // `director` is the UIDirector instance, `entry` the layer this stack belongs to.
  constructor(director, entry) {
    this.director = director;
    this.entry = entry;
    this.parts = [];          // the design, parents before children
    this.items = [];          // the messages on screen, oldest first
    this.anchorPhase = "";    // see _tickAnchors
    this.viewportKey = "";
    this.loading = null;
  }

  get count() { return this.items.length; }

  // True while it needs a tick: something on screen, or Anchor still being measured.
  get isBusy() { return this.items.length > 0 || this.anchorPhase !== ""; }

  _isAlive(inst, uid) {
    if (!inst) return false;
    const { runtime } = this.director;
    return typeof runtime.getInstanceByUid !== "function" || runtime.getInstanceByUid(uid) === inst;
  }

  // ── The design ──────────────────────────────────────────────────────────────

  // Reads the objects on the layer as the design and hides them. Does nothing when it is already
  // known and nothing else was put on the layer. Returns false if there is nothing to copy.
  prepare() {
    const director = this.director;
    if (this.parts.some((p) => this._isAlive(p.inst, p.uid))) return true;

    const own = new Set(this.items.flatMap((item) => item.parts.map((p) => p.inst)));
    const insts = director._getAllInstancesOnLayer(this.entry.ref)
      .filter((i) => typeof i.x === "number" && typeof i.y === "number" && !own.has(i));
    if (insts.length === 0) return this.parts.length > 0;   // the design was destroyed: its data is enough

    // Creation order is drawing order, so go from back to front, but parents before children.
    const layers = new Map(insts.map((i) => [i.layer, i.layer.index ?? 0]));
    insts.sort((a, b) =>
      director._hierarchyDepth(a) - director._hierarchyDepth(b) ||
      layers.get(a.layer) - layers.get(b.layer) || (a.zIndex ?? 0) - (b.zIndex ?? 0));

    // An object that starts hidden for its own animation is measured in its open state.
    for (const inst of insts) director._selfAnimatingBehavior(inst)?._snapOpen?.();

    const anyVisible = insts.some((i) => i.isVisible !== false);
    this.parts = insts.map((inst) => {
      const parent = typeof inst.getParent === "function" ? inst.getParent() : null;
      const opts = parent && typeof inst.getHierarchyOpts === "function" ? inst.getHierarchyOpts() : null;
      const data = describe(inst);
      if (!anyVisible) data.visible = true;   // hidden in the layout only to keep it out of the way
      return {
        inst, uid: inst.uid, data,
        parent: insts.indexOf(parent),
        opts: opts ? { ...opts } : null,
        zIndex: inst.zIndex ?? 0,
        home: { x: inst.x, y: inst.y, w: inst.width, h: inst.height },
        origin: [inst.originX ?? 0.5, inst.originY ?? 0.5],
        anchored: director._hasAnchorBehavior(inst),
        base: null,
      };
    });
    this.messagePart = this._findMessagePart(insts);

    for (const part of this.parts) part.inst.isVisible = false;
    if (this.parts.some((p) => p.anchored)) {
      // Left in place for a moment, so Anchor can say where it belongs (see _tickAnchors).
      this.anchorPhase = "settle";
      director._setTicking(true);
    } else {
      this._park();
    }
    return true;
  }

  // The text object that shows the message: the one with the instance tag "message", else the first.
  _findMessagePart(insts) {
    const texts = insts.filter((i) => typeof i.text === "string");
    const tagged = texts.find((i) => typeof i.hasTag === "function" && i.hasTag("message"));
    return insts.indexOf(tagged ?? texts[0]);
  }

  _setAnchors(enabled) {
    for (const part of this.parts) {
      if (!part.anchored || !this._isAlive(part.inst, part.uid)) continue;
      for (const [key, b] of this.director._behaviorsOf(part.inst)) {
        if (key === "Anchor" || b.behaviorType?.name === "Anchor") b.isEnabled = enabled;
      }
    }
  }

  _placeDesign(where) {
    for (const part of this.parts) {
      if (!this._isAlive(part.inst, part.uid)) continue;
      const at = where(part);
      part.inst.x = at.x;
      part.inst.y = at.y;
      if (typeof at.w === "number") part.inst.width = at.w;
      if (typeof at.h === "number") part.inst.height = at.h;
    }
  }

  _park() {
    this._setAnchors(false);
    this._placeDesign((part) => ({ x: PARK_PX, y: PARK_PX, w: part.home.w, h: part.home.h }));
    this.viewportKey = this._getViewportKey();
  }

  _readHomes(assign) {
    for (const part of this.parts) {
      if (!this._isAlive(part.inst, part.uid)) continue;
      const { x, y, width: w, height: h } = part.inst;
      assign(part, { x, y, w, h });
    }
  }

  // Anchor writes its object's position every tick, and measures where the object belongs from the
  // position it has when Anchor is switched on, taken as a position in the unresized layout. So the
  // design is parked with Anchor off, and put back with Anchor on for one tick whenever the
  // window size changes:
  //   settle  - Anchor has placed the design for this window size: that is its home.
  //   measure - Anchor was switched on again at home; how far it moved gives the unresized position.
  //   update  - put at the unresized position after a resize: Anchor has placed the new home.
  _tickAnchors() {
    if (!this.parts.some((p) => p.anchored && this._isAlive(p.inst, p.uid))) {
      this.anchorPhase = "";
      return;
    }
    switch (this.anchorPhase) {
      case "settle":
        this._readHomes((part, at) => { part.home = at; });
        this._setAnchors(false);
        this._setAnchors(true);
        this.anchorPhase = "measure";
        break;
      case "measure":
        this._readHomes((part, at) => {
          const { x, y, w, h } = part.home;
          part.base = { x: 2 * x - at.x, y: 2 * y - at.y, w: 2 * w - at.w, h: 2 * h - at.h };
        });
        this._park();
        this.anchorPhase = "";
        break;
      case "update":
        this._readHomes((part, at) => { part.home = at; });
        this._park();
        this.anchorPhase = "";
        break;
      default:
        if (this.viewportKey === this._getViewportKey()) break;
        this._placeDesign((part) => part.base ?? part.home);
        this._setAnchors(true);
        this.anchorPhase = "update";
    }
  }

  // Puts the design back where it was, for a layer that is no longer managed.
  restoreDesign() {
    this._placeDesign((part) => part.base ?? part.home);
    this._setAnchors(true);
    for (const part of this.parts) {
      if (this._isAlive(part.inst, part.uid)) part.inst.isVisible = part.data.visible;
    }
    this.parts = [];
    this.anchorPhase = "";
  }

  // ── Showing ─────────────────────────────────────────────────────────────────

  show(text, seconds) {
    if (!this.prepare()) {
      this.director._warnOnce(
        `notification:${this.entry.name}`,
        `Show notification: there is nothing on the layer "${this.entry.name}" to show. ` +
        `Put the objects of one notification on it, where notifications should appear.`
      );
      return;
    }
    if (this.messagePart < 0 && text !== "") {
      this.director._warnOnce(
        `notificationtext:${this.entry.name}`,
        `Show notification: there is no Text object on the layer "${this.entry.name}" to show the message in.`
      );
    }
    const parts = this._createCopies(text);
    const item = {
      parts,
      shift: 0,
      remainingMs: seconds > 0 ? seconds * 1000 : null,
      dir: "",
      elapsedMs: 0,
      motions: 0,
      token: null,
    };
    this.items.push(item);
    this._play(item, "opening");
    this._place(item);
  }

  _createCopies(text) {
    const { runtime } = this.director;
    const copies = new Array(this.parts.length);
    // Creating an object of a container creates the others with it: use those instead of more copies.
    const spare = [];
    const order = this.parts.map((_, i) => i).sort((a, b) => this.parts[a].zIndex - this.parts[b].zIndex);
    for (const i of order) {
      const { data, home } = this.parts[i];
      const found = spare.findIndex((s) => s.objectType.name === data.type);
      let inst;
      if (found >= 0) {
        inst = spare.splice(found, 1)[0];
      } else {
        inst = runtime.objects[data.type].createInstance(data.layer, home.x, home.y);
        if (typeof inst.getOtherContainerInstances === "function") spare.push(...inst.getOtherContainerInstances());
      }
      copies[i] = { inst, uid: inst.uid, index: i };
    }

    // Parents first: linking and placing a parent moves its children.
    copies.forEach((copy, i) => {
      const { inst } = copy;
      const { data, home, parent, opts } = this.parts[i];
      applyDescription(inst, data);
      if (i === this.messagePart) inst.text = text;
      if (typeof home.w === "number") inst.width = home.w;
      if (typeof home.h === "number") inst.height = home.h;
      inst.x = home.x;
      inst.y = home.y;
      inst.opacity = data.opacity;
      inst.isVisible = data.visible;
      if (parent >= 0 && typeof copies[parent].inst.addChild === "function") {
        copies[parent].inst.addChild(inst, opts ?? { transformX: true, transformY: true, destroyWithParent: true });
      }
      for (const [key, b] of this.director._behaviorsOf(inst)) {
        if (key === "Anchor" || b.behaviorType?.name === "Anchor") b.isEnabled = false;
      }
    });
    copies.forEach((copy, i) => this._classify(copy, copies[this.parts[i].parent]));
    return copies;
  }

  // Who moves a copy. An object with its own open/close animation (Flourish Cue) keeps control of
  // it, and objects that follow such an object are carried along by Construct's hierarchy.
  _classify(copy, parentCopy) {
    const { inst } = copy;
    const cue = this.director._selfAnimatingBehavior(inst);
    const follows = !!parentCopy && this.director._followsParent(inst);
    copy.cue = cue;
    copy.isCarried = follows && (!!cue || !!parentCopy.cue || parentCopy.isCarried);
    copy.offset = null;
    if (!cue) return;
    // Its resting place was read when it was created, before it had its size and parent.
    cue._captureRestingState?.();
    copy.offset = { homeX: inst.x, homeY: inst.y, baseX: inst.x, baseY: inst.y, x: inst.x, y: inst.y };
  }

  close(item) {
    if (item.dir === "closing") return;
    item.remainingMs = null;
    this._play(item, "closing");
  }

  closeAll() {
    for (const item of [...this.items]) this.close(item);
  }

  _play(item, dir) {
    item.dir = dir;
    item.elapsedMs = 0;
    // A cue that is interrupted never reports back for the animation that was replaced.
    const token = item.token = {};
    const cues = item.parts.filter((p) => p.cue && this._isAlive(p.inst, p.uid));
    item.motions = cues.length;
    for (const { cue } of cues) {
      const done = () => { if (item.token === token) item.motions--; };
      try {
        if (dir === "opening") cue._playOpen(done, { unscaled: true });
        else cue._playClose(done, { unscaled: true });
      } catch { done(); }
    }
  }

  // Ends the animations now: open ones settle, closing ones are gone.
  finish() {
    for (const item of [...this.items]) {
      const closing = item.dir === "closing";
      item.token = null;
      item.motions = 0;
      for (const part of item.parts) if (this._isAlive(part.inst, part.uid)) part.cue?._finishAnimation?.();
      if (closing) this._remove(item);
      else item.dir = "";
    }
    this._updateShifts(Infinity);
    for (const item of this.items) this._place(item);
  }

  _remove(item) {
    const index = this.items.indexOf(item);
    if (index >= 0) this.items.splice(index, 1);
    item.token = null;
    for (const part of item.parts) if (this._isAlive(part.inst, part.uid)) part.inst.destroy();
  }

  clear() {
    for (const item of [...this.items]) this._remove(item);
  }

  // ── Every tick ──────────────────────────────────────────────────────────────

  tick(dt) {
    this._tickAnchors();
    const { duration } = this._getConfig();
    for (const item of [...this.items]) {
      // Destroying the notification in an event, to dismiss it with a tap for example, is fine.
      if (!this._isAlive(item.parts[0].inst, item.parts[0].uid)) {
        this._remove(item);
        continue;
      }
      item.elapsedMs += dt;
      if (item.remainingMs !== null && (item.remainingMs -= dt) <= 0) this.close(item);
      if (item.dir === "") continue;
      const waiting = item.motions > 0 && item.elapsedMs < MOTION_LIMIT_MS;
      if (item.elapsedMs < duration || waiting) continue;
      if (item.dir === "closing") this._remove(item);
      else item.dir = "";
    }
    this._updateShifts(dt);
    for (const item of this.items) this._place(item);
  }

  // The newest is at home and every older one is moved past the newer ones. A closing one keeps its
  // place until it is gone, then the gap closes.
  _updateShifts(dt) {
    const k = 1 - Math.exp(-dt / SHIFT_MS);
    const step = this._getBounds().height + GAP_PX;
    for (let i = this.items.length - 1, target = 0; i >= 0; i--, target += step) {
      const item = this.items[i];
      item.shift += (target - item.shift) * k;
      if (Math.abs(target - item.shift) < 0.5) item.shift = target;
    }
  }

  _getConfig() {
    const config = this.director._getAnimConfig(this.entry);
    return { ...config, duration: config.type === "none" ? 0 : Math.max(0, config.duration ?? 0) };
  }

  _getViewport() {
    const { ref } = this.entry;
    const v = typeof ref.getViewport === "function" ? ref.getViewport() : null;
    if (v) return v;
    const { width, height } = this.director.runtime.layout;
    return { left: 0, top: 0, right: width, bottom: height };
  }

  _getViewportKey() {
    const v = this._getViewport();
    return `${Math.round(v.right - v.left)}x${Math.round(v.bottom - v.top)}`;
  }

  // The box around the design at its home.
  _getBounds() {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const { home, origin } of this.parts) {
      const w = home.w ?? 0, h = home.h ?? 0;
      left = Math.min(left, home.x - w * origin[0]);
      top = Math.min(top, home.y - h * origin[1]);
      right = Math.max(right, home.x + w * (1 - origin[0]));
      bottom = Math.max(bottom, home.y + h * (1 - origin[1]));
    }
    return { left, top, right, bottom, height: bottom - top };
  }

  // Offset, size factor and opacity of an item at this moment of its animation.
  _getPose(item, bounds, viewport, shiftY) {
    const pose = { dx: 0, dy: 0, scale: 1, opacity: 1 };
    const { type, duration, easing } = this._getConfig();
    if (item.dir === "" || type === "none") return pose;
    const director = this.director;
    const t = duration > 0 ? Math.min(item.elapsedMs / duration, 1) : 1;
    const eased = director._applyEasing(t, director._easingForType(type, easing));
    const closing = item.dir === "closing";
    const away = closing ? eased : 1 - eased;   // 0 = in place, 1 = off the screen
    switch (type) {
      case "fade":
        pose.opacity = clamp01(1 - away);
        break;
      case "slideLeft":
        pose.dx = -away * (bounds.right - viewport.left + SLIDE_MARGIN_PX);
        break;
      case "slideRight":
        pose.dx = away * (viewport.right - bounds.left + SLIDE_MARGIN_PX);
        break;
      case "slideUp":
        pose.dy = -away * (bounds.bottom + shiftY - viewport.top + SLIDE_MARGIN_PX);
        break;
      case "slideDown":
        pose.dy = away * (viewport.bottom - bounds.top - shiftY + SLIDE_MARGIN_PX);
        break;
      default: {
        const { from, to } = director._getAnimValues(type, item.dir);
        pose.scale = from + (to - from) * eased;
        const o = clamp01(item.elapsedMs / Math.max(1, Math.min(duration, SCALE_OPACITY_MS)));
        pose.opacity = closing ? 1 - o : o;
      }
    }
    return pose;
  }

  _place(item) {
    const bounds = this._getBounds();
    const viewport = this._getViewport();
    // Away from the nearest edge: up from the lower half of the screen, down from the upper half.
    const up = bounds.top + bounds.bottom > viewport.top + viewport.bottom;
    const shiftY = up ? -item.shift : item.shift;
    const { dx, dy, scale, opacity } = this._getPose(item, bounds, viewport, shiftY);
    const cx = (bounds.left + bounds.right) / 2;
    const cy = (bounds.top + bounds.bottom) / 2;

    for (const part of item.parts) {
      if (!this._isAlive(part.inst, part.uid)) continue;
      const { inst } = part;
      const { home, data } = this.parts[part.index];
      if (!part.cue) inst.opacity = data.opacity * opacity;
      if (part.isCarried) continue;
      if (part.cue) {
        this._offsetCue(part, home, shiftY);
        continue;
      }
      inst.x = cx + (home.x - cx) * scale + dx;
      inst.y = cy + (home.y - cy) * scale + dy + shiftY;
      if (typeof home.w === "number") inst.width = home.w * scale;
      if (typeof home.h === "number") inst.height = home.h * scale;
    }
  }

  // A cue writes its own position while it plays and nothing while it rests or waits. Whatever it
  // wrote last is kept as the base, and the place in the stack is added on top of that.
  _offsetCue(part, home, shiftY) {
    const { inst, offset } = part;
    if (inst.x !== offset.x || inst.y !== offset.y) {
      offset.baseX = inst.x;
      offset.baseY = inst.y;
    }
    inst.x = offset.baseX + home.x - offset.homeX;
    inst.y = offset.baseY + home.y - offset.homeY + shiftY;
    offset.x = inst.x;
    offset.y = inst.y;
  }

  // ── Savegame ────────────────────────────────────────────────────────────────

  // Construct saves the objects themselves; this is which of them belong together.
  toJson() {
    return {
      parts: this.parts.map(({ inst, ...rest }) => rest),
      messagePart: this.messagePart ?? -1,
      viewportKey: this.viewportKey,
      items: this.items.filter((item) => item.dir !== "closing").map((item) => ({
        uids: item.parts.map((p) => p.uid),
        shift: item.shift,
        remainingMs: item.remainingMs,
      })),
      leaving: this.items.filter((item) => item.dir === "closing").flatMap((item) => item.parts.map((p) => p.uid)),
    };
  }

  fromJson(o) {
    this.loading = o;
  }

  // The saved objects only exist once Construct has finished loading. Messages that were leaving are
  // gone, the others are fully open.
  afterLoad() {
    const o = this.loading;
    if (!o) return;
    this.loading = null;
    const find = (uid) => this.director.runtime.getInstanceByUid(uid);
    this.parts = o.parts.map((part) => ({ ...part, inst: find(part.uid) }));
    this.messagePart = o.messagePart;
    this.viewportKey = o.viewportKey;
    this.anchorPhase = "";
    // Saved in the middle of measuring: the design is still in place, so park it with what is known.
    if (this.parts.some((p) => p.inst)) this._park();
    this.viewportKey = o.viewportKey;
    for (const uid of o.leaving) find(uid)?.destroy();
    for (const saved of o.items) {
      const parts = saved.uids.map((uid, index) => ({ inst: find(uid), uid, index }));
      if (parts.some((p) => !p.inst)) {
        for (const p of parts) p.inst?.destroy();
        continue;
      }
      for (const part of parts) {
        const { cue, offset } = this._linkLoaded(part, parts);
        part.cue = cue;
        part.offset = offset;
      }
      this.items.push({ parts, shift: saved.shift, remainingMs: saved.remainingMs, dir: "", elapsedMs: 0, motions: 0, token: null });
    }
    if (this.items.length > 0) this.director._setTicking(true);
  }

  _linkLoaded(part, parts) {
    const cue = this.director._selfAnimatingBehavior(part.inst);
    const design = this.parts[part.index];
    const parent = parts[design.parent];
    const follows = !!parent && this.director._followsParent(part.inst);
    part.isCarried = follows && (!!cue || !!parent.cue || parent.isCarried);
    if (!cue) return { cue, offset: null };
    cue._finishAnimation?.();
    const { x, y } = design.home;
    return { cue, offset: { homeX: x, homeY: y, baseX: x, baseY: y, x: part.inst.x, y: part.inst.y } };
  }
}
