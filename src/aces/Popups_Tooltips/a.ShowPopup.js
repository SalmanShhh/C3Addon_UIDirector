export const config = {
  listName: "Show popup or tooltip",
  displayText: "Show popup {0} for {1} seconds (0 = until hidden)",
  description:
    "Show a popup or tooltip in front of everything else. Showing a tooltip hides the previous one.",
  isAsync: false,
  highlight: true,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: "The name of the popup or tooltip's layer.",
      type: "string",
      initialValue: '""',
    },
    {
      id: "seconds",
      name: "Seconds",
      desc: "How long to show it for. Use 0 to keep it open until it is hidden.",
      type: "number",
      initialValue: "0",
    },
  ],
};

export const expose = false;

export default function (layerName, seconds) {
  this._actShowOverlay(layerName, seconds);
}
