export const config = {
  returnType: "string",
  description:
    "What the layer was set up as: \"normal\" for a screen or HUD, \"popup\", \"tooltip\" or \"notification\".",
  highlight: false,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: "The name of the layer.",
      type: "string",
    },
  ],
};

export const expose = false;

export default function (layerName) {
  return this._layers.get(layerName)?.role ?? "";
}
