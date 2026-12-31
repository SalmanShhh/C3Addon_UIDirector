# UIDirector - Complete Guide

**UIDirector** is a Construct 3 plugin that turns layers into **screens**, **popups**, **tooltips**, **HUDs** and **notifications**. Go to a screen, go back, show a popup or a message, or pause the game with one action each. UIDirector takes care of visibility, clicks and touches, layer order and the opening and closing animations.

This guide describes **version 1.4.0.0**. Coming from an older version? Your events keep working: see [§23](#23-upgrading-from-13-or-earlier).

**New here?** Open `examples/UI Director Example.c3p` in Construct 3 (with the addon installed). Each layout shows one feature with a handful of events: screens, popups and tooltips, a pause menu, animations, a window you can drag, notifications that stack up, and four ways to get an answer from a popup.

---

## Table of Contents

1. [What It Is Good At](#1-what-it-is-good-at)
2. [Core Concepts](#2-core-concepts)
3. [Project Setup](#3-project-setup)
4. [Plugin Properties](#4-plugin-properties)
5. [Layer Roles](#5-layer-roles)
6. [Layer States](#6-layer-states)
7. [Screens and the Back History](#7-screens-and-the-back-history)
8. [Group Layers & Nested Screens](#8-group-layers--nested-screens)
9. [Animations](#9-animations)
10. [Actions Reference](#10-actions-reference)
11. [Conditions Reference](#11-conditions-reference)
12. [Expressions Reference](#12-expressions-reference)
13. [Triggers Reference](#13-triggers-reference)
14. [Feature Recipes](#14-feature-recipes)
15. [Game Use Cases](#15-game-use-cases)
16. [C3 Debugger](#16-c3-debugger)
17. [Pausing and Slowing the Game](#17-pausing-and-slowing-the-game)
18. [Scripting (C3 Script / JavaScript)](#18-scripting-c3-script--javascript)
19. [UI Suite Integration](#19-ui-suite-integration)
20. [Working Alongside Other Behaviors](#20-working-alongside-other-behaviors)
21. [Anchored Objects](#21-anchored-objects)
22. [Tips and Common Mistakes](#22-tips-and-common-mistakes)
23. [Upgrading from 1.3 or Earlier](#23-upgrading-from-13-or-earlier)

---

## 1. What It Is Good At

**Menus with a Back button** - Main Menu → Settings → Audio. Each `Go back` returns one level and restores the previous screen.

**A HUD next to changing screens** - Set a layer up as a `HUD` and it is always visible, blocks nothing and never appears in the back history.

**Questions and messages** - `Show popup` opens a layer in front of everything and stops clicks on what is behind it until it closes. Give it a number of seconds and it becomes a message that hides itself and blocks nothing.

**Leaving a deep menu** - `Go to first screen`, or `Go to screen "Settings" (Go back to it)`, closes every screen in between in one action.

**Pause menus** - `Set game time scale to 0 while "Pause" is open` freezes the game when the menu opens and restores the speed when it closes.

**No clicks on half-open screens** - A layer ignores input while it animates. `On opened` triggers when the animation has finished.

**Animated buttons** - UIDirector waits for per-object animations, such as FlourishCue, before `On opened` triggers.

---

## 2. Core Concepts

### Set up a layer, then use it

Call `Set up layer` once for each layer, at the start of the layout, and say what it is: a screen, a popup, a tooltip, a HUD or a notification. After that, `Go to screen`, `Go back`, `Show popup`, `Hide popup` and `Show notification` do the rest.

`Go to screen` and `Show popup` also set a layer up by themselves the first time they use it, as a screen or a popup with the default animation. `Set up layer` is still the better habit: it hides the layer at the start, and it is the only way to make a tooltip or a HUD.

### Let UIDirector control the layer

Once a layer is set up, UIDirector controls whether it is visible, whether it accepts input and where it sits in the layer order. Do not use the System actions *Set layer visible* and *Move layer* on it: the next screen change overrides them.

To ignore clicks on one layer for a moment, use `Set visible` with *Disabled*. The System action *Set layer interactive* also works, until the next screen change.

### The container layer

UIDirector only looks inside one layer, named in the **UI Container Layer** property (`UI` by default). Your screens, popups and tooltips are its sub-layers. Everything outside it, such as the game world and the background, is left alone.

- Leave the property blank to use the whole layout.
- If the layout has no layer with that name, UIDirector uses the whole layout and writes a warning to the browser console.

### Changing layouts

Layers are matched by name, so a layer set up on one layout also works on the next one that has a layer with the same name.

| Persist Across Layouts | What happens when the layout changes |
|---|---|
| **Off** (default) | Open screens, popups and tooltips close with the layout, and a paused game goes back to its normal speed. The next layout starts fresh. |
| **On** | Open screens, popups and the back history are kept, for every layer that also exists on the next layout. |

For a UI that stays on screen through level changes, turn **Persist Across Layouts** on and mark the container layer as **Global** in Construct 3, so that each layout has the same layers.

### Key words

| Word | What it means |
|---|---|
| **Screen** | A layer you go to and come back from. One screen is in front: the current screen. See §7. |
| **Popup** | A layer shown in front of the screens. It is not part of the back history. |
| **Tooltip** | A small hint in front of everything. Only one shows at a time. |
| **HUD** | A layer that is always visible. |
| **Notification** | A short message that leaves by itself. Several stack up. See §14. |
| **Tag** | A word you give to layers in `Set up layer`, to set the animation of all of them at once. See §9. |
| **Back history** | The screens that are open, in the order they were opened. `Go back` closes the last one. |
| **Dim layer** | A dark layer UIDirector places behind the open popup or screen. See §9. |

---

## 3. Project Setup

### Step 1 - Install the addon

Install the `.c3addon` file with the Addon Manager (Menu → View → Addon Manager → Install new addon).

### Step 2 - Create the layers

Add a layer named `UI` and put your UI layers inside it as sub-layers:

```
[UI]                 ← the container layer
    [Hint]           ← a tooltip
    [Confirm]        ← a popup
    [Dim]            ← optional: a black rectangle over the whole layout
    [Pause Menu]     ← a screen
    [Main Menu]      ← a screen
    [HUD]            ← a HUD
[Game]               ← UIDirector ignores this
```

The order inside the container does not matter. UIDirector brings what you open to the front.

### Step 3 - Add the UIDirector object

Add one **UIDirector** object to the project. It works on every layout. If you made a `Dim` layer, type `Dim` in its **Dim Layer** property.

### Step 4 - Set up the layers and open the first screen

```
Event: System → On start of layout
  Action: UIDirector → Set up layer "HUD" as HUD (always visible)
  Action: UIDirector → Set up layer "Main Menu" as Screen
  Action: UIDirector → Set up layer "Pause Menu" as Screen
  Action: UIDirector → Set up layer "Confirm" as Popup
  Action: UIDirector → Set up layer "Hint" as Tooltip
  Action: UIDirector → Go to screen "Main Menu" (Open on top)
```

The examples in this guide leave out `(animation: Default, tags: "")` at the end of `Set up layer`, and only show the animation or the tags when they matter.

---

## 4. Plugin Properties

| Property | Default | Description |
|---|---|---|
| **UI Container Layer** | `UI` | The layer that holds your screens, popups and tooltips as sub-layers. Leave blank to use the whole layout. |
| **Animation** | | |
| **Default Animation** | Fade | The animation layers open and close with, unless `Set up layer` or `Set animation` picks another. |
| **Default Duration (ms)** | `200` | How long the animation takes. 1000 is one second. |
| **Default Easing** | Ease Out | How the animation speeds up and slows down. |
| **Anchored Objects** | Stay in place | What slide and scale animations do with objects that have the Anchor behavior. See §21. |
| **Dimming** | | |
| **Dim Layer** | blank | A layer to show behind the open popup or screen, usually filled with black. Leave blank for none. See §9. |
| **Dim Opacity** | 50% | The opacity of the dim layer while it is shown. |
| **Other** | | |
| **Persist Across Layouts** | Off | Keep screens and popups open when the layout changes. See §2. |
| **Debug Mode** | Off | Write what UIDirector does to the browser console (F12). |

---

## 5. Layer Roles

Pick the role in `Set up layer`.

| Role | Starts | Behaves like this | Use it for |
|---|---|---|---|
| **Screen** | Hidden | Opens with `Go to screen`, closes with `Go back`. While it is in front, the other screens and HUDs ignore clicks. | Main menu, settings, inventory, pause menu, game over |
| **Popup** | Hidden | Opens with `Show popup` in front of everything, closes with `Hide popup`. What is behind it ignores clicks. Several can be open at once. | Questions, rewards, messages |
| **Tooltip** | Hidden | Opens and closes with the same two actions. Never takes clicks. Showing one hides the other. | Hover hints, control reminders |
| **HUD (always visible)** | Visible | Never opens or closes by itself and blocks nothing. | Health, score, on-screen buttons |
| **Notification** | Empty | Holds the look of one message. `Show notification` copies it for each message. Blocks nothing. | Pickups, achievements, "Game saved" |

| You want | Do this |
|---|---|
| Messages that go away by themselves and stack up | `Show notification "Notices" with text "Coins found!" for 3 seconds` |
| One banner that goes away by itself | `Show popup "Saved" for 2 seconds`. It blocks nothing and does not dim. |
| A loading screen the player cannot go back to | `Go to screen "Main Menu" (Replace current screen)` when loading is done |
| A screen that leaves the screens behind it clickable | `Set "Map" block input behind: False` |
| To hide the HUD in a cutscene | `Set "HUD" Hidden`, later `Set "HUD" Visible` |

---

## 6. Layer States

| State | Visible | Takes clicks | When |
|---|---|---|---|
| `hidden` | No | No | Closed |
| `visible` | Yes | Yes | A HUD, a popup or a tooltip that is shown (tooltips never take clicks) |
| `disabled` | Yes | No | After `Set visible` with *Disabled* |
| `focused` | Yes | Yes | The current screen |

Read the state with `UIDirector.LayerState("name")`, or test it with the **Is in state** condition, where `focused` is called *Current screen*.

---

## 7. Screens and the Back History

UIDirector remembers the screens that are open, like a web browser remembers pages.

```
Main Menu   ← opened first
Settings
Audio       ← the current screen
```

`Go back` closes Audio, then Settings, one at a time. `Go to first screen` goes straight to Main Menu.

| Go to screen mode | What it does |
|---|---|
| **Open on top** | Opens the screen in front. `Go back` returns to the screen you came from. |
| **Replace current screen** | Closes the current screen first, so the player cannot go back to it. |
| **Go back to it** | The screen is already open further back: closes every screen opened after it. |

Going to the screen that is already in front does nothing.

### Back buttons and the first screen

`Go back` also closes the first screen when it is the only one left. That is what a pause menu needs. For a menu that must stay open, check that there is a screen to go back to:

```
Event: Keyboard → On Escape pressed
  Condition: System → UIDirector.ScreenCount > 1
    Action: UIDirector → Go back
```

---

## 8. Group Layers & Nested Screens

UIDirector supports three layer configurations for organising your UI.

### The baseline - flat layers

Every screen, popup and tooltip sits directly inside the container as a single flat layer with no sublayers. All UIDirector features work fully in this configuration.

```
[UI]
    [Tooltip]          ← Tooltip
    [Confirm Dialog]   ← Popup
    [Pause Menu]       ← Screen
    [Settings]         ← Screen
    [HUD]              ← HUD
    [Main Menu]        ← Screen
```

> **Recommendation:** Start with flat layers. Only introduce group layers when you have a specific need they solve.

### Pattern 1 - A group layer as one screen

The layer you set up has sub-layers of its own. Its sublayers are internal visual structure only - UIDirector treats the entire group as a single screen.

```
[UI]
    [Options]               ← one Screen (group layer)
        [Options - BG]      ← sublayer: background art
        [Options - Objects] ← sublayer: buttons, sliders
        [Options - Text]    ← sublayer: labels, headings
    [Main Menu]             ← a flat Screen
```

Set up the group layer only, never its sub-layers:

```
Event: On start of layout
  Action: UIDirector → Set up layer "Options" as Screen
  Action: UIDirector → Set up layer "Main Menu" as Screen
  Action: UIDirector → Go to screen "Main Menu" (Open on top)
```

**How UIDirector handles each feature on a group layer:**

| Feature | Behaviour |
|---|---|
| `visible` / `interactive` | Set on the group root; cascades automatically to all sublayers via C3's own layer system. |
| Fade animation (opacity) | Applied to the group root; all sublayers fade together. |
| Slide animation (scroll) | `scrollX`/`scrollY` does NOT cascade from a group root. UIDirector applies scroll to each direct sublayer individually for the same visual result. |
| Collision management | Iterates all sublayers recursively. Only instances that had collisions enabled are disabled on hide; only those same instances are re-enabled on show. |
| Z-order | The group moves as a unit. All sublayers move with it automatically. |

**When to use Pattern 1:** your screen has distinct visual layers that always show and hide together (background, content, text overlay), or you want objects on different sublayers to use different Z-sorting within one screen.

### Pattern 2 - Screens inside a folder layer

A group layer that is not set up acts as a folder. The layers inside it are separate screens.

```
[UI]
    [Debug]                  ← HUD
    [In Game]                ← not set up (only a folder)
        [Start Screen]       ← Screen
        [Playing HUD]        ← Screen
        [Finish Screen]      ← Screen
    [Touch Controls]         ← HUD
```

Set up the layers inside it. UIDirector finds them at any depth in the container:

```
Event: On start of layout
  Action: UIDirector → Set up layer "Start Screen" as Screen
  Action: UIDirector → Set up layer "Playing HUD" as Screen
  Action: UIDirector → Set up layer "Finish Screen" as Screen
  Action: UIDirector → Go to screen "Start Screen" (Open on top)
```

**How Z-order works:** a sublayer cannot be moved independently of its parent group. When UIDirector brings `Start Screen` to the front, it moves the parent group `In Game` to the front of the container. All siblings inside `In Game` come along. UIDirector only manages the Z-order of container-direct-children.

### Pattern 3 - Hybrid

A screen can be a group layer (Pattern 1) inside a folder layer (Pattern 2). This works, but every level makes the layers harder to follow.

### General rules

- **Keep names unique across the entire container tree.** UIDirector searches recursively by name; duplicate names at different depths return only the first match.
- **Never set up a layer and also one of its sub-layers.** Only set up the outermost one.
- **Flat layers are always the safest choice.** Use group layers only when they add real organisational value.

---

## 9. Animations

### Default animations

Set the **Default Animation**, **Default Duration** and **Default Easing** in the plugin properties. Every layer uses them unless you pick another animation.

### Per-layer animation override

Pick an animation in **Set up layer**, or use **Set animation** to choose the duration and easing too:

```
Event: On start of layout
  Action: UIDirector → Set "Settings" animation to Slide Left (400 ms, Ease In Out, reverse on back: False)
```

This overrides the plugin defaults only for the `Settings` layer.

### One animation for several layers: tags

Give layers the same tag in **Set up layer**, then set their animation together with **Set animation by tag**:

```text
Event: System → On start of layout
  Action: UIDirector → Set up layer "Settings" as Screen (animation: Default, tags: "submenu")
  Action: UIDirector → Set up layer "Audio" as Screen (animation: Default, tags: "submenu")
  Action: UIDirector → Set up layer "Quit" as Popup (animation: Default, tags: "question")
  Action: UIDirector → Set animation of layers tagged "submenu" to Slide Left (300 ms, Ease Out, reverse on back: True)
  Action: UIDirector → Set animation of layers tagged "question" to Scale Up (250 ms, Back Out, reverse on back: False)
```

- The order does not matter, and layers you set up later with the tag use the animation too.
- A layer can have several tags, separated by spaces. Upper and lower case do not matter.
- Several tags in **Set animation by tag** mean the layer needs all of them. Leave the tags blank (`""`) for every layer.
- It works for screens, popups and notifications.

UIDirector picks the animation in this order:

1. The layer's own: the one chosen in **Set up layer**, or by **Set animation**.
2. The last **Set animation by tag** that fits the layer.
3. The plugin properties.

A layer that only has an animation chosen in **Set up layer** still takes the duration, easing and reverse on back from its tag.

### Animation types

| Type | Open | Close |
|---|---|---|
| Fade | Opacity 0 → 1 | Opacity 1 → 0 |
| Slide Left | Slides in from the left | Slides out to the left |
| Slide Right | Slides in from the right | Slides out to the right |
| Slide Up | Slides up into view | Slides up and out |
| Slide Down | Slides down into view | Slides down and out |
| Scale Down | Starts large (2×) and scales to 1× | Scales down toward 0.2× |
| Scale Up | Starts small (0.2×) and scales to 1× | Scales up toward 2× |
| None (instant) | Instant | Instant |

Slide animations use an off-screen buffer so layers begin and end fully outside view, including on wide layouts.

For scale animations, opacity is animated separately with a fixed short curve for readability (300 ms, `quarticOut`), while scale follows your chosen easing and duration.

### Driving custom effects with animation progress

While a layer is animating, `LayerAnimProgress("layerName")` goes from `0` to `1`. Use it to sync your own effects. **On opening** and **On closing** tell you which way it is going.

```
Event: Every tick
  Condition: UIDirector → "Pause Menu" is Animating
    Action: Set overlay opacity → UIDirector.LayerAnimProgress("Pause Menu") × 100
```

### Reverse on back

By default a layer uses the same animation direction for opening and closing, so a slide-in-from-left exits back to the left. Turn on **Reverse on back** in **Set animation** to reverse the exit direction: a screen that slides in from the left then slides out to the right when the player goes back.

```
Event: On start of layout (after Set up layer)
  Action: UIDirector → Set "Settings" animation to Slide Left (350 ms, Ease Out, reverse on back: True)
  // Opens: slides in from left.  Closes (on Go back): slides out to right.
```

It only applies when **Go back** is used. Navigating forward always uses the standard opening animation. Fade and none are unaffected. Scale reverses too: Scale Down becomes Scale Up and the other way round.

### Dim layer

A dim layer darkens what is behind the open popup or screen.

1. Add a layer named `Dim` inside the container and cover the layout with a black rectangle.
2. Type `Dim` in the **Dim Layer** property and pick a **Dim Opacity**.

UIDirector shows the layer directly behind the popup in front, or behind the current screen when no popup is open, and hides it when nothing needs it. Where the layer sits in the editor does not matter. Do not set it up with `Set up layer`.

Messages (`Show popup` with a number of seconds), tooltips and HUDs do not dim, and neither does a screen with **block input behind** turned off.

### Skipping animations

```
Action: UIDirector → Skip animation of "Settings"   // snap one layer to its end state
Action: UIDirector → Skip animation of ""            // blank name = snap ALL animating layers
```

`Skip animation` also finishes any per-object transition behaviors on the layer (see §19).

---

## 10. Actions Reference

### Setup

| Action | Event sheet text | Description |
|---|---|---|
| **Set up layer** | `Set up layer {layer} as {role} (animation: {animation}, tags: {tags})` | Say what a layer is: Screen, Popup, Tooltip, HUD or Notification. *Default* uses the animation set for its tags, or the one from the plugin properties. |
| **Stop managing layer** | `Stop managing layer {layer}` | Give a layer back to your own events. Leave blank for all layers. |

### Screens

| Action | Event sheet text | Description |
|---|---|---|
| **Go to screen** | `Go to screen {layer} ({mode})` | Open a screen. Modes: *Open on top*, *Replace current screen*, *Go back to it*. See §7. |
| **Go back** | `Go back` | Close the current screen and return to the one before it. |
| **Go to first screen** | `Go to first screen` | Close every screen except the first one that was opened. |

### Layers

| Action | Event sheet text | Description |
|---|---|---|
| **Set visible** | `Set {layer} {Visible/Hidden/Disabled}` | Show, hide or disable a layer that is always there, like a HUD. For screens and popups use `Go to screen` and `Show popup`. |
| **Set animation** | `Set {layer} animation to {animation} ({ms} ms, {easing}, reverse on back: {reverse})` | The animation a layer opens and closes with. |
| **Set animation by tag** | `Set animation of layers tagged {tags} to {animation} ({ms} ms, {easing}, reverse on back: {reverse})` | The animation of every layer with the tag, now and later. See §9. |
| **Set game time scale while open** | `Set game time scale to {scale} while {layer} is open` | Pause (`0`) or slow the game while a screen or popup is open. `-1` turns it off. See §17. |
| **Set layer data** | `Set {layer} data {key} to {value}` | Store a value on a layer. Read it with `LayerData`. |
| **Set block input behind** | `Set {layer} block input behind: {on}` | Whether an open screen stops the other screens from being clicked. On by default. |
| **Set collisions off when hidden** | `Set {layer} collisions off when hidden: {on}` | Whether objects on the layer stop colliding while it is hidden, disabled or behind a screen that blocks input. |

### Popups, tooltips & notifications

| Action | Event sheet text | Description |
|---|---|---|
| **Show popup or tooltip** | `Show popup {layer} for {seconds} seconds (0 = until hidden)` | `0` keeps it open and blocks clicks behind it. More than 0 hides it again after that time and blocks nothing. |
| **Show notification** | `Show notification {layer} with text {text} for {seconds} seconds` | Show a message that leaves by itself. `0` keeps it until it is hidden. See §14. |
| **Hide popup or tooltip** | `Hide popup {layer}` | Also hides the notifications of a layer. Leave blank to hide every popup, tooltip and notification. |

### Opening & closing

| Action | Event sheet text | Description |
|---|---|---|
| **Skip animation** | `Skip animation of {layer}` | Jump to the end of a layer's animation. Leave blank for all layers. |

---

## 11. Conditions Reference

Triggers are in §13.

| Condition | Event sheet text | True when |
|---|---|---|
| **Is current screen** | `{layer} is current screen` | The screen is the one in front. |
| **Can go back** | `Can go back` | Any screen is open, including the first one. For a Back button, compare `ScreenCount` to 1 instead. |
| **Is open** | `{layer} is open` | The screen, popup, tooltip or other layer is visible. For a notification layer: a message is showing. |
| **Is in state** | `{layer} is {state}` | See the list below. |
| **Is any popup open** | `Any popup is open` | One or more popups are open. |

**Is in state** has these choices:

| State | True when |
|---|---|
| *Visible*, *Hidden*, *Disabled*, *Current screen* | The layer's state is exactly that one (§6). The current screen is *Current screen*, not *Visible*: use **Is open** to test for both. |
| *Fully open* | It is visible and not animating. |
| *Animating* | It is opening or closing. |
| *Accepting input* | It reacts to clicks and touches. |
| *In back history* | The screen is open, in front or not. |
| *Blocking input behind* | It stops the screens behind it from being clicked while it is in front. |
| *Set up* | UIDirector controls the layer. |

---

## 12. Expressions Reference

| Expression | Returns | Description |
|---|---|---|
| `CurrentScreen` | string | The current screen, or `""`. |
| `PreviousScreen` | string | The screen `Go back` returns to, or `""`. |
| `ScreenCount` | number | How many screens are open. Above 1 means there is a screen to go back to. |
| `TopPopup` | string | The popup in front, or `""`. |
| `ActiveTooltip` | string | The tooltip being shown, or `""`. |
| `LayerData("name", "key")` | string | A value stored with `Set layer data`, or `""`. |
| `LayerState("name")` | string | `"visible"`, `"hidden"`, `"disabled"` or `"focused"`. |
| `LayerRole("name")` | string | `"normal"` for a screen or HUD, `"popup"`, `"tooltip"` or `"notification"`. |
| `LayerAnimProgress("name")` | number | How far the layer's animation has played, 0 to 1. |
| `LastChangedLayer` | string | The layer that last opened, closed or changed. Use it in triggers. |
| `LastChangedState` | string | The state that layer changed to. |

---

## 13. Triggers Reference

Each trigger takes a layer name. Leave it blank (`""`) to react to any layer and read `LastChangedLayer` to see which one it was. They work for screens, popups, tooltips and HUDs.

| Trigger | When |
|---|---|
| **On opening** | A layer starts to open. Fill in its texts here. |
| **On opened** | A layer is fully open, after its animation. |
| **On closing** | A layer starts to close. |
| **On closed** | A layer is fully closed, after its animation. |
| **On state changed** | A layer's state changes. Use `LastChangedState`. |

A tooltip opens without an animation, so only **On opened** and **On closed** trigger for it. Notifications do not trigger any of these.

---

## 14. Feature Recipes

### Screens

```text
Event: Touch → On tap gesture on SettingsButton
  Action: UIDirector → Go to screen "Settings" (Open on top)

Event: Touch → On tap gesture on BackButton
  Action: UIDirector → Go back

Event: Touch → On tap gesture on HomeButton
  Action: UIDirector → Go to first screen
```

### Popup that asks a question

```text
Event: Touch → On tap gesture on DeleteButton
  Action: UIDirector → Show popup "Confirm" for 0 seconds (0 = until hidden)

Event: Touch → On tap gesture on YesButton
  Action: UIDirector → Hide popup "Confirm"
  Action: Delete the save

Event: Touch → On tap gesture on NoButton
  Action: UIDirector → Hide popup "Confirm"
```

The rest of this guide shortens the first action to `Show popup "Confirm"`.

### Get an answer from a popup

Store the answer on the popup's layer with **Set layer data**, and read it when the popup has closed. The answer starts as `"cancel"`, so closing the popup any other way counts as cancelling.

```text
// Ask
Event: Touch → On tap gesture on DeleteButton
  Action: UIDirector → Set "Confirm" data "answer" to "cancel"
  Action: UIDirector → Show popup "Confirm"

// One event for all the buttons on the popup. Their answer variable holds "yes" or "no".
Event: Touch → On tap gesture on AnswerButton
  Action: UIDirector → Set "Confirm" data "answer" to AnswerButton.answer
  Action: UIDirector → Hide popup "Confirm"

// Use the answer
Event: UIDirector → On "Confirm" closed
Condition: System → UIDirector.LayerData("Confirm", "answer") = "yes"
  Action: Delete the save
```

- Set the answer **before** `Hide popup`.
- `On closed` runs after the closing animation, so you can show the same popup again there for a second question.
- `Go back` closes screens, not popups. Give Escape its own event, as in [Use Case 30](#use-case-30---ask-before-leaving-with-unsaved-changes).
- Changing layout closes the popup without running `On closed`, unless **Persist Across Layouts** is on.
- Savegames keep layer data, so a question that was open is still waiting after loading.

See [Use Cases 27 to 32](#use-case-27---one-popup-for-every-question) for complete examples.

### Message that hides itself

```text
Event: The game was saved
  Action: UIDirector → Show popup "Saved" for 2 seconds
```

### Tooltip

```text
Event: Mouse → Cursor is over Sword
  Action: UIDirector → Show popup "Hint"
Event: System → Else
  Action: UIDirector → Hide popup "Hint"
```

Showing a tooltip that is already shown does nothing, so this can run every tick. Set the layer up as a Tooltip first; otherwise it is a popup.

### HUD

```text
Event: System → On start of layout
  Action: UIDirector → Set up layer "HUD" as HUD (always visible)

Event: The cutscene starts
  Action: UIDirector → Set "HUD" Hidden

Event: The cutscene ends
  Action: UIDirector → Set "HUD" Visible
```

### A Back button that hides itself

```text
Event: System → UIDirector.ScreenCount > 1
  Action: BackButton → Set visible
Event: System → Else
  Action: BackButton → Set invisible
```

### Tell a screen what to show

```text
Event: Touch → On tap gesture on Item
  Action: UIDirector → Set "Details" data "name" to Item.Name
  Action: UIDirector → Go to screen "Details" (Open on top)

Event: UIDirector → On "Details" opening
  Action: NameText → Set text to UIDirector.LayerData("Details", "name")
```

### A window you can drag

See the *Item window* layout of the example project.

1. Put the window on its own layer. Give the title bar the **Drag & Drop** behavior and make every other part of the window a child of the title bar, so they move together.
2. Set the layer up as a screen that leaves the screen behind it clickable:

```text
Event: System → On start of layout
  Action: UIDirector → Set up layer "Details" as Screen (animation: Scale Up)
  Action: UIDirector → Set "Details" block input behind: False

Event: TitleBar → Is Drag & Drop dragging
  Action: TitleBar → Set position to (clamp(Self.X, 150, LayoutWidth - 150), clamp(Self.Y, 122, LayoutHeight - 200))
```

The window opens again where the player left it. Because the buttons behind it still work, ignore the ones it covers: add an inverted *Touch → Is touching Window* to their events. Leave **block input behind** on if nothing behind the window should be clickable.

### Notifications that stack up

See the *Notifications* layout of the example project.

1. Add a layer inside the container layer, for example `Notices`.
2. Design **one** message on it, in the place where new messages should appear: a box, with a Text object as its child.
3. Set the layer up as a notification and show messages:

```text
Event: System → On start of layout
  Action: UIDirector → Set up layer "Notices" as Notification (animation: Slide Right)

Event: Player → On collision with Coin
  Action: UIDirector → Show notification "Notices" with text "Coins found!" for 3 seconds
```

UIDirector hides your design and makes a copy of it for each message. New messages appear where the design was. Older ones move up if the design is in the lower half of the screen, and down if it is in the upper half. When one leaves, the others close the gap. They keep moving while the game is paused, never block clicks, and are removed when the layout changes.

- **Text:** the message goes into the Text object with the instance tag `message`, or the first Text object if none has it. You can add more objects, such as an icon.
- **Animation:** pick it in **Set up layer**. **Set animation** and tags work too, and so does FlourishCue on the design.
- **Different kinds of message:** use one notification layer for each, such as `Achievements` and `Warnings`, each with its own design and place.
- **Dismiss with a tap:** destroy the box, and its children go with it: *Touch → On touched Notice* → *Notice → Destroy*.
- **Counting:** the hidden design is still an object, so `Notice.Count` is one higher than the number of messages. To check whether a message is showing, use **Is open**.

Each copy starts with the behavior settings of the object type's first instance, so give the design object types of its own.

#### Full control with your own events

To change more than the text for each message, make the messages yourself on a HUD layer. `Notice` is a box with the **Tween** behavior, a number variable `slot`, and its text `NoticeText` as a child.

```text
Event: Something happened
  // Move every older message up one place
  Action: Notice → Add 1 to slot
  Action: Notice → Stop Tween "climb"
  Action: Notice → Tween "climb" property Y to 440 - Self.slot * 54 in 0.25 seconds
  // Add the new one below them and slide it in
  Action: System → Create object Notice on layer "HUD" at (LayoutWidth + 140, 440), create hierarchy: True
  Action: NoticeText → Set text to "Coins found!"
  Action: Notice → Tween "in" property X to 714 in 0.35 seconds
  // Slide it out again
  Action: System → Wait 3 seconds
  Action: Notice → Tween "out" property X to LayoutWidth + 140 in 0.3 seconds (destroy: Yes)
```

### Close everything

```text
Event: Touch → On tap gesture on MenuButton
  Action: UIDirector → Hide popup ""
  Action: UIDirector → Go to first screen
```

### Turn off HUD collisions while a menu is open

```text
Event: System → On start of layout
  Action: UIDirector → Set up layer "HUD" as HUD (always visible)
  Action: UIDirector → Set "HUD" collisions off when hidden: True
```

Collisions are also off while the layer animates, and while a screen that blocks input is in front of it. Popups do not change them. Only objects that had collisions on are turned off, and only those are turned on again.

---

## 15. Game Use Cases

### Use Case 1 - Main Menu Navigation

A game with Main Menu, Settings, and Credits. Open Settings or Credits from the menu, then go back.

```
[UI]
    [Credits]
    [Settings]
    [Main Menu]
```

```
// ── Layout Start ──
Event: On start of layout
  Action: UIDirector → Set up layer "Main Menu" as Screen
  Action: UIDirector → Set up layer "Settings" as Screen
  Action: UIDirector → Set up layer "Credits" as Screen
  Action: UIDirector → Go to screen "Main Menu" (Open on top)

// ── Navigation ──
Event: Button "Settings" → On clicked
  Action: UIDirector → Go to screen "Settings" (Open on top)

Event: Button "Credits" → On clicked
  Action: UIDirector → Go to screen "Credits" (Open on top)

Event: Button "Back" (on any screen) → On clicked
  Action: UIDirector → Go back

// ── Show Back button only when there is a screen to go back to ──
Event: System → UIDirector.ScreenCount > 1
  Action: Set Button "Back" visible → true
Event: System → Else
  Action: Set Button "Back" visible → false

// ── Sound on screen changes ──
Trigger: UIDirector → On "" state changed
  Condition: UIDirector.LastChangedState = "focused"
    Action: Play sound "screen_open"
```

---

### Use Case 2 - Pause Menu with HUD

A HUD stays visible during play. Pausing shows the Pause Menu over the HUD; the HUD stays visible but non-interactive while paused, and the game freezes.

- `HUD` is always visible and blocks nothing.
- `Pause Menu` is a screen: while it is open, the HUD ignores clicks.

```
// ── Layout Start ──
Event: On start of layout
  Action: UIDirector → Set up layer "HUD" as HUD (always visible)
  Action: UIDirector → Set up layer "Pause Menu" as Screen

  // Freeze the game when the pause menu opens
  Action: UIDirector → Set game time scale to 0 while "Pause Menu" is open

// ── Pause / Unpause ──
Event: Key "Escape" → On pressed
  Sub-event: UIDirector → "Pause Menu" is current screen
    Action: UIDirector → Go back
    // The HUD takes clicks again and the game speed is restored
  Sub-event: System → Else
    Action: UIDirector → Go to screen "Pause Menu" (Open on top)

Event: Button "Resume" (in Pause Menu) → On clicked
  Action: UIDirector → Go back
```

---

### Use Case 3 - Inventory with Sub-Screens (pass data)

An Item Detail screen opens when the player clicks an item. Store what was picked with **Set layer data**, and read it with `LayerData` when the screen opens.

```
// ── Player clicks an item ──
Event: ItemSlot → On clicked
  Action: UIDirector → Set "Item Detail" data "itemName" to ItemSlot.ItemName
  Action: UIDirector → Set "Item Detail" data "itemId" to ItemSlot.ItemId
  Action: UIDirector → Go to screen "Item Detail" (Open on top)

// ── Item Detail opens ──
Trigger: UIDirector → On "Item Detail" opening
  Action: Set Text "ItemName" → UIDirector.LayerData("Item Detail", "itemName")
  Action: Set Text "ItemId"   → UIDirector.LayerData("Item Detail", "itemId")

// ── Back ──
Event: Button "Back" → On clicked
  Action: UIDirector → Go back
```

---

### Use Case 4 - Confirmation Dialog

A confirmation popup blocks clicks behind it until the player responds. There is no need to disable the buttons behind it.

```
// ── Open ──
Event: Button "Delete Save" → On clicked
  Action: UIDirector → Show popup "Confirm Dialog"

// ── Confirm ──
Event: Button "Yes, Delete" (in dialog) → On clicked
  Action: UIDirector → Hide popup "Confirm Dialog"
  Action: Delete save file

// ── Cancel ──
Event: Button "Cancel" (in dialog) → On clicked
  Action: UIDirector → Hide popup "Confirm Dialog"
```

To use the same popup for more than one question, see [Use Case 27](#use-case-27---one-popup-for-every-question).

---

### Use Case 5 - Item Tooltip on Hover

Hovering equipment slots shows a tooltip; moving to another slot swaps it instantly.

```
[UI]
    [Tooltip]   ← Tooltip role
    [Inventory]
```

```
Event: Mouse is over "Sword Slot"
  Action: UIDirector → Set "Tooltip" data "text" to "Iron Sword - Atk +12"
  Action: UIDirector → Show popup "Tooltip"

Event: Mouse is over "Shield Slot"
  Action: UIDirector → Set "Tooltip" data "text" to "Wooden Shield - Def +5"
  Action: UIDirector → Show popup "Tooltip"

// ── Keep the text up to date ──
Event: Every tick
  Action: Set Text "TooltipText" → UIDirector.LayerData("Tooltip", "text")

// ── Hide when not hovering anything ──
Event: NOT (Mouse is over "Sword Slot" OR Mouse is over "Shield Slot")
  Action: UIDirector → Hide popup "Tooltip"
```

---

### Use Case 6 - HUD with Collision Management

A top-down game where HUD hitboxes must not collide with game objects while the pause menu is open. Turn it on where you set up the layer:

```
Event: On start of layout
  Action: UIDirector → Set up layer "HUD" as HUD (always visible)
  Action: UIDirector → Set "HUD" collisions off when hidden: True
```

While the Pause Menu is open, UIDirector turns collisions off only on instances that **currently have collisions on**, and restores exactly those when the menu closes. Instances you deliberately set collisions-off are never touched.

---

### Use Case 7 - Full-Screen Cutscene Overlay

An overlay screen covers the UI during a cutscene, then fades out.

```
// ── Start ──
Event: Trigger "StartCutscene"
  Action: UIDirector → Set "Cutscene Overlay" animation to Fade (500 ms, Linear, reverse on back: False)
  Action: UIDirector → Go to screen "Cutscene Overlay" (Open on top)   // blocks everything behind it

// ── End ──
Event: Trigger "EndCutscene"
  Action: UIDirector → Go back

// ── Fade the text in with the overlay ──
Event: Every tick
  Condition: UIDirector → "Cutscene Overlay" is Animating
    Action: Set opacity "CutsceneText" → UIDirector.LayerAnimProgress("Cutscene Overlay") × 100
```

---

### Use Case 8 - Game Over Screen with Animation Sync

A "Game Over" sting fires only when the fade-in finishes, not when it starts.

```
Event: Player health ≤ 0
  Action: UIDirector → Go to screen "Game Over" (Open on top)

// ── Fire exactly when fully visible ──
Trigger: UIDirector → On "Game Over" opened
  Action: Play sound "gameover_sting"
  Action: Set buttons visible → true

// ── Hide buttons while still animating in ──
Trigger: UIDirector → On "Game Over" opening
  Action: Set buttons visible → false
```

---

### Use Case 9 - Tutorial Flow with Skip-to-Start

The player can be several steps deep; "Skip Tutorial" jumps all the way back to the Main Menu.

```
Event: Button "Next" → On clicked
  Action: UIDirector → Go to screen "Tutorial Step 2" (Open on top)

Event: Button "Next" (Step 2) → On clicked
  Action: UIDirector → Go to screen "Tutorial Step 3" (Open on top)

// ── Skip straight back ──
Event: Button "Skip Tutorial" → On clicked
  Action: UIDirector → Go to screen "Main Menu" (Go back to it)
```

---

### Use Case 10 - Multi-Layout Game with Persistent UI State

The inventory stays open across an overworld → dungeon transition. Turn on **Persist Across Layouts** and mark the container layer as **Global** in Construct 3, so both layouts have the same layers.

```
// ── In each layout ──
Event: On start of layout
  Action: UIDirector → Set up layer "HUD" as HUD (always visible)
  Action: UIDirector → Set up layer "Inventory" as Screen
  // Setting up a screen that is still open does not close it.

// ── Transition ──
Event: Player enters dungeon door
  Action: Go to layout "Dungeon"
```

---

### Use Case 11 - Debug Overlay (Dev Only)

A persistent debug overlay reading UIDirector expressions:

```
Event: On start of layout
  // ... other layers ...
  Action: UIDirector → Set up layer "Debug Overlay" as HUD (always visible)

Event: Every tick
  Action: Set "DebugText" → "Screen: " & UIDirector.CurrentScreen
    & newline & "Open:   " & UIDirector.ScreenCount
    & newline & "Popup:  " & UIDirector.TopPopup
    & newline & "Tip:    " & UIDirector.ActiveTooltip
    & newline & "Last:   " & UIDirector.LastChangedLayer & " → " & UIDirector.LastChangedState
```

> The C3 Debugger (§16) surfaces all of this already - use it before building a custom overlay.

---

### Use Case 12 - Loading Screen

Show a loading screen, then replace it so the player cannot go back to it.

```
Event: On start of layout
  Action: UIDirector → Set up layer "Loading" as Screen
  Action: UIDirector → Set up layer "Main Menu" as Screen
  Action: UIDirector → Go to screen "Loading" (Open on top)

Event: Loading complete
  Action: UIDirector → Go to screen "Main Menu" (Replace current screen)
  // "Loading" is closed and Go back cannot return to it.
```

---

### Use Case 13 - Toast Notification (Auto-dismiss Popup)

A "Game Saved" banner appears briefly and disappears on its own. For several messages at once, use `Show notification` (§14).

```
Event: On save complete
  Action: UIDirector → Show popup "Toast Banner" for 2 seconds

// ── Optional reaction when it closes ──
Trigger: UIDirector → On "Toast Banner" closed
  Action: Play sound "whoosh"
```

The popup plays its normal open/close animations. Calling `Hide popup "Toast Banner"` before the timer expires cancels it and hides immediately.

---

### Use Case 14 - Tabs That Slide Back the Other Way

Settings tabs (Audio, Video, Controls) slide in from the left; pressing Back slides the current tab out to the right.

```
Event: On start of layout
  Action: UIDirector → Set up layer "Audio" as Screen (animation: Default, tags: "tab")
  Action: UIDirector → Set up layer "Video" as Screen (animation: Default, tags: "tab")
  Action: UIDirector → Set up layer "Controls" as Screen (animation: Default, tags: "tab")
  Action: UIDirector → Set animation of layers tagged "tab" to Slide Left (300 ms, Ease Out, reverse on back: True)
  Action: UIDirector → Go to screen "Audio" (Open on top)

Event: Tab "Video" clicked
  Action: UIDirector → Go to screen "Video" (Open on top)    // slides in from left

Event: Button "Back" clicked
  Action: UIDirector → Go back                          // slides out to the right
```

---

### Use Case 15 - "Back to X" Label & Screen Count

Show where Back leads and how many screens are open.

```
Event: Every tick
  Action: Set Text "BackLabel" → "‹ " & UIDirector.PreviousScreen
  Action: Set "BackLabel" visible → (UIDirector.PreviousScreen ≠ "")   // empty when nothing is below
  Action: Set Text "DepthLabel" → "Open screens: " & UIDirector.ScreenCount
```

To show a full breadcrumb path, keep your own ordered list and push/pop it alongside your navigation, or read `CurrentScreen()` and `PreviousScreen()` for the last two levels.

---

### Use Case 16 - Darken What Is Behind Screens and Popups

Add a `Dim` layer with a black rectangle inside the container, and set the **Dim Layer** property to `Dim` and **Dim Opacity** to 50%. No events needed. See §9.

---

### Use Case 17 - Home Button (Go to First Screen)

A Home button returns to the root no matter how deep the player is.

```
Event: On Home Button clicked
  Action: UIDirector → Go to first screen
```

Use **Go to first screen** instead of chaining multiple `Go back` calls - it works from any depth.

---

### Use Case 18 - Gate a Button Until the Screen is Ready

A Submit button stays disabled until its screen finishes animating in.

```
Trigger: UIDirector → On "Checkout" opening
  Action: Set SubmitButton enabled → false

Trigger: UIDirector → On "Checkout" opened
  Action: Set SubmitButton enabled → true
```

Or test it with a condition: `"Checkout" is Fully open`.

---

### Use Case 19 - Close Everything Before a Layout Change

With **Persist Across Layouts** off this happens by itself. With it on, close what should not follow the player.

```
Event: On "Return to Menu" clicked
  Action: UIDirector → Hide popup ""
  Action: UIDirector → Go to first screen
  Action: Go to layout "Main Menu"
```

---

### Use Case 20 - Scale-Based Dialog Motion

A shop dialog pops in/out with a scale + back-ease for punchy feedback.

```text
Event: On start of layout
  Action: UIDirector → Set up layer "Shop Dialog" as Screen
  Action: UIDirector → Set "Shop Dialog" animation to Scale Up (280 ms, Back Out, reverse on back: True)

Event: Button "Open Shop" clicked
  Action: UIDirector → Go to screen "Shop Dialog" (Open on top)

Event: Button "Close Shop" clicked
  Action: UIDirector → Go back
```

Scale animations include a separate fast opacity tween, so they stay readable even with elastic/back easing.

### Use Case 21 - A Different Animation for Every Screen

```text
Event: On start of layout
  Action: UIDirector → Set up layer "MainMenu" as Screen (animation: Fade)
  Action: UIDirector → Set up layer "Settings" as Screen (animation: Slide Left)
  Action: UIDirector → Set up layer "Credits" as Screen (animation: Slide Up)
  Action: UIDirector → Set up layer "ConfirmQuit" as Popup (animation: Scale Up)
  Action: UIDirector → Go to screen "MainMenu" (Open on top)
```

Each layer uses the default duration and easing from the plugin properties, so you can tune the feel of all of them in one place. Use `Set animation` for a layer that needs its own, or `Set animation by tag` for a group of layers.

### Use Case 22 - Fixed HUD Bar with Sliding Contents

**Scenario:** a bottom action bar stays welded to the screen edge while its buttons slide up into it.

**Layer structure**

```text
!UI                          (group, UI Container Layer)
  └─ UI - HUD                (a screen)
       UI_AnchorBottomBar    (Anchor: bottom-centre)
         ├─ UI_AbilityButton (child)
         └─ UI_AbilityButton (child)
```

```text
// Plugin property: Anchored Objects = "Stay in place"
Event: On start of layout
  Action: UIDirector → Set up layer "UI - HUD" as Screen
  Action: UIDirector → Set "UI - HUD" animation to Slide Up (300 ms, Ease Out, reverse on back: True)
  Action: UIDirector → Go to screen "UI - HUD" (Open on top)
```

The anchor never moves, so the bar cannot drift off a differently-sized screen mid-animation, while the buttons parented to it animate against its live position. Switch the property to **Move with layer** if you would rather the whole bar slid in as one piece.

### Use Case 23 - Cursor That Survives Screen Transitions

**Scenario:** a gamepad-driven virtual cursor sits on the UI layer and is clamped to the viewport. Without cooperation it gets dragged to the screen edge every time a screen slides.

```text
Event: On start of layout
  Action: UIDirector → Set up layer "UI - Game" as Screen
  Action: UIDirector → Set "UI - Game" animation to Slide Right (400 ms, Ease Out, reverse on back: True)
  Action: UIDirector → Go to screen "UI - Game" (Open on top)

// Nothing else to wire. The cursor behavior exposes _ownsPosition, so UIDirector
// switches its clamp off for the transition, animates it with the layer, and hands
// control back when the transition ends.
```

If the cursor addon predates the `_ownsPosition` contract, UIDirector reports `cannot be suspended` in the log and leaves the cursor standing still instead of dragging it against its bound. Either outcome is safe; only the first animates.

### Use Case 24 - Physics Playfield Behind a Sliding Menu

**Scenario:** a pinball table keeps simulating while the pause menu slides over it.

```text
Event: On start of layout
  Action: UIDirector → Set up layer "Table" as Screen        // physics bodies live here
  Action: UIDirector → Set up layer "Pause" as Screen
  Action: UIDirector → Set "Pause" animation to Slide Down (220 ms, Ease Out, reverse on back: True)
  Action: UIDirector → Go to screen "Table" (Open on top)

Event: On "Pause" pressed
  Action: UIDirector → Set game time scale to 0 while "Pause" is open
  Action: UIDirector → Go to screen "Pause" (Open on top)
```

Physics objects are never repositioned by a transition, so the table is unaffected by the menu sliding in. Freezing the simulation is a **time scale** decision (see §17), separate from the animation.

### Use Case 25 - Staggered Button Entrance That Gates "Screen Ready"

**Scenario:** menu buttons cascade in with a per-object animation addon, and the first button must not become focusable until the whole cascade has finished.

```text
Event: On start of layout
  Action: UIDirector → Set up layer "MainMenu" as Screen
  Action: UIDirector → Set "MainMenu" animation to Fade (200 ms, Ease Out, reverse on back: False)
  Action: UIDirector → Go to screen "MainMenu" (Open on top)

Event: UIDirector → On "MainMenu" opened
  Action: <focus addon> → Focus first control
  // Triggers only after the layer animation AND every per-object animation have completed.
```

Objects driven by `_playOpen` / `_playClose` are excluded from the layer sweep, so the two animation systems never fight over the same object. Any suspended Anchor or cursor clamp is also held off until the cascade ends.

### Use Case 26 - Diagnosing "Nothing Moved"

**Scenario:** a slide runs, the triggers fire, but nothing on screen appears to move.

```text
// Turn on Debug Mode in the Properties Bar, run the transition, read the console.
[UIDirector]   behaviours visible: 4 across 3 object(s) - UI_Bar[Anchor], UI_Icon[none], UI_Ball[Physics]
[UIDirector]   2 of 3 instance(s) animated, left to their behaviour: UI_Ball (Physics)
[UIDirector]   1 position-owning behaviour(s) suspended for the transition: Anchor
```

Read it top down. The **behaviours visible** line proves UIDirector can see the objects and what is attached to them. The **animated** count tells you how many it is driving. Anything named after *left to their behaviour* or *held in place by Anchor* is deliberately excluded, and that name is your answer. If a slide or scale has nothing at all to animate, UIDirector warns even with Debug Mode off.

### Use Case 27 - One Popup for Every Question

**Scenario:** deleting a save, quitting and buying all need a "Yes / No", and you don't want three popups.

Put the steps for asking in a function. The popup remembers which question it is showing. This is the **Confirm** layout in the example project.

```text
Function: Ask (Name, Message)
  Action: UIDirector → Set "Question" data "question" to Name
  Action: UIDirector → Set "Question" data "answer" to "cancel"
  Action: QuestionText → Set text to Message
  Action: UIDirector → Show popup "Question"

Event: Touch → On tap gesture on DeleteButton
  Action: Functions → Ask ("delete", "Delete your save?")

Event: Touch → On tap gesture on QuitButton
  Action: Functions → Ask ("quit", "Quit the game?")

// ── Yes and No ──
Event: Touch → On tap gesture on AnswerButton
  Action: UIDirector → Set "Question" data "answer" to AnswerButton.answer
  Action: UIDirector → Hide popup "Question"

// ── What was asked, and what was the answer ──
Event: UIDirector → On "Question" closed
Condition: System → UIDirector.LayerData("Question", "answer") = "yes"
  Sub-event: System → UIDirector.LayerData("Question", "question") = "quit"
    Action: Browser → Close
  Sub-event: System → Else
             System → UIDirector.LayerData("Question", "question") = "sure"
    Action: Delete the save
  Sub-event: System → Else
             System → UIDirector.LayerData("Question", "question") = "delete"
    Action: Functions → Ask ("sure", "This cannot be undone. Are you sure?")
```

Deleting asks twice with the same popup. Keep the event that asks again last, because it changes the stored question.

### Use Case 28 - Pick a Reward on Level Up

**Scenario:** the game stops, shows three rewards and goes on once the player has picked one. This is the **LevelUp** layout in the example project.

```text
Event: On start of layout
  Action: UIDirector → Set up layer "Rewards" as Popup (animation: Slide Up)
  Action: UIDirector → Set game time scale to 0 while "Rewards" is open

Event: The player gains a level
  Action: UIDirector → Show popup "Rewards"

// ── One event for all the rewards ──
Event: Touch → On tap gesture on RewardButton
  Action: UIDirector → Set "Rewards" data "answer" to RewardButton.reward
  Action: UIDirector → Hide popup "Rewards"

Event: UIDirector → On "Rewards" closed
  Sub-event: System → UIDirector.LayerData("Rewards", "answer") = "Attack"
    Action: System → Add 2 to Attack
  Sub-event: System → UIDirector.LayerData("Rewards", "answer") = "Health"
    Action: System → Add 5 to Health
```

There is no Cancel button and no Escape event, so the player has to pick. With UIForge, use its **Cancel back** in **On back pressed** while the popup is open, because its back button closes popups.

### Use Case 29 - Choose How Many to Buy

**Scenario:** a shop popup with − and + buttons. Nothing is paid until the player presses Buy. This is the **BuyAmount** layout in the example project.

```text
Event: Touch → On tap gesture on BuyPotionsButton
Condition: System → Money ≥ 20
  Action: System → Set Count to 1
  Action: UIDirector → Set "Amount" data "answer" to "cancel"
  Action: UIDirector → Show popup "Amount"

Event: Touch → On tap gesture on MinusButton
  Action: System → Set Count to max(Count - 1, 1)

Event: Touch → On tap gesture on PlusButton
  Action: System → Set Count to min(Count + 1, floor(Money / 20))

Event: Touch → On tap gesture on AnswerButton          // Buy or Cancel
  Action: UIDirector → Set "Amount" data "answer" to AnswerButton.answer
  Action: UIDirector → Hide popup "Amount"

Event: UIDirector → On "Amount" closed
Condition: System → UIDirector.LayerData("Amount", "answer") = "buy"
  Action: System → Subtract Count * 20 from Money
  Action: System → Add Count to Potions
```

The same works for a name: put a Text Input on the popup and read its text in `On closed`.

### Use Case 30 - Ask Before Leaving with Unsaved Changes

**Scenario:** the player changed a setting and presses Back. Ask whether to save, discard or stay. This is the **UnsavedChanges** layout in the example project.

```text
Function: LeaveSettings
  Sub-event: System → Music = SavedMusic                 // nothing changed
    Action: UIDirector → Go back
  Sub-event: System → Else
    Action: UIDirector → Set "Unsaved" data "answer" to "cancel"
    Action: UIDirector → Show popup "Unsaved"

Event: Touch → On tap gesture on BackButton
  Action: Functions → LeaveSettings

// ── Escape closes the question first ──
Event: Keyboard → On Escape pressed
  Sub-event: UIDirector → "Unsaved" is open
    Action: UIDirector → Hide popup "Unsaved"
  Sub-event: System → Else
             UIDirector → "Settings" is current screen
    Action: Functions → LeaveSettings

Event: UIDirector → On "Unsaved" closed
  Sub-event: System → UIDirector.LayerData("Unsaved", "answer") = "save"
    Action: System → Set SavedMusic to Music
    Action: UIDirector → Go back
  Sub-event: System → UIDirector.LayerData("Unsaved", "answer") = "discard"
    Action: System → Set Music to SavedMusic
    Action: UIDirector → Go back
```

Cancel needs no event: the popup closes and the settings are still open. The three buttons set the answer in one event, as in Use Case 27.

### Use Case 31 - Choices in a Conversation

**Scenario:** a character asks something, and what the player says changes the next line.

```text
Function: Talk (Name, Line, ChoiceA, ChoiceB)
  Action: UIDirector → Set "Talk" data "question" to Name
  Action: UIDirector → Set "Talk" data "answer" to "b"    // closing it another way counts as the second choice
  Action: LineText → Set text to Line
  Action: ChoiceTextA → Set text to ChoiceA
  Action: ChoiceTextB → Set text to ChoiceB
  Action: UIDirector → Show popup "Talk"

Event: Player → On collision with Guard
  Action: Functions → Talk ("guard", "Halt! Who goes there?", "A friend.", "None of your business.")

Event: Touch → On tap gesture on ChoiceButton             // its choice variable is "a" or "b"
  Action: UIDirector → Set "Talk" data "answer" to ChoiceButton.choice
  Action: UIDirector → Hide popup "Talk"

Event: UIDirector → On "Talk" closed
Condition: System → UIDirector.LayerData("Talk", "question") = "guard"
  Sub-event: System → UIDirector.LayerData("Talk", "answer") = "a"
    Action: Functions → Talk ("password", "Then you know the password.", "Swordfish.", "I forgot.")
  Sub-event: System → Else
    Action: System → Set GuardIsAngry to true
```

### Use Case 32 - Answer with a Gamepad (UIForge)

**Scenario:** the same questions, answered with a gamepad or the keyboard.

UIForge needs no extra events. It focuses the first button when the popup is ready, and gives focus back when it closes. With ButtonKit buttons, one trigger covers the mouse, touch, Enter and gamepad A:

```text
Event: AnswerButton → On clicked (ButtonKit)
  Action: UIDirector → Set "Question" data "answer" to AnswerButton.answer
  Action: UIDirector → Hide popup "Question"
```

UIForge's back button closes the popup in front. The answer is still `"cancel"` then, so `On closed` treats it like any other cancel. Leave out your own Escape event, or both will react to the same key.

### Other game-genre patterns

**Platformer:** a HUD plus pause and settings screens with a back history.
**Metroidvania:** map and inventory as independent screens; popups for key-item confirmations.
**Top-down shooter:** timed warning popups, auto-dismiss indicators, upgrade popups.
**Roguelike:** run summary / seed / death recap as screens; `Go to first screen` for quick restarts.
**JRPG:** deep back histories for party / equipment / skills with reverse on back animations.
**Visual novel:** glossary tooltips plus confirmation popups for route choices.
**Puzzle:** dim layer plus popup hints, `Hide popup ""` before restarting.
**Survival crafting:** crafting / recipe detail / confirmation layered cleanly.
**City builder:** many panels with block input behind turned off alongside a settings screen.
**Auto battler / idle:** timed shop and boost popups while the board HUD stays put.
**Tactics:** ability-targeting overlays as screens that pause the game with Set game time scale.
**Rhythm:** minimal transitions in gameplay, richer scale transitions for song select / results.

---

## 16. C3 Debugger

UIDirector exposes a live panel in the **C3 Debugger** (open with F12 while previewing). No setup needed - expand the UIDirector instance to see full runtime state.

**UIDirector: Summary**

| Field | What it shows |
|---|---|
| Active screen | Name of the screen in front |
| Stack depth | Screens that are open |
| Open popups | Number of currently open popups |
| Active tooltip | Name of the visible tooltip, or `(none)` |
| Animating layers | Layers currently mid-transition |
| Runtime timescale | Current `runtime.timeScale` |
| Total tracked | Layers that are set up |
| Debug mode | Whether logging is active - **click to toggle live** |

**UIDirector: Focus Stack** - one row per screen, top-first (active labelled `◀ active`), showing each screen's state.

**UIDirector: Open Popups** - one row per popup; auto-dismiss popups show `⏳ auto-dismiss`.

**Layer: [name]** - one section per layer that is set up: role; state (with direction + progress % while animating, e.g. `focused (opening 42%)`); previous state; modal & mirror-on-back flags (screens); sync-collisions flag; animation override; tags; number of notifications on screen; runtime-timescale values; and any custom data keys.

The panel updates every frame - watch state change live as you navigate, open popups, and trigger animations. It replaces the need for debug Text objects reading `CurrentScreen()` or `LayerState()` by hand.

---

## 17. Pausing and Slowing the Game

`Set game time scale while open` changes the speed of the whole game while a screen or popup is open. UIDirector sets it when the layer opens and puts the old value back when it closes. The opening and closing animations keep playing at normal speed.

```text
Event: System → On start of layout
  Action: UIDirector → Set up layer "Pause Menu" as Screen
  Action: UIDirector → Set game time scale to 0 while "Pause Menu" is open

Event: Touch → On tap gesture on PauseButton
  Action: UIDirector → Go to screen "Pause Menu" (Open on top)

Event: Touch → On tap gesture on ResumeButton
  Action: UIDirector → Go back
```

| Time scale | Effect while the layer is open |
|---|---|
| `0` | The game is paused |
| `0.5` | Half speed |
| `1` | Normal speed, also when an earlier screen paused the game |
| `-1` | Leave the time scale alone (turns this off again) |

### Several layers at once

Each layer puts back the value from the moment it opened:

```
Time scale is 1
Open Pause (0)       → 0
Open Slow-mo (0.5)   → 0.5
Close Slow-mo        → 0
Close Pause          → 1
```

The time scale is also restored when the layout changes with **Persist Across Layouts** off, and when you use `Stop managing layer`.

### Keep objects moving in a paused game

A spinning icon on the pause menu stops too, because the whole game is paused. Give that object its own time scale with the System action *Set object time scale* `1`.

---

## 18. Scripting (C3 Script / JavaScript)

In **Addon SDK v2** the UIDirector instance **is** its own script interface - its methods are callable directly from C3 Script. The action methods the ACEs call (named `_act…`) are available on the instance and take plain string arguments for roles, states, and animation types (no combo indices).

### Accessing the instance

```js
const ui = runtime.objects.UIDirector?.getFirstInstance();
if (!ui) return;

ui._actFocusLayer("Main Menu");   // same as: Go to screen "Main Menu" (Open on top)
```

The object-type name (`UIDirector`) comes from your project's object name.

### Action method reference

| Method | Parameters | Equivalent action |
|---|---|---|
| `_actSetUpLayer` | `name, role, animation, tags` | Set up layer. `role` = `"normal"`/`"popup"`/`"tooltip"`/`"hud"`/`"notification"`, `animation` = `null` for the default, `tags` = `""` for none |
| `_actShowOverlay` | `name, seconds` | Show popup or tooltip. `0` = until hidden |
| `_actHideOverlay` | `name` | Hide popup, tooltip or notifications. `""` = all |
| `_actShowNotification` | `name, text, seconds` | Show notification. `0` = until hidden |
| `_actSetGameTimeScale` | `name, timeScale` | Set game time scale while open. `-1` = off |
| `_actUntrackLayer` | `name` | Stop managing layer |
| `_actUntrackAllLayers` | none | Stop managing layer (blank) |
| `_actFocusLayer` | `name` | Go to screen (Open on top) |
| `_actReplaceScreen` | `name` | Go to screen (Replace current screen) |
| `_actPopFocusToLayer` | `name` | Go to screen (Go back to it) |
| `_actPopFocusStack` | none | Go back |
| `_actNavigateBackToRoot` | none | Go to first screen |
| `_actSetLayerState` | `name, state` | Set visible. `state` = `"visible"`/`"hidden"`/`"disabled"` |
| `_actSetLayerAnimation` | `name, type, durationMs, easing, mirrorOnBack` | Set animation. `type`/`easing` are strings |
| `_actSetTagAnimation` | `tags, type, durationMs, easing, mirrorOnBack` | Set animation by tag. `""` = every layer |
| `_actSetLayerModal` | `name, isModal` | Set block input behind |
| `_actSetLayerData` | `name, key, value` | Set layer data |
| `_actSetLayerCollisions` | `name, enabled` | Set collisions off when hidden |
| `_actCompleteTransition` | `name` | Skip animation of one |
| `_actSkipAllAnimations` | none | Skip animation of all |

The method names used in older scripts, such as `_actTrackLayer` and `_actShowPopup`, still work.

### Complete script example

```js
export function initUi(runtime) {
  const ui = runtime.objects.UIDirector?.getFirstInstance();
  if (!ui) return;

  ui._actSetUpLayer("Main Menu", "normal", null);
  ui._actSetUpLayer("Settings", "normal", null);
  ui._actSetUpLayer("Confirm Dialog", "popup", null);

  ui._actSetLayerAnimation("Settings", "slideLeft", 300, "easeOut", true);
  ui._actFocusLayer("Main Menu");
}
```

### Reading state & listening to events from script

Expressions and triggers are event-sheet features, not script methods. The recommended pattern is to catch a UIDirector trigger in the event sheet and forward the context into script:

```text
Trigger: UIDirector → On "" state changed
  Action: Script → onUiLayerChanged(UIDirector.LastChangedLayer, UIDirector.LastChangedState)
```

```js
export function onUiLayerChanged(layerName, state) {
  if (state === "focused" && layerName === "Inventory") {
    console.log("Inventory became active");
  }
}
```

> The internal `_lastChangedLayer` / `_lastChangedState` fields are readable directly on the instance too (`ui._lastChangedLayer`), but the event-sheet bridge above is the stable, supported path.

---

## 19. UI Suite Integration

UIDirector is designed to be the **navigation authority** in a UI suite (e.g. UIForge for gamepad and keyboard focus, ButtonKit for buttons, Virtual Cursor for a gamepad cursor, FlourishCue for per-object animation). It has **no hard dependency** on any of them, and no addon looks another up by plugin ID - integration is rename-proof and automatic.

### The frozen compatibility surface

Companion addons integrate only through UIDirector's already-shipping surface. These names and meanings are **locked across versions** so integrations never break:

| Need | What companions use | UIDirector feature |
|---|---|---|
| Follow the active screen | Poll `LastChangedLayer()` + `LastChangedState()` each tick | Expressions (§12) |
| Know if back is possible | `Can go back` condition | §11 |
| Drive a Back button | `Go back` action | §10 |
| Follow and close screens and popups from UIForge | The shared UI hub, on automatically | No events needed |
| Per-object open/close animation in sync | Duck-typed `_playOpen` / `_playClose` / `_isAnimating` / `_finishAnimation` on layer instances | Animation barrier (below) |

Because all of these already exist, **nothing needs to be added to UIDirector** for the suite to work.

### The animation barrier (per-object integration)

When a layer opens or closes, UIDirector waits for **both** its own layer tween **and** any per-object transition behaviors on that layer before firing `On opened` / `On closed`. It detects those behaviors purely by duck typing - any behavior exposing `_playOpen` / `_playClose` / `_isAnimating` / `_finishAnimation` participates, with no hardcoded addon ID.

This means staggered per-object entrances (e.g. FlourishCue buttons cascading in) finish *before* your "screen ready" logic runs, automatically. `Skip animation` calls `_finishAnimation()` on all detected behaviors and snaps the layer tween to the end.

### Recommended wiring

```text
Event: On start of layout
  Action: UIDirector → Set up layer "MainMenu" as Screen
  Action: UIDirector → Set up layer "Settings" as Screen
  Action: UIDirector → Set up layer "ConfirmQuit" as Popup
  Action: UIDirector → Go to screen "MainMenu" (Open on top)
```

- Place interactive controls on the correct UIDirector screen layer; what is behind the open screen or popup then ignores clicks by itself.
- Keep UIDirector as the **only** owner of layer visible/interactive state.
- Route a companion addon's "back requested" event to the **Go back** action; compare `ScreenCount` to 1 first if you want to intercept (e.g. show a "Quit?" popup on the root screen).

```text
Event: <companion> On back requested
  Condition: System → UIDirector.ScreenCount > 1
    Action: UIDirector → Go back

Event: <companion> On back requested
  Condition: System → UIDirector.ScreenCount ≤ 1   // the first screen - confirm quit instead
    Action: UIDirector → Show popup "ConfirmQuit"
```

> **Note:** Earlier drafts proposed extra JS bridge methods (`_goBack`, `_getLastChangedLayer`, `_getLastChangedState`). These are **no longer used** - the suite integrates entirely through the ACE surface and expressions above.

---

## 20. Working Alongside Other Behaviors

Slide and scale transitions move the **objects** on a layer, not the layer itself. That matters because C3 behaviors also write object positions, and two systems writing one position is a fight nobody wins. UIDirector resolves this automatically, and understanding the rules saves a lot of confusion.

### The three outcomes

Every object on a transitioning layer ends up in one of three buckets. Turn on **Debug Mode** and the console names them for you.

| Outcome | Which objects | What happens |
|---|---|---|
| **Animated** | Anything with no competing behavior | Slides or scales with the layer, settles on its authored position and size |
| **Suspended, then animated** | Objects whose behavior owns their position (Anchor, Virtual Cursor style) | The behavior is switched off for the duration, the object animates normally, then the behavior is handed control back |
| **Left to its behavior** | Physics bodies, and position owners that cannot be switched off | Never touched by the transition |

```text
[UIDirector]   13 of 13 instance(s) animated
[UIDirector]   2 position-owning behaviour(s) suspended for the transition: Anchor
[UIDirector]   1 of 2 instance(s) animated, left to their behaviour: Ball (Physics)
```

### Position owners and the `_ownsPosition` contract

A behavior that writes its host's position every tick **owns** that position. Left running during a transition it undoes each frame of the animation, and the object either refuses to move or gets dragged against whatever bound the behavior enforces.

UIDirector recognises an owner two ways:

- **By contract.** Any behavior instance exposing `_ownsPosition = true` is an owner. This is the rename-proof route and works for any third-party addon.
- **By name**, for known ones (`Anchor`, `Virtual Cursor`).

If the behavior also exposes `_setPositionOwnership(owns)`, UIDirector calls that instead of writing the flag, so any logic the behavior needs to run on a handover is not skipped.

```js
// In a companion behavior's runtime instance.js
constructor() {
  super();
  this._ownsPosition = true;   // "I write my host's position; ask before moving it"
}

_setPositionOwnership(owns) {   // optional, but preferred over a raw flag write
  this._ownsPosition = !!owns;
}

_tick() {
  if (!this._ownsPosition) return;   // stand down while someone else animates the object
  // ... normal per-tick positioning ...
}
```

The gate in `_tick()` is the part that matters. A flag without it changes nothing, and UIDirector will report the object as *cannot be suspended* and skip animating it rather than risk a fight.

### Physics is never animated

A Physics body's position is authoritative; writing `x`/`y` underneath the solver injects phantom velocity. Physics objects are always left alone, and named in the log so you know why they did not move.

### Objects moved by something else mid-transition

If anything moves an object while a transition is running (an event sheet, a spring behavior, another addon), UIDirector notices, hands that object over, and puts it back on its baseline first so no fragment of the animation is left stranded on it.

```text
[UIDirector] Released from the animation, moved by something else:
             UI_Card (Tween_effects, put back, moved by 12.00,0.00px)
```

Sub-pixel differences are ignored, so pixel rounding and float noise do not trigger a handover.

> **Tip:** if a spring or tween behavior of yours is meant to animate *with* the layer rather than instead of it, give it the `_ownsPosition` contract above. UIDirector will then suspend it for the transition and the object slides and scales along with everything else.

### Per-object animations (FlourishCue and friends)

A behavior exposing `_playOpen` / `_playClose` animates its own host. Those objects are excluded from the layer sweep entirely, because they are already being driven, and UIDirector waits for all of them before firing **On opened** / **On closed**. Suspended position owners stay suspended until those finish too, so an anchored panel that also pops in never has Anchor switched back on halfway through its own animation.

---

## 21. Anchored Objects

C3's **Anchor** behavior repositions its object from the viewport every tick, which puts it in direct conflict with a slide or scale. The **Anchored Objects** property decides who wins.

| Setting | Behavior | Use when |
|---|---|---|
| **Move with layer** | Anchor is suspended for the transition, the object animates with the layer, then Anchor is handed back and re-homes it | You want the whole UI to slide or scale as one piece |
| **Stay in place** (default) | Anchor keeps the object pinned; only the objects attached to it animate | You want an anchored bar, frame, or HUD edge to stay fixed while its contents move |

### Anchored parents and their children

The common layout is an anchor object with UI parented to it: a corner anchor holding a trash button, a bottom bar holding ability buttons. Both settings keep the hierarchy intact.

```text
UI_AnchorBottomLeft   (Anchor: bottom-left)
  └─ UI_TrashButton   (scene-graph child)
UI_AnchorBottomCentre (Anchor: bottom-centre)
  ├─ UI_AbilityButton
  └─ UI_AbilityButton
```

With **Move with layer**, the anchor and its children travel together and land back on their anchored position. With **Stay in place**, the anchors hold and the children animate against their parent's live position, so the children can slide in underneath a fixed bar.

```text
Event: On start of layout
  Action: UIDirector → Set up layer "HUD" as Screen
  Action: UIDirector → Set "HUD" animation to Slide Up (250 ms, Ease Out, reverse on back: False)
  Action: UIDirector → Go to screen "HUD" (Open on top)
  // With Anchored Objects = Stay in place, the anchored bars never move
  // and the buttons parented to them slide up into position.
```

> **Gotcha:** an object cannot be both pinned by Anchor and animated by a transition. They both write its position, so it does one or the other. If an anchored object refuses to animate, check this property before anything else.

---

## 22. Tips and Common Mistakes

**Nothing happens.** Look at the browser console (F12). UIDirector warns when a layer does not exist, is not set up yet or has the wrong role. Turn on **Debug Mode** for more detail.

**Layer names must match exactly.** `"Main Menu"` and `"main menu"` are different layers. Keep every name unique inside the container.

**The layer must be inside the container layer**, or the **UI Container Layer** property must be blank.

**`Go back to it` needs an open screen.** That mode only returns to a screen that is already in the back history. To open a screen for the first time use *Open on top*.

**Use `Set visible` for HUDs only.** It does not touch the back history. For screens use `Go to screen` and `Go back`, for popups `Show popup` and `Hide popup`.

**A tooltip that blocks clicks is a popup.** Set the layer up as a Tooltip at the start of the layout.

**Do not set up the dim layer.** UIDirector shows, hides and moves it by itself.

**Layers ignore clicks while they animate.** Use **On opened** to start something when a screen is ready.

**An anchored object does not slide with the layer** unless **Anchored Objects** is *Move with layer*. See §21.

**A behavior that moves its object needs the `_ownsPosition` contract** to animate with the layer. See §20.

---

## 23. Upgrading from 1.3 or Earlier

Projects made with an older version open and run without changes. The old actions, conditions and expressions still work, but no longer appear in the lists when you add something new.

| Old | Use this now |
|---|---|
| Setup layer, Setup layer with transition | **Set up layer**, and **Set animation** for the duration and easing |
| Setup layer (advanced) | **Set up layer**, **Set block input behind** and **Set collisions off when hidden** |
| Setup as Screen with modal off, then Set to Visible | **Set up layer** as *HUD* |
| Go to screen: Push / Replace / Return to | **Go to screen**: *Open on top* / *Replace current screen* / *Go back to it* |
| Go to screen with data | **Set layer data**, then **Go to screen** |
| Popup, Tooltip | **Show popup or tooltip**, **Hide popup or tooltip** |
| Set timescale | **Set game time scale while open**. For single objects, the System action *Set object time scale*. |
| Set input enabled | The System action *Set layer interactive*, or **Set visible**: *Disabled* |
| Untrack | **Stop managing layer** (same action, new name) |
| Finish animation | **Skip animation** (same action, new name) |
| Layer is ready, animating, tracked, accepts input, blocks other screens, Screen is in navigation history | **Is in state** |
| Layer is visible | **Is open** (same condition, new name) |
| No screens are open, `FocusStackDepth` | `ScreenCount` |
| `FocusedLayer` | `CurrentScreen` |
| A tooltip is visible | `ActiveTooltip` ≠ `""` |
| On screen shown / hidden, On popup opened / closed | **On opened**, **On closed** |
| `LayerAnimDirection` | **On opening**, **On closing** |
| On any layer state changed | **On state changed** with a blank name |

### What behaves differently

- **Layers really move.** Screens, popups, tooltips and the dim layer now come to the front whatever their order in the editor. Before, the order never changed.
- **Changing layout closes screens and popups** when **Persist Across Layouts** is off, and restores the time scale.
- **Show popup blocks clicks behind it.** The old Popup action did not, and still does not.
- **On closed** now also triggers for screens closed by `Go to first screen` and *Replace current screen*.
- **Going to the current screen** does nothing.
