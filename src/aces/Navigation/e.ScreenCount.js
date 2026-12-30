export const config = {
  returnType: "number",
  description:
    "The number of screens open. Above 1 means there is a screen to go back to.",
  highlight: false,
  isDeprecated: false,
  params: [],
};

export const expose = false;

export default function () {
  return this._focusStack.length;
}
