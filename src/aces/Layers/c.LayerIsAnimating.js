export const config = {
  listName: "Layer is animating",
  displayText: "Layer {0} is animating",
  description:
    "Deprecated. Use Is in state: Animating instead.",
  isTrigger: false,
  isInvertible: true,
  highlight: false,
  isDeprecated: true,
  params: [
    {
      id: "layerName",
      name: "Layer name",
      desc: "The tracked layer to check.",
      type: "string",
      initialValue: '""',
    },
  ],
};

export const expose = false;

export default function (layerName) {
  return this._layers.get(layerName)?.animating ?? false;
}
