export const config = {
  listName: "Go back",
  displayText: "Go back",
  description:
    "Close the current screen and return to the one before it.",
  isAsync: false,
  highlight: true,
  isDeprecated: false,
  params: [],
};

// Exposed on the instance so companion addons (e.g. UIForge) can drive back-
// navigation through this public action instead of a private method. Keep true.
export const expose = true;

export default function () {
  this._actPopFocusStack();
}
