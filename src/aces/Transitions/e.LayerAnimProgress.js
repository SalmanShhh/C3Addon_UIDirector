export const config = {
  returnType: "number",
  description:
    "How far the layer's animation has played, from 0 to 1.",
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
  return this._layers.get(layerName)?.animProgress ?? 0;
}
