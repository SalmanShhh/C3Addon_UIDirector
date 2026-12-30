export const config = {
  returnType: "number",
  description:
    "Deprecated. Use ScreenCount instead.",
  highlight: false,
  isDeprecated: true,
  params: [],
};

export const expose = false;

export default function () {
  return this._focusStack.length;
}
