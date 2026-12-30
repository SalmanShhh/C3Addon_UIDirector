export const config = {
  listName: "Set animation by tag",
  displayText: "Set animation of layers tagged {0} to {1} ({2} ms, {3}, reverse on back: {4})",
  description:
    "Set the animation of every layer with a tag. Layers with an animation of their own keep it.",
  isAsync: false,
  highlight: false,
  isDeprecated: false,
  params: [
    {
      id: "tags",
      name: "Tags",
      desc: 'The tag from Set up layer. With several, separated by spaces, a layer needs all of them. Leave blank ("") for every layer.',
      type: "string",
      initialValue: '""',
    },
    {
      id: "type",
      name: "Animation",
      desc: "The animation to play when a layer opens and closes.",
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

export default function (tags, type, durationMs, easing, mirrorOnBack) {
  const animTypeKeys = ["fade", "slideLeft", "slideRight", "slideUp", "slideDown", "none", "scaleDown", "scaleUp"];
  const easingKeys   = ["linear", "easeIn", "easeOut", "easeInOut", "quadraticOut", "quarticOut", "exponentialOut", "circularOut", "backOut", "elasticOut", "bounceOut"];
  this._actSetTagAnimation(tags, this._combo(type, animTypeKeys), durationMs, this._combo(easing, easingKeys), !!mirrorOnBack);
}
