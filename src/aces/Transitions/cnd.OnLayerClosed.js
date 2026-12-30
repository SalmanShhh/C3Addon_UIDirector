export const config = {
  listName: "On closed",
  displayText: "On {0} closed",
  description:
    "Triggered when a layer is fully closed, after its animation.",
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
