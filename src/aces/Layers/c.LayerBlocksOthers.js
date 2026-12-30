export const config = {
  listName: "Layer blocks other screens",
  displayText: "Layer {0} blocks other screens",
  description:
    "Deprecated. Use Is in state: Blocking input behind instead.",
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
  return this._layers.get(layerName)?.isModal ?? false;
}
