export const config = {
  listName: "Stop managing layer",
  displayText: "Stop managing layer {0}",
  description:
    "Make UIDirector forget a layer, leaving it as it is now.",
  isAsync: false,
  highlight: false,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: "The name of the layer. Leave blank (\"\") for all layers.",
      type: "string",
      initialValue: '""',
    },
  ],
};

export const expose = false;

export default function (layerName) {
  if (!layerName || layerName === "") this._actUntrackAllLayers();
  else this._actUntrackLayer(layerName);
}
