export const config = {
  listName: "On any layer state changed",
  displayText: "On any layer state changed",
  description:
    "Deprecated. Use On state changed with a blank layer instead.",
  isTrigger: true,
  highlight: false,
  isDeprecated: true,
  params: [],
};

export const expose = false;

export default function () {
  return true;
}
