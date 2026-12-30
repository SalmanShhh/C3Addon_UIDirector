export const config = {
  listName: "Can go back",
  displayText: "Can go back",
  description:
    "True while any screen is open, including the first. For a Back button, compare ScreenCount to 1 instead.",
  isTrigger: false,
  isInvertible: true,
  highlight: false,
  isDeprecated: false,
  params: [],
};

// Exposed on the instance so companion addons (e.g. UIForge) can call it directly
// as a guard before driving back-navigation. Keep true — UIForge reads this.
export const expose = true;

export default function () {
  return this._focusStack.length > 0;
}
