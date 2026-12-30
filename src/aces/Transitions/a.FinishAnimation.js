export const config = {
  listName: "Skip animation",
  displayText: "Skip animation of {0}",
  description:
    "Jump to the end of an opening or closing animation.",
  isAsync: false,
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
  if (!layerName || layerName === "") this._actSkipAllAnimations();
  else this._actCompleteTransition(layerName);
}
