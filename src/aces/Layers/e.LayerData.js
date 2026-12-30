export const config = {
  returnType: "string",
  description:
    "A value stored with Set layer data, or an empty string if there is none.",
  highlight: false,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: "The name of the layer.",
      type: "string",
    },
    {
      id: "key",
      name: "Key",
      desc: "The name of the value.",
      type: "string",
    },
  ],
};

export const expose = false;

export default function (layerName, key) {
  return this._layers.get(layerName)?.customData.get(key) ?? "";
}
