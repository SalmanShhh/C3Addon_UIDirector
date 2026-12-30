export const config = {
  listName: "Layer accepts input",
  displayText: "Layer {0} accepts input",
  description:
    "Deprecated. Use Is in state: Accepting input instead.",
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
  return this._layers.get(layerName)?.ref?.isInteractive ?? false;
}
