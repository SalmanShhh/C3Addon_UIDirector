export const config = {
  returnType: "number",
  description:
    "The number of layers that are set up.",
  highlight: false,
  isDeprecated: true,
  params: [],
};

export const expose = false;

export default function () {
  return this._layers.size;
}
