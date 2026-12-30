export const config = {
  listName: "Layer is tracked",
  displayText: "Layer {0} is tracked",
  description:
    "Deprecated. Use Is in state: Set up instead.",
  isTrigger: false,
  isInvertible: true,
  highlight: false,
  isDeprecated: true,
  params: [
    {
      id: "layerName",
      name: "Layer name",
      desc: "The layer name to check.",
      type: "string",
      initialValue: '""',
    },
  ],
};

export const expose = false;

export default function (layerName) {
  return this._layers.has(layerName);
}
