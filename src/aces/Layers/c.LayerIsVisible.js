export const config = {
  listName: "Is open",
  displayText: "{0} is open",
  description:
    "True if a screen, popup, tooltip or other layer is visible, or shows a notification.",
  isTrigger: false,
  isInvertible: true,
  highlight: false,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: "The name of a layer that is set up.",
      type: "string",
      initialValue: '""',
    },
  ],
};

export const expose = false;

export default function (layerName) {
  return this._isLayerShown(layerName);
}
