export const config = {
  listName: "Set block input behind",
  displayText: "Set {0} block input behind: {1}",
  description:
    "Set whether an open screen stops the other screens from being clicked. On by default.",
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
      id: "modal",
      name: "Block input",
      desc: "Whether the screens behind ignore clicks and touches.",
      type: "boolean",
      initialValue: "true",
    },
  ],
};

export const expose = false;

export default function (layerName, modal) {
  this._actSetLayerModal(layerName, !!modal);
}
