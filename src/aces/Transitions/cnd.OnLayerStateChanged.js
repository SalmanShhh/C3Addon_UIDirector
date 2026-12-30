export const config = {
  listName: "On state changed",
  displayText: "On {0} state changed",
  description:
    "Triggered when a layer's state changes. Use LastChangedLayer and LastChangedState to see what changed.",
  isTrigger: true,
  highlight: false,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: "The name of the layer. Leave blank (\"\") for any layer.",
      type: "string",
      initialValue: '""',
    },
  ],
};

export const expose = false;

export default function (layerName) {
  return this._isLastChanged(layerName);
}
