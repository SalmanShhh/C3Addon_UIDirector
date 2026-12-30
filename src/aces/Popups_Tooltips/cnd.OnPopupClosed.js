export const config = {
  listName: "On popup closed",
  displayText: "On popup {0} closed",
  description:
    "Deprecated. Use On closed instead.",
  isTrigger: true,
  highlight: false,
  isDeprecated: true,
  params: [
    {
      id: "layerName",
      name: "Layer name",
      desc: "The popup layer to watch.",
      type: "string",
      initialValue: '""',
    },
  ],
};

export const expose = false;

export default function (layerName) {
  return this._lastChangedLayer === layerName && this._lastChangedState === "hidden";
}
