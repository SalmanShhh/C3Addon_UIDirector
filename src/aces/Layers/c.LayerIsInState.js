export const config = {
  listName: "Is in state",
  displayText: "{0} is {1}",
  description:
    "Check the state of a layer.",
  isTrigger: false,
  isInvertible: true,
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
      id: "state",
      name: "State",
      desc: "Fully open: visible and not animating. In back history: a screen that is open, in front or not.",
      type: "combo",
      initialValue: "visible",
      items: [
        { visible: "Visible" },
        { hidden: "Hidden" },
        { disabled: "Disabled" },
        { focused: "Current screen" },
        { ready: "Fully open" },
        { animating: "Animating" },
        { interactive: "Accepting input" },
        { inhistory: "In back history" },
        { blocking: "Blocking input behind" },
        { setup: "Set up" },
      ],
    },
  ],
};

export const expose = false;

export default function (layerName, state) {
  const stateKeys = [
    "visible", "hidden", "disabled", "focused", "ready", "animating",
    "interactive", "inhistory", "blocking", "setup",
  ];
  return this._layerIs(layerName, this._combo(state, stateKeys));
}
