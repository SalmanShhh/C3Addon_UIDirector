// Shared hub that lets the SalmanShh UI addons (UIForge, ButtonKit, Virtual Cursor,
// UIDirector) find and talk to each other with no event-sheet wiring.
//
// Each addon is a separate bundle with no shared module, so the hub lives on globalThis.
// This file is copied verbatim into every addon that uses it: keep the copies
// byte-identical and bump HUB_VERSION whenever the shape changes. A newer hub must stay
// backward compatible, because an older addon may be the one that created it. Contract
// keys are always accessed as quoted strings so minifiers never rename them across bundles.
//
// Slots (one owner each, last writer wins): "director" (UIDirector), "router" (UIForge).
// Topics are free-form strings; "slot:<name>" fires whenever a slot is set or cleared.
//
// Virtual Cursor compatibility: released Virtual Cursor builds publish cursors in their
// own global Set (CURSOR_REGISTRY_KEY) and re-read that global on every add/delete. The
// hub therefore never replaces, wraps or mutates that Set or its entries. It only reads
// it, creating it exactly the way Virtual Cursor does when nothing has created it yet.

export const HUB_VERSION = 1;
export const HUB_KEY = "__salmanshh_ui_hub__";
export const CURSOR_REGISTRY_KEY = "__salmanshh_virtual_cursor_pointers__";

function isFunction(value) {
  return typeof value === "function";
}

function reportListenerError(topic, error) {
  console.error(`[UI hub] listener for "${topic}" failed:`, error);
}

// Installs (or upgrades) the hub's methods. Data fields survive an upgrade untouched.
function install(hub) {
  if (!hub["slots"] || typeof hub["slots"] !== "object") {
    hub["slots"] = {};
  }
  if (!(hub["listeners"] instanceof Map)) {
    hub["listeners"] = new Map();
  }

  hub["on"] = (topic, callback) => {
    if (!isFunction(callback)) {
      return () => {};
    }
    const key = String(topic);
    let set = hub["listeners"].get(key);
    if (!set) {
      set = new Set();
      hub["listeners"].set(key, set);
    }
    set.add(callback);
    return () => hub["off"](key, callback);
  };

  hub["off"] = (topic, callback) => {
    const key = String(topic);
    const set = hub["listeners"].get(key);
    if (!set) {
      return;
    }
    set.delete(callback);
    if (set.size === 0) {
      hub["listeners"].delete(key);
    }
  };

  // Listeners run on a snapshot, so they may subscribe/unsubscribe while being called.
  // One failing listener never stops the others (or the addon that emitted).
  hub["emit"] = (topic, payload) => {
    const key = String(topic);
    const set = hub["listeners"].get(key);
    if (!set) {
      return;
    }
    for (const callback of Array.from(set)) {
      try {
        callback(payload);
      } catch (error) {
        reportListenerError(key, error);
      }
    }
  };

  hub["getSlot"] = (name) => hub["slots"][String(name)] ?? null;

  hub["setSlot"] = (name, api) => {
    const key = String(name ?? "");
    if (!key) {
      return;
    }
    hub["slots"][key] = api ?? null;
    hub["emit"](`slot:${key}`, hub["slots"][key]);
  };

  // Clears the slot only while `api` still owns it, so a released instance never
  // unregisters the instance that replaced it.
  hub["clearSlot"] = (name, api) => {
    const key = String(name ?? "");
    if (!key || hub["slots"][key] !== api) {
      return false;
    }
    hub["slots"][key] = null;
    hub["emit"](`slot:${key}`, null);
    return true;
  };

  hub["getCursors"] = () => {
    let registry = globalThis[CURSOR_REGISTRY_KEY];
    if (!registry) {
      registry = new Set();
      globalThis[CURSOR_REGISTRY_KEY] = registry;
    }
    return registry;
  };

  // True while any published cursor is switched on by the user. Prefers the newer
  // isUserEnabled() (ignores auto-hide) and falls back to the original isEnabled().
  // An entry with neither counts as enabled, matching how ButtonKit reads the registry.
  hub["hasActiveCursor"] = () => {
    const registry = hub["getCursors"]();
    if (!registry || !isFunction(registry[Symbol.iterator])) {
      return false;
    }
    for (const cursor of registry) {
      if (!cursor) {
        continue;
      }
      try {
        if (isFunction(cursor["isUserEnabled"])) {
          if (cursor["isUserEnabled"]()) return true;
        } else if (isFunction(cursor["isEnabled"])) {
          if (cursor["isEnabled"]()) return true;
        } else {
          return true;
        }
      } catch (error) {
        // A broken entry is treated as inactive rather than breaking every caller.
      }
    }
    return false;
  };
}

export function getUIHub() {
  let hub = globalThis[HUB_KEY];
  if (!hub || typeof hub !== "object") {
    hub = {};
    globalThis[HUB_KEY] = hub;
  }
  const existingVersion = Number(hub["version"]);
  if (!Number.isFinite(existingVersion) || existingVersion < HUB_VERSION) {
    install(hub);
    hub["version"] = HUB_VERSION;
  }
  return hub;
}
