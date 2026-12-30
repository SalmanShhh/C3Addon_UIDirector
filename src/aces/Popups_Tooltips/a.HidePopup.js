export const config = {
  listName: "Hide popup or tooltip",
  displayText: "Hide popup {0}",
  description: "Hide a popup, a tooltip or the notifications of a layer.",
  isAsync: false,
  highlight: false,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: 'The name of the layer. Leave blank ("") to hide all of them.',
      type: "string",
      initialValue: '""',
    },
  ],
};

export const expose = false;

export default function (layerName) {
  this._actHideOverlay(layerName);
}
