<img src="./src/icon.svg" width="100" /><br>
# UIDirector
<i>Turn layers into screens, popups, tooltips and HUDs. Go to a screen, go back, show a popup or pause the game with one action each, with opening and closing animations.</i> <br>
### Version 1.4.1.0

[<img src="https://placehold.co/200x50/4493f8/FFF?text=Download&font=montserrat" width="200"/>](https://github.com/SalmanShhh/C3Addon_UIDirector/releases/download/salmanshh_uidirector-1.4.1.0.c3addon/salmanshh_uidirector-1.4.1.0.c3addon)
<br>
<sub> [See all releases](https://github.com/SalmanShhh/C3Addon_UIDirector/releases) </sub> <br>

---
<b><u>Author:</u></b> SalmanShh <br>
<sub>Made using [CAW](https://marketplace.visualstudio.com/items?itemName=skymen.caw) </sub><br>

## Table of Contents
- [Usage](#usage)
- [Examples Files](#examples-files)
- [Properties](#properties)
- [Actions](#actions)
- [Conditions](#conditions)
- [Expressions](#expressions)
---
## Usage
To build the addon, run the following commands:

```
npm i
npm run build
```

To run the dev server, run

```
npm i
npm run dev
```

## Examples Files
| Images | Description | Download |
| --- | --- | --- |
| <img src="./examples/UI Director Example 01 Contents.png" width="100" /><img src="./examples/UI Director Example 02 Screens.png" width="100" /><img src="./examples/UI Director Example 03 Popups.png" width="100" /><img src="./examples/UI Director Example 04 Pause menu.png" width="100" /><img src="./examples/UI Director Example 05 Animations.png" width="100" /><img src="./examples/UI Director Example 06 Item window.png" width="100" /><img src="./examples/UI Director Example 07 Notifications.png" width="100" /><img src="./examples/UI Director Example 08 Confirm.png" width="100" /><img src="./examples/UI Director Example 09 Level up.png" width="100" /><img src="./examples/UI Director Example 10 Buy amount.png" width="100" /><img src="./examples/UI Director Example 11 Unsaved changes.png" width="100" /> | UI Director Example | [<img src="https://placehold.co/120x30/4493f8/FFF?text=Download&font=montserrat" width="120"/>](https://github.com/SalmanShhh/C3Addon_UIDirector/raw/refs/heads/main/examples/UI%20Director%20Example.c3p) |

---
## Properties
| Property Name | Description | Type |
| --- | --- | --- |
| UI Container Layer | The layer that holds your screens, popups and tooltips as sub-layers. Leave blank to use the whole layout. | text |
| Animation | The animation layers open and close with. | group |
| Default Animation | The animation layers open and close with, unless Set up layer or Set animation picks another. | combo |
| Default Duration (ms) | How long the animation takes, in milliseconds. 1000 is one second. | integer |
| Default Easing | How the animation speeds up and slows down. | combo |
| Anchored Objects | What slide and scale animations do with objects that have the Anchor behavior. Stay in place animates only the objects attached to them. | combo |
| Dimming | Darken what is behind a screen or popup. | group |
| Dim Layer | A layer to show behind the open popup or screen, usually filled with black. Leave blank for none. | text |
| Dim Opacity | The opacity of the dim layer while it is shown. | percent |
| Other | Other settings. | group |
| Persist Across Layouts | Keep screens and popups open when the layout changes. When off, they close with the layout. | check |
| Debug Mode | Write what UIDirector does to the browser console (F12). | check |


---
## Actions
| Action | Description | Params
| --- | --- | --- |
| Set animation | Set the animation a layer opens and closes with, instead of the default one. | Layer             *(string)* <br>Animation             *(combo)* <br>Duration (ms)             *(number)* <br>Easing             *(combo)* <br>Reverse on back             *(boolean)* <br> |
| Set layer data | Store a value on a layer. Read it with the LayerData expression. | Layer             *(string)* <br>Key             *(string)* <br>Value             *(string)* <br> |
| Set game time scale while open | Pause or slow the game while a screen or popup is open. The time scale is put back when it closes. | Layer             *(string)* <br>Time scale             *(number)* <br> |
| Set input enabled | Deprecated. Use the System action Set layer interactive, or Set visible: Disabled instead. | Layer name             *(string)* <br>Enabled             *(boolean)* <br> |
| Set visible | Show, hide or disable a layer that is always there, like a HUD. For screens and popups use Go to screen and Show popup. | Layer             *(string)* <br>Visibility             *(combo)* <br> |
| Set block input behind | Set whether an open screen stops the other screens from being clicked. On by default. | Layer             *(string)* <br>Block input             *(boolean)* <br> |
| Set animation by tag | Set the animation of every layer with a tag. Layers with an animation of their own keep it. | Tags             *(string)* <br>Animation             *(combo)* <br>Duration (ms)             *(number)* <br>Easing             *(combo)* <br>Reverse on back             *(boolean)* <br> |
| Set timescale | Deprecated. Use Set game time scale while open instead. | Layer name             *(string)* <br>Objects timescale             *(number)* <br>Game-while-open timescale             *(number)* <br> |
| Set collisions off when hidden | Set whether objects on the layer stop colliding while it is hidden, disabled or behind another screen. | Layer             *(string)* <br>Collisions off             *(boolean)* <br> |
| Go back | Close the current screen and return to the one before it. |  |
| Go to first screen | Close every screen except the first one that was opened. |  |
| Go to screen | Open a screen. The current screen stays in the back history unless it is replaced. | Layer             *(string)* <br>Mode             *(combo)* <br> |
| Go to screen with data | Deprecated. Use Set layer data followed by Go to screen instead. | Layer name             *(string)* <br>Key             *(string)* <br>Value             *(string)* <br> |
| Hide popup or tooltip | Hide a popup, a tooltip or the notifications of a layer. | Layer             *(string)* <br> |
| Popup | Deprecated. Use Show popup and Hide popup instead. | Mode             *(combo)* <br>Layer name             *(string)* <br>Duration (ms)             *(number)* <br> |
| Show notification | Show a message that leaves by itself. Several at once stack up. The game stays playable. | Layer             *(string)* <br>Text             *(any)* <br>Seconds             *(number)* <br> |
| Show popup or tooltip | Show a popup or tooltip in front of everything else. Showing a tooltip hides the previous one. | Layer             *(string)* <br>Seconds             *(number)* <br> |
| Tooltip | Deprecated. Use Show popup and Hide popup instead. | Mode             *(combo)* <br>Layer name             *(string)* <br> |
| Setup layer | Deprecated. Use Set up layer instead. | Layer name             *(string)* <br>Role             *(combo)* <br> |
| Setup layer (advanced) | Deprecated. Use Set up layer, Set block input behind and Set collisions off when hidden instead. | Layer name             *(string)* <br>Role             *(combo)* <br>Modal (blocks others)             *(boolean)* <br>Sync collisions             *(boolean)* <br> |
| Setup layer with transition | Deprecated. Use Set up layer and Set animation instead. | Layer name             *(string)* <br>Role             *(combo)* <br>Animation type             *(combo)* <br>Duration (ms)             *(number)* <br>Easing             *(combo)* <br>Mirror on back             *(boolean)* <br> |
| Stop managing layer | Make UIDirector forget a layer, leaving it as it is now. | Layer             *(string)* <br> |
| Set up layer | Choose what a layer is used for and hide it until it is opened. Use on start of layout. | Layer             *(string)* <br>Use as             *(combo)* <br>Animation             *(combo)* <br>Tags             *(string)* <br> |
| Skip animation | Jump to the end of an opening or closing animation. | Layer             *(string)* <br> |


---
## Conditions
| Condition | Description | Params
| --- | --- | --- |
| Layer accepts input | Deprecated. Use Is in state: Accepting input instead. | Layer name *(string)* <br> |
| Layer blocks other screens | Deprecated. Use Is in state: Blocking input behind instead. | Layer name *(string)* <br> |
| Layer is animating | Deprecated. Use Is in state: Animating instead. | Layer name *(string)* <br> |
| Is in state | Check the state of a layer. | Layer *(string)* <br>State *(combo)* <br> |
| Layer is ready | Deprecated. Use Is in state: Fully open instead. | Layer name *(string)* <br> |
| Is open | True if a screen, popup, tooltip or other layer is visible, or shows a notification. | Layer *(string)* <br> |
| Can go back | True while any screen is open, including the first. For a Back button, compare ScreenCount to 1 instead. |  |
| No screens are open | Deprecated. Use ScreenCount = 0 instead. |  |
| Is current screen | True if the screen is the one in front. | Layer *(string)* <br> |
| Screen is in navigation history | Deprecated. Use Is in state: In back history instead. | Layer name *(string)* <br> |
| On screen hidden | Deprecated. Use On closed instead. | Layer name *(string)* <br> |
| On screen shown | Deprecated. Use On opened instead. | Layer name *(string)* <br> |
| Is any popup open | True if one or more popups are open. |  |
| A tooltip is visible | Deprecated. Use ActiveTooltip ≠ "" instead. |  |
| On popup closed | Deprecated. Use On closed instead. | Layer name *(string)* <br> |
| On popup opened | Deprecated. Use On opened instead. | Layer name *(string)* <br> |
| Layer is tracked | Deprecated. Use Is in state: Set up instead. | Layer name *(string)* <br> |
| On any layer state changed | Deprecated. Use On state changed with a blank layer instead. |  |
| On closed | Triggered when a layer is fully closed, after its animation. | Layer *(string)* <br> |
| On closing | Triggered when a screen, popup or other layer starts to close. | Layer *(string)* <br> |
| On opened | Triggered when a layer is fully open, after its animation. | Layer *(string)* <br> |
| On opening | Triggered when a screen, popup or other layer starts to open. | Layer *(string)* <br> |
| On state changed | Triggered when a layer's state changes. Use LastChangedLayer and LastChangedState to see what changed. | Layer *(string)* <br> |


---
## Expressions
| Expression | Description | Return Type | Params
| --- | --- | --- | --- |
| LayerData | A value stored with Set layer data, or an empty string if there is none. | string | Layer *(string)* <br>Key *(string)* <br> | 
| LayerRole | What the layer was set up as: "normal" for a screen or HUD, "popup", "tooltip" or "notification". | string | Layer *(string)* <br> | 
| LayerState | The state of the layer: "visible", "hidden", "disabled", or "focused" for the current screen. | string | Layer *(string)* <br> | 
| PreviousLayerState | The state the layer was in before its last change. | string | Layer name *(string)* <br> | 
| CurrentScreen | The name of the current screen, or an empty string if no screen is open. | string |  | 
| FocusedLayer | Deprecated. Use CurrentScreen instead. | string |  | 
| FocusStackDepth | Deprecated. Use ScreenCount instead. | number |  | 
| PreviousScreen | The name of the screen that Go back returns to, or an empty string if there is none. | string |  | 
| ScreenCount | The number of screens open. Above 1 means there is a screen to go back to. | number |  | 
| ActiveTooltip | The name of the tooltip being shown, or an empty string if there is none. | string |  | 
| TopPopup | The name of the popup in front, or an empty string if no popup is open. | string |  | 
| CountTrackedLayers | The number of layers that are set up. | number |  | 
| GetTrackedLayerByIndex | The name of a layer that is set up, by its zero-based index. | string | Index *(number)* <br> | 
| LastChangedLayer | The name of the layer that last opened, closed or changed. Use it in the triggers of this category. | string |  | 
| LastChangedState | The state that layer changed to, such as "focused", "visible" or "hidden". | string |  | 
| LayerAnimDirection | Deprecated. Use On opening and On closing instead. | string | Layer name *(string)* <br> | 
| LayerAnimProgress | How far the layer's animation has played, from 0 to 1. | number | Layer *(string)* <br> | 
