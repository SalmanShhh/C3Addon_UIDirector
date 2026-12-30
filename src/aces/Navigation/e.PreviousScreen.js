export const config = {
  returnType: "string",
  description:
    "The name of the screen that Go back returns to, or an empty string if there is none.",
  highlight: false,
  isDeprecated: false,
  params: [],
};

export const expose = false;

export default function () {
  const stack = this._focusStack;
  return stack.length >= 2 ? stack[stack.length - 2].layerName : "";
}
