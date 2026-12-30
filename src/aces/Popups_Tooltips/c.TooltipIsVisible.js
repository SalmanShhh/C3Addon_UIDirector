export const config = {
  listName: "A tooltip is visible",
  displayText: "A tooltip is visible",
  description:
    "Deprecated. Use ActiveTooltip ≠ \"\" instead.",
  isTrigger: false,
  isInvertible: true,
  highlight: false,
  isDeprecated: true,
  params: [],
};

export const expose = false;

export default function () {
  return this._activeTooltip !== null;
}
