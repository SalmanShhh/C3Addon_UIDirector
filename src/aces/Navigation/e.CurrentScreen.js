export const config = {
  returnType: "string",
  description:
    "The name of the current screen, or an empty string if no screen is open.",
  highlight: false,
  isDeprecated: false,
  params: [],
};

export const expose = false;

export default function () {
  return this._focusStack.at(-1)?.layerName ?? "";
}
