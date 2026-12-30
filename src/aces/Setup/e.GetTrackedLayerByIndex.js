export const config = {
  returnType: "string",
  description:
    "The name of a layer that is set up, by its zero-based index.",
  highlight: false,
  isDeprecated: true,
  params: [
    {
      id: "index",
      name: "Index",
      desc: "Zero-based index of the tracked layer (0 = first tracked, CountTrackedLayers - 1 = last).",
      type: "number",
    },
  ],
};

export const expose = false;

export default function (index) {
  return Array.from(this._layers.keys())[index] ?? "";
}
