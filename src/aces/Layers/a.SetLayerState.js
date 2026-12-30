export const config = {
  listName: "Set visible",
  displayText: "Set {0} {1}",
  description:
    "Show, hide or disable a layer that is always there, like a HUD. For screens and popups use Go to screen and Show popup.",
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
      id: "state",
      name: "Visibility",
      desc: "Disabled keeps the layer visible but ignores clicks and touches on it.",
      type: "combo",
      initialValue: "visible",
      items: [
        { visible: "Visible" },
        { hidden: "Hidden" },
        { disabled: "Disabled" },
      ],
    },
  ],
};

export const expose = false;

export default function (layerName, state) {
  const stateKeys = ["visible", "hidden", "disabled"];
  this._actSetLayerState(layerName, this._combo(state, stateKeys));
}
