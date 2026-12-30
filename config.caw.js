import {
  ADDON_CATEGORY,
  ADDON_TYPE,
  PLUGIN_TYPE,
  PROPERTY_TYPE,
} from "./template/enums.js";
import _version from "./version.js";
export const addonType = ADDON_TYPE.PLUGIN;
export const type = PLUGIN_TYPE.OBJECT;
export const id = "salmanshh_uidirector";
export const name = "UIDirector";
export const version = _version;
export const minConstructVersion = undefined;
export const author = "SalmanShh";
export const website = "https://www.construct.net";
export const documentation = "https://www.construct.net";
export const description =
  "Turn layers into screens, popups, tooltips and HUDs. Go to a screen, go back, show a popup or pause the game with one action each, with opening and closing animations.";
export const category = ADDON_CATEGORY.OTHER;

export const hasDomside = false;
export const files = {
  extensionScript: {
    enabled: false, // set to false to disable the extension script
    watch: true, // set to true to enable live reload on changes during development
    targets: ["x86", "x64"],
    // you don't need to change this, the build step will rename the dll for you. Only change this if you change the name of the dll exported by Visual Studio
    name: "MyExtension",
  },
  fileDependencies: [],
  remoteFileDependencies: [
    // {
    //   src: "https://example.com/api.js", // Must use https:// or same-protocol // URLs. http:// is not allowed.
    //   type: "" // Optional: "" or "module". Empty string or omit for classic script.
    // }
  ],
  cordovaPluginReferences: [],
  cordovaResourceFiles: [],
};

// Display names for ACE categories (folder name -> display name)
export const aceCategories = {
  Setup: "Setup",
  Navigation: "Screens",
  Layers: "Layers",
  Popups_Tooltips: "Popups & tooltips",
  Transitions: "Opening & closing",
};

export const info = {
  // icon: "icon.svg",
  // PLUGIN world only
  // defaultImageUrl: "default-image.png",
  Set: {
    // COMMON to all
    CanBeBundled: true,
    IsDeprecated: false,
    GooglePlayServicesEnabled: false,

    // BEHAVIOR only
    IsOnlyOneAllowed: false,

    // PLUGIN world only
    IsResizable: false,
    IsRotatable: false,
    Is3D: false,
    HasImage: false,
    IsTiled: false,
    SupportsZElevation: false,
    SupportsColor: false,
    SupportsEffects: false,
    MustPreDraw: false,

    // PLUGIN object only
    IsSingleGlobal: true,
  },
  // PLUGIN only
  AddCommonACEs: {
    Position: false,
    SceneGraph: false,
    Size: false,
    Angle: false,
    Appearance: false,
    ZOrder: false,
  },
};

// Properties - declaration order is critical!
// GROUP rows are layout-only: they carry no value, so they do NOT occupy a slot in the array
// returned by _getInitProperties(). The value indices are therefore:
//   0: uiContainerLayer
//   1: defaultAnimType  2: defaultAnimDuration  3: defaultAnimEasing  4: anchorMode
//   5: dimLayer         6: dimOpacity
//   7: persistAcrossLayouts  8: debugMode
// src/runtime/instance.js derives this mapping from the list below rather than hardcoding the
// indices, so adding, removing or regrouping a property here cannot silently shift the values.
export const properties = [
  {
    type: PROPERTY_TYPE.TEXT,
    id: "uiContainerLayer",
    name: "UI Container Layer",
    desc: "The layer that holds your screens, popups and tooltips as sub-layers. Leave blank to use the whole layout.",
    options: { initialValue: "UI" },
  },
  {
    type: PROPERTY_TYPE.GROUP,
    id: "groupTransitions",
    name: "Animation",
    desc: "The animation layers open and close with.",
    options: {},
  },
  {
    type: PROPERTY_TYPE.COMBO,
    id: "defaultAnimType",
    name: "Default Animation",
    desc: "The animation layers open and close with, unless Set up layer or Set animation picks another.",
    options: {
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
  },
  {
    type: PROPERTY_TYPE.INTEGER,
    id: "defaultAnimDuration",
    name: "Default Duration (ms)",
    desc: "How long the animation takes, in milliseconds. 1000 is one second.",
    options: { initialValue: 200, minValue: 0 },
  },
  {
    type: PROPERTY_TYPE.COMBO,
    id: "defaultAnimEasing",
    name: "Default Easing",
    desc: "How the animation speeds up and slows down.",
    options: {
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
  },
  {
    type: PROPERTY_TYPE.COMBO,
    id: "anchorMode",
    name: "Anchored Objects",
    desc: "What slide and scale animations do with objects that have the Anchor behavior. Stay in place animates only the objects attached to them.",
    options: {
      initialValue: "hold",
      items: [
        { animate: "Move with layer" },
        { hold: "Stay in place" },
      ],
    },
  },
  {
    type: PROPERTY_TYPE.GROUP,
    id: "groupModalDim",
    name: "Dimming",
    desc: "Darken what is behind a screen or popup.",
    options: {},
  },
  {
    type: PROPERTY_TYPE.TEXT,
    id: "dimLayer",
    name: "Dim Layer",
    desc: "A layer to show behind the open popup or screen, usually filled with black. Leave blank for none.",
    options: { initialValue: "" },
  },
  {
    type: PROPERTY_TYPE.PERCENT,
    id: "dimOpacity",
    name: "Dim Opacity",
    desc: "The opacity of the dim layer while it is shown.",
    options: { initialValue: 0.5 },
  },
  {
    type: PROPERTY_TYPE.GROUP,
    id: "groupBehavior",
    name: "Other",
    desc: "Other settings.",
    options: {},
  },
  {
    type: PROPERTY_TYPE.CHECK,
    id: "persistAcrossLayouts",
    name: "Persist Across Layouts",
    desc: "Keep screens and popups open when the layout changes. When off, they close with the layout.",
    options: { initialValue: false },
  },
  {
    type: PROPERTY_TYPE.CHECK,
    id: "debugMode",
    name: "Debug Mode",
    desc: "Write what UIDirector does to the browser console (F12).",
    options: { initialValue: false },
  },
];
