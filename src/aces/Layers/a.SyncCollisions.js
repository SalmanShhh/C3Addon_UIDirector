export const config = {
  listName: "Set collisions off when hidden",
  displayText: "Set {0} collisions off when hidden: {1}",
  description:
    "Set whether objects on the layer stop colliding while it is hidden, disabled or behind another screen.",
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
      id: "enabled",
      name: "Collisions off",
      desc: "Whether to turn collisions off while the layer is hidden.",
      type: "boolean",
      initialValue: "false",
    },
  ],
};

export const expose = false;

export default function (layerName, enabled) {
  this._actSetLayerCollisions(layerName, !!enabled);
}
