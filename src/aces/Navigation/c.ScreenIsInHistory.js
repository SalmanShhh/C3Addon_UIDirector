export const config = {
  listName: "Screen is in navigation history",
  displayText: "Screen {0} is in navigation history",
  description:
    "Deprecated. Use Is in state: In back history instead.",
  isTrigger: false,
  isInvertible: true,
  highlight: false,
  isDeprecated: true,
  params: [
    {
      id: "layerName",
      name: "Layer name",
      desc: "The screen to search for in the navigation history.",
      type: "string",
      initialValue: '""',
    },
  ],
};

export const expose = false;

export default function (layerName) {
  return this._focusStack.some(f => f.layerName === layerName);
}
