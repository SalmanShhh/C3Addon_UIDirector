export const config = {
  listName: "Go to screen",
  displayText: "Go to screen {0} ({1})",
  description:
    "Open a screen. The current screen stays in the back history unless it is replaced.",
  isAsync: false,
  highlight: true,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: "The name of the screen's layer.",
      type: "string",
      initialValue: '""',
    },
    {
      id: "mode",
      name: "Mode",
      desc: "Open on top: Go back returns to the current screen. Replace: closes the current screen first. Go back to it: closes every screen opened after it.",
      type: "combo",
      initialValue: "push",
      items: [
        { push: "Open on top" },
        { replace: "Replace current screen" },
        { returnto: "Go back to it" },
      ],
    },
  ],
};

export const expose = false;

export default function (layerName, mode) {
  const modeKeys = ["push", "replace", "returnto"];
  const m = this._combo(mode, modeKeys);
  if (m === "push") this._actFocusLayer(layerName);
  else if (m === "replace") this._actReplaceScreen(layerName);
  else this._actPopFocusToLayer(layerName);
}
