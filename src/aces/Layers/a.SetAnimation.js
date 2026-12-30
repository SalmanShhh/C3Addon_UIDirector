export const config = {
  listName: "Set animation",
  displayText: "Set {0} animation to {1} ({2} ms, {3}, reverse on back: {4})",
  description:
    "Set the animation a layer opens and closes with, instead of the default one.",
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
      id: "type",
      name: "Animation",
      desc: "The animation to play when the layer opens and closes.",
      type: "combo",
      initialValue: "fade",
      items: [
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
      id: "durationMs",
      name: "Duration (ms)",
      desc: "How long the animation takes, in milliseconds.",
      type: "number",
      initialValue: "200",
    },
    {
      id: "easing",
      name: "Easing",
      desc: "How the animation speeds up and slows down.",
      type: "combo",
      initialValue: "easeOut",
      items: [
        { linear: "Linear" },
        { easeIn: "Ease In" },
        { easeOut: "Ease Out" },
        { easeInOut: "Ease In Out" },
        { quadraticOut: "Quadratic Out" },
        { quarticOut: "Quartic Out" },
        { exponentialOut: "Exponential Out" },
        { circularOut: "Circular Out" },
        { backOut: "Back Out" },
        { elasticOut: "Elastic Out" },
        { bounceOut: "Bounce Out" },
      ],
    },
    {
      id: "mirrorOnBack",
      name: "Reverse on back",
      desc: "Slide or scale the other way when going back.",
      type: "boolean",
      initialValue: "false",
    },
  ],
};

export const expose = false;

export default function (layerName, type, durationMs, easing, mirrorOnBack) {
  const animTypeKeys = ["fade", "slideLeft", "slideRight", "slideUp", "slideDown", "none", "scaleDown", "scaleUp"];
  const easingKeys   = ["linear", "easeIn", "easeOut", "easeInOut", "quadraticOut", "quarticOut", "exponentialOut", "circularOut", "backOut", "elasticOut", "bounceOut"];
  this._actSetLayerAnimation(layerName, this._combo(type, animTypeKeys), durationMs, this._combo(easing, easingKeys), !!mirrorOnBack);
}
