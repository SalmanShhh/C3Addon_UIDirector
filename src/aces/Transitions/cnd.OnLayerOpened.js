export const config = {
  listName: "On opened",
  displayText: "On {0} opened",
  description:
    "Triggered when a layer is fully open, after its animation.",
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
