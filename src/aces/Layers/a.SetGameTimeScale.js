export const config = {
  listName: "Set game time scale while open",
  displayText: "Set game time scale to {1} while {0} is open",
  description:
    "Pause or slow the game while a screen or popup is open. The time scale is put back when it closes.",
  isAsync: false,
  highlight: false,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: "The name of the screen or popup's layer.",
      type: "string",
      initialValue: '""',
    },
    {
      id: "timeScale",
      name: "Time scale",
      desc: "0 pauses the game, 1 is normal speed. Use -1 to leave the time scale alone.",
      type: "number",
      initialValue: "0",
    },
  ],
};

export const expose = false;

export default function (layerName, timeScale) {
  this._actSetGameTimeScale(layerName, timeScale);
}
