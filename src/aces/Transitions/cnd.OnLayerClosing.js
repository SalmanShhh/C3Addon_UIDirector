export const config = {
  listName: "On closing",
  displayText: "On {0} closing",
  description:
    "Triggered when a screen, popup or other layer starts to close.",
  isTrigger: true,
  highlight: false,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: "The name of the layer. Leave blank (\"\") for any layer.",
      type: "string",
      initialValue: '""',
    },
  ],
};

export const expose = false;

export default function (layerName) {
  return this._isLastChanged(layerName);
}
