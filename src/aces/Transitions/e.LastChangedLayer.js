export const config = {
  returnType: "string",
  description:
    "The name of the layer that last opened, closed or changed. Use it in the triggers of this category.",
  highlight: false,
  isDeprecated: false,
  params: [],
};

// Exposed on the instance so companion addons (e.g. UIForge) can poll it directly
// to follow the active screen. Keep true — the cross-addon integration reads this.
export const expose = true;

export default function () {
  return this._lastChangedLayer;
}
