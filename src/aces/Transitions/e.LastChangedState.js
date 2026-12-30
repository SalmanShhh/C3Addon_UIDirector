export const config = {
  returnType: "string",
  description:
    "The state that layer changed to, such as \"focused\", \"visible\" or \"hidden\".",
  highlight: false,
  isDeprecated: false,
  params: [],
};

// Exposed on the instance so companion addons (e.g. UIForge) can poll it directly
// to follow the active screen. Keep true — the cross-addon integration reads this.
export const expose = true;

export default function () {
  return this._lastChangedState;
}
