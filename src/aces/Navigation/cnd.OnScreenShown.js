export const config = {
  listName: "On screen shown",
  displayText: "On screen {0} shown",
  description:
    "Deprecated. Use On opened instead.",
  isTrigger: true,
  highlight: false,
  isDeprecated: true,
  params: [
    {
      id: "layerName",
      name: "Layer name",
      desc: "The screen layer to watch.",
      type: "string",
      initialValue: '""',
    },
  ],
};

export const expose = false;

export default function (layerName) {
  return this._lastFocusedLayer === layerName;
}
