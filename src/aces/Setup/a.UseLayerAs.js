export const config = {
  listName: "Set up layer",
  displayText: "Set up layer {0} as {1} (animation: {2}, tags: {3})",
  description:
    "Choose what a layer is used for and hide it until it is opened. Use on start of layout.",
  isAsync: false,
  highlight: true,
  isDeprecated: false,
  params: [
    {
      id: "layerName",
      name: "Layer",
      desc: "The name of the layer.",
      type: "string",
      initialValue: '""',
    },
    {
      id: "role",
      name: "Use as",
      desc: "Screen: opened with Go to screen. Popup and Tooltip: opened with Show popup. HUD: visible from the start. Notification: the look of one message, copied by Show notification.",
      type: "combo",
      initialValue: "screen",
      items: [
        { screen: "Screen" },
        { popup: "Popup" },
        { tooltip: "Tooltip" },
        { hud: "HUD (always visible)" },
        { notification: "Notification" },
      ],
    },
    {
      id: "animation",
      name: "Animation",
      desc: "The animation to play when the layer opens and closes. Default uses the one set for its tags, or the plugin properties. Tooltips do not animate.",
      type: "combo",
      initialValue: "useDefault",
      items: [
        { useDefault: "Default" },
        { fade: "Fade" },
        { slideLeft: "Slide Left" },
        { slideRight: "Slide Right" },
        { slideUp: "Slide Up" },
        { slideDown: "Slide Down" },
        { none: "None (instant)" },
        { scaleDown: "Scale Down" },
        { scaleUp: "Scale Up" },
      ],
    },
    {
      id: "tags",
      name: "Tags",
      desc: "Optional. Tags for Set animation by tag, separated by spaces.",
      type: "string",
      initialValue: '""',
    },
  ],
};

export const expose = false;

export default function (layerName, role, animation, tags) {
  const roleKeys = ["normal", "popup", "tooltip", "hud", "notification"];
  const animKeys = ["useDefault", "fade", "slideLeft", "slideRight", "slideUp", "slideDown", "none", "scaleDown", "scaleUp"];
  const anim = this._combo(animation, animKeys);
  // null = follow the layer's tags, then the plugin's Default Animation property.
  this._actSetUpLayer(layerName, this._combo(role, roleKeys), anim === "useDefault" ? null : anim, tags);
}
