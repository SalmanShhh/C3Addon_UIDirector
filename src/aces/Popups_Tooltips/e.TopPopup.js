export const config = {
  returnType: "string",
  description:
    "The name of the popup in front, or an empty string if no popup is open.",
  highlight: false,
  isDeprecated: false,
  params: [],
};

export const expose = false;

export default function () {
  return this._popupStack.at(-1) ?? "";
}
