export const config = {
  listName: "Is any popup open",
  displayText: "Any popup is open",
  description:
    "True if one or more popups are open.",
  isTrigger: false,
  isInvertible: true,
  highlight: false,
  isDeprecated: false,
  params: [],
};

export const expose = false;

export default function () {
  return this._popupStack.length > 0;
}
