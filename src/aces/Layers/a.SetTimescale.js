export const config = {
  listName: "Set timescale",
  displayText: "Set {0} timescale: objects {1}, game-while-open {2}",
  description:
    "Deprecated. Use Set game time scale while open instead.",
  isAsync: false,
  highlight: false,
  isDeprecated: true,
  params: [
    {
      id: "layerName",
      name: "Layer name",
      desc: "The tracked layer to configure.",
      type: "string",
      initialValue: '""',
    },
    {
      id: "instanceTimescale",
      name: "Objects timescale",
      desc: "Per-object timescale applied to all instances on the layer now. 1 = normal, 0 = frozen, 2 = double speed. Use -1 to leave object timescales unchanged.",
      type: "number",
      initialValue: "1",
    },
    {
      id: "runtimeTimescale",
      name: "Game-while-open timescale",
      desc: "Global runtime timescale to apply automatically when this layer opens, and restore on close. Use -1 to clear or skip the runtime override.",
      type: "number",
      initialValue: "-1",
    },
  ],
};

export const expose = false;

export default function (layerName, instanceTimescale, runtimeTimescale) {
  this._actSetLayerTimescale(layerName, instanceTimescale, runtimeTimescale);
}
