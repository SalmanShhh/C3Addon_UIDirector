export const config = {
  listName: "Set input enabled",
  displayText: "Set {0} input enabled: {1}",
  description:
    "Deprecated. Use the System action Set layer interactive, or Set visible: Disabled instead.",
  isAsync: false,
  highlight: false,
  isDeprecated: true,
  params: [
    {
      id: "layerName",
      name: "Layer name",
      desc: "The tracked layer to modify.",
      type: "string",
      initialValue: '""',
    },
    {
      id: "enabled",
      name: "Enabled",
      desc: "True = layer receives pointer/touch input. False = layer ignores input.",
      type: "boolean",
      initialValue: "true",
    },
  ],
};

export const expose = false;

export default function (layerName, enabled) {
  this._actSetLayerInteractable(layerName, !!enabled);
}
