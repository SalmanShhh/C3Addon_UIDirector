export const config = {
  listName: "Layer is ready",
  displayText: "Layer {0} is ready",
  description:
    "Deprecated. Use Is in state: Fully open instead.",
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
  const entry = this._layers.get(layerName);
  if (!entry) return false;
  return (entry.state === "visible" || entry.state === "focused") && !entry.animating;
}
