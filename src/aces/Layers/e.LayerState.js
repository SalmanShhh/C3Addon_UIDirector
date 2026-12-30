export const config = {
  returnType: "string",
  description:
    "The state of the layer: \"visible\", \"hidden\", \"disabled\", or \"focused\" for the current screen.",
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
  return this._layers.get(layerName)?.state ?? "";
}
