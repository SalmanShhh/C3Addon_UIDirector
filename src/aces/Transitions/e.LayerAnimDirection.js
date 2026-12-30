export const config = {
  returnType: "string",
  description:
    "Deprecated. Use On opening and On closing instead.",
  highlight: false,
  isDeprecated: true,
  params: [
    {
      id: "layerName",
      name: "Layer name",
      desc: "The tracked layer to query.",
      type: "string",
    },
  ],
};

export const expose = false;

export default function (layerName) {
  return this._layers.get(layerName)?.animDir ?? "";
}
