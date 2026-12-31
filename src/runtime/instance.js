import { id, addonType, properties as PROPERTY_DEFS } from "../../config.caw.js";
import AddonTypeMap from "../../template/addonTypeMap.js";
import { PROPERTY_TYPE } from "../../template/enums.js";
import VERSION from "../../version.js";
import { getUIHub } from "./uiHub.js";
import { Notifications } from "./notifications.js";

// _getInitProperties() returns values BY POSITION, and layout-only rows (group headers, info
// rows, links) carry no value — so they are absent from that array and every property after a
// group header sits at a lower index than its declaration position. Hardcoding indices means a
// single added group silently shifts every value: the animation duration starts reading the
// easing index (0 → instant), Debug Mode reads past the end (undefined → no logging at all).
// Derive the mapping from the same declaration list instead, and pick whichever layout matches
// the array C3 actually handed us so this survives either SDK behaviour.
const VALUELESS_PROPERTY_TYPES = new Set([PROPERTY_TYPE.GROUP, PROPERTY_TYPE.INFO, PROPERTY_TYPE.LINK]);
const ALL_PROPERTY_IDS = PROPERTY_DEFS.map((p) => p.id);
const VALUE_PROPERTY_IDS = PROPERTY_DEFS.filter((p) => !VALUELESS_PROPERTY_TYPES.has(p.type)).map((p) => p.id);

// Keep combo mappings in one place so property parsing and ACE combo decoding stay aligned.
const ANIM_TYPE_KEYS = ["fade", "slideLeft", "slideRight", "slideUp", "slideDown", "none", "scaleDown", "scaleUp"];
const EASING_KEYS = ["linear", "easeIn", "easeOut", "easeInOut", "quadraticOut", "quarticOut", "exponentialOut", "circularOut", "backOut", "elasticOut", "bounceOut"];
const ANCHOR_MODE_KEYS = ["animate", "hold"];

// Animation tuning constants.
const SLIDE_BUFFER_PX = 100;
const SCALE_OPACITY_DURATION_MS = 300;

// These easings overshoot past 1 before settling. That reads well on scale and scroll, but
// opacity clamps at 1 — a fade with elasticOut reaches full opacity in a fraction of the
// requested duration and then sits there, which looks like no animation at all. Opacity-driven
// animations therefore substitute a non-overshoot curve.
const OVERSHOOT_EASINGS = new Set(["backOut", "elasticOut"]);
const OPACITY_EASING_FALLBACK = "quarticOut";

// Tolerance for "did something other than us move this instance". The comparison is against a
// value this plugin wrote itself from the same baseline, so with no interference the difference
// is float noise, not fractions of a pixel.
const REBASE_EPSILON_PX = 0.01;

// How far an instance must have been moved by something else before the transition hands it over.
// Anything smaller is rounding, not ownership.
const RELEASE_MIN_DEVIATION_PX = 0.5;

// How long to wait for a companion addon's per-object animation to report completion before
// assuming it never will. Measured in unscaled UI time, so it is the same on any refresh rate.
const MOTION_WATCHDOG_MS = 10000;

// Passed as the second argument to _playOpen/_playClose. UI transitions run on unscaled time so a
// screen that pauses the game (runtime timescale 0) still animates; companions that understand
// this option do the same, and older ones simply ignore the extra argument.
const MOTION_OPTIONS = Object.freeze({ unscaled: true });

// Never animated: writing x/y even once corrupts state that cannot be recovered. Physics is the
// only real member — its body position is authoritative and a write underneath the solver injects
// phantom velocity.
const NEVER_ANIMATE_BEHAVIORS = new Set(["Physics"]);

// Behaviours that may drive their instance's own position. These are NOT excluded up front:
// having Tween or Drag & Drop attached to a UI object is common, and an idle behaviour moves
// nothing, so pre-emptively skipping them means buttons that silently refuse to animate. The list
// is consulted only when an instance is actually seen to have moved on its own, to decide how to
// hand it back — see _reconcileExternalTransforms.
// Behaviours that pin or clamp their instance's position every tick from their own rules, so a
// transition can only fight them: it displaces the object, the behaviour drags it back, and the
// object ends up stuck against whatever bound the behaviour enforces. Excluded like Physics.
// Companion addons can opt in without being listed here by setting `_ownsPosition = true` on
// their behaviour instance — see _positionOwnerBehavior.
const POSITION_OWNER_BEHAVIORS = new Set([
  "Virtual Cursor", "VirtualCursor", "salmanshh_virtual_cursor",
]);

const MOVEMENT_BEHAVIORS = new Set([
  "Bullet", "Sine", "Physics", "Platform", "8Direction", "EightDirection", "Car",
  "MoveTo", "Pathfinding", "Custom Movement", "CustomMovement", "Rotate", "Orbit",
  "Drag & Drop", "DragDrop", "Tween",
]);

export default function (parentClass) {
  return class extends parentClass {
    // ─────────────────────────────────────────────────────────
    // Constructor - data structure init only.
    // Runtime/layout APIs (this.runtime) are NOT available yet.
    // ─────────────────────────────────────────────────────────
    constructor() {
      super();
      this.events = {};
      this._setTicking(true);

      // Cache properties by name, resolved positionally against the declaration list in
      // config.caw.js (see the mapping note at the top of this file).
      const raw = this._readInitProperties();

      // COMBO properties arrive as 0-based numeric indices — map to strings.
      this._props = {
        uiContainerLayer:     raw.uiContainerLayer,
        defaultAnimType:      ANIM_TYPE_KEYS[raw.defaultAnimType] ?? "fade",
        defaultAnimDuration:  raw.defaultAnimDuration,
        defaultAnimEasing:    EASING_KEYS[raw.defaultAnimEasing] ?? "easeOut",
        anchorMode:           ANCHOR_MODE_KEYS[raw.anchorMode] ?? "hold",
        dimLayer:             raw.dimLayer,
        dimOpacity:           raw.dimOpacity,
        persistAcrossLayouts: raw.persistAcrossLayouts,
        debugMode:            raw.debugMode,
      };

      // Data structures initialised here so they exist before onCreate() —
      // C3 may call ACE actions or tick before onCreate() fires.
      this._debug              = this._props.debugMode ?? false;
      this._layers             = new Map();
      this._focusStack         = [];
      this._popupStack         = [];
      this._activeTooltip      = null;
      this._animatingLayers    = new Set();
      this._lastChangedLayer   = "";
      this._lastChangedState   = "";
      this._lastFocusedLayer   = "";
      this._lastUnfocusedLayer = "";
      this._dimLayerRef        = null;
      this._lastViewport       = null;
      this._pendingSettle      = null;
      // Behaviour -> { kind, n }: how many in-flight transitions have a behaviour suspended, so
      // nested layers transitioning together only hand control back when the LAST one finishes.
      this._ownerSuspendCounts = new Map();
      this._anchorChecks       = new Map();   // Anchor behaviours just switched on again, see _checkAnchors
      this._tagRules           = [];          // Set animation by tag, oldest first
      this._lastTickMs         = undefined;
      this._sweepCache         = null;

      // Shared UI hub (see uiHub.js): the screen/popup stack is published as one coalesced
      // "stack" snapshot per public action, plus "ready" once a layer is interactive.
      this._hubDepth           = 0;      // nesting depth of _hubAction scopes
      this._hubDirty           = false;  // a stack (or popup closing/timed flag) changed since the last emit
      this._hubReason          = "";     // reason of the outermost scope, sent with the snapshot
      this._hubReadyQueue      = [];     // layers that became interactive, emitted after the snapshot
      this._hubFlushing        = false;
      this._hubReleased        = false;
      this._hubTicked          = false;
      this._runtimeListeners   = [];
      this._runtimeReady       = false;
      this._hubApi = {
        "getSnapshot": () => this._buildHubSnapshot("query"),
        "goBack": () => {
          if (this._focusStack.length === 0) return false;
          this._actPopFocusStack();
          return true;
        },
        "closePopup": (name) => this._hubClosePopup(name),
        "screenDepth": () => this._focusStack.length,
      };
      this._hubRegister();
      this._initRuntime();
    }

    // ─────────────────────────────────────────────────────────
    // Runtime setup, run once as soon as this.runtime is available. Construct does not call
    // onCreate() on plugin instances, so the constructor and the first tick both try it.
    // ─────────────────────────────────────────────────────────
    onCreate() {
      this._initRuntime();
    }

    _initRuntime() {
      if (this._runtimeReady) return;
      let runtime = null;
      try { runtime = this.runtime; } catch { /* not available yet */ }
      if (!runtime) return;
      this._runtimeReady = true;

      this._log(
        `v${VERSION} loaded — container:"${this._getProperty("uiContainerLayer")}" ` +
        `anim:${this._getProperty("defaultAnimType")}/${this._getProperty("defaultAnimDuration")}ms/` +
        `${this._getProperty("defaultAnimEasing")} anchored:${this._getProperty("anchorMode")}`
      );

      // This object outlives layouts, but every layout has its own layer objects.
      this._addRuntimeListener("beforeanylayoutend", () => this._onLayoutEnd());
      this._addRuntimeListener("beforeanylayoutstart", () => this._onLayoutStart());

      // Fires after _loadFromJson() with every instance created, which is the only point where
      // getInstanceByUid() can resolve a savegame's instances.
      this._addRuntimeListener("afterload", () => {
        this._settlePendingSettle();
        for (const entry of this._layers.values()) entry.notifications?.afterLoad();
        // The loaded stacks, published once everything has settled.
        this._hubAction("load", () => this._hubMarkDirty());
      });

      // A new layout means a new set of layers: let followers resync.
      this._addRuntimeListener("afteranylayoutstart", () => {
        this._hubAction("layoutStart", () => this._hubMarkDirty());
      });
    }

    // Runs while the old layout's objects still exist, so animated objects can be put back.
    _onLayoutEnd() {
      this._hubAction("layoutEnd", () => {
        for (const entry of this._layers.values()) entry.notifications?.clear();
        if (this._getProperty("persistAcrossLayouts")) {
          this._doSkipAllAnimations();
          return;
        }

        // Screens and popups close with their layout. Undo game time scales newest first, so a
        // pause menu left open does not leave the next layout paused.
        const open = [...this._focusStack.map((f) => f.layerName), ...this._popupStack];
        for (const name of open.reverse()) {
          const entry = this._getEntry(name);
          if (entry) this._restoreRuntimeTimescale(entry);
        }
        for (const entry of this._layers.values()) {
          this._cancelDismissTimer(entry);
          this._abandonTransition(entry);
          this._unblockBehind(entry);
          entry.popupTimed = false;
        }
        if (open.length > 0) this._hubMarkDirty();
        this._focusStack = [];
        this._popupStack = [];
        this._activeTooltip = null;
      });
    }

    // Layers are matched by name, so a layer set up on one layout works on the next one too.
    _onLayoutStart() {
      this._dimLayerRef = null;
      const persist = this._getProperty("persistAcrossLayouts");
      const containerName = this._getProperty("uiContainerLayer");
      const container = (containerName ? this.runtime.layout.getLayer(containerName) : null) ?? this._getLayoutRootContainer();
      for (const entry of this._layers.values()) {
        const ref = this._resolveLayerInGroup(entry.name, container);
        const isNew = !!ref && ref !== entry.ref;
        entry.absent = !ref;
        if (!ref) continue;
        entry.ref = ref;
        if (entry.role === "notification") {
          this._applyState(entry, "visible");
          this._prepareNotifications(entry);
          continue;
        }
        if (persist) {
          if (isNew) {
            const interactive = entry.state === "visible" || entry.state === "focused";
            entry.ref.isVisible = entry.state !== "hidden";
            entry.ref.isInteractive = interactive && entry.role !== "tooltip";
          }
        } else {
          entry.state = entry.ref.isVisible ? "visible" : "hidden";
          entry.prevState = entry.state;
        }
      }
      if (persist) {
        const exists = (name) => this._getEntry(name)?.absent === false;
        this._focusStack = this._focusStack.filter((f) => exists(f.layerName));
        this._popupStack = this._popupStack.filter(exists);
        if (this._activeTooltip !== null && !exists(this._activeTooltip)) this._activeTooltip = null;
        this._restoreScreenInteractivity();
        this._hubMarkDirty();
      }
      this._syncCollisions();
      this._updateDimLayer();
    }

    _addRuntimeListener(eventName, callback) {
      this.runtime.addEventListener(eventName, callback);
      this._runtimeListeners.push([eventName, callback]);
    }

    // ─────────────────────────────────────────────────────────
    // CAW framework methods - PRESERVE, do not override below.
    // ─────────────────────────────────────────────────────────

    _trigger(method) {
      this.dispatch(method);
      super._trigger(self.C3[AddonTypeMap[addonType]][id].Cnds[method]);
    }

    on(tag, callback, options) {
      if (!this.events[tag]) {
        this.events[tag] = [];
      }
      this.events[tag].push({ callback, options });
    }

    off(tag, callback) {
      if (this.events[tag]) {
        this.events[tag] = this.events[tag].filter(
          (event) => event.callback !== callback
        );
      }
    }

    dispatch(tag) {
      if (this.events[tag]) {
        this.events[tag].forEach((event) => {
          if (event.options && event.options.params) {
            const fn = self.C3[AddonTypeMap[addonType]][id].Cnds[tag];
            if (fn && !fn.call(this, ...event.options.params)) {
              return;
            }
          }
          event.callback();
          if (event.options && event.options.once) {
            this.off(tag, event.callback);
          }
        });
      }
    }

    _release() {
      this._hubReleased = true;
      this._hubReadyQueue = [];
      try {
        getUIHub()["clearSlot"]("director", this._hubApi);
      } catch (e) {
        console.error("[UIDirector] could not clear the UI hub director slot:", e);
      }
      const runtime = this.runtime;
      if (runtime && typeof runtime.removeEventListener === "function") {
        for (const [eventName, callback] of this._runtimeListeners) {
          try { runtime.removeEventListener(eventName, callback); } catch (_) { /* already gone */ }
        }
      }
      this._runtimeListeners = [];
      super._release();
    }

    // ─────────────────────────────────────────────────────────
    // Shared UI hub publishing
    // ─────────────────────────────────────────────────────────

    // Claims the "director" slot (last writer wins) and publishes a fresh snapshot so anything
    // already subscribed syncs immediately. Idempotent: does nothing while this instance owns it.
    _hubRegister() {
      if (this._hubReleased) return;
      let hub;
      try {
        hub = getUIHub();
        if (hub["getSlot"]("director") === this._hubApi) return;
        hub["setSlot"]("director", this._hubApi);
      } catch (e) {
        console.error("[UIDirector] could not register with the UI hub:", e);
        return;
      }
      this._hubAction("register", () => this._hubMarkDirty());
    }

    // Runs `fn` as one public action: any number of stack changes inside it (including nested
    // actions and synchronous transition completions) produce a single "stack" emit at the end
    // of the outermost scope.
    _hubAction(reason, fn) {
      if (this._hubDepth === 0) this._hubReason = reason;
      this._hubDepth++;
      try {
        return fn();
      } finally {
        this._hubDepth--;
        if (this._hubDepth === 0) this._hubFlush();
      }
    }

    _hubMarkDirty() {
      this._hubDirty = true;
    }

    _hubQueueReady(layerName) {
      if (!layerName || this._hubReadyQueue.includes(layerName)) return;
      this._hubReadyQueue.push(layerName);
    }

    // After a screen closes, the screen underneath is interactive again. Skipped while that screen
    // is still running its own opening transition: its own completion reports it.
    _queueReadyForTopScreen() {
      const top = this._focusStack.at(-1);
      if (!top) return;
      const entry = this._getEntry(top.layerName);
      if (!entry || (entry.animating && entry.animDir === "opening")) return;
      this._hubQueueReady(top.layerName);
    }

    // Emits the pending snapshot, then any pending "ready" events. A listener that calls back into
    // the director (goBack / closePopup) while this runs is published by the loop, not recursively.
    _hubFlush() {
      if (this._hubDepth > 0 || this._hubFlushing) return;
      if (this._hubReleased) {
        this._hubDirty = false;
        this._hubReadyQueue = [];
        return;
      }
      this._hubFlushing = true;
      try {
        const hub = getUIHub();
        for (let guard = 0; guard < 32 && (this._hubDirty || this._hubReadyQueue.length > 0); guard++) {
          if (this._hubDirty) {
            this._hubDirty = false;
            hub["emit"]("stack", this._buildHubSnapshot(this._hubReason));
          }
          const ready = this._hubReadyQueue;
          this._hubReadyQueue = [];
          for (const layerName of ready) {
            hub["emit"]("ready", { "layer": layerName });
          }
        }
      } catch (e) {
        console.error("[UIDirector] UI hub publish failed:", e);
      } finally {
        this._hubFlushing = false;
      }
    }

    // Fresh plain objects every time, so a subscriber can keep or mutate what it receives.
    _buildHubSnapshot(reason) {
      const popups = [];
      for (const name of this._popupStack) {
        const entry = this._getEntry(name);
        popups.push({
          "name": name,
          "closing": this._isPopupClosing(entry),
          "timed": !!entry && (entry.dismissTimer != null || !!entry.popupTimed),
        });
      }
      return {
        "screens": this._focusStack.map((f) => f.layerName),
        "popups": popups,
        "layout": this._currentLayoutName(),
        "reason": String(reason ?? ""),
      };
    }

    _currentLayoutName() {
      try {
        const name = this.runtime?.layout?.name;
        return typeof name === "string" ? name : "";
      } catch (_) {
        return "";   // the runtime is not available yet (constructor)
      }
    }

    // A popup is closing from the moment Hide starts until its close transition removes it from
    // the popup stack. Anything that supersedes that transition (a reopen, a direct state change)
    // replaces entry.animBarrier, which ends "closing" without needing its own bookkeeping.
    _isPopupClosing(entry) {
      return !!entry &&
        entry.popupCloseSignal != null &&
        entry.popupCloseSignal === entry.animBarrier &&
        this._popupStack.includes(entry.name);
    }

    _hubClosePopup(name) {
      const layerName = String(name ?? "");
      const entry = this._getEntry(layerName);
      if (!entry || entry.role !== "popup") return false;
      if (!this._popupStack.includes(layerName) || this._isPopupClosing(entry)) return false;
      this._actHidePopup(layerName);
      return true;
    }

    // ─────────────────────────────────────────────────────────
    // Property helper
    // ─────────────────────────────────────────────────────────

    // Maps the positional array from _getInitProperties() onto property ids. Whichever
    // declaration layout matches the array length wins; a length that matches neither means
    // the mapping cannot be trusted, so it says so loudly instead of silently misreading
    // every value (which is indistinguishable from "the plugin does nothing").
    _readInitProperties() {
      const props = this._getInitProperties();
      if (!Array.isArray(props)) {
        console.warn(
          `[UIDirector] _getInitProperties() returned ${props === null ? "null" : typeof props} instead of an array — ` +
          `all plugin properties fall back to defaults (no debug logging, default animation).`
        );
        return {};
      }

      let ids = null;
      if (props.length === VALUE_PROPERTY_IDS.length) ids = VALUE_PROPERTY_IDS;
      else if (props.length === ALL_PROPERTY_IDS.length) ids = ALL_PROPERTY_IDS;

      if (!ids) {
        console.warn(
          `[UIDirector] property count mismatch: C3 passed ${props.length} values but config.caw.js declares ` +
          `${ALL_PROPERTY_IDS.length} properties (${VALUE_PROPERTY_IDS.length} with values). ` +
          `Property values cannot be mapped reliably — got [${props.join(", ")}].`
        );
        ids = VALUE_PROPERTY_IDS;
      }

      const raw = {};
      ids.forEach((pid, i) => { raw[pid] = props[i]; });
      return raw;
    }

    _getProperty(name) {
      return this._props[name];
    }

    _combo(value, keys) {
      return typeof value === "number" ? (keys[value] ?? keys[0]) : value;
    }

    // ─────────────────────────────────────────────────────────
    // Layer resolution helpers
    // ─────────────────────────────────────────────────────────

    // Always returns a fresh container reference from the current layout.
    _getContainerRef(quiet = false) {
      const name = this._getProperty("uiContainerLayer");
      // Blank = search the whole layout, as the UI Container Layer property documents.
      if (name === null || name === undefined || String(name).trim() === "") {
        return this._getLayoutRootContainer();
      }
      const ref = this.runtime.layout.getLayer(name);
      if (!ref) {
        if (!quiet) this._warnOnce(
          `container:${name}`,
          `There is no layer named "${name}" (the UI Container Layer property) on layout "${this.runtime.layout.name}", ` +
          `so the whole layout is searched instead.`
        );
        return this._getLayoutRootContainer();
      }
      return ref;
    }

    // Container stand-in for "no container configured": the layout's own top-level layers.
    // Exposes just the shape the container helpers use (getLayer / subLayers / moveLayerToIndex).
    _getLayoutRootContainer() {
      const layout = this.runtime.layout;
      const self_ = this;
      return {
        _isLayoutRoot: true,
        name: layout.name,
        getLayer: (n) => layout.getLayer(n) ?? null,
        // No allSubLayers() on purpose — _resolveLayerInGroup then walks subLayers() recursively.
        subLayers: () => self_._getLayoutTopLevelLayers()[Symbol.iterator](),
        moveLayerToIndex: (ref, index) =>
          typeof layout.moveLayerToIndex === "function" ? layout.moveLayerToIndex(ref, index) : undefined,
      };
    }

    _getLayoutTopLevelLayers() {
      const layout = this.runtime.layout;
      // Preferred: ask the layout for every layer and keep the roots.
      if (typeof layout.getAllLayers === "function") {
        return layout.getAllLayers().filter((l) => !l.parentLayer);
      }
      if (typeof layout.layers === "function") {
        const all = [];
        for (const l of layout.layers()) if (!l.parentLayer) all.push(l);
        return all;
      }
      // Last resort: probe by index until getLayer() runs out.
      const byIndex = [];
      for (let i = 0; i < 1000; i++) {
        const l = layout.getLayer(i);
        if (!l) break;
        if (!l.parentLayer) byIndex.push(l);
      }
      if (byIndex.length === 0) {
        this._warnOnce(
          "layoutlayers",
          `Could not enumerate the layers of layout "${layout.name}" — set the UI Container Layer property to a group layer name instead of leaving it blank.`
        );
      }
      return byIndex;
    }

    _resolveLayer(name) {
      // Always resolve from the current layout — handles IsSingleGlobal layout changes
      // and avoids stale references after a layout switch.
      const containerRef = this._getContainerRef();
      if (!containerRef) return null;

      // Option A: use getLayer() if available, but only accept non-null results.
      // getLayer() may only search direct children; fall through to recursive if it misses.
      if (typeof containerRef.getLayer === "function") {
        const ref = containerRef.getLayer(name);
        if (ref) return ref;
      }

      // Option B: recursive manual search through all descendants.
      return this._resolveLayerInGroup(name, containerRef);
    }

    _resolveLayerInGroup(name, groupRef) {
      // allSubLayers() iterates all descendants recursively — use it when available.
      if (typeof groupRef.allSubLayers === "function") {
        for (const layer of groupRef.allSubLayers()) {
          if (layer.name === name) return layer;
        }
        return null;
      }
      // Fallback: manual recursive descent via direct sublayers.
      for (const layer of this._getDirectSublayers(groupRef)) {
        if (layer.name === name) return layer;
        const found = this._resolveLayerInGroup(name, layer);
        if (found) return found;
      }
      return null;
    }

    _getEntry(name) {
      return this._layers.get(name) ?? null;
    }

    // ─────────────────────────────────────────────────────────
    // Dim layer helpers
    // ─────────────────────────────────────────────────────────

    _resolveDimLayer() {
      if (this._dimLayerRef) return this._dimLayerRef;
      const name = this._getProperty("dimLayer");
      if (!name || name === "") return null;
      const ref = this._resolveLayerInGroup(name, this._getContainerRef(true));
      if (ref) {
        this._dimLayerRef = ref;
        ref.isVisible     = false;
        ref.isInteractive = false;
        ref.opacity     = 1;
      }
      return this._dimLayerRef ?? null;
    }

    _updateDimLayer() {
      const dimRef = this._resolveDimLayer();
      if (!dimRef) return;

      const popupName = this._popupStack.findLast((name) => !this._getEntry(name)?.isToast);
      const hasPopup = popupName !== undefined;
      const topFrame = this._focusStack.at(-1);
      const topEntry = topFrame ? this._getEntry(topFrame.layerName) : null;
      const hasFocusedModal = !!topEntry?.isModal;

      const shouldDim = hasPopup || hasFocusedModal;
      dimRef.isVisible  = shouldDim;
      dimRef.opacity  = shouldDim ? (this._getProperty("dimOpacity") ?? 0.5) : 1;

      // Directly behind whatever it is dimming the rest for.
      const front = hasPopup ? this._getEntry(popupName) : topEntry;
      if (shouldDim && front?.ref) this._moveSublayerNextTo(dimRef, front.ref, "below");
    }

    // ─────────────────────────────────────────────────────────
    // Group layer helpers
    // ─────────────────────────────────────────────────────────

    _getDirectSublayers(layerRef) {
      const subs = [];
      const iter = typeof layerRef.subLayers === "function"
        ? layerRef.subLayers()
        : typeof layerRef.layers === "function"
          ? layerRef.layers()
          : null;
      if (iter) for (const s of iter) subs.push(s);
      return subs;
    }

    _getAnimTargetLayers(layerRef) {
      const subs = this._getDirectSublayers(layerRef);
      return subs.length > 0 ? subs : [layerRef];
    }

    _getContainerDirectChild(layerRef) {
      // If this layer is already a direct child of the container, return it.
      if (this._getSublayerIndex(layerRef) !== -1) return layerRef;
      // Walk up parent chain - prefer parentLayer property (direct access), fall back to parentLayers() iterator.
      if (layerRef.parentLayer !== undefined) {
        let current = layerRef;
        while (current.parentLayer != null) {
          const parent = current.parentLayer;
          if (this._getSublayerIndex(parent) !== -1) return parent;
          current = parent;
        }
        return layerRef;
      }
      if (typeof layerRef.parentLayers === "function") {
        for (const parent of layerRef.parentLayers()) {
          if (this._getSublayerIndex(parent) !== -1) return parent;
        }
      }
      return layerRef; // fallback
    }

    // ─────────────────────────────────────────────────────────
    // Animation helpers
    // ─────────────────────────────────────────────────────────

    _mirrorAnimType(type) {
      switch (type) {
        case "slideLeft":  return "slideRight";
        case "slideRight": return "slideLeft";
        case "slideUp":    return "slideDown";
        case "slideDown":  return "slideUp";
        case "scaleDown":  return "scaleUp";
        case "scaleUp":    return "scaleDown";
        default:           return type;
      }
    }

    // A layer's own animation comes first, then its tags, then the plugin properties.
    _getAnimConfig(entry) {
      const rule = this._getTagRule(entry);
      return {
        type:     entry.animType     ?? rule?.type     ?? this._getProperty("defaultAnimType"),
        duration: entry.animDuration ?? rule?.duration ?? this._getProperty("defaultAnimDuration"),
        easing:   entry.animEasing   ?? rule?.easing   ?? this._getProperty("defaultAnimEasing"),
        mirrorOnBack: entry.mirrorOnBack ?? rule?.mirrorOnBack ?? false,
      };
    }

    // Tags are written as one text, separated by spaces. Upper and lower case do not matter.
    _parseTags(tags) {
      return [...new Set(String(tags ?? "").toLowerCase().split(/\s+/).filter(Boolean))].sort();
    }

    // The newest animation chosen for a tag this layer has. A rule without tags is for every layer.
    _getTagRule(entry) {
      return this._tagRules.findLast((rule) => rule.tags.every((tag) => entry.tags.includes(tag)));
    }

    _applyEasing(t, easing) {
      switch (easing) {
        case "easeIn":
          return t * t;
        case "easeOut":
        case "quadraticOut":
          return 1 - (1 - t) * (1 - t);
        case "easeInOut":
          return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
        case "quarticOut":
          return 1 - Math.pow(1 - t, 4);
        case "exponentialOut":
          return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
        case "circularOut":
          return Math.sqrt(1 - Math.pow(t - 1, 2));
        case "backOut": {
          const c1 = 1.70158;
          const c3 = c1 + 1;
          return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
        }
        case "elasticOut": {
          if (t === 0 || t === 1) return t;
          const c4 = (2 * Math.PI) / 3;
          return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
        }
        case "bounceOut": {
          const n1 = 7.5625;
          const d1 = 2.75;
          if (t < 1 / d1) return n1 * t * t;
          if (t < 2 / d1) {
            t -= 1.5 / d1;
            return n1 * t * t + 0.75;
          }
          if (t < 2.5 / d1) {
            t -= 2.25 / d1;
            return n1 * t * t + 0.9375;
          }
          t -= 2.625 / d1;
          return n1 * t * t + 0.984375;
        }
        default:          return t; // linear
      }
    }

    // Scale and scroll keep whatever easing was chosen; opacity gets a non-overshoot stand-in.
    _easingForType(type, easing) {
      if (type === "fade" && OVERSHOOT_EASINGS.has(easing)) return OPACITY_EASING_FALLBACK;
      return easing;
    }

    _getAnimValues(type, dir) {
      const w = this.runtime.layout.width;
      const h = this.runtime.layout.height;
      const sx = w + SLIDE_BUFFER_PX;
      const sy = h + SLIDE_BUFFER_PX;
      const opening = dir === "opening";
      switch (type) {
        case "fade":
          return opening ? { from: 0, to: 1 } : { from: 1, to: 0 };
        case "slideLeft":
          return opening ? { from: -sx, to: 0 } : { from: 0, to: -sx };
        case "slideRight":
          return opening ? { from: sx,  to: 0 } : { from: 0, to: sx };
        case "slideUp":
          return opening ? { from: -sy, to: 0 } : { from: 0, to: -sy };
        case "slideDown":
          return opening ? { from: sy,  to: 0 } : { from: 0, to: sy };
        case "scaleDown":
          return opening ? { from: 2, to: 1 } : { from: 1, to: 0.2 };
        case "scaleUp":
          return opening ? { from: 0.2, to: 1 } : { from: 1, to: 2 };
        default:
          return { from: 0, to: 0 };
      }
    }

    // C3 moves scene-graph children when their parent moves, and that happens inside the writes
    // below — so an instance this transition deliberately does not animate can still be dragged by
    // its animated parent. Snapshot those instances, let the writes happen, then put them back:
    // the propagation is undone within the same frame, so nothing ever renders displaced.
    // Their own behaviour is free to move them between frames; only the parent's delta is cancelled.
    _withPinnedInstances(entry, write) {
      const pinnedMap = entry.animPinned;
      if (!pinnedMap || pinnedMap.size === 0) return write();

      const canVerify = typeof this.runtime.getInstanceByUid === "function";
      const before = [];
      for (const [inst, rec] of pinnedMap) {
        if (canVerify && this.runtime.getInstanceByUid(rec.uid) !== inst) continue;
        before.push([inst, inst.x, inst.y, inst.width, inst.height]);
      }

      write();

      for (const [inst, x, y, w, h] of before) {
        inst.x = x;
        inst.y = y;
        if (typeof w === "number" && typeof inst.width  === "number") inst.width  = w;
        if (typeof h === "number" && typeof inst.height === "number") inst.height = h;
      }
    }

    _applyAnimValue(entry, type, value) {
      this._withPinnedInstances(entry, () => this._applyAnimValueInner(entry, type, value));
    }

    _applyAnimValueInner(entry, type, value) {
      switch (type) {
        case "fade":
          // Apply to the same target layers the slide path uses: a group layer's own opacity
          // does not reliably reach the content drawn on its sublayers, so fading only the
          // group root leaves everything inside it looking untouched. Scaled by each layer's
          // authored opacity so a layer built at 50% fades to 50%, not 100%. Clamped — C3 expects 0–1.
          this._applyLayerOpacityFraction(entry, value);
          break;
        case "slideLeft":
        case "slideRight":
          this._applyInstanceOffset(entry, value, 0);
          break;
        case "slideUp":
        case "slideDown":
          this._applyInstanceOffset(entry, 0, value);
          break;
        case "scaleDown":
        case "scaleUp":
          this._applyInstanceScale(entry, value);
          break;
      }
    }

    // Applies a 0–1 fraction of each target layer's authored opacity. Shared by the fade
    // tween and the short opacity tween that accompanies a scale.
    _applyLayerOpacityFraction(entry, fraction) {
      for (const l of this._getAnimTargetLayers(entry.ref)) {
        const base = entry.animBaseOpacities?.get(l) ?? 1;
        l.opacity = Math.min(1, Math.max(0, fraction * base));
      }
    }

    // ── Slide and scale move the OBJECTS on the layer, not the layer itself ──
    // A UI layer is normally parallax 0,0, where C3 derives the layer's scroll position from
    // the layout — writing layer.scrollX/scrollY moves nothing on screen. And ILayer has no
    // `scale` property at all, so scaling the layer was a no-op silently swallowed by its own
    // typeof guard. Both now transform the instances, which works on any layer setup.

    // EVERY instance is transformed, hierarchy children included, and always PARENT-FIRST
    // (candidates are depth-sorted below). C3 propagates a parent's move/resize to children per
    // their transformX/Y/Width/Height flags, which would double-apply - but because each write is
    // ABSOLUTE and a child is written after its parent, the child's own value simply overwrites
    // whatever propagation just did to it. Order is what makes this exact.
    //
    // Animating only the roots and leaving children to propagation is not enough: propagation
    // TRANSLATES a child by the parent's delta, so scaling a group about a pivot leaves the
    // children un-scaled, and a child of a parent that happens to sit on the pivot does not move
    // at all. Writing each instance's own target handles slide and scale identically.
    _captureInstanceTransforms(entry) {
      const candidates = [];
      for (const inst of this._getAllInstancesOnLayer(entry.ref)) {
        // Non-world instances (global plugins, etc.) have no position to animate.
        if (typeof inst.x !== "number" || typeof inst.y !== "number") continue;
        candidates.push(inst);
      }

      // Parents strictly before children: the apply order is what keeps propagation from
      // corrupting a child's value, and it settles whether a child's parent is animated.
      candidates.sort((a, b) => this._hierarchyDepth(a) - this._hierarchyDepth(b));

      // What can actually be seen on these objects. Every behaviour-based rule below depends on it,
      // and if behaviour detection fails they all silently do nothing — a clamped cursor then gets
      // treated as an ordinary sprite and ends up dragged against its constraint edge.
      let withBehaviorObject = 0;
      let behaviorsSeen = 0;
      const inventory = [];
      for (const inst of candidates) {
        if (inst.behaviors) withBehaviorObject++;
        const list = this._behaviorsOf(inst);
        behaviorsSeen += list.length;
        if (inventory.length < 12) {
          const names = list.map(([key, b]) => b.behaviorType?.name ?? key);
          inventory.push(`${this._describeInstance(inst)}[${names.join("|") || "none"}]`);
        }
      }
      this._log(`  behaviours visible: ${behaviorsSeen} across ${candidates.length} object(s) — ${inventory.join(", ")}`);
      if (withBehaviorObject > 0 && behaviorsSeen === 0) {
        this._warnOnce(
          "nobehaviors",
          `Could not read the behaviours of any object on "${entry.name}" even though ${withBehaviorObject} ` +
          `object(s) report having them. Anchor, Physics and cursor handling all depend on reading them, ` +
          `so those objects will be animated as if they had no behaviours at all.`
        );
      }

      const holdAnchored = this._getProperty("anchorMode") === "hold";
      const map = new Map();
      const heldByBehavior = new Set();
      const heldByAnchor = new Set();
      // Tracked apart from the "held" sets: these instances ARE animating, just under their own
      // behaviour rather than this transition, so they must not count as "nothing to animate".
      const selfAnimated = new Set();
      // Self-animating instances and everything below them in the hierarchy that moves or resizes
      // with them. Parents come first in `candidates`, so one lookup at the direct parent is enough.
      const movedBySelfAnimated = new Set();
      // Instances that must be held against parent-to-child propagation, not just left unwritten.
      const pinned = new Map();
      for (const inst of candidates) {
        // Self-animating (FlourishCue and friends) is checked first: those instances are driven
        // through _playOpen/_playClose by this very transition, and the barrier already waits for
        // them, so transforming them here would be two systems writing one object.
        const selfAnimating = this._selfAnimatingBehavior(inst);
        if (selfAnimating) {
          selfAnimated.add(`${this._describeInstance(inst)} (${selfAnimating.behaviorType?.name ?? "own open/close"})`);
          movedBySelfAnimated.add(inst);
          continue;
        }
        const parent = typeof inst.getParent === "function" ? inst.getParent() : null;
        const followsSelfAnimated = movedBySelfAnimated.has(parent) && this._followsParent(inst);
        if (followsSelfAnimated) movedBySelfAnimated.add(inst);
        // Position owners ARE animated - they slide and scale with the layer and settle at their
        // resting position - but only when their clamp can actually be switched off for the
        // duration (see _suspendPositionOwners). An owner recognised only by NAME, with no
        // _ownsPosition flag to toggle, cannot be suspended: it would keep clamping, fight the
        // animation and end up parked against a constraint edge. Those are excluded instead, which
        // leaves them standing still rather than stuck in the wrong place.
        const owner = this._positionOwnerBehavior(inst);
        const unsuspendableOwner = owner && !this._canSuspendOwner(owner);
        const blocking = this._behaviorNameFrom(inst, NEVER_ANIMATE_BEHAVIORS) ??
          (unsuspendableOwner ? `${owner.behaviorType?.name ?? "position owner"}, cannot be suspended` : null);
        if (blocking) {
          heldByBehavior.add(`${this._describeInstance(inst)} (${blocking})`);
          // Not animating it is not enough: if an ancestor IS animated, C3 propagates that
          // ancestor's movement down and drags this instance along anyway - which for a clamped
          // cursor means being hauled off-screen and pinned against its constraint edge. Record
          // it so every frame's write can be undone for it (see _withPinnedInstances).
          if (this._hasAncestorIn(inst, map)) pinned.set(inst, { uid: inst.uid });
          continue;
        }
        // Anchored Objects = "Hold still": the transition leaves anchored instances alone so an
        // anchored panel acts as a static frame while its children animate against its live
        // position (see _originOf). On the default "Animate" setting they animate too, and
        // Anchor's re-home on a display-size change is folded into the baseline by
        // _syncExternalTransforms.
        if (holdAnchored && this._hasAnchorBehavior(inst)) {
          heldByAnchor.add(this._describeInstance(inst));
          if (this._hasAncestorIn(inst, map)) pinned.set(inst, { uid: inst.uid });
          continue;
        }
        // C3 already carries this one along with its self-animating ancestor. That ancestor has
        // started its animation by now, often from zero size, so the values read here would be the
        // shrunken ones - and writing those back would leave a button's label invisible for good.
        if (followsSelfAnimated) continue;
        map.set(inst, this._makeTransformBase(inst, parent, map.has(parent)));
      }

      // Everything skipped is named: "why didn't that move?" has to be answerable from the log.
      this._log(
        `  ${map.size} of ${candidates.length} instance(s) animated` +
        (selfAnimated.size   > 0 ? `, animating themselves: ${[...selfAnimated].join(", ")}`        : "") +
        (heldByAnchor.size   > 0 ? `, held in place by Anchor: ${[...heldByAnchor].join(", ")}`     : "") +
        (heldByBehavior.size > 0 ? `, left to their behaviour: ${[...heldByBehavior].join(", ")}`   : "")
      );

      // A slide or scale with nothing to move looks exactly like a broken addon, and Debug Mode
      // is off by default — so this one warns unconditionally, with the reason.
      // Not a problem when the layer's objects animate themselves - that is the FlourishCue
      // division of labour, and warning about it would cry wolf on a correct setup.
      if (map.size === 0 && selfAnimated.size === 0) {
        const reason =
          candidates.length === 0
            ? `no objects were found on it or its sublayers`
            : `all ${candidates.length} object(s) on it were skipped` +
              (heldByAnchor.size   > 0 ? `; held by Anchor: ${[...heldByAnchor].join(", ")}`   : "") +
              (heldByBehavior.size > 0 ? `; held by behaviour: ${[...heldByBehavior].join(", ")}` : "");
        this._warnOnce(
          `noanim:${entry.name}`,
          `Slide/scale on "${entry.name}" has nothing to animate — ${reason}. ` +
          `The transition will run and finish but nothing will appear to move.`
        );
      }
      if (pinned.size > 0) {
        this._log(`  ${pinned.size} instance(s) pinned against their parent's movement`);
      }
      entry.animPinned = pinned;
      return map;
    }

    // True when moving or resizing the parent moves or resizes this instance too.
    _followsParent(inst) {
      const opts = typeof inst.getHierarchyOpts === "function" ? inst.getHierarchyOpts() : null;
      if (!opts) return true;
      return !!(opts.transformX || opts.transformY || opts.transformWidth || opts.transformHeight);
    }

    _describeInstance(inst) {
      return inst.objectType?.name ?? `uid ${inst.uid}`;
    }

    // A child of an instance that is NOT being animated (an anchored parent, typically) is
    // animated relative to that parent's LIVE position rather than to a position captured once.
    // Anchor can re-home the parent at any moment; deriving the origin every frame is what
    // makes the child track it in real time, with no baseline to go stale and no snap.
    // Per-axis, because a child with transformX/Y unticked is authored not to follow that axis.
    _makeTransformBase(inst, parent, parentAnimated) {
      const opts = parent && typeof inst.getHierarchyOpts === "function" ? inst.getHierarchyOpts() : null;
      const followX = !!(parent && opts?.transformX);
      const followY = !!(parent && opts?.transformY);
      return {
        uid: inst.uid,
        x: inst.x,
        y: inst.y,
        width: inst.width,
        height: inst.height,
        // A live parent origin is only correct when the parent is NOT itself being animated -
        // an anchored parent held still, typically. If the parent IS animated, its motion is
        // already in this instance's own absolute target and tracking it too would double up.
        parent: parent && !parentAnimated && (followX || followY) ? parent : null,
        parentUid: parent?.uid,
        relX: parent ? inst.x - parent.x : 0,
        relY: parent ? inst.y - parent.y : 0,
        followX,
        followY,
      };
    }

    // A behaviour that owns its instance's position outright - it writes the position every tick
    // from its own rules, so a transition can only fight it. Detected two ways: a duck-typed
    // opt-in any companion addon can set, and by name for known ones. Treated like Physics:
    // the instance is left alone entirely rather than being animated and yanked back.
    _positionOwnerBehavior(inst) {
      for (const [key, b] of this._behaviorsOf(inst)) {
        if (b.isEnabled === false) continue;
        if (b._ownsPosition === true || b._ownsInstancePosition === true) return b;
        const name = b.behaviorType?.name;
        if (POSITION_OWNER_BEHAVIORS.has(key) || (name && POSITION_OWNER_BEHAVIORS.has(name))) return b;
      }
      return null;
    }

    // Hands control to or from a position owner. Prefers the behaviour's own setter so any logic it
    // needs to run on a handover is not bypassed, and falls back to the flag for behaviours that
    // only expose the plain contract field.
    _setOwnerControl(b, owns) {
      if (typeof b._setPositionOwnership === "function") b._setPositionOwnership(owns);
      else b._ownsPosition = owns;
    }

    _canSuspendOwner(b) {
      return typeof b._setPositionOwnership === "function" || typeof b._ownsPosition === "boolean";
    }

    // Asks every position owner on this layer to stand down for the transition, and remembers
    // which ones to hand control back to.
    //
    // Leaving them alone is not sufficient. A clamping behaviour keeps its host inside a region,
    // and when that region is pinned to an object the transition is moving, the region moves too:
    // the behaviour then drags its host along and parks it against the edge. Behaviours tick
    // BEFORE the plugin, so that has already happened by the time this plugin writes anything and
    // no amount of correcting afterwards can prevent it. Suspending ownership stops the clamp for
    // the duration instead, which leaves the host exactly where it is.
    _suspendPositionOwners(layerRef) {
      const holdAnchored = this._getProperty("anchorMode") === "hold";
      const counts = this._ownerSuspendCounts;
      const suspended = [];
      const names = new Set();

      for (const inst of this._getAllInstancesOnLayer(layerRef)) {
        for (const [key, b] of this._behaviorsOf(inst)) {
          let kind = counts.get(b)?.kind ?? null;   // already suspended by another transition: join it

          if (!kind) {
            // Position owners: the same test _captureInstanceTransforms uses to decide the instance
            // may be animated, so anything animated as an owner is also actually suspended. An owner
            // the project deliberately set to External (_ownsPosition === false) is left alone.
            const name = b.behaviorType?.name;
            const isOwner = b._ownsPosition === true ||
              POSITION_OWNER_BEHAVIORS.has(key) || (name && POSITION_OWNER_BEHAVIORS.has(name));
            if (isOwner && b.isEnabled !== false && b._ownsPosition !== false && this._canSuspendOwner(b)) {
              this._setOwnerControl(b, false);
              kind = "ownership";
            } else if ((key === "Anchor" || name === "Anchor") && !holdAnchored && b.isEnabled === true) {
              // Anchor re-asserts its instance's anchored position EVERY tick, not just on resize.
              // Left running it undoes each frame of the animation and leaks a full slide distance
              // into scene-graph children. Disabled for the duration; not in "hold" mode, where
              // anchored instances are deliberately left to Anchor.
              b.isEnabled = false;
              kind = "enabled";
            }
            if (!kind) continue;
          }

          const rec = counts.get(b) ?? { kind, n: 0 };
          rec.n++;
          counts.set(b, rec);
          suspended.push({ b, kind, inst, uid: inst.uid, key });
          names.add(kind === "enabled" ? "Anchor" : (b.behaviorType?.name ?? key));
        }
      }

      if (suspended.length > 0) {
        this._log(`  ${suspended.length} position-owning behaviour(s) suspended for the transition: ${[...names].join(", ")}`);
      }
      return suspended;
    }

    // Construct's Anchor measures where its object belongs when it is switched on, and takes the
    // object's position as a position in the unresized layout. In a window of another size the
    // object is at its anchored position by then, so the distance would be added a second time,
    // and once more with every transition. Remember where the object belongs and correct it once
    // Anchor has shown how far it moves it.
    _enableAnchor(b, inst) {
      this._anchorChecks.set(b, { inst, uid: inst.uid, x: inst.x, y: inst.y, width: inst.width, height: inst.height });
      b.isEnabled = true;
      this._setTicking(true);
    }

    // Runs right after behaviours have ticked, so nothing is drawn in the wrong place.
    _checkAnchors() {
      if (this._anchorChecks.size === 0) return;
      const moved = [];
      for (const [b, home] of this._anchorChecks) {
        const { inst } = home;
        if (!b.isEnabled || this.runtime.getInstanceByUid?.(home.uid) !== inst) continue;
        const dx = inst.x - home.x, dy = inst.y - home.y;
        const dw = inst.width - home.width, dh = inst.height - home.height;
        if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dw), Math.abs(dh)) < REBASE_EPSILON_PX) continue;
        moved.push({ b, inst, home, dx, dy, dw, dh });
      }
      this._anchorChecks.clear();
      const place = (inst, x, y, w, h) => { inst.x = x; inst.y = y; inst.width = w; inst.height = h; };
      // Parents first: moving one moves its children, which are placed after it.
      moved.sort((a, c) => this._hierarchyDepth(a.inst) - this._hierarchyDepth(c.inst));
      for (const { b, inst, home, dx, dy, dw, dh } of moved) {
        b.isEnabled = false;
        place(inst, home.x - dx, home.y - dy, home.width - dw, home.height - dh);
        b.isEnabled = true;
        place(inst, home.x, home.y, home.width, home.height);
      }
    }

    _resumePositionOwners(entry) {
      const suspended = entry?.animSuspendedOwners;
      if (!suspended || suspended.length === 0) return;
      entry.animSuspendedOwners = null;
      for (const { b, kind, inst } of suspended) {
        const rec = this._ownerSuspendCounts.get(b);
        if (!rec) continue;
        if (--rec.n > 0) continue;              // another transition still needs it suspended
        this._ownerSuspendCounts.delete(b);
        if (kind === "enabled") this._enableAnchor(b, inst);
        else this._setOwnerControl(b, true);
      }
    }

    _originOf(base) {
      const parent = base.parent;
      if (!parent) return [base.x, base.y];
      // The parent can be destroyed mid-transition; fall back to the captured position.
      if (typeof this.runtime.getInstanceByUid === "function" &&
          this.runtime.getInstanceByUid(base.parentUid) !== parent) {
        return [base.x, base.y];
      }
      return [
        base.followX ? parent.x + base.relX : base.x,
        base.followY ? parent.y + base.relY : base.y,
      ];
    }

    _hierarchyDepth(inst) {
      let depth = 0;
      if (typeof inst.parents === "function") {
        for (const _ of inst.parents()) depth++;
        return depth;
      }
      if (typeof inst.getParent === "function") {
        for (let p = inst.getParent(); p && depth < 1000; p = p.getParent?.()) depth++;
      }
      return depth;
    }

    _hasAnchorBehavior(inst) {
      for (const [key, b] of this._behaviorsOf(inst)) {
        if (b.isEnabled === false) continue;
        if (key === "Anchor" || b.behaviorType?.name === "Anchor") return true;
      }
      return false;
    }

    // Every behaviour lookup goes through here. `inst.behaviors` is an object keyed by behaviour
    // name, but nothing guarantees those keys are ENUMERABLE — if C3 defines them non-enumerably
    // then `for...in` (and Object.keys/values) yield nothing, every behaviour check silently
    // returns "no behaviours", and the transition treats a clamped cursor as an ordinary sprite.
    // getOwnPropertyNames covers the non-enumerable case; the prototype chain is walked too since
    // named accessors are often defined there.
    _behaviorsOf(inst) {
      const cache = this._sweepCache;
      const hit = cache?.behaviors.get(inst);
      if (hit) return hit;
      const found = this._reflectBehaviors(inst);
      cache?.behaviors.set(inst, found);
      return found;
    }

    _reflectBehaviors(inst) {
      const behaviors = inst.behaviors;
      if (!behaviors) return [];

      const names = new Set();
      for (const key in behaviors) names.add(key);
      for (const key of Object.getOwnPropertyNames(behaviors)) names.add(key);
      const proto = Object.getPrototypeOf(behaviors);
      if (proto && proto !== Object.prototype) {
        for (const key of Object.getOwnPropertyNames(proto)) {
          if (key !== "constructor") names.add(key);
        }
      }

      const found = [];
      const seen = new Set();
      for (const key of names) {
        let b;
        try { b = behaviors[key]; } catch { continue; }   // a throwing accessor must not kill the sweep
        if (!b || typeof b !== "object" || seen.has(b)) continue;
        seen.add(b);
        found.push([key, b]);
      }
      return found;
    }

    // Returns the matching behaviour's name (for the log) or null. Disabled behaviours don't count
    // — they aren't moving anything.
    _behaviorNameFrom(inst, set) {
      for (const [key, b] of this._behaviorsOf(inst)) {
        if (b.isEnabled === false) continue;
        if (set.has(key)) return key;
        const name = b.behaviorType?.name;
        if (name && set.has(name)) return name;
      }
      return null;
    }

    _hasAncestorIn(inst, set) {
      if (typeof inst.parents === "function") {
        for (const parent of inst.parents()) if (set.has(parent)) return true;
        return false;
      }
      if (typeof inst.getParent === "function") {
        // Guard against a malformed cycle rather than hanging the tick.
        for (let p = inst.getParent(), hops = 0; p && hops < 1000; p = p.getParent?.(), hops++) {
          if (set.has(p)) return true;
        }
      }
      return false;
    }

    // Instances can be destroyed mid-transition - skip any that are no longer the live
    // instance for their uid rather than writing to a released object.
    *_liveTransforms(entry) {
      const transforms = entry.animBaseTransforms;
      if (!transforms) return;
      const canVerify = typeof this.runtime.getInstanceByUid === "function";
      for (const [inst, base] of transforms) {
        if (canVerify && this.runtime.getInstanceByUid(base.uid) !== inst) continue;
        yield [inst, base];
      }
    }

    _applyInstanceOffset(entry, dx, dy) {
      entry.animLastTransform = { kind: "offset", dx, dy };
      for (const [inst, base] of this._liveTransforms(entry)) {
        const [ox, oy] = this._originOf(base);
        inst.x = ox + dx;
        inst.y = oy + dy;
      }
    }

    _applyInstanceScale(entry, factor) {
      const [cx, cy] = this._getLayerPivot(entry.ref);
      entry.animLastTransform = { kind: "scale", factor, cx, cy };
      for (const [inst, base] of this._liveTransforms(entry)) {
        const [ox, oy] = this._originOf(base);
        inst.x = cx + (ox - cx) * factor;
        inst.y = cy + (oy - cy) * factor;
        if (typeof base.width  === "number") inst.width  = base.width  * factor;
        if (typeof base.height === "number") inst.height = base.height * factor;
      }
    }

    // Settles instances back onto their baselines, using the LIVE origin so a child lands at its
    // offset from wherever Anchor has since moved its parent to. Called when a transition
    // completes, is interrupted, or its layer is untracked - a transition must never leave
    // objects parked where the animation had them.
    _restoreInstanceTransforms(entry) {
      this._withPinnedInstances(entry, () => {
        for (const [inst, base] of this._liveTransforms(entry)) {
          this._restoreOneInstance(inst, base);
        }
      });
    }

    _restoreOneInstance(inst, base) {
      const [ox, oy] = this._originOf(base);
      inst.x = ox;
      inst.y = oy;
      this._restoreOneInstanceSize(inst, base);
    }

    _restoreOneInstanceSize(inst, base) {
      if (typeof base.width  === "number" && typeof inst.width  === "number") inst.width  = base.width;
      if (typeof base.height === "number" && typeof inst.height === "number") inst.height = base.height;
    }

    // A closing transition whose per-object animations outlast the layer tween defers resetting
    // its objects until the layer has been hidden (see _completeAnim). Apply it now if pending.
    _flushDeferredReset(entry) {
      const type = entry?.animDeferredReset;
      if (!type) return;
      entry.animDeferredReset = null;
      this._resetAnimProperties(entry, type);
    }

    _unwindInstanceTransforms(entry) {
      this._flushDeferredReset(entry);
      if (entry && entry.animBaseTransforms) this._restoreInstanceTransforms(entry);
      // A cursor left with ownership suspended would be frozen for good.
      this._resumePositionOwners(entry);
    }

    // Where an instance should be right now, given its origin and the transform last applied.
    _expectedTransform(base, last) {
      const [ox, oy] = this._originOf(base);
      if (last.kind === "scale") {
        return {
          x: last.cx + (ox - last.cx) * last.factor,
          y: last.cy + (oy - last.cy) * last.factor,
          width:  typeof base.width  === "number" ? base.width  * last.factor : undefined,
          height: typeof base.height === "number" ? base.height * last.factor : undefined,
        };
      }
      return { x: ox + last.dx, y: oy + last.dy, width: base.width, height: base.height };
    }

    // Reconciles animation baselines with anything else that moved these instances since the
    // last frame. An instance still exactly where this plugin put it was not touched by anyone
    // else, so its baseline stands. A deviation gets one of two treatments:
    //
    //  - On a display-size change, or on an instance carrying Anchor: the mover writes an
    //    ABSOLUTE position and discards the offset the transition was applying, so the deviated
    //    position IS the instance's new home. Adopt it as the baseline and the transition
    //    finishes into the new home instead of restoring a stale one.
    //
    //  - Any other frame: the mover is unidentifiable, and guessing wrong is destructive.
    //    Adopting is right for an absolute reposition but catastrophic for a behaviour adding a
    //    delta per frame - each frame would fold the offset into the baseline and the object
    //    would accelerate off-screen. So the instance is released and left where the mover put
    //    it. Whoever moved it last owns it: no fight, no ratchet.
    _reconcileExternalTransforms(entry, viewportChanged) {
      const last = entry.animLastTransform;
      if (!last) return { rebased: 0, released: [] };

      const release = [];
      const released = new Set();
      let rebased = 0;

      for (const [inst, base] of this._liveTransforms(entry)) {
        const expected = this._expectedTransform(base, last);
        const dx = inst.x - expected.x;
        const dy = inst.y - expected.y;
        const moved =
          Math.abs(dx) > REBASE_EPSILON_PX ||
          Math.abs(dy) > REBASE_EPSILON_PX;
        // Size is judged separately: an Anchor set to both edges resizes without moving.
        const resized =
          (typeof expected.width === "number" && typeof inst.width === "number" &&
            Math.abs(inst.width - expected.width) > REBASE_EPSILON_PX) ||
          (typeof expected.height === "number" && typeof inst.height === "number" &&
            Math.abs(inst.height - expected.height) > REBASE_EPSILON_PX);

        if (!moved && !resized) continue;

        // Sub-pixel differences are not somebody taking ownership — they are rounding: a project
        // with pixel rounding on, an addon that reads and rewrites a position, float error in a
        // long chain. Releasing on those would drop instances out of the animation for no visible
        // reason, so they are ignored and the next write corrects them.
        const deviation = Math.max(Math.abs(dx), Math.abs(dy));
        if (moved && !resized && deviation < RELEASE_MIN_DEVIATION_PX) continue;

        if (!viewportChanged && !this._hasAnchorBehavior(inst)) {
          release.push(inst);
          // Releasing stops US writing it, but its parent may still be animated — and C3 propagates
          // a parent's resize by scaling each child's OFFSET and size. With nobody re-asserting the
          // child's own value that compounds every frame, so a released child drifts and grows for
          // the rest of the transition. (A slide only translates, and a parent returning home nets
          // to zero, which is why this only ever showed up on scale.) Pin it so propagation cannot
          // touch it while its own mover stays free to move it between frames.
          entry.animPinned ??= new Map();
          entry.animPinned.set(inst, { uid: inst.uid });
          // ALWAYS put it back on its baseline before handing it over. Leaving it "where the mover
          // put it" sounds respectful but strands this transition's displacement on the instance:
          // it is dropped from the animation, never restored, and the NEXT transition captures the
          // displaced position as its new baseline. Over repeated open/close cycles that compounds
          // without limit — an object ends up thousands of pixels off-screen.
          //
          // The cost is that a one-shot absolute reposition made mid-transition is undone. That is
          // the lesser evil: anything actively driving the instance re-applies its own position on
          // its next tick anyway, which is precisely the case this branch exists for.
          this._restoreOneInstance(inst, base);
          const mover = this._behaviorNameFrom(inst, MOVEMENT_BEHAVIORS);
          released.add(
            `${this._describeInstance(inst)} (${mover ? mover + ", " : ""}put back, ` +
            `moved by ${dx.toFixed(2)},${dy.toFixed(2)}px${resized ? " and resized" : ""})`
          );
          continue;
        }

        if (moved) {
          base.x = inst.x;
          base.y = inst.y;
        }
        if (resized) {
          if (typeof inst.width  === "number") base.width  = inst.width;
          if (typeof inst.height === "number") base.height = inst.height;
        }
        rebased++;
      }

      for (const inst of release) entry.animBaseTransforms.delete(inst);
      return { rebased, released: [...released] };
    }

    _getViewportSize() {
      const rt = this.runtime;
      if (typeof rt.getViewportSize === "function") {
        const size = rt.getViewportSize();
        if (Array.isArray(size) && size.length >= 2) return [size[0], size[1]];
      }
      if (typeof rt.viewportWidth === "number" && typeof rt.viewportHeight === "number") {
        return [rt.viewportWidth, rt.viewportHeight];
      }
      return null;
    }

    // Runs every frame from _tick(), which C3 calls after behaviours have ticked
    // (pretick -> behaviours -> tick), so Anchor's correction for this frame, and any behaviour
    // movement, has already landed by the time we look.
    _syncExternalTransforms() {
      const size = this._getViewportSize();
      const previous = this._lastViewport;
      if (size) this._lastViewport = size;
      const viewportChanged =
        !!size && !!previous && (previous[0] !== size[0] || previous[1] !== size[1]);

      let rebased = 0;
      const released = new Set();
      for (const name of this._animatingLayers) {
        const entry = this._getEntry(name);
        if (!entry) continue;
        const result = this._reconcileExternalTransforms(entry, viewportChanged);
        rebased += result.rebased;
        for (const name of result.released) released.add(name);
      }

      if (viewportChanged) {
        this._log(
          `Viewport ${previous[0]}x${previous[1]} -> ${size[0]}x${size[1]}: re-derived ${rebased} animation baseline(s)`
        );
      }
      if (released.size > 0) {
        this._log(`Released from the animation, moved by something else: ${[...released].join(", ")}`);
      }
    }

    // A C3 layer's scroll position is the centre of what that layer shows, which is the
    // natural pivot for a scale. Reading it is safe even where writing it has no effect.
    _getLayerPivot(layerRef) {
      const ref = this._getAnimTargetLayers(layerRef)[0] ?? layerRef;
      return [
        typeof ref.scrollX === "number" ? ref.scrollX : this.runtime.layout.width / 2,
        typeof ref.scrollY === "number" ? ref.scrollY : this.runtime.layout.height / 2,
      ];
    }

    _resetAnimProperties(entry, type) {
      switch (type) {
        case "fade":
          for (const l of this._getAnimTargetLayers(entry.ref)) {
            l.opacity = entry.animBaseOpacities?.get(l) ?? 1;
          }
          break;
        case "slideLeft":
        case "slideRight":
        case "slideUp":
        case "slideDown":
          this._restoreInstanceTransforms(entry);
          break;
        case "scaleDown":
        case "scaleUp":
          this._restoreInstanceTransforms(entry);
          for (const l of this._getAnimTargetLayers(entry.ref)) {
            l.opacity = entry.animBaseOpacities?.get(l) ?? 1;
          }
          break;
      }
    }

    _startAnim(entry, dir, onComplete, isBackNav = false) {
      const config = this._getAnimConfig(entry);

      if (entry.animating) this._completeAnim(entry);

      // Compute effective animation type (mirrored for back-navigation if toggled)
      let effectiveType = config.type;
      if (isBackNav && config.mirrorOnBack && dir === "closing") {
        effectiveType = this._mirrorAnimType(effectiveType);
      }
      entry.animEffectiveType = effectiveType;

      if (effectiveType === "none") {
        onComplete();
        return;
      }

      const isScale = effectiveType === "scaleDown" || effectiveType === "scaleUp";
      const isSlide = effectiveType.startsWith("slide");

      // Objects and opacities must be back at rest before anything is captured from them.
      this._flushDeferredReset(entry);

      // Capture the authored opacity of each target layer so _applyAnimValue can work in
      // deltas and _resetAnimProperties can restore exactly. Captured fresh every time: an
      // interrupted transition has already been completed (and its opacities restored) above,
      // and reusing an older capture would overwrite opacity changes made by the project since.
      entry.animBaseOpacities = new Map();
      for (const l of this._getAnimTargetLayers(entry.ref)) {
        entry.animBaseOpacities.set(l, l.opacity);
      }

      // Slide and scale transform instances, so they need each instance's starting position
      // and size. Only swept for those types — a fade should not pay for an instance scan.
      // Pins from an earlier slide/scale must not carry into a fade.
      entry.animPinned = null;
      entry.animBaseTransforms = isSlide || isScale ? this._captureInstanceTransforms(entry) : null;
      // Must happen before the first _applyAnimValue() below, so the clamp is already off on the
      // very first displaced frame. Only slide and scale move objects; a fade leaves positions
      // alone and needs no suspension.
      this._resumePositionOwners(entry);
      entry.animSuspendedOwners = isSlide || isScale ? this._suspendPositionOwners(entry.ref) : null;
      entry.animLastTransform = null;
      // Baseline the viewport here too, so the first tick of a transition doesn't mistake a
      // resize that happened while nothing was animating for one that happened mid-flight.
      this._lastViewport = this._getViewportSize();

      const { from, to } = this._getAnimValues(effectiveType, dir);

      entry.animating     = true;
      entry.animDir       = dir;
      entry.animProgress  = 0;
      entry.animElapsed   = 0;
      entry.animFrom      = from;
      entry.animTo        = to;
      entry.animOnComplete = onComplete;

      // Match Aekiro's scale behavior: opacity uses a short, separate tween so elastic/back easings
      // affect only scale and not alpha readability. Applied to the target layers, for the same
      // reason the fade is — a group root's opacity doesn't reach the content in its sublayers.
      entry.animOpacityEnabled  = isScale;
      entry.animOpacityElapsed  = 0;
      entry.animOpacityDuration = SCALE_OPACITY_DURATION_MS;
      if (entry.animOpacityEnabled) {
        entry.animOpacityFrom = dir === "opening" ? 0 : 1;
        entry.animOpacityTo   = dir === "opening" ? 1 : 0;
        this._applyLayerOpacityFraction(entry, entry.animOpacityFrom);
      }

      entry.ref.isVisible     = true;
      entry.ref.isInteractive = false;
      this._setLayerCollisions(entry, false);

      this._applyAnimValue(entry, effectiveType, from);
      this._setTicking(true);
      // Starting from idle: the last recorded frame may be long ago (ticking can stay on while the
      // motion watchdog waits), and that gap must not land in this transition's first frame.
      if (this._animatingLayers.size === 0) this._lastTickMs = undefined;
      this._animatingLayers.add(entry.name);
      this._log(`Anim start: ${entry.name} ${dir} (${effectiveType}, ${config.duration}ms, ${config.easing})`);
      const opacityEasing = this._easingForType(effectiveType, config.easing);
      if (opacityEasing !== config.easing) {
        this._log(`  ${config.easing} overshoots past 1 and opacity clamps there — using ${opacityEasing} for this fade`);
      }
    }

    _completeAnim(entry) {
      const config = this._getAnimConfig(entry);
      const effectiveType = entry.animEffectiveType ?? config.type;
      this._applyAnimValue(entry, effectiveType, entry.animTo);
      if (entry.animOpacityEnabled) {
        this._applyLayerOpacityFraction(entry, entry.animOpacityTo);
      }
      // Closing with per-object animations still running: the layer stays visible until they
      // finish, so resetting now would pop every object back into its open state on screen.
      // Hold them at the closed pose; the barrier resets them once the layer is hidden.
      if (entry.animDir === "closing" && entry.animMotionsPending > 0) {
        entry.animDeferredReset = effectiveType;
      } else {
        this._resetAnimProperties(entry, effectiveType);
      }

      // The layer's tween is done, but per-object animations may still be running; the barrier
      // resumes owners once those finish. Resuming here as well covers the no-motions case and
      // guarantees ownership is never left suspended if a motion never reports back.
      if (!entry.animMotionsPending) this._resumePositionOwners(entry);

      entry.animating    = false;
      entry.animDir      = "";
      entry.animProgress = 1;
      entry.animOpacityEnabled = false;
      this._animatingLayers.delete(entry.name);

      const cb = entry.animOnComplete;
      entry.animOnComplete = null;

      cb?.();
      this._log(`Anim complete: ${entry.name}`);
    }

    _tickAnimations(dt) {
      // Iterate over a snapshot so callbacks that end/replace animations cannot invalidate traversal.
      for (const name of [...this._animatingLayers]) {
        const entry         = this._getEntry(name);
        if (!entry) {
          this._animatingLayers.delete(name);
          continue;
        }
        const config        = this._getAnimConfig(entry);
        const effectiveType = entry.animEffectiveType ?? config.type;

        const duration = Math.max(0, config.duration ?? 0);
        entry.animElapsed += dt;
        const t      = duration <= 0 ? 1 : Math.min(entry.animElapsed / duration, 1);
        const easedT = this._applyEasing(t, this._easingForType(effectiveType, config.easing));
        const value  = entry.animFrom + (entry.animTo - entry.animFrom) * easedT;

        entry.animProgress = t;
        this._applyAnimValue(entry, effectiveType, value);

        if (entry.animOpacityEnabled) {
          entry.animOpacityElapsed += dt;
          const ot = Math.min(entry.animOpacityElapsed / entry.animOpacityDuration, 1);
          const easedOpacityT = this._applyEasing(ot, OPACITY_EASING_FALLBACK);
          const o = entry.animOpacityFrom + (entry.animOpacityTo - entry.animOpacityFrom) * easedOpacityT;
          this._applyLayerOpacityFraction(entry, o);
        }

        if (t >= 1) this._completeAnim(entry);
      }
    }

    // ─────────────────────────────────────────────────────────
    // State application
    // ─────────────────────────────────────────────────────────

    _applyState(entry, state) {
      switch (state) {
        case "visible":
          entry.ref.isVisible     = true;
          entry.ref.isInteractive = true;
          this._setLayerCollisions(entry, true);
          break;
        case "hidden":
          entry.ref.isVisible     = false;
          entry.ref.isInteractive = false;
          this._setLayerCollisions(entry, false);
          break;
        case "disabled":
          entry.ref.isVisible     = true;
          entry.ref.isInteractive = false;
          this._setLayerCollisions(entry, false);
          break;
        case "focused":
          entry.ref.isVisible     = true;
          entry.ref.isInteractive = true;
          this._setLayerCollisions(entry, true);
          break;
      }
      entry.state = state;
    }

    // "Set collisions off when hidden". Turning off remembers which objects had collisions on, so
    // that something that was off on purpose is never turned on.
    _setLayerCollisions(entry, enabled) {
      if (!entry.manageCollisions) return;
      if (enabled) {
        if (!this._isCoveredByScreen(entry)) this._giveBackCollisions(entry);
        return;
      }
      // Added to what is already remembered: closing turns them off more than once.
      entry._savedCollisions ??= new Set();
      for (const inst of this._getAllInstancesOnLayer(entry.ref)) {
        if (inst.isCollisionEnabled !== true) continue;
        entry._savedCollisions.add(inst);
        inst.isCollisionEnabled = false;
      }
      this._log(`Collisions off: ${entry.name}`);
    }

    _giveBackCollisions(entry) {
      const saved = entry?._savedCollisions;
      if (!saved) return;
      entry._savedCollisions = null;
      const live = new Set(this._getAllInstancesOnLayer(entry.ref));
      for (const inst of saved) if (live.has(inst)) inst.isCollisionEnabled = true;
      this._log(`Collisions on: ${entry.name}`);
    }

    // True for a screen or HUD that is behind an open screen which blocks input behind it.
    _isCoveredByScreen(entry) {
      if (entry.role !== "normal") return false;
      const index = this._focusStack.findLastIndex((f) => f.layerName === entry.name);
      return this._focusStack.slice(index + 1).some((f) => this._getEntry(f.layerName)?.isModal);
    }

    // For when the layers in front changed: every layer that is not opening or closing gets the
    // collisions that belong to its state.
    _syncCollisions() {
      for (const entry of this._layers.values()) {
        if (!entry.manageCollisions || entry.absent || !entry.ref || this._isInTransition(entry)) continue;
        // A layer that was already hidden when it was set up is recorded as "visible", so ask it too.
        const open = entry.ref.isVisible && (entry.state === "visible" || entry.state === "focused");
        this._setLayerCollisions(entry, open && !this._isCoveredByScreen(entry));
      }
    }

    // Every instance on a layer, including all sublayers when layerRef is a group layer.
    // NOTE: this.runtime.objects is a plain object keyed by object class name — it is NOT
    // iterable, so `for (const t of this.runtime.objects)` throws. Enumerate with
    // Object.values(). Families also appear in runtime.objects and report their members'
    // instances, so results are deduped to avoid handling an instance twice.
    // One sweep per transition start: the transition wrappers open a cache scope so the several
    // helpers that each need "every instance on this layer" (per-object animations, capture,
    // owner suspension, collisions) and their behaviour lists share one pass over the project.
    _withSweepCache(fn) {
      if (this._sweepCache) return fn();
      this._sweepCache = { instances: new Map(), behaviors: new Map() };
      try { return fn(); } finally { this._sweepCache = null; }
    }

    // _playOpen / _playClose fire their addon's event-sheet triggers synchronously, and those can
    // create or destroy instances on the layer. The sweep taken before them is then stale, so drop
    // it and let the capture that follows sweep again. Only paid when per-object animations exist.
    _invalidateSweepAfterMotions(motions) {
      if (motions.length > 0 && this._sweepCache) {
        this._sweepCache = { instances: new Map(), behaviors: new Map() };
      }
    }

    _getAllInstancesOnLayer(layerRef) {
      const cache = this._sweepCache;
      if (cache?.instances.has(layerRef)) return cache.instances.get(layerRef);
      const result = this._sweepInstancesOnLayer(layerRef);
      cache?.instances.set(layerRef, result);
      return result;
    }

    _sweepInstancesOnLayer(layerRef) {
      // Collect the target layer plus every descendant layer up front, then sweep once.
      const layers = new Set([layerRef]);
      const addSublayers = (ref) => {
        for (const sub of this._getDirectSublayers(ref)) {
          if (layers.has(sub)) continue;
          layers.add(sub);
          addSublayers(sub);
        }
      };
      addSublayers(layerRef);

      const objClasses = Object.values(this.runtime.objects ?? {});
      if (objClasses.length === 0) {
        this._log("Warning: no object classes enumerable from runtime.objects");
      }

      const found = new Set();
      for (const objClass of objClasses) {
        if (!objClass || typeof objClass.getAllInstances !== "function") continue;
        for (const inst of objClass.getAllInstances()) {
          if (layers.has(inst.layer)) found.add(inst);
        }
      }
      return [...found];
    }

    // Duck-typed discovery for per-object transition behaviors (e.g. FlourishCue).
    // No hardcoded addon IDs so companion addons can integrate via method contract.
    //
    // An instance holding one of these animates ITSELF: _playOpen/_playClose drive its own
    // position, size and opacity every tick (FlourishCue works in parent-local coordinates, so
    // it also stays correct under a parent this transition is moving). The layer transition must
    // therefore not transform it as well — see _selfAnimatingBehavior, which shares this exact
    // predicate so the two paths can never disagree about who owns an instance.
    _selfAnimatingBehavior(inst) {
      for (const [, b] of this._behaviorsOf(inst)) {
        if (typeof b._playOpen === "function" && typeof b._playClose === "function") return b;
      }
      return null;
    }

    _collectFlourishCue(layerRef) {
      const result = [];
      for (const inst of this._getAllInstancesOnLayer(layerRef)) {
        const b = this._selfAnimatingBehavior(inst);
        if (b) result.push(b);
      }
      return result;
    }

    // ─────────────────────────────────────────────────────────
    // Timescale helpers
    // ─────────────────────────────────────────────────────────

    _actSetLayerTimescale(layerName, instanceTimescale, runtimeTimescale) {
      const entry = this._getEntryOrWarn(layerName, "Set time scale");
      if (!entry) return;
      if (instanceTimescale >= 0) {
        for (const instance of this._getAllInstancesOnLayer(entry.ref)) {
          instance.timeScale = instanceTimescale;
        }
        this._log(`Instance timescale set to ${instanceTimescale} on layer: ${layerName}`);
      }
      entry.runtimeTimescale = runtimeTimescale < 0 ? null : runtimeTimescale;
      this._log(`Runtime timescale override: ${entry.runtimeTimescale ?? "none"} on layer: ${layerName}`);
    }

    // Game time scale while a screen or popup is open. Negative = leave the game's time scale alone.
    _actSetGameTimeScale(layerName, timeScale) {
      const entry = this._getEntryOrWarn(layerName, "Set game time scale while open");
      if (!entry) return;
      const isOpen = this._isOpen(layerName);
      if (isOpen) this._restoreRuntimeTimescale(entry);
      entry.runtimeTimescale = timeScale < 0 ? null : timeScale;
      if (isOpen) this._applyRuntimeTimescale(entry);
    }

    _actResetLayerTimescale(layerName) {
      const entry = this._getEntry(layerName);
      if (!entry) return;
      for (const instance of this._getAllInstancesOnLayer(entry.ref)) {
        if (typeof instance.restoreTimeScale === "function") instance.restoreTimeScale();
        else instance.timeScale = 1;
      }
      entry.runtimeTimescale = null;
      this._restoreRuntimeTimescale(entry);
      this._log(`Timescales reset on layer: ${layerName}`);
    }

    _applyRuntimeTimescale(entry) {
      if (entry.runtimeTimescale === null) return;
      entry.savedRuntimeTimescale = this.runtime.timeScale;
      this.runtime.timeScale = entry.runtimeTimescale;
      this._log(`Runtime timescale → ${entry.runtimeTimescale} (was ${entry.savedRuntimeTimescale})`);
    }

    _restoreRuntimeTimescale(entry) {
      if (entry.savedRuntimeTimescale === null) return;
      this.runtime.timeScale = entry.savedRuntimeTimescale;
      this._log(`Runtime timescale restored → ${entry.savedRuntimeTimescale}`);
      entry.savedRuntimeTimescale = null;
    }

    // ─────────────────────────────────────────────────────────
    // Sublayer ordering helpers
    // ─────────────────────────────────────────────────────────

    _getSublayerIndex(ref) {
      const containerRef = this._getContainerRef();
      if (!containerRef) return -1;
      let i = 0;
      for (const layer of this._getDirectSublayers(containerRef)) {
        if (layer === ref) return i;
        i++;
      }
      return -1;
    }

    // Brings a layer in front of every other layer in `names` that it is currently behind.
    _raiseSublayerAbove(ref, names) {
      const child = this._getContainerDirectChild(ref);
      let topRef = null;
      let max = this._getSublayerIndex(child);
      for (const name of names) {
        const other = this._getEntry(name);
        if (!other?.ref) continue;
        const otherChild = this._getContainerDirectChild(other.ref);
        const index = this._getSublayerIndex(otherChild);
        if (index > max) { max = index; topRef = otherChild; }
      }
      if (topRef) this._moveSublayerNextTo(child, topRef, "above");
    }

    _screenNames() {
      return [...this._layers.values()].filter((e) => e.role === "normal" && !e.absent).map((e) => e.name);
    }

    _moveSublayerNextTo(ref, otherRef, where) {
      const child = this._getContainerDirectChild(ref);
      const other = this._getContainerDirectChild(otherRef);
      const from = this._getSublayerIndex(child);
      const to = this._getSublayerIndex(other);
      if (from < 0 || to < 0 || from === to) return;
      if (from === to + (where === "above" ? 1 : -1)) return;   // already there
      const layout = this.runtime.layout;
      if (typeof layout.moveLayer === "function") layout.moveLayer(child, other, where);
      else this._log("WARNING: layout.moveLayer not available - layers keep their editor order");
    }

    _moveSublayerToIndex(ref, targetIndex) {
      const siblings = this._getDirectSublayers(this._getContainerRef());
      const from = siblings.indexOf(ref);
      const to = Math.min(Math.max(targetIndex, 0), siblings.length - 1);
      if (from < 0 || from === to) return;
      this._moveSublayerNextTo(ref, siblings[to], from < to ? "above" : "below");
    }

    // ─────────────────────────────────────────────────────────
    // Interactive snapshot helpers
    // ─────────────────────────────────────────────────────────

    _snapshotInteractive() {
      const snap = new Map();
      for (const entry of this._layers.values()) {
        if (entry.role === "normal" && !entry.absent) snap.set(entry.name, this._inputWhenSettled(entry));
      }
      // Screens that are still closing have not given input back yet, so take that over from them.
      for (const e of this._layers.values()) {
        for (const [name, on] of e.closingFrame?.interactiveSnapshot ?? []) {
          if (on) snap.set(name, true);
        }
      }
      return snap;
    }

    // The state a screen goes back to when it is closed again. Not simply its state right now: it can
    // be opened while its last closing animation is still running, or twice in one back history.
    _stateBeforeOpening(entry) {
      const open = this._focusStack.find((f) => f.layerName === entry.name);
      if (open) return open.returnTo;
      if (this._isInTransition(entry)) {
        const target = entry.transitionDir === "closing" ? this._closingTarget(entry) : entry.openingState;
        if (target) return target;
      }
      return entry.state === "focused" ? "hidden" : entry.state;
    }

    // The state a closing animation is heading for.
    _closingTarget(entry) {
      return entry.pendingState ?? (entry.closingFrame ? this._stateAfterClosing(entry.closingFrame) : "hidden");
    }

    // The state of a screen once `frame` is closed: still open if it is further back as well.
    _stateAfterClosing(frame) {
      return this._focusStack.some((f) => f.layerName === frame.layerName) ? "focused" : frame.returnTo;
    }

    _applyClosedFrame(entry, frame) {
      const state = this._stateAfterClosing(frame);
      const isCovered = this._isCoveredByScreen(entry);
      this._applyState(entry, state);
      if (isCovered) entry.ref.isInteractive = false;
      if (isCovered || state !== "focused") this._forgetPopupBlock(entry);
    }

    // Whether the layer takes input, or will once its animation has finished.
    _inputWhenSettled(entry) {
      if (!entry.ref) return false;
      if (this._isInTransition(entry)) {
        const isClosing = entry.transitionDir === "closing";
        if (isClosing && this._isCoveredByScreen(entry)) return false;
        const target = isClosing ? this._closingTarget(entry) : entry.openingState;
        return target !== "hidden" && target !== "disabled" && !this._isHeldByScreen(entry);
      }
      if ([...this._layers.values()].some((e) => e.blockedLayers.has(entry.name))) return true;   // only by a popup
      return entry.ref.isInteractive ?? false;
    }

    // Whether a screen that opened during this layer's animation still blocks its input.
    _isHeldByScreen(entry) {
      return entry.heldBy.some((frame) => this._focusStack.includes(frame));
    }

    // End of an animation that leaves the layer open.
    _applyOpened(entry, state) {
      this._applyState(entry, state);
      if (this._isHeldByScreen(entry)) entry.ref.isInteractive = false;
      this._reapplyPopupBlocks();
    }

    // Set visible decides over a layer while screens are open or closing: when they give input
    // back, they must use this instead of how the layer was when they opened.
    _rememberInput(entry, on) {
      if (!on) this._forgetPopupBlock(entry);
      const index = this._focusStack.findLastIndex((f) => f.layerName === entry.name);
      let value = on;
      for (const frame of this._focusStack.slice(index + 1)) {
        frame.interactiveSnapshot.set(entry.name, value);
        if (this._getEntry(frame.layerName)?.isModal) value = false;
      }
      for (const e of this._layers.values()) {
        if (e !== entry) e.closingFrame?.interactiveSnapshot.set(entry.name, on);
      }
    }

    _restoreInteractiveSnapshot(snapshot) {
      for (const [name, wasInteractive] of snapshot) {
        const entry = this._getEntry(name);
        // One that is opening or closing settles this at the end of its animation.
        if (entry?.ref && !this._isInTransition(entry)) entry.ref.isInteractive = wasInteractive;
      }
      this._reapplyPopupBlocks();
      this._syncCollisions();
    }

    // Gives input back for a screen whose closing animation ended or was cut short.
    _finishClosingFrame(entry) {
      const frame = entry.closingFrame;
      if (!frame) return;
      entry.closingFrame = null;
      this._restoreInteractiveSnapshot(frame.interactiveSnapshot);
    }

    // `frame` was opened or closed while other screens are still closing. It gives input back in
    // their place, so that whichever finishes last does not undo it.
    _takeOverClosingFrames(frame) {
      for (const e of this._layers.values()) {
        if (!e.closingFrame || e.closingFrame === frame) continue;
        for (const [name, on] of e.closingFrame.interactiveSnapshot) {
          if (!frame.interactiveSnapshot.has(name)) frame.interactiveSnapshot.set(name, on);
        }
        e.closingFrame.interactiveSnapshot = new Map();
      }
    }

    // ─────────────────────────────────────────────────────────
    // Tick
    // ─────────────────────────────────────────────────────────

    _tick() {
      if (!this._hubTicked) {
        this._hubTicked = true;
        this._initRuntime();
        this._hubRegister();
      }
      // Transitions completing this frame publish one coalesced snapshot; the scope's flush also
      // acts as a safety net for anything marked dirty outside an action.
      this._hubAction("transition", () => this._tickBody());
    }

    _tickBody() {
      if (!this._ready) this._ready = true;  // set on first tick so the debugger knows C3 is fully initialised
      this._checkAnchors();
      if (this._tickNotifications()) return;
      if (this._animatingLayers.size === 0) {
        // Keep ticking while per-object animations are still outstanding, purely so the watchdog
        // below can run: a companion addon that never reports back would otherwise leave Anchor
        // and cursor clamps suspended for good, with no tick left to notice.
        if (this._tickMotionWatchdog(this._uiDeltaMs())) return;
        this._lastTickMs = undefined;
        this._setTicking(false);
        return;
      }
      this._syncExternalTransforms();
      this._tickAnimations(this._uiDeltaMs());
    }

    // While notifications are on screen the frame time is shared with the layer transitions.
    // Returns false when there are none, and the usual tick goes on.
    _tickNotifications() {
      const busy = [...this._layers.values()].filter((e) => e.notifications?.isBusy);
      if (busy.length === 0) return false;
      const dt = this._uiDeltaMs();
      if (this._animatingLayers.size > 0) {
        this._syncExternalTransforms();
        this._tickAnimations(dt);
      } else {
        this._tickMotionWatchdog(dt);
      }
      for (const entry of busy) entry.notifications?.tick(dt);
      return true;
    }

    // Wall-clock frame time in ms. UI transitions must not use runtime.dt: it is scaled by the
    // game timescale, so a screen that pauses the game (game-while-open timescale 0) would freeze
    // its own opening transition. Capped so a suspended tab does not complete a tween in one jump.
    _uiDeltaMs() {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      const prev = this._lastTickMs;
      this._lastTickMs = now;
      if (prev === undefined) {
        const ts = this.runtime.timeScale;
        return ts > 0 ? (this.runtime.dt * 1000) / ts : 1000 / 60;
      }
      return Math.min(Math.max(now - prev, 0), 250);
    }

    // ─────────────────────────────────────────────────────────
    // Waits for outstanding per-object animations to report back, and gives up after a bounded
    // number of frames so a companion addon that never calls its completion callback cannot leave
    // Anchor or a cursor clamp switched off permanently. Returns true while still waiting.
    _tickMotionWatchdog(dt) {
      let waiting = false;
      for (const entry of this._layers.values()) {
        // Only worth waiting on while this plugin is holding something hostage: suspended
        // Anchor / cursor behaviours, or a closing layer's objects held at the closed pose.
        if (!entry.animMotionsPending || !(entry.animSuspendedOwners?.length || entry.animDeferredReset)) continue;
        entry.animMotionWaitMs = (entry.animMotionWaitMs ?? 0) + dt;
        if (entry.animMotionWaitMs < MOTION_WATCHDOG_MS) {
          waiting = true;
          continue;
        }
        this._warnOnce(
          `motionstuck:${entry.name}`,
          `${entry.animMotionsPending} per-object transition animation(s) on "${entry.name}" never ` +
          `reported completion after ${MOTION_WATCHDOG_MS / 1000} s. Treating them as finished so the ` +
          `layer reaches its end state and Anchor and cursor behaviours are handed back.`
        );
        entry.animMotionsPending = 0;
        entry.animMotionWaitMs = 0;
        // Complete the transition rather than just releasing what it holds: for a closing layer the
        // barrier hides it BEFORE its objects are put back, so nothing pops back open on screen.
        entry.animBarrier?.force?.();
        this._flushDeferredReset(entry);   // no-ops once the barrier has done it
        this._resumePositionOwners(entry);
      }
      return waiting;
    }

    // ─────────────────────────────────────────────────────────
    // Logging
    // ─────────────────────────────────────────────────────────

    _log(msg) {
      if (this._debug) console.log(`[UIDirector] ${msg}`);
    }

    // Configuration mistakes (missing layer, wrong container, untracked layer) make every
    // action silently do nothing, which is impossible to diagnose. These always warn,
    // regardless of Debug Mode — but only once per distinct problem, so a mistake inside
    // an every-tick event doesn't flood the console.
    _warnOnce(key, msg) {
      this._warned ??= new Set();
      if (this._warned.has(key)) return;
      this._warned.add(key);
      console.warn(`[UIDirector] ${msg}`);
    }

    // ─────────────────────────────────────────────────────────
    // C3 Debugger
    // ─────────────────────────────────────────────────────────

    _getDebuggerProperties() {
      // Guard: wait until the first tick after onCreate() so C3 is fully initialised.
      if (!this._ready) return [];

      const typeName = this.type?.name ?? "UIDirector";
      const sections = [];

      try {

      // ── Summary ──
      const activeScreen = this._focusStack.at(-1)?.layerName ?? "(none)";
      sections.push({
        title: `$${typeName} — Summary`,
        properties: [
          { name: "$Active screen",      value: activeScreen },
          { name: "$Stack depth",        value: this._focusStack.length },
          { name: "$Open popups",        value: this._popupStack.length },
          { name: "$Active tooltip",     value: this._activeTooltip ?? "(none)" },
          { name: "$Animating layers",   value: this._animatingLayers.size },
          { name: "$Runtime timescale",  value: this.runtime.timeScale },
          { name: "$Total tracked",      value: this._layers.size },
          { name: "$Debug mode",         value: this._debug, onedit: v => { this._debug = !!v; } },
        ],
      });

      // ── Focus stack ──
      if (this._focusStack.length > 0) {
        const props = [];
        for (let i = this._focusStack.length - 1; i >= 0; i--) {
          const frame = this._focusStack[i];
          const entry = this._getEntry(frame.layerName);
          const label = i === this._focusStack.length - 1
            ? `$[${i + 1}] ${frame.layerName}  ◀ active`
            : `$[${i + 1}] ${frame.layerName}`;
          props.push({ name: label, value: entry?.state ?? "?" });
        }
        sections.push({ title: `$${typeName} — Focus Stack`, properties: props });
      }

      // ── Open popups ──
      if (this._popupStack.length > 0) {
        const props = [];
        for (const name of this._popupStack) {
          const entry = this._getEntry(name);
          const timer = entry?.dismissTimer !== null ? "  ⏳ auto-dismiss" : "";
          props.push({ name: `$${name}`, value: (entry?.state ?? "?") + timer });
        }
        sections.push({ title: `$${typeName} — Open Popups`, properties: props });
      }

      // ── One section per tracked layer ──
      for (const entry of this._layers.values()) {
        const stateStr = entry.animating
          ? `${entry.state}  (${entry.animDir}  ${(entry.animProgress * 100).toFixed(0)}%)`
          : entry.state;

        const props = [
          { name: "$Role",       value: entry.role },
          { name: "$State",      value: stateStr },
          { name: "$Prev state", value: entry.prevState },
        ];

        if (entry.role === "normal") {
          props.push({ name: "$Modal",          value: entry.isModal });
          props.push({ name: "$Mirror on back", value: this._getAnimConfig(entry).mirrorOnBack });
        }

        if (entry.manageCollisions) {
          props.push({ name: "$Sync collisions", value: true });
        }

        if (entry.animType !== null || entry.animDuration !== null || entry.animEasing !== null) {
          props.push({
            name:  "$Anim override",
            value: `${entry.animType ?? "default"}  ${entry.animDuration ?? "default"}ms  ${entry.animEasing ?? "default"}`,
          });
        }

        if (entry.tags.length > 0) props.push({ name: "$Tags", value: entry.tags.join(" ") });
        if (entry.notifications) props.push({ name: "$Notifications", value: entry.notifications.count });

        if (entry.runtimeTimescale !== null) {
          props.push({ name: "$Runtime timescale (on open)", value: entry.runtimeTimescale });
        }
        if (entry.savedRuntimeTimescale !== null) {
          props.push({ name: "$Runtime timescale (saved)", value: entry.savedRuntimeTimescale });
        }

        if (entry.customData.size > 0) {
          for (const [k, v] of entry.customData) {
            props.push({ name: `$data.${k}`, value: v });
          }
        }

        sections.push({ title: `$Layer: ${entry.name}`, properties: props });
      }

      } catch (e) { console.error("[UIDirector] _getDebuggerProperties error:", e); }

      return sections;
    }

    // ─────────────────────────────────────────────────────────
    // Action implementations
    // ─────────────────────────────────────────────────────────

    // Trigger filter: a blank layer name matches every layer.
    _isLastChanged(layerName) {
      return !layerName || this._lastChangedLayer === layerName;
    }

    // Backs the "Is layer" condition.
    _layerIs(layerName, what) {
      const entry = this._getEntry(layerName);
      if (!entry) return false;
      switch (what) {
        case "ready":       return (entry.state === "visible" || entry.state === "focused") && !entry.animating;
        case "animating":   return entry.animating;
        case "interactive": return !!entry.ref?.isInteractive;
        case "inhistory":   return this._focusStack.some((f) => f.layerName === layerName);
        case "blocking":    return !!entry.isModal;
        case "setup":       return true;
        default:            return entry.state === what;
      }
    }

    _markLastChanged(layerName, state) {
      this._lastChangedLayer = layerName;
      this._lastChangedState = state;
    }

    _emitLayerStateChanged() {
      this._trigger("OnLayerStateChanged");
      this._trigger("OnAnyLayerStateChanged");
    }

    _cancelDismissTimer(entry) {
      if (entry?.dismissTimer === null || entry?.dismissTimer === undefined) {
        return false;
      }
      clearTimeout(entry.dismissTimer);
      entry.dismissTimer = null;
      return true;
    }

    // Returns a signal function; `signal.force()` completes the barrier immediately (used by the
    // motion watchdog when a per-object animation never reports back) and `signal.cancel()` disarms
    // it without running `done` (used when a newer transition or a direct state change supersedes it).
    _makeBarrier(count, done) {
      let fired = false;
      const finish = () => {
        if (fired) return;
        fired = true;
        // Completions can arrive at any time (tick, a companion's motion callback, Finish
        // animation): stack changes they make are published at the end of this callback.
        this._hubAction("transition", done);
      };
      let remaining = count;
      const signal = () => {
        if (fired) return;
        remaining--;
        if (remaining <= 0) finish();
      };
      signal.force = finish;
      signal.cancel = () => { fired = true; };
      return signal;
    }

    // Centralized transition wrappers keep action methods focused on intent.
    // OnLayerOpening/OnLayerOpened and OnLayerClosing/OnLayerClosed fire here so
    // every open/close path (navigation, state change, popup) emits them consistently.
    _runOpeningTransition(entry, onOpened) {
      return this._withSweepCache(() => this._runOpeningTransitionInner(entry, onOpened));
    }

    _runOpeningTransitionInner(entry, onOpened) {
      // A close interrupted by this open never completes, so its pending state must not survive to
      // be applied later (by "Finish animation") to the open screen. Cleared before anything here
      // can fire a trigger, so a close started synchronously from those triggers keeps its own.
      entry.pendingState = null;
      entry.openingState = null;
      entry.heldBy = [];
      // A popup's "closing" flag ends when anything supersedes its close (see _isPopupClosing).
      if (entry.role === "popup") this._hubMarkDirty();
      this._lastChangedLayer = entry.name;
      entry.transitionDir = "opening";
      this._trigger("OnLayerOpening");

      // Breadcrumb before the first thing that touches instances: if the log stops here, the
      // failure is in the instance sweep, not in the animation.
      this._log(`Opening ${entry.name} — collecting per-object transition behaviours`);
      const motions = this._collectFlourishCue(entry.ref);
      // Per-object animations can outlast the layer's own tween (their own duration plus delay).
      // Anchor and cursor clamps must stay suspended until they are ALL finished, or a re-enabled
      // Anchor starts fighting a FlourishCue animation that is still running on the same object.
      entry.animMotionsPending = motions.length;
      entry.animMotionWaitMs = 0;
      const superseded = entry.animBarrier;
      const signal = this._makeBarrier(1 + motions.length, () => {
        // Untracked (or re-tracked) while per-object animations were running: not ours any more.
        if (this._layers.get(entry.name) !== entry) return;
        this._resumePositionOwners(entry);
        onOpened?.();
        this._lastChangedLayer = entry.name;
        this._trigger("OnLayerOpened");
      });
      entry.animBarrier = signal;

      // Ensure objects can run their own intro animation immediately.
      entry.ref.isVisible = true;

      const motionDone = this._motionDoneFor(entry, signal);
      for (const m of motions) {
        try {
          m._playOpen(motionDone, MOTION_OPTIONS);
        } catch (_) {
          motionDone();
        }
      }
      this._invalidateSweepAfterMotions(motions);
      this._startAnim(entry, "opening", () => signal());
      // _startAnim has let the interrupted transition finish if it could; if it is still waiting on
      // per-object animations it must never fire now (it would hide this layer or resume owners).
      superseded?.cancel?.();
    }

    // `onBarrier` receives this close's barrier as soon as it is armed, before anything (per-object
    // animations, an instant completion) can run the close or start another transition.
    _runClosingTransition(entry, onClosed, isBackNav = false, onBarrier = null) {
      return this._withSweepCache(() => this._runClosingTransitionInner(entry, onClosed, isBackNav, onBarrier));
    }

    _runClosingTransitionInner(entry, onClosed, isBackNav, onBarrier) {
      if (entry.role === "popup") this._hubMarkDirty();
      this._lastChangedLayer = entry.name;
      entry.transitionDir = "closing";
      entry.heldBy = [];
      this._trigger("OnLayerClosing");

      const motions = this._collectFlourishCue(entry.ref);
      entry.animMotionsPending = motions.length;
      entry.animMotionWaitMs = 0;
      const superseded = entry.animBarrier;
      const signal = this._makeBarrier(1 + motions.length, () => {
        if (this._layers.get(entry.name) !== entry) return;
        onClosed?.();                        // hides the layer
        this._flushDeferredReset(entry);     // objects back to rest, now out of sight
        this._resumePositionOwners(entry);
        this._lastChangedLayer = entry.name;
        this._trigger("OnLayerClosed");
      });
      entry.animBarrier = signal;
      onBarrier?.(signal);

      const motionDone = this._motionDoneFor(entry, signal);
      for (const m of motions) {
        try {
          m._playClose(motionDone, MOTION_OPTIONS);
        } catch (_) {
          motionDone();
        }
      }
      this._invalidateSweepAfterMotions(motions);
      this._startAnim(entry, "closing", () => signal(), isBackNav);
      superseded?.cancel?.();
    }

    // Completion callback handed to each per-object animation. A late callback from a superseded
    // transition must not decrement the newer transition's pending count.
    _motionDoneFor(entry, signal) {
      return () => {
        if (entry.animBarrier === signal && entry.animMotionsPending > 0) entry.animMotionsPending--;
        signal();
      };
    }

    // A state applied directly (no transition) supersedes whatever transition the layer was in:
    // disarm its barrier so it cannot hide or re-show the layer later, and put back anything it
    // was holding (objects at the closed pose, suspended Anchor / cursor behaviours).
    _abandonTransition(entry) {
      if (entry.role === "popup") this._hubMarkDirty();
      entry.animBarrier?.cancel?.();
      entry.animBarrier = null;
      if (entry.animating) this._completeAnim(entry);
      entry.animMotionsPending = 0;
      entry.pendingState = null;
      this._flushDeferredReset(entry);
      this._resumePositionOwners(entry);
      this._finishClosingFrame(entry);
    }

    _prepareForClosing(entry, pendingState = null) {
      entry.ref.isInteractive = false;
      this._setLayerCollisions(entry, false);
      entry.pendingState = pendingState;
    }

    _applyAndClearPendingState(entry) {
      if (entry.pendingState == null) return;   // cleared by a reopen that interrupted this close
      this._applyState(entry, entry.pendingState);
      entry.pendingState = null;
    }

    _createLayerEntry({
      name,
      ref,
      role,
      state = "visible",
      prevState = "visible",
      isModal = true,
      manageCollisions = false,
      mirrorOnBack = null,
      customData = new Map(),
      tags = [],
    }) {
      // Centralized defaults keep tracking and save-load rehydration in sync.
      return {
        name,
        ref,
        absent: false,   // true while the current layout has no layer with this name
        role,
        state,
        prevState,
        isModal,
        manageCollisions,
        customData,
        mirrorOnBack,    // null, like the animation below: not chosen for this layer
        tags,
        notifications: null,
        dismissTimer: null,
        popupTimed: false,
        isToast: false,
        blocksBehind: false,
        blockedLayers: new Set(),
        animType: null,
        animDuration: null,
        animEasing: null,
        animating: false,
        animDir: "",
        transitionDir: "",   // like animDir, but kept until per-object animations finish too
        animProgress: 0,
        animElapsed: 0,
        animFrom: 0,
        animTo: 0,
        animOnComplete: null,
        pendingState: null,
        openingState: null,  // the state Set visible is opening the layer to
        heldBy: [],          // frames of the blocking screens opened during its animation
        closingFrame: null,  // its frame, from Go back until the closing animation has finished
        animBaseTransforms: null,
        animPinned: null,
        animSuspendedOwners: null,
        animDeferredReset: null,
        animBarrier: null,
        animMotionsPending: 0,
        animMotionWaitMs: 0,
        animLastTransform: null,
        animBaseOpacities: null,
        animEffectiveType: null,
        animOpacityEnabled: false,
        animOpacityElapsed: 0,
        animOpacityDuration: SCALE_OPACITY_DURATION_MS,
        animOpacityFrom: 1,
        animOpacityTo: 1,
        runtimeTimescale: null,
        savedRuntimeTimescale: null,
        _savedCollisions: null,
        loadedCollisions: null,   // their uids, until a savegame has finished loading
      };
    }

    // Finds a layer to manage, or says why it cannot.
    _findLayerToSetUp(layerName) {
      const ref = this._resolveLayer(layerName);
      if (ref) return ref;
      const container = this._getContainerRef();
      const names = this._getDirectSublayers(container).map((l) => `"${l.name}"`).join(", ");
      this._warnOnce(
        `track:${this.runtime.layout.name}:${layerName}`,
        `There is no layer named "${layerName}" in "${container.name}" on layout "${this.runtime.layout.name}". ` +
        `Layers found there: ${names || "none"}. Check the spelling, including upper and lower case.`
      );
      return null;
    }

    // Set up layer: role is "normal", "popup", "tooltip", "hud" (a screen that is always on and
    // blocks nothing) or "notification". Everything but a HUD starts hidden, so opening it is all
    // that is left to do. animType null leaves the animation to the layer's tags and the defaults.
    _actSetUpLayer(layerName, role, animType = null, tags = "") {
      const internalRole = role === "hud" ? "normal" : role;
      const entry = this._ensureLayer(layerName, internalRole);
      if (!entry) return;
      entry.tags = this._parseTags(tags);
      entry.animType = animType;
      entry.animDuration = null;
      entry.animEasing = null;
      entry.mirrorOnBack = null;
      if (this._isOpen(layerName)) return;   // kept open from the previous layout
      if (internalRole !== "notification") this._dropNotifications(entry);
      entry.role = internalRole;
      entry.isModal = role === "normal" || role === "popup";
      this._abandonTransition(entry);
      // A notification layer stays visible: its objects are what is shown and hidden.
      this._applyState(entry, role === "hud" || role === "notification" ? "visible" : "hidden");
      entry.prevState = entry.state;
      if (role === "notification") this._prepareNotifications(entry);
    }

    _prepareNotifications(entry) {
      entry.notifications ??= new Notifications(this, entry);
      entry.notifications.prepare();
    }

    // The layer is used for something else now: remove the messages and put the design back.
    _dropNotifications(entry) {
      if (!entry?.notifications) return;
      entry.notifications.clear();
      entry.notifications.restoreDesign();
      entry.notifications = null;
    }

    _actShowNotification(layerName, text, seconds) {
      if (!this._getEntry(layerName)) this._actSetUpLayer(layerName, "notification");
      const entry = this._ensureLayer(layerName, "notification");
      if (!entry) return;
      if (entry.role !== "notification") {
        this._warnOnce(
          `notificationrole:${layerName}`,
          `Show notification: "${layerName}" is set up as a ${entry.role === "normal" ? "screen" : entry.role}. ` +
          `Use "Set up layer" to make it a notification layer first.`
        );
        return;
      }
      this._raiseSublayerAbove(entry.ref, [...this._screenNames(), ...this._popupStack]);
      if (!entry.notifications?.isBusy && this._animatingLayers.size === 0) this._lastTickMs = undefined;
      entry.notifications ??= new Notifications(this, entry);
      entry.notifications.show(String(text), Number(seconds) || 0);
      this._setTicking(true);
    }

    // Backs "Is open". A notification layer is always visible, so what counts is what is on it.
    _isLayerShown(layerName) {
      const entry = this._getEntry(layerName);
      if (entry?.role === "notification") return (entry.notifications?.count ?? 0) > 0;
      return entry?.ref?.isSelfAndParentsVisible ?? false;
    }

    _isOpen(layerName) {
      return this._focusStack.some((f) => f.layerName === layerName) ||
        this._popupStack.includes(layerName) ||
        this._activeTooltip === layerName;
    }

    // The entry for a layer, setting it up with default options the first time it is used.
    _ensureLayer(layerName, role) {
      const existing = this._getEntry(layerName);
      if (existing && !existing.absent) return existing;
      const ref = this._findLayerToSetUp(layerName);
      if (!ref) return null;
      if (existing) {
        existing.ref = ref;
        existing.absent = false;
        return existing;
      }
      const entry = this._createLayerEntry({
        name: layerName,
        ref,
        role,
        state: "hidden",
        prevState: "hidden",
        isModal: role !== "tooltip",
      });
      this._layers.set(layerName, entry);
      this._log(`Set up layer ${layerName} as ${role}`);
      return entry;
    }

    // For actions that change a layer which must already be set up.
    _getEntryOrWarn(layerName, actionName) {
      const entry = this._getEntry(layerName);
      if (!entry) {
        this._warnOnce(
          `notsetup:${actionName}:${layerName}`,
          `${actionName}: "${layerName}" is not set up yet. Use "Set up layer" for it first.`
        );
      }
      return entry;
    }

    _actTrackLayer(layerName, role, isModal, manageCollisions) {
      const ref = this._findLayerToSetUp(layerName);
      if (!ref) return;
      if (this._layers.has(layerName)) {
        this._log(`Already tracked: ${layerName}`);
        return;
      }
      const entry = this._createLayerEntry({
        name: layerName,
        ref,
        role,
        isModal,
        manageCollisions,
      });
      this._layers.set(layerName, entry);
      if (manageCollisions) {
        this._setLayerCollisions(entry, entry.ref.isVisible && entry.ref.isInteractive);
      }
      this._log(`Tracked layer ${layerName} as ${role}`);
    }

    _actUntrackLayer(layerName) {
      return this._hubAction("untrack", () => this._doUntrackLayer(layerName));
    }

    _doUntrackLayer(layerName) {
      const entry = this._getEntry(layerName);
      this._cancelDismissTimer(entry);
      // Wind back any displacement first — untracking mid-transition otherwise abandons the
      // objects wherever the animation had them, which for a slide means off-screen.
      if (entry) {
        this._unwindInstanceTransforms(entry);
        this._restoreRuntimeTimescale(entry);
        this._dropNotifications(entry);
        this._giveBackCollisions(entry);
      }
      this._animatingLayers.delete(layerName);
      if (entry) this._unblockBehind(entry);
      const stackSizes = this._focusStack.length + this._popupStack.length;
      if (entry) this._finishClosingFrame(entry);
      const index = this._focusStack.findIndex((f) => f.layerName === layerName);
      const frame = this._focusStack[index];
      const above = this._focusStack.slice(index + 1).find((f) => f.layerName !== layerName);
      this._focusStack = this._focusStack.filter(f => f.layerName !== layerName);
      if (frame && above) {
        for (const [name, on] of frame.interactiveSnapshot) above.interactiveSnapshot.set(name, on);
      } else if (frame) {
        this._restoreInteractiveSnapshot(frame.interactiveSnapshot);
      }
      this._popupStack = this._popupStack.filter(n => n !== layerName);
      if (this._focusStack.length + this._popupStack.length !== stackSizes) this._hubMarkDirty();
      if (this._activeTooltip === layerName) this._activeTooltip = null;
      this._layers.delete(layerName);
      this._syncCollisions();   // it may have covered other layers
    }

    _actUntrackAllLayers() {
      return this._hubAction("untrack", () => this._doUntrackAllLayers());
    }

    _doUntrackAllLayers() {
      for (const entry of [...this._layers.values()].reverse()) {
        this._cancelDismissTimer(entry);
        this._unwindInstanceTransforms(entry);
        this._unblockBehind(entry);
        this._restoreRuntimeTimescale(entry);
        this._dropNotifications(entry);
        this._giveBackCollisions(entry);
      }
      this._tagRules = [];
      this._layers.clear();
      if (this._focusStack.length > 0 || this._popupStack.length > 0) this._hubMarkDirty();
      this._focusStack = [];
      this._popupStack = [];
      this._activeTooltip = null;
      this._animatingLayers.clear();
    }

    _actSetLayerState(layerName, state) {
      return this._hubAction("setState", () => this._doSetLayerState(layerName, state));
    }

    _doSetLayerState(layerName, state) {
      const entry = this._getEntryOrWarn(layerName, "Set layer state");
      if (!entry) return;
      // Hiding a hidden layer would flash it on screen to play the closing animation.
      if (state === "hidden" && entry.state === "hidden" && !entry.animating) return;

      const wantsInput = state === "visible" || state === "focused";
      const moving = this._isInTransition(entry) ? entry.transitionDir : "";
      const isShown = entry.ref.isVisible && entry.state !== "hidden";

      // Already on its way there, so an event that runs every tick does not restart the animation.
      if (moving === "closing" && state === "hidden" && this._closingTarget(entry) === "hidden") return;
      if (moving === "opening" && state !== "hidden") {
        const target = entry.openingState ?? "visible";
        if ((target === "disabled") === (state === "disabled")) return;
        if (entry.openingState !== null) {
          entry.openingState = state;
          this._rememberInput(entry, wantsInput);
          return;
        }
      }
      if (!moving && isShown && state === "disabled" && entry.state === "disabled") return;
      if (!moving && isShown && state === "visible" && (entry.state === "visible" || entry.state === "focused")) {
        // Nothing to show. It may only have lost its input, for example to Set layer interactive.
        const isBlocked = this._isCoveredByScreen(entry) ||
          this._popupStack.some((name) => this._getEntry(name)?.blocksBehind);
        if (!isBlocked) this._applyState(entry, entry.state);
        return;
      }

      this._finishClosingFrame(entry);
      this._rememberInput(entry, wantsInput);
      entry.prevState = entry.state;
      this._markLastChanged(layerName, state);

      // Only appearing and disappearing are animated. A layer that is on screen stays there when it
      // is disabled or enabled again.
      const hasAnimation = this._getAnimConfig(entry).type !== "none";
      if (hasAnimation && state === "hidden") {
        this._prepareForClosing(entry, state);
        this._runClosingTransition(entry, () => {
          this._applyAndClearPendingState(entry);
          this._emitLayerStateChanged();
        });
        // Again: an opening animation this interrupted has just asked for input back.
        if (entry.transitionDir === "closing") this._rememberInput(entry, false);
      } else if (hasAnimation && (!isShown || (moving && state !== "disabled"))) {
        this._runOpeningTransition(entry, () => {
          const target = entry.openingState ?? state;
          this._markLastChanged(layerName, target);
          this._applyOpened(entry, target);
          this._rememberInput(entry, target !== "disabled");
          this._emitLayerStateChanged();
        });
        entry.openingState = state;
      } else {
        this._abandonTransition(entry);
        this._applyState(entry, state);
        this._reapplyPopupBlocks();
        this._emitLayerStateChanged();
      }
    }

    _actSetLayerModal(layerName, isModal) {
      const entry = this._getEntryOrWarn(layerName, "Set blocks input behind");
      if (!entry) return;
      entry.isModal = isModal;
      this._log(`Set layer ${layerName} modal: ${isModal}`);
    }

    _actSetLayerAnimation(layerName, type, duration, easing, mirrorOnBack = false) {
      const entry = this._getEntryOrWarn(layerName, "Set animation");
      if (!entry) return;
      entry.animType     = type;
      entry.animDuration = duration;
      entry.animEasing   = easing;
      entry.mirrorOnBack = mirrorOnBack;
    }

    // Applies to every layer with these tags, also ones that are set up later. Layers look their
    // animation up when they need it, so nothing has to be written to them.
    _actSetTagAnimation(tags, type, duration, easing, mirrorOnBack = false) {
      const list = this._parseTags(tags);
      const key = list.join(" ");
      this._tagRules = this._tagRules.filter((rule) => rule.tags.join(" ") !== key);
      this._tagRules.push({ tags: list, type, duration, easing, mirrorOnBack });
    }

    _actSetLayerCollisions(layerName, enabled) {
      const entry = this._getEntryOrWarn(layerName, "Set collisions off while hidden");
      if (!entry) return;
      if (!enabled) this._giveBackCollisions(entry);
      entry.manageCollisions = enabled;
      this._syncCollisions();
      this._log(`Set layer ${layerName} manage collisions: ${enabled}`);
    }

    _actSetLayerInteractable(layerName, enable) {
      const entry = this._getEntry(layerName);
      if (!entry) return;
      entry.ref.isInteractive = enable;
      this._log(`Set layer ${layerName} interactable: ${enable}`);
    }

    _actSetLayerData(layerName, key, value) {
      const entry = this._getEntryOrWarn(layerName, "Set layer data");
      if (!entry) return;
      entry.customData.set(key, value);
    }

    _actFocusLayer(layerName) {
      return this._hubAction("push", () => this._doFocusLayer(layerName));
    }

    _doFocusLayer(layerName) {
      const entry = this._ensureLayer(layerName, "normal");
      if (!entry) return;
      if (entry.role !== "normal") {
        this._warnOnce(
          `focus:${layerName}`,
          `Go to screen: "${layerName}" is set up as a ${entry.role}, not a screen. ` +
          `Use "Show ${entry.role === "notification" ? "notification" : "popup"}" for it instead.`
        );
        return;
      }
      // Already there: opening it again would add a second copy to the back history.
      if (this._focusStack.at(-1)?.layerName === layerName) {
        this._log(`Go to screen: ${layerName} is already the current screen`);
        return;
      }

      const snapshot  = this._snapshotInteractive();
      const savedIndex = this._getSublayerIndex(this._getContainerDirectChild(entry.ref));

      const frame = { layerName, savedIndex, interactiveSnapshot: snapshot, returnTo: this._stateBeforeOpening(entry) };
      this._focusStack.push(frame);
      this._hubMarkDirty();
      entry.closingFrame = null;   // reopened while it was closing: the snapshot has what it knew

      this._raiseSublayerAbove(entry.ref, this._screenNames());

      if (entry.isModal) {
        this._takeOverClosingFrames(frame);
        for (const e of this._layers.values()) {
          if (e.role === "normal" && e.name !== layerName && !e.absent) {
            if (this._isInTransition(e)) e.heldBy.push(frame);
            this._forgetPopupBlock(e);   // from here on this screen gives it back
            e.ref.isInteractive = false;
            this._setLayerCollisions(e, false);
          }
        }
      }

      entry.prevState          = entry.state;
      this._lastFocusedLayer   = layerName;
      this._markLastChanged(layerName, "focused");

      this._applyRuntimeTimescale(entry);
      this._updateDimLayer();

      this._runOpeningTransition(entry, () => {
        this._applyOpened(entry, "focused");
        this._hubQueueReady(layerName);
        this._trigger("OnScreenShown");
        this._emitLayerStateChanged();
      });

      this._log(`Focused layer ${layerName}. Stack depth: ${this._focusStack.length}`);
    }

    _actPopFocusStack() {
      return this._hubAction("back", () => this._doPopFocusStack());
    }

    _doPopFocusStack() {
      if (this._focusStack.length === 0) {
        this._log("PopFocusStack: stack is empty");
        return;
      }

      const frame = this._focusStack.pop();
      this._hubMarkDirty();
      const entry = this._getEntry(frame.layerName);

      this._lastUnfocusedLayer = frame.layerName;
      this._lastChangedLayer   = frame.layerName;

      if (!entry?.ref) return;   // no longer managed, so there is nothing to close
      this._takeOverClosingFrames(frame);
      entry.closingFrame = frame;
      this._prepareForClosing(entry);
      this._updateDimLayer();

      // Back navigation is the only path that enables "mirror on back" animation behavior.
      this._runClosingTransition(entry, () => {
        this._applyClosedFrame(entry, frame);
        this._restoreRuntimeTimescale(entry);
        // Only now that it is closed: moving it back earlier would hide its closing animation.
        this._moveSublayerToIndex(this._getContainerDirectChild(entry.ref), frame.savedIndex);
        this._finishClosingFrame(entry);
        this._reapplyPopupBlocks();
        this._queueReadyForTopScreen();
        this._trigger("OnScreenHidden");
        this._trigger("OnLayerStateChanged");
        this._trigger("OnAnyLayerStateChanged");
      }, true /* isBackNav */);

      this._log(`Popped ${frame.layerName}. Stack depth: ${this._focusStack.length}`);
    }

    _actPopFocusToLayer(layerName) {
      return this._hubAction("returnTo", () => this._doPopFocusToLayer(layerName));
    }

    _doPopFocusToLayer(layerName) {
      if (layerName === "") {
        while (this._focusStack.length > 0) this._actPopFocusStack();
        return;
      }
      // "Return to" only walks BACK through history. Asking it for a screen that was never
      // navigated to is a no-op, which is indistinguishable from a broken transition — so say so.
      if (!this._focusStack.some(f => f.layerName === layerName)) {
        this._warnOnce(
          `returnto:${layerName}`,
          `Go to screen "${layerName}" (go back to it) did nothing: "${layerName}" is not open, so there is ` +
          `nothing to go back to. Use "Open on top" to show a screen for the first time.`
        );
        return;
      }
      while (
        this._focusStack.length > 0 &&
        this._focusStack.at(-1).layerName !== layerName
      ) {
        this._actPopFocusStack();
      }
    }

    _actShowPopup(layerName) {
      return this._hubAction("showPopup", () => this._doShowPopup(layerName));
    }

    // options.blocks: the layers behind ignore input until it closes. options.isToast: a popup that
    // hides itself, which neither blocks nor dims. The older Popup action passes neither.
    _doShowPopup(layerName, { blocks = false, isToast = false } = {}) {
      const entry = this._ensureLayer(layerName, "popup");
      if (!entry) return;
      if (entry.role !== "popup") {
        this._warnOnce(
          `popup:${layerName}`,
          `Show popup: "${layerName}" is set up as a ${entry.role === "normal" ? "screen" : entry.role}, not a popup.`
        );
        return;
      }
      if (this._popupStack.includes(layerName)) return;

      this._raiseSublayerAbove(entry.ref, [...this._screenNames(), ...this._popupStack]);

      entry.prevState = entry.state;
      this._popupStack.push(layerName);
      entry.popupTimed = false;
      entry.isToast = isToast;
      entry.blocksBehind = blocks && entry.isModal;
      this._blockBehind(entry);
      this._hubMarkDirty();

      this._markLastChanged(layerName, "visible");

      this._applyRuntimeTimescale(entry);
      this._updateDimLayer();

      this._runOpeningTransition(entry, () => {
        entry.ref.isVisible     = true;
        entry.ref.isInteractive = true;
        this._setLayerCollisions(entry, true);
        entry.state = "visible";
        this._blockBehind(entry);   // again, for a screen that finished opening meanwhile
        this._hubQueueReady(layerName);
        this._trigger("OnPopupOpened");
        this._emitLayerStateChanged();
      });
    }

    // Turns off input on every open layer behind a popup and remembers which ones it was.
    _blockBehind(entry) {
      if (!entry.blocksBehind) return;
      const index = this._popupStack.indexOf(entry.name);
      if (index < 0) return;
      for (const e of this._layers.values()) {
        if (e.absent || !e.ref?.isInteractive) continue;
        const popupIndex = this._popupStack.indexOf(e.name);
        if (e.role === "normal" || (popupIndex >= 0 && popupIndex < index)) {
          e.ref.isInteractive = false;
          entry.blockedLayers.add(e.name);
        }
      }
    }

    // For when a screen settles after a popup was already shown in front of it.
    _forgetPopupBlock(entry) {
      for (const e of this._layers.values()) e.blockedLayers.delete(entry.name);
    }

    _reapplyPopupBlocks() {
      for (const name of this._popupStack) {
        const popup = this._getEntry(name);
        if (popup) this._blockBehind(popup);
      }
    }

    _unblockBehind(entry) {
      const blocked = entry.blockedLayers;
      entry.blockedLayers = new Set();
      entry.blocksBehind = false;
      if (blocked.size === 0) return;

      // Another popup in front still needs these layers blocked, so it takes them over.
      const index = this._popupStack.indexOf(entry.name);
      const front = this._popupStack.slice(index + 1).map((n) => this._getEntry(n)).find((e) => e?.blocksBehind);
      if (front) {
        for (const name of blocked) front.blockedLayers.add(name);
        return;
      }

      for (const name of blocked) {
        const e = this._getEntry(name);
        if (!e?.ref || e.absent) continue;
        const settling = this._isInTransition(e) || e.state === "hidden" || e.state === "disabled";
        if (!settling) e.ref.isInteractive = true;
      }
    }

    _actHidePopup(layerName) {
      return this._hubAction("hidePopup", () => this._doHidePopup(layerName));
    }

    _doHidePopup(layerName) {
      const entry = this._getEntry(layerName);
      if (!entry || entry.role !== "popup") return;
      // Already closing: a second hide must not restart (or re-time) the close animation.
      if (this._isPopupClosing(entry)) return;
      // Hiding a hidden popup would flash it on screen to play the closing animation.
      if (entry.state === "hidden" && !this._popupStack.includes(layerName)) return;

      // Cancel any scheduled auto-dismiss
      this._cancelDismissTimer(entry);

      // Before the closing animation, so a screen opened by the same event starts from the right state.
      this._unblockBehind(entry);

      this._prepareForClosing(entry, "hidden");

      this._markLastChanged(layerName, "hidden");

      this._updateDimLayer();

      this._runClosingTransition(entry, () => {
        entry.ref.isVisible = false;
        entry.state       = "hidden";
        entry.prevState   = "visible";
        this._popupStack  = this._popupStack.filter(n => n !== layerName);
        entry.popupTimed  = false;
        this._hubMarkDirty();
        this._restoreRuntimeTimescale(entry);
        this._updateDimLayer();
        this._trigger("OnPopupClosed");
        this._emitLayerStateChanged();
      }, false, (signal) => { entry.popupCloseSignal = signal; });
    }

    // Show popup / tooltip: the layer's role decides which it is. seconds > 0 hides it again.
    _actShowOverlay(layerName, seconds) {
      return this._hubAction(seconds > 0 ? "showPopupTimed" : "showPopup", () => {
        const entry = this._ensureLayer(layerName, "popup");
        if (!entry) return;
        if (entry.role === "notification") {
          this._warnOnce(
            `popup:${layerName}`,
            `Show popup: "${layerName}" is a notification layer. Use "Show notification" for it instead.`
          );
          return;
        }
        if (entry.role !== "tooltip") {
          if (seconds > 0) {
            this._doShowPopup(layerName, { isToast: true });
            this._doShowPopupFor(layerName, seconds * 1000);
          } else {
            this._doShowPopup(layerName, { blocks: true });
            // Shown again without a time limit: it stays open.
            if (this._cancelDismissTimer(entry)) {
              entry.popupTimed = false;
              this._hubMarkDirty();
            }
          }
          return;
        }
        this._actShowTooltip(layerName);
        this._cancelDismissTimer(entry);
        if (seconds > 0) {
          entry.dismissTimer = setTimeout(() => {
            entry.dismissTimer = null;
            this._actHideTooltip(layerName);
          }, seconds * 1000);
        }
      });
    }

    // Hide popup / tooltip. Blank hides everything that is open.
    _actHideOverlay(layerName) {
      if (!layerName) {
        this._actCloseAllPopups();
        this._actHideActiveTooltip();
        for (const entry of this._layers.values()) entry.notifications?.closeAll();
        return;
      }
      const notifications = this._getEntry(layerName)?.notifications;
      if (notifications) {
        notifications.closeAll();
        return;
      }
      if (this._getEntry(layerName)?.role === "tooltip") this._actHideTooltip(layerName);
      else this._actHidePopup(layerName);
    }

    _actShowTooltip(layerName) {
      const entry = this._ensureLayer(layerName, "tooltip");
      if (this._activeTooltip !== null && this._activeTooltip !== layerName) {
        this._actHideTooltip(this._activeTooltip);
      }
      if (!entry || entry.role !== "tooltip") return;
      if (this._activeTooltip === layerName) return;

      const child = this._getContainerDirectChild(entry.ref);
      const front = this._getDirectSublayers(this._getContainerRef()).at(-1);
      if (front && front !== child) this._moveSublayerNextTo(child, front, "above");

      entry.ref.isVisible     = true;
      entry.ref.isInteractive = false;
      this._setLayerCollisions(entry, true);
      entry.prevState = entry.state;
      entry.state     = "visible";
      this._activeTooltip = layerName;

      this._markLastChanged(layerName, "visible");

      this._trigger("OnLayerOpened");
      this._emitLayerStateChanged();
    }

    _actHideTooltip(layerName) {
      const entry = this._getEntry(layerName);
      if (!entry || entry.role !== "tooltip") return;
      this._cancelDismissTimer(entry);
      const wasOpen = this._activeTooltip === layerName;
      if (!wasOpen && entry.state === "hidden") return;

      entry.ref.isVisible = false;
      this._setLayerCollisions(entry, false);
      entry.prevState   = entry.state;
      entry.state       = "hidden";
      if (this._activeTooltip === layerName) this._activeTooltip = null;

      this._markLastChanged(layerName, "hidden");

      if (wasOpen) this._trigger("OnLayerClosed");
      this._emitLayerStateChanged();
    }

    _actHideActiveTooltip() {
      if (this._activeTooltip !== null) this._actHideTooltip(this._activeTooltip);
    }

    _actReplaceScreen(layerName) {
      return this._hubAction("replace", () => this._doReplaceScreen(layerName));
    }

    _doReplaceScreen(layerName) {
      const target = this._ensureLayer(layerName, "normal");
      if (!target) return;   // keep the current screen rather than leaving nothing open
      const frame = this._focusStack.at(-1);
      if (frame && target.role === "normal") {
        this._focusStack.pop();
        this._hubMarkDirty();
        this._closeFrameInstantly(frame);
        this._takeOverClosingFrames(frame);
        this._restoreInteractiveSnapshot(frame.interactiveSnapshot);
        this._lastChangedLayer = frame.layerName;
        this._trigger("OnLayerClosed");
      }
      this._actFocusLayer(layerName);
    }

    // Puts a screen that was just taken off the stack back to how it was, without animating.
    _closeFrameInstantly(frame) {
      this._lastUnfocusedLayer = frame.layerName;
      const entry = this._getEntry(frame.layerName);
      if (!entry?.ref) return;
      this._abandonTransition(entry);
      this._moveSublayerToIndex(this._getContainerDirectChild(entry.ref), frame.savedIndex);
      this._applyClosedFrame(entry, frame);
      this._restoreRuntimeTimescale(entry);
    }

    _actNavigateToScreenWithData(layerName, key, value) {
      return this._hubAction("push", () => this._doNavigateToScreenWithData(layerName, key, value));
    }

    _doNavigateToScreenWithData(layerName, key, value) {
      this._ensureLayer(layerName, "normal");
      this._actSetLayerData(layerName, key, value);
      this._actFocusLayer(layerName);
    }

    _actShowPopupFor(layerName, durationMs) {
      return this._hubAction("showPopupTimed", () => this._doShowPopupFor(layerName, durationMs));
    }

    _doShowPopupFor(layerName, durationMs) {
      this._actShowPopup(layerName);
      const entry = this._getEntry(layerName);
      if (entry?.role !== "popup") return;
      this._cancelDismissTimer(entry);
      entry.dismissTimer = setTimeout(() => {
        entry.dismissTimer = null;
        this._actHidePopup(layerName);
      }, durationMs);
      if (this._popupStack.includes(layerName)) entry.popupTimed = true;
      this._hubMarkDirty();
    }

    _actNavigateBackToRoot() {
      return this._hubAction("root", () => this._doNavigateBackToRoot());
    }

    _doNavigateBackToRoot() {
      if (this._focusStack.length <= 1) return;

      // Close all screens above the root without animation.
      const closed = [];
      while (this._focusStack.length > 1) {
        const frame = this._focusStack.pop();
        this._hubMarkDirty();
        this._closeFrameInstantly(frame);
        closed.push(frame);
      }
      // Input as it was while the root was the current screen.
      this._takeOverClosingFrames(closed.at(-1));
      this._restoreInteractiveSnapshot(closed.at(-1).interactiveSnapshot);

      // Ensure root screen is fully interactive.
      const rootFrame = this._focusStack[0];
      if (rootFrame) {
        const rootEntry = this._getEntry(rootFrame.layerName);
        if (rootEntry) this._applyState(rootEntry, "focused");
        this._reapplyPopupBlocks();
        this._lastChangedLayer = rootFrame.layerName;
        if (rootEntry) this._hubQueueReady(rootFrame.layerName);
      }

      this._updateDimLayer();
      for (const frame of closed) {
        this._lastChangedLayer = frame.layerName;
        this._trigger("OnLayerClosed");
      }
      this._markLastChanged(rootFrame.layerName, "focused");
      this._emitLayerStateChanged();
      this._log(`Navigated back to root: ${this._focusStack[0]?.layerName}`);
    }

    _actCloseAllPopups() {
      return this._hubAction("closeAllPopups", () => this._doCloseAllPopups());
    }

    _doCloseAllPopups() {
      const snapshot = [...this._popupStack];
      for (const name of snapshot) {
        this._actHidePopup(name);
      }
    }

    _actCompleteTransition(layerName) {
      return this._hubAction("finishAnimation", () => this._doCompleteTransition(layerName));
    }

    _doCompleteTransition(layerName) {
      const entry = this._getEntry(layerName);
      if (!entry) return;
      entry.notifications?.finish();

      if (entry.animating) {
        this._completeAnim(entry);
      } else if (entry.pendingState !== null) {
        this._applyState(entry, entry.pendingState);
        entry.pendingState = null;
        this._emitLayerStateChanged();
      }

      for (const m of this._collectFlourishCue(entry.ref)) {
        if (m._isAnimating?.()) m._finishAnimation?.();
      }
    }

    _actSkipAllAnimations() {
      return this._hubAction("finishAnimation", () => this._doSkipAllAnimations());
    }

    _doSkipAllAnimations() {
      for (const name of [...this._animatingLayers]) {
        this._completeAnim(this._getEntry(name));
      }

      for (const entry of this._layers.values()) {
        if (!entry.ref) continue;
        entry.notifications?.finish();
        for (const m of this._collectFlourishCue(entry.ref)) {
          if (m._isAnimating?.()) m._finishAnimation?.();
        }
      }
    }

    // ─────────────────────────────────────────────────────────
    // Savegame
    // ─────────────────────────────────────────────────────────

    // A savegame written mid-transition is a problem this plugin cannot fix at save time. C3
    // serialises instance positions and sizes, layer opacity and per-instance collision states
    // itself — and it captures them while a transition still has them displaced, disabled or
    // half-faded. Nothing guarantees whether _saveToJson() runs before or after that
    // serialisation, so rather than trying to clean up first, record where everything belongs
    // and settle it on load. Restoring, not resuming: a transition is transient state, and the
    // saved layer/stack bookkeeping already describes where the UI was heading.
    // Still opening or closing: the layer's own tween, or per-object animations that outlast it.
    _isInTransition(entry) {
      return this._animatingLayers.has(entry.name) || entry.animMotionsPending > 0;
    }

    // Per-object animations are not part of a savegame, so an object caught mid-animation keeps
    // whatever size, position and opacity it had. Put each at the end its layer has settled in.
    _settleMotions(uids, interruptedLayers) {
      for (const entry of this._layers.values()) {
        if (!entry.ref) continue;
        for (const inst of this._getAllInstancesOnLayer(entry.ref)) {
          const m = this._selfAnimatingBehavior(inst);
          if (!m) continue;
          // Second case: still playing from before the load, for a transition that is now gone.
          if (!uids.has(inst.uid) && !(interruptedLayers.has(entry.name) && m._isAnimating?.())) continue;
          if (entry.state === "hidden") m._snapClose?.();
          else m._snapOpen?.();
        }
      }
    }

    _collectPendingSettle() {
      const instances = [];
      const layers = [];
      const owners = [];
      const transitions = [];
      const motions = [];
      // Input that closing screens would still have given back.
      const input = [];
      for (const entry of this._layers.values()) input.push(...(entry.closingFrame?.interactiveSnapshot ?? []));

      // Suspended Anchor / cursor behaviours: C3 saves their disabled state, and after a load no
      // transition is running to hand control back. Covers layers whose tween has finished but
      // whose per-object animations are still holding owners suspended.
      for (const entry of this._layers.values()) {
        for (const { kind, uid, key } of entry.animSuspendedOwners ?? []) {
          if (typeof uid === "number") owners.push({ uid, key, kind });
        }
      }

      for (const [name, entry] of this._layers) {
        const inTransition = this._isInTransition(entry);
        const displaced = this._animatingLayers.has(name) || !!entry.animDeferredReset;
        if (!inTransition && !displaced) continue;

        for (const inst of this._getAllInstancesOnLayer(entry.ref)) {
          if (this._selfAnimatingBehavior(inst)?._isAnimating?.()) motions.push(inst.uid);
        }

        if (displaced && entry.animBaseTransforms) {
          for (const [, base] of this._liveTransforms(entry)) {
            const [x, y] = this._originOf(base);
            instances.push({ uid: base.uid, x, y, width: base.width, height: base.height });
          }
        }

        // Layer opacity is mid-fade; put back the authored value.
        if (displaced && entry.animBaseOpacities) {
          for (const [layerRef, opacity] of entry.animBaseOpacities) {
            if (layerRef?.name) layers.push({ name: layerRef.name, opacity });
          }
        }

        // The state this transition was heading for. C3 saves the layer as it is mid-way (an
        // opening layer is non-interactive) and after a load no transition is left to finish
        // it, so the load applies the end state instead.
        if (inTransition) {
          const isPopup = this._popupStack.includes(name);
          if (entry.transitionDir === "opening") {
            const isScreen = this._focusStack.some((f) => f.layerName === name);
            transitions.push({
              name,
              target: entry.openingState ?? (isScreen ? "focused" : "visible"),
              closingPopup: false,
              held: this._isHeldByScreen(entry),
            });
          } else if (entry.transitionDir === "closing") {
            const target = this._closingTarget(entry);
            transitions.push({ name, target, closingPopup: isPopup });
          }
        }
      }

      if (!instances.length && !layers.length && !owners.length && !transitions.length && !motions.length) return null;
      return { instances, layers, owners, transitions, motions, input };
    }

    // After loading a savegame taken mid-transition, which screens take input follows from the
    // stack, as pushing builds it: the top screen is interactive and a modal screen blocks the
    // screens below it.
    _restoreScreenInteractivity() {
      let blocked = false;
      const seen = new Set();   // a screen can be open twice: the one in front counts
      for (let i = this._focusStack.length - 1; i >= 0; i--) {
        const entry = this._layers.get(this._focusStack[i].layerName);
        if (!entry?.ref || seen.has(entry)) continue;
        seen.add(entry);
        entry.ref.isInteractive = !blocked && entry.state !== "hidden" && entry.state !== "disabled";
        if (entry.isModal) blocked = true;
      }
      this._reapplyPopupBlocks();
    }

    // Runs on "afterload" and never from _loadFromJson(): until then C3 throws from
    // getInstanceByUid(), which aborts the whole load and leaves the runtime stuck in its loading
    // state. Records that still can't be resolved are dropped, not retried against a later load.
    _settlePendingSettle() {
      const pending = this._pendingSettle ?? {};
      const interruptedLayers = this._interruptedLayers ?? new Set();
      this._pendingSettle = null;
      this._interruptedLayers = null;

      // First, so that the states applied below can give them back.
      for (const entry of this._layers.values()) {
        if (!entry.loadedCollisions) continue;
        const insts = entry.loadedCollisions.map((uid) => this.runtime.getInstanceByUid(uid)).filter(Boolean);
        entry.loadedCollisions = null;
        entry._savedCollisions = new Set(insts);
      }

      let settled = 0;
      for (const rec of pending.instances ?? []) {
        const inst = typeof this.runtime.getInstanceByUid === "function"
          ? this.runtime.getInstanceByUid(rec.uid)
          : null;
        if (!inst) continue;
        inst.x = rec.x;
        inst.y = rec.y;
        if (typeof rec.width  === "number" && typeof inst.width  === "number") inst.width  = rec.width;
        if (typeof rec.height === "number" && typeof inst.height === "number") inst.height = rec.height;
        settled++;
      }

      for (const rec of pending.layers ?? []) {
        const ref = this._resolveLayer(rec.name);
        if (ref) ref.opacity = rec.opacity;
      }

      // Transitions in flight when the game was saved end in their target state. C3 has restored
      // the saved layer state by now, so this is not overwritten.
      this._restoreInteractiveSnapshot(pending.input ?? []);
      let transitionsApplied = false;
      for (const rec of pending.transitions ?? []) {
        const entry = this._layers.get(rec.name);
        if (!entry?.ref) continue;
        this._applyState(entry, rec.target);
        if (rec.held) entry.ref.isInteractive = false;
        if (rec.target === "hidden" || rec.target === "disabled") this._forgetPopupBlock(entry);
        if (rec.closingPopup) {
          const index = this._popupStack.indexOf(rec.name);
          if (index >= 0) {
            this._popupStack.splice(index, 1);
            this._hubMarkDirty();
          }
        }
        transitionsApplied = true;
      }
      if (transitionsApplied) this._restoreScreenInteractivity();

      const motions = new Set(pending.motions ?? []);
      if (motions.size > 0 || interruptedLayers.size > 0) this._settleMotions(motions, interruptedLayers);

      this._syncCollisions();

      for (const rec of pending.owners ?? []) {
        const inst = typeof this.runtime.getInstanceByUid === "function"
          ? this.runtime.getInstanceByUid(rec.uid)
          : null;
        let b = null;
        try { b = inst?.behaviors?.[rec.key] ?? null; } catch { b = null; }
        if (!b) continue;
        if (rec.kind === "enabled") this._enableAnchor(b, inst);
        else this._setOwnerControl(b, true);
      }

      if (settled > 0 || (pending.layers?.length ?? 0) > 0) {
        this._log(`Settled ${settled} instance(s) and ${pending.layers?.length ?? 0} layer(s) left mid-transition by a savegame`);
      }
    }

    _saveToJson() {
      const layers = [];
      for (const [name, entry] of this._layers) {
        layers.push({
          name,
          role:             entry.role,
          state:            entry.state,
          prevState:        entry.prevState,
          isModal:          entry.isModal,
          manageCollisions: entry.manageCollisions,
          collisionsOff:    entry._savedCollisions ? [...entry._savedCollisions].map((inst) => inst.uid) : null,
          mirrorOnBack:     entry.mirrorOnBack,
          customData:       [...entry.customData.entries()],
          animType:         entry.animType,
          animDuration:     entry.animDuration,
          animEasing:       entry.animEasing,
          tags:             entry.tags,
          notifications:    entry.notifications?.toJson() ?? null,
          runtimeTimescale:      entry.runtimeTimescale,
          savedRuntimeTimescale: entry.savedRuntimeTimescale,
          isToast:          entry.isToast,
          blocksBehind:     entry.blocksBehind,
          blockedLayers:    [...entry.blockedLayers],
        });
      }
      return {
        layers,
        focusStack:    this._focusStack.map(f => f.layerName),
        focusInput:    this._focusStack.map(f => [...f.interactiveSnapshot]),
        focusReturn:   this._focusStack.map(f => f.returnTo),
        popupStack:    [...this._popupStack],
        activeTooltip: this._activeTooltip,
        tagRules:      this._tagRules,
        pendingSettle: this._collectPendingSettle(),
      };
    }

    _loadFromJson(o) {
      // Suspensions from before the load refer to pre-load behaviour objects, and the entries being
      // replaced take their in-flight transitions with them: a name left in _animatingLayers would
      // otherwise drive the freshly created entry with zeroed animation state.
      this._ownerSuspendCounts = new Map();
      this._anchorChecks.clear();
      this._tagRules = o.tagRules ?? [];
      this._interruptedLayers = new Set(
        [...this._layers.values()].filter((entry) => this._isInTransition(entry)).map((entry) => entry.name)
      );
      this._animatingLayers.clear();
      this._lastTickMs = undefined;
      this._layers.clear();
      this._focusStack    = [];
      this._popupStack    = o.popupStack    ?? [];
      // Published by the "afterload" listener (or the enclosing scope), once everything has settled.
      this._hubMarkDirty();
      this._activeTooltip = o.activeTooltip ?? null;

      for (const l of (o.layers ?? [])) {
        const ref = this._resolveLayer(l.name);
        const entry = this._createLayerEntry({
          name: l.name,
          ref,
          role: l.role,
          state: l.state,
          prevState: l.prevState,
          isModal: l.isModal ?? true,
          manageCollisions: l.manageCollisions ?? false,
          customData: new Map(l.customData ?? []),
          mirrorOnBack: l.mirrorOnBack ?? null,
          tags: l.tags ?? [],
        });
        entry.absent = !ref;
        entry.loadedCollisions = l.collisionsOff ?? null;
        // Missing from savegames made before 1.4.
        entry.animType = l.animType ?? null;
        entry.animDuration = l.animDuration ?? null;
        entry.animEasing = l.animEasing ?? null;
        entry.runtimeTimescale = l.runtimeTimescale ?? null;
        entry.savedRuntimeTimescale = l.savedRuntimeTimescale ?? null;
        entry.isToast = l.isToast ?? false;
        entry.blocksBehind = l.blocksBehind ?? false;
        entry.blockedLayers = new Set(l.blockedLayers ?? []);
        this._layers.set(l.name, entry);
        if (l.notifications) {
          entry.notifications = new Notifications(this, entry);
          entry.notifications.fromJson(l.notifications);
        }
      }

      // Applied on "afterload", once the instances can be looked up (see _settlePendingSettle).
      this._pendingSettle = o.pendingSettle ?? null;

      for (const [i, name] of (o.focusStack ?? []).entries()) {
        const entry = this._layers.get(name);
        if (entry?.ref) {
          this._focusStack.push({
            layerName:           name,
            savedIndex:          this._getSublayerIndex(entry.ref),
            interactiveSnapshot: new Map(o.focusInput?.[i] ?? []),
            returnTo:            o.focusReturn?.[i] ?? (entry.prevState === "focused" ? "hidden" : entry.prevState),
          });
        }
      }
      // Missing from savegames made with 1.4.0.0 or older: what is open takes input again on the way back.
      if (!o.focusInput) {
        for (const entry of this._layers.values()) {
          if (entry.role === "normal") this._rememberInput(entry, entry.state === "visible" || entry.state === "focused");
        }
      }
    }
  };
}
