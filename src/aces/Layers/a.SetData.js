export const config = {
  listName: "Set layer data",
  displayText: "Set {0} data {1} to {2}",
  description:
    "Store a value on a layer. Read it with the LayerData expression.",
  isAsync: false,
  highlight: false,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: "The name of a layer that is set up.",
      type: "string",
      initialValue: '""',
    },
    {
      id: "key",
      name: "Key",
      desc: "The name of the value.",
      type: "string",
      initialValue: '""',
    },
    {
      id: "value",
      name: "Value",
      desc: "The value to store.",
      type: "string",
      initialValue: '""',
    },
  ],
};

export const expose = false;

export default function (layerName, key, value) {
  this._actSetLayerData(layerName, key, value);
}
