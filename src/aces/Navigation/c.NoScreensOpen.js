export const config = {
  listName: "No screens are open",
  displayText: "No screens are open",
  description:
    "Deprecated. Use ScreenCount = 0 instead.",
  isTrigger: false,
  isInvertible: true,
  highlight: false,
  isDeprecated: true,
  params: [],
};

export const expose = false;

export default function () {
  return this._focusStack.length === 0;
}
