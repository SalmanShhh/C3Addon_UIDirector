export const config = {
  returnType: "string",
  description:
    "Deprecated. Use CurrentScreen instead.",
  highlight: false,
  isDeprecated: true,
  params: [],
};

export const expose = false;

export default function () {
  return this._focusStack.at(-1)?.layerName ?? "";
}
