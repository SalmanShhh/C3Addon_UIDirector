export const config = {
  listName: "Go to first screen",
  displayText: "Go to first screen",
  description:
    "Close every screen except the first one that was opened.",
  isAsync: false,
  highlight: false,
  isDeprecated: false,
  params: [],
};

export const expose = false;

export default function () {
  this._actNavigateBackToRoot();
}
