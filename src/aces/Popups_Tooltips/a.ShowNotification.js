export const config = {
  listName: "Show notification",
  displayText: "Show notification {0} with text {1} for {2} seconds",
  description:
    "Show a message that leaves by itself. Several at once stack up. The game stays playable.",
  isAsync: false,
  highlight: true,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: "The name of the layer that holds the look of one notification.",
      type: "string",
      initialValue: '""',
    },
    {
      id: "text",
      name: "Text",
      desc: "The message to show in the layer's Text object.",
      type: "any",
      initialValue: '""',
    },
    {
      id: "seconds",
      name: "Seconds",
      desc: "How long to show it for. Use 0 to keep it until it is hidden.",
      type: "number",
      initialValue: "3",
    },
  ],
};

export const expose = false;

export default function (layerName, text, seconds) {
  this._actShowNotification(layerName, text, seconds);
}
