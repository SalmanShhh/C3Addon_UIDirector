export const config = {
  listName: "Is current screen",
  displayText: "{0} is current screen",
  description:
    "True if the screen is the one in front.",
  isTrigger: false,
  isInvertible: true,
  highlight: false,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: "The name of the screen's layer.",
      type: "string",
      initialValue: '""',
    },
  ],
};

export const expose = false;

export default function (layerName) {
  return this._focusStack.at(-1)?.layerName === layerName;
}
