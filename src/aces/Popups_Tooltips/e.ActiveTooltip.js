export const config = {
  returnType: "string",
  description:
    "The name of the tooltip being shown, or an empty string if there is none.",
  highlight: false,
  isDeprecated: false,
  params: [],
};

export const expose = false;

export default function () {
  return this._activeTooltip ?? "";
}
