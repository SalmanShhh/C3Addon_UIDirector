# UIDirector - Complete Guide

**UIDirector** is a Construct 3 plugin that turns layers into **screens**, **popups**, **tooltips**, **HUDs** and **notifications**. Without it, every menu needs its own events for visibility, clicks, layer order, animations and the way back. With it, you go to a screen, go back, show a popup, show a message or pause the game with one action each, and those details take care of themselves.

This guide describes **version 1.4.1.0**. Coming from an older version? Your events keep working: see [section 26](#26-upgrading-from-13-or-earlier).

**New here?** Open `examples/UI Director Example.c3p` in Construct 3 (with the addon installed). Each layout shows one feature with a handful of events: screens, popups and tooltips, a pause menu, animations, a window you can drag, notifications that stack up, and four ways to get an answer from a popup.

**How to read the examples.** They are written like an event sheet. Conditions and actions that are indented below another condition belong to it.

```
Event: SettingsButton -> On clicked
  Condition: System -> GameStarted = 1
    Action: UIDirector -> Go to screen "Settings" (Open on top)
    // Comments explain why something is there
```

`On clicked` stands for whatever you use to detect a click or tap: *Touch: On tap gesture on object*, *Mouse: On object clicked*, or ButtonKit's *On clicked*. Names such as `SettingsButton` are objects of your own.

---

## Table of Contents

1. [Scenarios Where This Addon Excels](#1-scenarios-where-this-addon-excels)
2. [Core Concepts](#2-core-concepts)
3. [Project Setup](#3-project-setup)
4. [Plugin Properties](#4-plugin-properties)
5. [Layer Roles](#5-layer-roles)
6. [Layer States](#6-layer-states)
7. [Screens and the Back History](#7-screens-and-the-back-history)
8. [Popups, Tooltips and HUDs](#8-popups-tooltips-and-huds)
9. [Notifications](#9-notifications)
10. [Animations](#10-animations)
11. [Layer Data and Answers](#11-layer-data-and-answers)
12. [Pausing and Slowing the Game](#12-pausing-and-slowing-the-game)
13. [Group Layers and Nested Screens](#13-group-layers-and-nested-screens)
14. [Anchored Objects](#14-anchored-objects)
15. [Working Alongside Other Behaviors](#15-working-alongside-other-behaviors)
16. [Working with the Other UI Addons](#16-working-with-the-other-ui-addons)
17. [Actions Reference](#17-actions-reference)
18. [Conditions Reference](#18-conditions-reference)
19. [Expressions Reference](#19-expressions-reference)
20. [Triggers Reference](#20-triggers-reference)
21. [System Use Cases](#21-system-use-cases)
22. [Game Use Cases](#22-game-use-cases)
23. [C3 Debugger](#23-c3-debugger)
24. [Scripting](#24-scripting)
25. [Tips and Common Mistakes](#25-tips-and-common-mistakes)
26. [Upgrading from 1.3 or Earlier](#26-upgrading-from-13-or-earlier)

---

## 1. Scenarios Where This Addon Excels

- **Menus with a Back button.** Main Menu, then Settings, then Audio. Each `Go back` returns one level and brings the previous screen back to life.
- **A HUD next to changing screens.** The health bar stays visible while menus open and close in front of it, and never ends up in the back history.
- **Questions and messages.** One action opens a popup in front of everything and stops clicks on what is behind it. Give it a number of seconds and it becomes a banner that hides itself.
- **Pickups, achievements and warnings.** Design one message, and UIDirector stacks up as many as you need, slides them in and closes the gap when one leaves.
- **Pause menus.** The game stops when the menu opens and gets its old speed back when it closes.
- **Screens that must not react too early.** A layer ignores input while it animates, and **On opened** tells you when it is ready.
- **Animated menus.** Give one layer or a whole group of layers an entrance, and let FlourishCue animate the single buttons. UIDirector waits for all of it.

---

## 2. Core Concepts

### The problem this addon solves

To open a settings menu by hand you make its layer visible, move it to the front, make the layer behind it non-interactive, animate it, and remember where the player came from. To close it you do all of that in reverse, and it goes wrong when the player presses Back halfway through. Then you do it again for the next menu, and for every menu that can open on top of another.

With UIDirector, the complete settings menu is this:

```
Event: SettingsButton -> On clicked
  Action: UIDirector -> Go to screen "Settings" (Open on top)

Event: BackButton -> On clicked
  Action: UIDirector -> Go back
```

### Key design decisions

- **One layer is one thing.** Every screen, popup, tooltip and HUD is a layer. You design it in the layout editor like any other layer.
- **Say what it is once, then use it.** Call `Set up layer` once for each layer at the start of the layout. After that, `Go to screen`, `Go back`, `Show popup`, `Hide popup` and `Show notification` do the rest. `Go to screen` and `Show popup` also set a layer up the first time they use it, but `Set up layer` hides it at the start, and it is the only way to make a tooltip, a HUD or a notification layer.
- **UIDirector controls the layers you set up.** It decides whether they are visible, whether they accept input and where they sit in the layer order. Do not use the System actions *Set layer visible* and *Move layer* on them: the next screen change overrides them.
- **It only looks inside the container layer.** That is the layer named in the **UI Container Layer** property. Everything outside it, such as the game world, is left alone.
- **It works alone.** The other UI addons are optional and find UIDirector by themselves.

```
// Ignoring clicks on a layer for a moment is fine: it lasts until the next screen change
Event: SaveButton -> On clicked
  Action: System -> Set layer "HUD" to Not interactive
```

### Key concepts at a glance

| Term | What it means |
|---|---|
| **Container layer** | The layer that holds all your UI layers as sub-layers. `UI` by default. |
| **Screen** | A layer you go to and come back from. The one in front is the **current screen**. |
| **Popup** | A layer shown in front of the screens. It is not part of the back history. |
| **Back history** | The screens that are open, in the order they were opened. `Go back` closes the last one. |
| **Notification** | A short message that leaves by itself. Several stack up. |
| **Tag** | A word you give to layers, to set the animation of all of them at once. |

### Changing layouts

Layers are matched by name, so a layer set up on one layout also works on the next one that has a layer with the same name.

| Persist Across Layouts | What happens when the layout changes |
|---|---|
| **Off** (default) | Open screens, popups and tooltips close with the layout, and a paused game goes back to its normal speed. The next layout starts fresh. |
| **On** | Open screens, popups and the back history are kept, for every layer that also exists on the next layout. |

For a UI that stays on screen through level changes, turn **Persist Across Layouts** on and mark the container layer as **Global** in Construct 3, so that each layout has the same layers.

---

## 3. Project Setup

### Step 1: Install the addon

In Construct 3, open **Menu > View > Addon manager**, choose **Install new addon** and pick the `.c3addon` file. Restart Construct when it asks.

### Step 2: Create the layers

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

### Step 3: Add the UIDirector object

Add one **UIDirector** object to the project. It works on every layout. If you made a `Dim` layer, type `Dim` in its **Dim Layer** property.

### Step 4: Set up the layers and open the first screen

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "HUD" as HUD (always visible)
  Action: UIDirector -> Set up layer "Main Menu" as Screen
  Action: UIDirector -> Set up layer "Pause Menu" as Screen
  Action: UIDirector -> Set up layer "Confirm" as Popup
  Action: UIDirector -> Set up layer "Hint" as Tooltip
  Action: UIDirector -> Go to screen "Main Menu" (Open on top)
```

Run the project. The main menu fades in, and everything except the HUD is hidden.

### Step 5: Open something else

```
Event: PauseButton -> On clicked
  Action: UIDirector -> Go to screen "Pause Menu" (Open on top)

Event: ResumeButton -> On clicked
  Action: UIDirector -> Go back
```

The examples in this guide leave out `(animation: Default, tags: "")` at the end of `Set up layer` and only show the animation or the tags when they matter. They also write `Show popup "Confirm"` for `Show popup "Confirm" for 0 seconds (0 = until hidden)`.

---

## 4. Plugin Properties

| Property | Type | Default | Description |
|---|---|---|---|
| **UI Container Layer** | Text | `UI` | The layer that holds your screens, popups and tooltips as sub-layers. Leave blank to use the whole layout. |
| **Default Animation** | Combo | Fade | The animation layers open and close with, unless `Set up layer`, `Set animation` or `Set animation by tag` picks another. |
| **Default Duration (ms)** | Integer | `200` | How long the animation takes. 1000 is one second. |
| **Default Easing** | Combo | Ease Out | How the animation speeds up and slows down. |
| **Anchored Objects** | Combo | Stay in place | What slide and scale animations do with objects that have the Anchor behavior. See [section 14](#14-anchored-objects). |
| **Dim Layer** | Text | blank | A layer to show behind the open popup or screen, usually filled with black. Leave blank for none. See [section 8](#dimming-what-is-behind). |
| **Dim Opacity** | Percent | 50% | The opacity of the dim layer while it is shown. |
| **Persist Across Layouts** | Check | Off | Keep screens and popups open when the layout changes. See [section 2](#changing-layouts). |
| **Debug Mode** | Check | Off | Write what UIDirector does to the browser console (F12). |

In the Properties bar they are grouped under **Animation**, **Dimming** and **Other**. If the layout has no layer with the name in **UI Container Layer**, UIDirector uses the whole layout and writes a warning to the browser console.

---

## 5. Layer Roles

The **role** says how a layer behaves. Pick it in `Set up layer`.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Shop" as Screen (animation: Slide Left)
  Action: UIDirector -> Set up layer "Notices" as Notification (animation: Slide Right)
```

| Role | Starts | Behaves like this | Use it for |
|---|---|---|---|
| **Screen** | Hidden | Opens with `Go to screen`, closes with `Go back`. While it is in front, the other screens and HUDs ignore clicks. | Main menu, settings, inventory, pause menu, game over |
| **Popup** | Hidden | Opens with `Show popup` in front of everything, closes with `Hide popup`. What is behind it ignores clicks. Several can be open at once. | Questions, rewards, messages |
| **Tooltip** | Hidden | Opens and closes with the same two actions. Never takes clicks. Showing one hides the other. | Hover hints, control reminders |
| **HUD (always visible)** | Visible | Never opens or closes by itself and blocks nothing. | Health, score, on-screen buttons |
| **Notification** | Empty | Holds the look of one message. `Show notification` copies it for each message. Blocks nothing. | Pickups, achievements, "Game saved" |

### Which role do I need?

| You want | Do this |
|---|---|
| Messages that go away by themselves and stack up | `Show notification "Notices" with text "Coins found!" for 3 seconds` |
| One banner that goes away by itself | `Show popup "Saved" for 2 seconds`. It blocks nothing and does not dim. |
| A loading screen the player cannot go back to | `Go to screen "Main Menu" (Replace current screen)` when loading is done |
| A screen that leaves the screens behind it clickable | `Set "Map" block input behind: False` |
| To hide the HUD in a cutscene | `Set "HUD" Hidden`, later `Set "HUD" Visible` |

You can call `Set up layer` again to change the role or animation of a layer that is closed. A layer that stayed open from the previous layout keeps its state.

---

## 6. Layer States

The **state** says what a layer is doing right now. You rarely set it yourself, but you can test it.

| State | Visible | Takes clicks | When |
|---|---|---|---|
| `hidden` | No | No | Closed |
| `visible` | Yes | Yes | A HUD, a popup or a tooltip that is shown (tooltips never take clicks) |
| `disabled` | Yes | No | After `Set visible` with *Disabled* |
| `focused` | Yes | Yes | The current screen |

Read the state with `UIDirector.LayerState("name")`, or test it with the **Is in state** condition, where `focused` is called *Current screen*.

```
Event: FireButton -> On clicked
  Condition: UIDirector -> "HUD" is Accepting input
    Action: Player -> Spawn Bullet
```

Because the current screen is `focused` and not `visible`, use the **Is open** condition when you only want to know whether something is on screen.

---

## 7. Screens and the Back History

UIDirector remembers the screens that are open, like a web browser remembers pages.

```
Main Menu   ← opened first
Settings
Audio       ← the current screen
```

`Go back` closes Audio, then Settings, one at a time. `Go to first screen` goes straight to Main Menu.

### Opening a screen

| Go to screen mode | What it does |
|---|---|
| **Open on top** | Opens the screen in front. `Go back` returns to the screen you came from. |
| **Replace current screen** | Closes the current screen first, so the player cannot go back to it. |
| **Go back to it** | The screen is already open further back: closes every screen opened after it. |

```
Event: AudioButton -> On clicked
  Action: UIDirector -> Go to screen "Audio" (Open on top)

Event: Function -> On "LoggedIn"
  Action: UIDirector -> Go to screen "Main Menu" (Replace current screen)
  // Go back can no longer reach the login screen
```

Going to the screen that is already in front does nothing. *Go back to it* does nothing when the screen is not open, and says so in the browser console.

### Back buttons and the first screen

`Go back` also closes the first screen when it is the only one left. That is what a pause menu needs. For a menu that must stay open, check that there is a screen to go back to:

```
Event: Keyboard -> On Escape pressed
  Condition: System -> UIDirector.ScreenCount > 1
    Action: UIDirector -> Go back

// Hide the button when it has nothing to do
Event: System -> UIDirector.ScreenCount > 1
  Action: BackButton -> Set visible
Event: System -> Else
  Action: BackButton -> Set invisible
```

### Leaving the screens behind clickable

A screen normally stops clicks on the screens and HUDs behind it. Turn that off for a side panel or a window:

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Map" as Screen
  Action: UIDirector -> Set "Map" block input behind: False
```

### A window you can drag

See the *Item window* layout of the example project.

1. Put the window on its own layer. Give the title bar the **Drag & Drop** behavior and make every other part of the window a child of the title bar, so they move together.
2. Set the layer up as a screen that leaves the screen behind it clickable:

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Details" as Screen (animation: Scale Up)
  Action: UIDirector -> Set "Details" block input behind: False

Event: TitleBar -> Is Drag & Drop dragging
  Action: TitleBar -> Set position to (clamp(Self.X, 150, LayoutWidth - 150), clamp(Self.Y, 122, LayoutHeight - 200))
  // Keeps the window inside the layout
```

The window opens again where the player left it. Because the buttons behind it still work, ignore the ones it covers: add an inverted *Touch: Is touching Window* to their events. Leave **block input behind** on if nothing behind the window should be clickable.

---

## 8. Popups, Tooltips and HUDs

### Popups

A popup opens in front of the screens and blocks clicks behind it until you hide it. Several can be open at once.

```
Event: DeleteButton -> On clicked
  Action: UIDirector -> Show popup "Confirm" for 0 seconds (0 = until hidden)

Event: YesButton -> On clicked
  Action: UIDirector -> Hide popup "Confirm"
  Action: LocalStorage -> Remove item "save"

Event: NoButton -> On clicked
  Action: UIDirector -> Hide popup "Confirm"
```

`Go back` closes screens, never popups. If Escape should close a popup, give it its own event, as in [Use Case 30](#use-case-30-unsaved-changes).

### Banners that hide themselves

With more than 0 seconds, the popup hides itself. It does not block clicks and does not dim what is behind it.

```
Event: LocalStorage -> On item "save" set
  Action: UIDirector -> Show popup "Saved" for 2 seconds
```

Showing the same banner again while it is open starts its time again. For several messages at once, use [notifications](#9-notifications).

### Tooltips

```
Event: Mouse -> Cursor is over Sword
  Action: UIDirector -> Show popup "Hint"
Event: System -> Else
  Action: UIDirector -> Hide popup "Hint"
```

Showing a tooltip that is already shown does nothing, so this can run every tick. A tooltip appears at once, without an animation, and showing one hides the other. Set the layer up as a Tooltip first; otherwise it becomes a popup and blocks clicks.

### HUDs

A HUD is visible from the start. Hide it and bring it back with `Set visible`:

```
Event: Function -> On "StartCutscene"
  Action: UIDirector -> Set "HUD" Hidden

Event: Function -> On "EndCutscene"
  Action: UIDirector -> Set "HUD" Visible
```

*Hidden* and *Visible* play the layer's animation. *Disabled* keeps the layer on screen and only stops clicks and touches on it, without an animation:

```
Event: SaveButton -> On clicked
  Action: UIDirector -> Set "HUD" Disabled

Event: LocalStorage -> On item "save" set
  Action: UIDirector -> Set "HUD" Visible
```

### Dimming what is behind

A **dim layer** darkens what is behind the open popup or screen.

1. Add a layer named `Dim` inside the container and cover the layout with a black rectangle.
2. Type `Dim` in the **Dim Layer** property and pick a **Dim Opacity**.

```
// Nothing else is needed: the dim layer appears behind this popup and leaves with it
Event: QuitButton -> On clicked
  Action: UIDirector -> Show popup "Quit"
```

UIDirector shows the layer directly behind the popup in front, or behind the current screen when no popup is open, and hides it when nothing needs it. Where the layer sits in the editor does not matter. Do not set it up with `Set up layer`.

Banners, tooltips, notifications and HUDs do not dim, and neither does a screen with **block input behind** turned off.

### HUD collisions while a menu is open

Objects on a hidden layer can still collide. Turn that off for a layer with hitboxes on it:

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "HUD" as HUD (always visible)
  Action: UIDirector -> Set "HUD" collisions off when hidden: True
```

Collisions are also off while the layer animates, and while a screen that blocks input is in front of it. Popups do not change them. Only objects that had collisions on are turned off, and only those are turned on again.

### Closing everything

```
Event: MenuButton -> On clicked
  Action: UIDirector -> Hide popup ""
  // Blank hides every popup, tooltip and notification
  Action: UIDirector -> Go to first screen
```

---

## 9. Notifications

Notifications are short messages that slide in, stack up and leave by themselves. See the *Notifications* layout of the example project.

### Set one up

1. Add a layer inside the container layer, for example `Notices`.
2. Design **one** message on it, in the place where new messages should appear: a box, with a Text object as its child.
3. Set the layer up as a notification and show messages:

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Notices" as Notification (animation: Slide Right)

Event: Player -> On collision with Coin
  Action: UIDirector -> Show notification "Notices" with text "Coins found!" for 3 seconds
```

UIDirector hides your design and makes a copy of it for each message. New messages appear where the design was. Older ones move up if the design is in the lower half of the screen, and down if it is in the upper half. When one leaves, the others close the gap. They keep moving while the game is paused, never block clicks, and are removed when the layout changes.

### Good to know

- **Text:** the message goes into the Text object with the instance tag `message`, or the first Text object if none has it. You can add more objects, such as an icon.
- **Animation:** pick it in **Set up layer**. **Set animation** and tags work too, and so does FlourishCue on the design.
- **Different kinds of message:** use one notification layer for each, such as `Achievements` and `Warnings`, each with its own design and place.
- **Counting:** the hidden design is still an object, so `Notice.Count` is one higher than the number of messages. To check whether a message is showing, use **Is open**.
- **Triggers:** notifications do not trigger **On opened** or **On closed**.
- Each copy starts with the behavior settings of the object type's first instance, so give the design object types of its own.

### Dismiss with a tap

```
Event: Touch -> On touched Notice
  Action: Notice -> Destroy
  // Its children go with it, and the other messages close the gap
```

### Full control with your own events

To change more than the text for each message, make the messages yourself on a HUD layer. `Notice` is a box with the **Tween** behavior, a number variable `slot`, and its text `NoticeText` as a child.

```
Event: Function -> On "Notify"
  // Move every older message up one place
  Action: Notice -> Add 1 to slot
  Action: Notice -> Stop Tween "climb"
  Action: Notice -> Tween "climb" property Y to 440 - Self.slot * 54 in 0.25 seconds
  // Add the new one below them and slide it in
  Action: System -> Create object Notice on layer "HUD" at (LayoutWidth + 140, 440), create hierarchy: True
  Action: NoticeText -> Set text to "Coins found!"
  Action: Notice -> Tween "in" property X to 714 in 0.35 seconds
  // Slide it out again
  Action: System -> Wait 3 seconds
  Action: Notice -> Tween "out" property X to LayoutWidth + 140 in 0.3 seconds (destroy: Yes)
```

---

## 10. Animations

Every layer opens and closes with an animation. While it plays, the layer ignores input.

### Choosing an animation

Set the **Default Animation**, **Default Duration** and **Default Easing** in the plugin properties. Every layer uses them unless you pick another animation in **Set up layer**. Use **Set animation** to choose the duration and easing of one layer too:

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Credits" as Screen (animation: Slide Down)
  Action: UIDirector -> Set "Settings" animation to Slide Left (400 ms, Ease In Out, reverse on back: False)
```

| Type | Opening | Closing |
|---|---|---|
| **Fade** | Fades in | Fades out |
| **Slide Left** | Comes in from the left edge | Leaves to the left |
| **Slide Right** | Comes in from the right edge | Leaves to the right |
| **Slide Up** | Comes in from the top edge | Leaves to the top |
| **Slide Down** | Comes in from the bottom edge | Leaves to the bottom |
| **Scale Down** | Starts at twice its size and shrinks to normal | Shrinks away |
| **Scale Up** | Starts small and grows to normal | Grows to twice its size |
| **None (instant)** | Appears | Disappears |

The name of a slide is the side it comes from. A panel that should rise from the bottom needs **Slide Down**. Scale animations also fade quickly, so they stay readable with bouncy easings.

The easings are Linear, Ease In, Ease Out, Ease In Out, Quadratic Out, Quartic Out, Exponential Out, Circular Out, Back Out, Elastic Out and Bounce Out.

### One animation for several layers: tags

Give layers the same **tag** in **Set up layer**, then set their animation together with **Set animation by tag**:

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Settings" as Screen (animation: Default, tags: "submenu")
  Action: UIDirector -> Set up layer "Audio" as Screen (animation: Default, tags: "submenu")
  Action: UIDirector -> Set up layer "Quit" as Popup (animation: Default, tags: "question")
  Action: UIDirector -> Set animation of layers tagged "submenu" to Slide Left (300 ms, Ease Out, reverse on back: True)
  Action: UIDirector -> Set animation of layers tagged "question" to Scale Up (250 ms, Back Out, reverse on back: False)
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

### Reverse on back

A layer normally leaves the way it came. Turn on **reverse on back** to make a screen leave on the other side when the player goes back, so it passes across the view:

```
Event: System -> On start of layout
  Action: UIDirector -> Set "Settings" animation to Slide Right (350 ms, Ease Out, reverse on back: True)
  // Comes in from the right, and Go back sends it out to the left
```

It only applies to **Go back** and to the *Go back to it* mode. Fade and None have no other side. Scale Down and Scale Up swap.

### Animating something else along

`LayerAnimProgress("name")` goes from 0 to 1 while a layer opens, and again while it closes. **On opening** and **On closing** tell you which way it is going.

```
Event: UIDirector -> "Pause Menu" is Animating
  Action: LoadingBar -> Set width to UIDirector.LayerAnimProgress("Pause Menu") * 200
```

### Skipping

```
Event: Touch -> On any touch start
  Action: UIDirector -> Skip animation of ""
  // Blank skips every running animation, a name skips only that layer
```

Skipping jumps to the end, so **On opened** and **On closed** still trigger. It also skips FlourishCue animations on the layer. `Go to first screen` always closes the screens in between without an animation.

---

## 11. Layer Data and Answers

**Layer data** is a small store on each layer. Put a value in with `Set layer data` and read it with `LayerData`. Use it to tell a screen what to show, and to find out how a popup was answered.

### Tell a screen what to show

```
Event: Item -> On clicked
  Action: UIDirector -> Set "Details" data "name" to Item.Name
  Action: UIDirector -> Go to screen "Details" (Open on top)

Event: UIDirector -> On "Details" opening
  Action: NameText -> Set text to UIDirector.LayerData("Details", "name")
```

Fill in texts in **On opening**, so they are right from the first frame of the animation. A value that was never stored is `""`. `LayerData` returns text, so use `int()` or `float()` to calculate with it.

### Get an answer from a popup

Store the answer on the popup's layer and read it when the popup has closed. The answer starts as `"cancel"`, so closing the popup any other way counts as cancelling.

```
// Ask
Event: DeleteButton -> On clicked
  Action: UIDirector -> Set "Confirm" data "answer" to "cancel"
  Action: UIDirector -> Show popup "Confirm"

// One event for all the buttons on the popup. Their answer variable holds "yes" or "no".
Event: AnswerButton -> On clicked
  Action: UIDirector -> Set "Confirm" data "answer" to AnswerButton.answer
  Action: UIDirector -> Hide popup "Confirm"

// Use the answer
Event: UIDirector -> On "Confirm" closed
  Condition: System -> UIDirector.LayerData("Confirm", "answer") = "yes"
    Action: LocalStorage -> Remove item "save"
```

- Set the answer **before** `Hide popup`.
- **On closed** runs after the closing animation, so you can show the same popup again there for a second question.
- Changing layout closes the popup without running **On closed**, unless **Persist Across Layouts** is on.
- Savegames keep layer data, so a question that was open is still waiting after loading.

See [Use Cases 27 to 32](#use-case-27-one-popup-for-every-question) for complete examples.

---

## 12. Pausing and Slowing the Game

`Set game time scale while open` changes the speed of the whole game while a screen or popup is open. UIDirector sets it when the layer opens and puts the old value back when it closes. The opening and closing animations keep playing at normal speed.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Pause Menu" as Screen
  Action: UIDirector -> Set game time scale to 0 while "Pause Menu" is open

Event: PauseButton -> On clicked
  Action: UIDirector -> Go to screen "Pause Menu" (Open on top)

Event: ResumeButton -> On clicked
  Action: UIDirector -> Go back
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
Open Pause (0)        time scale is 0
Open Slow-mo (0.5)    time scale is 0.5
Close Slow-mo         time scale is 0
Close Pause           time scale is 1
```

The time scale is also restored when the layout changes with **Persist Across Layouts** off, and when you use `Stop managing layer`.

### Keep objects moving in a paused game

A spinning icon on the pause menu stops too, because the whole game is paused. Give that object its own time scale:

```
Event: UIDirector -> On "Pause Menu" opening
  Action: System -> Set Spinner time scale to 1
```

The System action *Wait* follows the game's time scale as well, so turn its **Use time scale** off in events that run while the game is paused.

---

## 13. Group Layers and Nested Screens

A **group layer** is a layer with sub-layers. You can use one to build a screen out of several layers, or as a folder for several screens.

### Flat layers

Every screen, popup and tooltip sits directly inside the container as a single flat layer with no sub-layers. All UIDirector features work fully in this configuration.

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

### Pattern 1: a group layer as one screen

The layer you set up has sub-layers of its own. UIDirector treats the entire group as a single screen.

```
[UI]
    [Options]               ← one Screen (group layer)
        [Options - BG]      ← sub-layer: background art
        [Options - Objects] ← sub-layer: buttons, sliders
        [Options - Text]    ← sub-layer: labels, headings
    [Main Menu]             ← a flat Screen
```

Set up the group layer only, never its sub-layers:

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Options" as Screen
  Action: UIDirector -> Set up layer "Main Menu" as Screen
  Action: UIDirector -> Go to screen "Main Menu" (Open on top)
```

| Feature | What happens on a group layer |
|---|---|
| Visible and input | Set on the group layer, which also counts for everything inside it. |
| Fade | Every layer directly inside the group fades together, each from and to its own opacity. |
| Slide and scale | Moves or resizes the objects on all layers inside the group as one. |
| Collisions | Includes the objects on every layer inside the group. |
| Layer order | The group moves as a unit. |

**When to use Pattern 1:** your screen has distinct visual layers that always show and hide together (background, content, text overlay), or you want objects on different sub-layers to use different Z-sorting within one screen.

### Pattern 2: screens inside a folder layer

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
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Start Screen" as Screen
  Action: UIDirector -> Set up layer "Playing HUD" as Screen
  Action: UIDirector -> Set up layer "Finish Screen" as Screen
  Action: UIDirector -> Go to screen "Start Screen" (Open on top)
```

**How Z-order works:** a sub-layer cannot be moved independently of its parent group. When UIDirector brings `Start Screen` to the front, it moves the parent group `In Game` to the front of the container. All siblings inside `In Game` come along. UIDirector only manages the Z-order of layers directly inside the container.

### Pattern 3: both

A screen can be a group layer (Pattern 1) inside a folder layer (Pattern 2). This works, but every level makes the layers harder to follow.

### General rules

- **Keep names unique across the entire container tree.** UIDirector searches recursively by name; duplicate names at different depths return only the first match.
- **Never set up a layer and also one of its sub-layers.** Only set up the outermost one.
- **Flat layers are always the safest choice.** Use group layers only when they add real organizational value.

---

## 14. Anchored Objects

Construct's **Anchor** behavior repositions its object from the viewport every tick, which puts it in direct conflict with a slide or scale. The **Anchored Objects** property decides who wins.

| Setting | Behavior | Use when |
|---|---|---|
| **Move with layer** | Anchor is suspended for the transition, the object animates with the layer, then Anchor is handed back and re-homes it | You want the whole UI to slide or scale as one piece |
| **Stay in place** (default) | Anchor keeps the object pinned; only the objects attached to it animate | You want an anchored bar, frame, or HUD edge to stay fixed while its contents move |

### Anchored parents and their children

The common layout is an anchor object with UI parented to it: a corner anchor holding a trash button, a bottom bar holding ability buttons. Both settings keep the hierarchy intact.

```
UI_AnchorBottomLeft   (Anchor: bottom-left)
  └─ UI_TrashButton   (scene-graph child)
UI_AnchorBottomCentre (Anchor: bottom-centre)
  ├─ UI_AbilityButton
  └─ UI_AbilityButton
```

With **Move with layer**, the anchor and its children travel together and land back on their anchored position. With **Stay in place**, the anchors hold and the children animate against their parent's live position, so the children can slide in underneath a fixed bar.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "HUD" as Screen
  Action: UIDirector -> Set "HUD" animation to Slide Down (250 ms, Ease Out, reverse on back: False)
  Action: UIDirector -> Go to screen "HUD" (Open on top)
  // With Anchored Objects = Stay in place, the anchored bars never move
  // and the buttons parented to them slide up from the bottom edge.
```

> **Gotcha:** an object cannot be both pinned by Anchor and animated by a transition. They both write its position, so it does one or the other. If an anchored object refuses to animate, check this property before anything else.

---

## 15. Working Alongside Other Behaviors

Slide and scale transitions move the **objects** on a layer, not the layer itself. That matters because Construct behaviors also write object positions, and only one of the two can win. UIDirector sorts this out by itself. Read this section when an object does not move the way you expect.

### The three outcomes

Every object on a transitioning layer ends up in one of three buckets. Turn on **Debug Mode** and the console names them for you.

| Outcome | Which objects | What happens |
|---|---|---|
| **Animated** | Anything with no competing behavior | Slides or scales with the layer, settles on its authored position and size |
| **Suspended, then animated** | Objects whose behavior owns their position (Anchor, Virtual Cursor style) | The behavior is switched off for the duration, the object animates normally, then the behavior is handed control back |
| **Left to its behavior** | Physics bodies, and position owners that cannot be switched off | Never touched by the transition |

```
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

```
[UIDirector] Released from the animation, moved by something else:
             UI_Card (Tween_effects, put back, moved by 12.00,0.00px)
```

Sub-pixel differences are ignored, so pixel rounding and float noise do not trigger a handover.

To move an object on a sliding layer from your own events, wait until the layer is ready:

```
Event: UIDirector -> On "Shop" opened
  Action: Card -> Tween "hop" property Y to Self.Y - 20 in 0.2 seconds
```

> **Tip:** if a spring or tween behavior of yours is meant to animate *with* the layer rather than instead of it, give it the `_ownsPosition` contract above. UIDirector will then suspend it for the transition and the object slides and scales along with everything else.

### Objects with their own animation

A behavior exposing `_playOpen` / `_playClose` animates its own host. Those objects are excluded from the layer sweep entirely, because they are already being driven, and UIDirector waits for all of them before firing **On opened** / **On closed**. Suspended position owners stay suspended until those finish too, so an anchored panel that also pops in never has Anchor switched back on halfway through its own animation.

---

## 16. Working with the Other UI Addons

There is nothing to connect. Add the addons you want and they find each other, whatever you name the objects.

| Addon | What it adds | What happens with UIDirector |
|---|---|---|
| **Menu Navigator** (called UIForge before version 1.4) | Gamepad and keyboard | Every screen and popup becomes a menu. The first button gets focus when it is ready, and the back button closes popups and screens. |
| **ButtonKit** | Buttons with hover and pressed looks | Buttons ignore input while their screen is hidden, covered or animating. |
| **Virtual Cursor** | A pointer moved with a stick or keys | Buttons on a hidden or inactive screen ignore the cursor. |
| **FlourishCue** | Animations for single objects | Its objects open and close with their layer, and UIDirector waits for the slowest one. |

### Pattern 1: buttons for mouse, touch and gamepad

With ButtonKit and Menu Navigator, one trigger covers a click, a tap, Enter and gamepad A.

```
Event: MenuButton -> On clicked (ButtonKit)
  Action: UIDirector -> Go to screen MenuButton.target (Open on top)
  // target is an instance variable with the name of the screen
```

### Pattern 2: let Menu Navigator go back

Menu Navigator's back button closes the popup in front, or the current screen when no popup is open. It never closes the first screen. Do not add your own Escape event, or both react to the same key.

```
// Ask before leaving the game from the first screen
Event: MenuNavigator -> On back pressed
  Condition: System -> UIDirector.ScreenCount <= 1
  Condition: UIDirector -> Any popup is open (inverted)
    Action: MenuNavigator -> Cancel back
    Action: UIDirector -> Show popup "Quit"
```

**Cancel back** stops Menu Navigator from going back by itself this time.

### Pattern 3: buttons that arrive one after another

Put FlourishCue on the buttons and give each one a delay. Do not open them yourself: UIDirector does it.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Main Menu" as Screen (animation: None (instant))
  Action: MenuButton -> FlourishCue: Set opening delay to Self.IID * 0.07 seconds
  Action: UIDirector -> Go to screen "Main Menu" (Open on top)

Event: UIDirector -> On "Main Menu" opened
  Action: Audio -> Play "menu" looping
  // Runs after the last button has arrived
```

Objects with FlourishCue are moved by FlourishCue only. Slide and scale animations of the layer leave them alone.

### Pattern 4: a cursor that stays put

A Virtual Cursor on a UI layer keeps itself inside the screen, which would fight with a sliding layer. UIDirector asks it to stand down for the length of the animation and hands control back afterwards.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Game UI" as Screen (animation: Slide Right)
  Action: UIDirector -> Go to screen "Game UI" (Open on top)
  // No events for the cursor
```

### Pattern 5: a pause menu with all of them

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Pause" as Popup (animation: Fade)
  Action: UIDirector -> Set game time scale to 0 while "Pause" is open

Event: MenuNavigator -> On back pressed
  Condition: UIDirector -> Any popup is open (inverted)
    Action: MenuNavigator -> Cancel back
    Action: UIDirector -> Show popup "Pause"
  // Pressing back again closes the popup without any event

Event: ResumeButton -> On clicked (ButtonKit)
  Action: UIDirector -> Hide popup "Pause"
```

### For addon developers

These names and meanings stay the same in every version, so other addons can rely on them:

| Need | What to use |
|---|---|
| Follow the active screen | The expressions `LastChangedLayer` and `LastChangedState` |
| Know whether there is something to go back to | The condition **Can go back** |
| Go back | The action **Go back** |
| Animate an object with its layer | A behavior with `_playOpen`, `_playClose`, `_isAnimating` and `_finishAnimation` |
| Hand over an object's position | `_ownsPosition` and `_setPositionOwnership`, see [section 15](#15-working-alongside-other-behaviors) |

UIDirector finds the behaviors by these names, never by the ID of an addon. When a layer opens or closes, it waits for its own animation **and** for every such behavior before **On opened** or **On closed** triggers.

---

## 17. Actions Reference

### Setup

| Action | Description |
|---|---|
| **Set up layer** | Say what a layer is: Screen, Popup, Tooltip, HUD or Notification. *Default* uses the animation set for its tags, or the one from the plugin properties. |
| **Stop managing layer** | Give a layer back to your own events. Leave blank for all layers. |

### Screens

| Action | Description |
|---|---|
| **Go to screen** | Open a screen. Modes: *Open on top*, *Replace current screen*, *Go back to it*. See [section 7](#7-screens-and-the-back-history). |
| **Go back** | Close the current screen and return to the one before it. |
| **Go to first screen** | Close every screen except the first one that was opened. |

### Layers

| Action | Description |
|---|---|
| **Set visible** | Show, hide or disable a layer that is always there, like a HUD. Hiding and showing play the layer's animation, disabling does not. For screens and popups use `Go to screen` and `Show popup`. |
| **Set animation** | The animation a layer opens and closes with. |
| **Set animation by tag** | The animation of every layer with the tag, now and later. See [section 10](#10-animations). |
| **Set game time scale while open** | Pause (`0`) or slow the game while a screen or popup is open. `-1` turns it off. See [section 12](#12-pausing-and-slowing-the-game). |
| **Set layer data** | Store a value on a layer. Read it with `LayerData`. |
| **Set block input behind** | Whether an open screen stops the other screens from being clicked. On by default. |
| **Set collisions off when hidden** | Whether objects on the layer stop colliding while it is hidden, disabled or behind a screen that blocks input. |

### Popups, tooltips & notifications

| Action | Description |
|---|---|
| **Show popup or tooltip** | `0` keeps it open and blocks clicks behind it. More than 0 hides it again after that time and blocks nothing. |
| **Show notification** | Show a message that leaves by itself. `0` keeps it until it is hidden. See [section 9](#9-notifications). |
| **Hide popup or tooltip** | Also hides the notifications of a layer. Leave blank to hide every popup, tooltip and notification. |

### Opening & closing

| Action | Description |
|---|---|
| **Skip animation** | Jump to the end of a layer's animation. Leave blank for all layers. |

---

## 18. Conditions Reference

Triggers are in [section 20](#20-triggers-reference).

| Condition | Description |
|---|---|
| **Is current screen** | True when the screen is the one in front. |
| **Can go back** | True when any screen is open, including the first one. For a Back button, compare `ScreenCount` to 1 instead. |
| **Is open** | True when the screen, popup, tooltip or other layer is visible. For a notification layer: a message is showing. |
| **Is in state** | True when the layer is in the state you pick from the list below. |
| **Is any popup open** | True when one or more popups are open. |

**Is in state** has these choices:

| State | True when |
|---|---|
| *Visible*, *Hidden*, *Disabled*, *Current screen* | The layer's state is exactly that one ([section 6](#6-layer-states)). The current screen is *Current screen*, not *Visible*: use **Is open** to test for both. |
| *Fully open* | It is visible and not animating. |
| *Animating* | It is opening or closing. |
| *Accepting input* | It reacts to clicks and touches. |
| *In back history* | The screen is open, in front or not. |
| *Blocking input behind* | It stops the screens behind it from being clicked while it is in front. |
| *Set up* | UIDirector controls the layer. |

---

## 19. Expressions Reference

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

## 20. Triggers Reference

Each trigger takes a layer name. Leave it blank (`""`) to react to any layer and read `LastChangedLayer` to see which one it was. They work for screens, popups, tooltips and HUDs.

| Trigger | Description |
|---|---|
| **On opening** | Runs when a layer starts to open. Fill in its texts here. |
| **On opened** | Runs when a layer is fully open, after its animation. |
| **On closing** | Runs when a layer starts to close. |
| **On closed** | Runs when a layer is fully closed, after its animation. |
| **On state changed** | Runs when a layer's state changes. Use `LastChangedState`. |

A tooltip opens without an animation, so only **On opened** and **On closed** trigger for it. Notifications do not trigger any of these.

---

## 21. System Use Cases

Small examples of one part of the addon each. For complete situations, see [Game Use Cases](#22-game-use-cases).

### Setting up layers

Tells UIDirector which layers it controls and how they behave.

**Scenario:** The same setup is needed on every layout.

```
// In an event sheet that every layout's sheet includes
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "HUD" as HUD (always visible)
  Action: UIDirector -> Set up layer "Pause" as Screen
```

A layout that lacks one of the layers gets a warning in the browser console, and the rest still works.

**Scenario:** A cutscene editor wants to control the subtitles layer itself.

```
Event: Function -> On "StartCutscene"
  Action: UIDirector -> Stop managing layer "Subtitles"
  // From here on the System actions for this layer work as usual
```

### Screens and the back history

Opens screens on top of each other and finds the way back.

**Scenario:** A button jumps from the third settings page to the first one.

```
Event: SettingsHomeButton -> On clicked
  Action: UIDirector -> Go to screen "Settings" (Go back to it)
```

**Scenario:** The music changes only while the shop is the screen in front.

```
Event: UIDirector -> On "Shop" opened
  Action: Audio -> Play "shop" looping (tag: "shop")

Event: UIDirector -> On "Shop" closing
  Action: Audio -> Stop "shop"
```

**Scenario:** A tab must not add to the back history.

```
Event: TabButton -> On clicked
  Action: UIDirector -> Go to screen TabButton.target (Replace current screen)
  // Go back leaves the tabs, whichever tab is open
```

### Popups and tooltips

Shows layers in front of the screens, without touching the back history.

**Scenario:** A shortcut must not work while a popup is waiting for an answer.

```
Event: Keyboard -> On I pressed
  Condition: UIDirector -> Any popup is open (inverted)
    Action: UIDirector -> Go to screen "Inventory" (Open on top)
```

**Scenario:** Escape closes whichever popup is in front.

```
Event: Keyboard -> On Escape pressed
  Condition: System -> UIDirector.TopPopup ≠ ""
    Action: UIDirector -> Hide popup UIDirector.TopPopup
```

`TopPopup` is blank when no popup is open. Without the condition, `Hide popup` with a blank name would hide everything.

**Scenario:** A control reminder shows for four seconds at the start of a level.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Controls" as Tooltip
  Action: UIDirector -> Show popup "Controls" for 4 seconds
```

### Notifications

Makes, stacks and removes short messages.

**Scenario:** Two kinds of message have their own look and their own corner.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Pickups" as Notification (animation: Slide Right)
  Action: UIDirector -> Set up layer "Warnings" as Notification (animation: Slide Up)

Event: Player -> On collision with Key
  Action: UIDirector -> Show notification "Pickups" with text "You found a key" for 3 seconds

Event: System -> Trigger once while Fuel < 10
  Action: UIDirector -> Show notification "Warnings" with text "Low fuel!" for 5 seconds
```

**Scenario:** A connection message stays until the connection is back.

```
Event: Function -> On "ConnectionLost"
  Action: UIDirector -> Show notification "Network" with text "Reconnecting..." for 0 seconds

Event: Function -> On "ConnectionBack"
  Action: UIDirector -> Hide popup "Network"
  // Hides every message on that layer
```

### Animations and tags

Decides how layers arrive and leave.

**Scenario:** A reduced motion setting turns every slide into a short fade.

```
Event: ReducedMotionBox -> On clicked
  Action: UIDirector -> Set animation of layers tagged "moving" to Fade (120 ms, Linear, reverse on back: False)
```

Give the layers the tag and leave their animation at *Default* in **Set up layer**. An animation chosen there wins over the tag.

**Scenario:** An impatient player taps to finish the animation.

```
Event: Touch -> On any touch start
  Condition: UIDirector -> "Results" is Animating
    Action: UIDirector -> Skip animation of "Results"
```

**Scenario:** A door sound plays while a screen closes, and a click when it has closed.

```
Event: UIDirector -> On "Vault" closing
  Action: Audio -> Play "door"

Event: UIDirector -> On "Vault" closed
  Action: Audio -> Play "lock"
```

### Input and collisions

Stops what is behind an open layer from reacting.

**Scenario:** The world map stays clickable while its legend is open.

```
Event: System -> On start of layout
  Action: UIDirector -> Set "Legend" block input behind: False
```

**Scenario:** An on-screen joystick must not catch bullets while the game is paused.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Joystick" as HUD (always visible)
  Action: UIDirector -> Set "Joystick" collisions off when hidden: True
```

### Game speed

Pauses or slows the game for as long as a layer is open.

**Scenario:** A weapon wheel slows the game down while it is open.

```
Event: System -> On start of layout
  Action: UIDirector -> Set game time scale to 0.2 while "Wheel" is open

Event: Keyboard -> On Q pressed
  Action: UIDirector -> Go to screen "Wheel" (Open on top)

Event: Keyboard -> On Q released
  Condition: UIDirector -> "Wheel" is current screen
    Action: UIDirector -> Go back
```

**Scenario:** The settings no longer pause the game in an online match.

```
Event: Function -> On "MatchStarted"
  Action: UIDirector -> Set game time scale to -1 while "Settings" is open
```

### Layer data

Stores values on a layer.

**Scenario:** One Info screen explains three different things.

```
Event: InfoButton -> On clicked
  Action: UIDirector -> Set "Info" data "topic" to InfoButton.topic
  Action: UIDirector -> Go to screen "Info" (Open on top)

Event: UIDirector -> On "Info" opening
  Action: InfoPicture -> Set animation to UIDirector.LayerData("Info", "topic")
```

**Scenario:** The settings remember the last tab.

```
Event: TabButton -> On clicked
  Action: UIDirector -> Set "Settings" data "tab" to TabButton.tab

Event: UIDirector -> On "Settings" opening
  Condition: System -> UIDirector.LayerData("Settings", "tab") = ""
    Action: UIDirector -> Set "Settings" data "tab" to "audio"
```

### Layout changes and savegames

Keeps or drops what is open.

**Scenario:** The inventory should not follow the player to the title screen, although **Persist Across Layouts** is on.

```
Event: TitleButton -> On clicked
  Action: UIDirector -> Hide popup ""
  Action: UIDirector -> Skip animation of ""
  Action: UIDirector -> Go to first screen
  Action: UIDirector -> Go back
  // The first screen closes too, so nothing is left open
  Action: System -> Go to layout "Title"
```

**Scenario:** The player saves with a question on screen and loads the game later.

```
Event: Keyboard -> On F5 pressed
  Action: System -> Save game to slot "quick"

Event: Keyboard -> On F9 pressed
  Action: System -> Load game from slot "quick"
  // Open screens, popups, the back history, tags and layer data come back by themselves
```

---

## 22. Game Use Cases

Complete situations you can copy. Use Cases 27 to 30 are also layouts in the example project. The first ones are the simplest.

### Use Case 1: Main menu navigation

**Scenario:** A game has a main menu with Settings and Credits, and a Back button on both.

```
[UI]
    [Credits]
    [Settings]
    [Main Menu]
```

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Main Menu" as Screen
  Action: UIDirector -> Set up layer "Settings" as Screen
  Action: UIDirector -> Set up layer "Credits" as Screen
  Action: UIDirector -> Go to screen "Main Menu" (Open on top)

Event: SettingsButton -> On clicked
  Action: UIDirector -> Go to screen "Settings" (Open on top)

Event: CreditsButton -> On clicked
  Action: UIDirector -> Go to screen "Credits" (Open on top)

Event: BackButton -> On clicked
  Action: UIDirector -> Go back

// One sound for every screen
Event: UIDirector -> On "" opening
  Action: Audio -> Play "swish"
```

Put a Back button on each layer. They can all be the same object type, so one event covers them.

### Use Case 2: Pause menu over a HUD

**Scenario:** Escape stops the game and opens a pause menu. The HUD stays visible behind it but ignores clicks.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "HUD" as HUD (always visible)
  Action: UIDirector -> Set up layer "Pause Menu" as Screen
  Action: UIDirector -> Set game time scale to 0 while "Pause Menu" is open

Event: Keyboard -> On Escape pressed
  Condition: UIDirector -> "Pause Menu" is current screen
    Action: UIDirector -> Go back
    // The HUD takes clicks again and the game speed is restored
  Condition: System -> Else
    Action: UIDirector -> Go to screen "Pause Menu" (Open on top)

Event: ResumeButton -> On clicked
  Action: UIDirector -> Go back
```

### Use Case 3: Inventory with a details screen

**Scenario:** Clicking an item in the inventory opens a screen with its picture and price.

```
Event: ItemSlot -> On clicked
  Action: UIDirector -> Set "Item Detail" data "name" to ItemSlot.ItemName
  Action: UIDirector -> Set "Item Detail" data "price" to ItemSlot.Price
  Action: UIDirector -> Go to screen "Item Detail" (Open on top)

Event: UIDirector -> On "Item Detail" opening
  Action: ItemPicture -> Set animation to UIDirector.LayerData("Item Detail", "name")
  Action: PriceText -> Set text to UIDirector.LayerData("Item Detail", "price") & " coins"

Event: BackButton -> On clicked
  Action: UIDirector -> Go back
```

### Use Case 4: Confirmation dialog

**Scenario:** "Delete save?" must be answered before anything else can be clicked.

```
Event: DeleteButton -> On clicked
  Action: UIDirector -> Show popup "Confirm Dialog"

Event: YesButton -> On clicked
  Action: UIDirector -> Hide popup "Confirm Dialog"
  Action: LocalStorage -> Remove item "save"

Event: CancelButton -> On clicked
  Action: UIDirector -> Hide popup "Confirm Dialog"
```

There is no need to disable the buttons behind it. To use the same popup for more than one question, see [Use Case 27](#use-case-27-one-popup-for-every-question).

### Use Case 5: Item tooltip at the mouse

**Scenario:** Hovering an equipment slot shows its stats next to the mouse, and moving to another slot changes them.

```
[UI]
    [Tooltip]     ← TooltipBox with TooltipText as its child
    [Inventory]
```

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Tooltip" as Tooltip

Event: Mouse -> Cursor is over Slot
  Action: TooltipBox -> Set position to (Mouse.X + 16, Mouse.Y + 16)
  Action: TooltipText -> Set text to Slot.Hint
  Action: UIDirector -> Show popup "Tooltip"
Event: System -> Else
  Action: UIDirector -> Hide popup "Tooltip"
```

### Use Case 6: HUD hitboxes that switch off

**Scenario:** A drag-and-drop toolbar has collision shapes that must not touch game objects while the pause menu is open.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Toolbar" as HUD (always visible)
  Action: UIDirector -> Set "Toolbar" collisions off when hidden: True
  Action: UIDirector -> Set up layer "Pause Menu" as Screen
```

UIDirector only turns collisions off on objects that had them on, and restores exactly those. Objects you turned off yourself stay off.

### Use Case 7: Cutscene overlay

**Scenario:** The HUD leaves, black bars with subtitles fade in, and everything returns when the scene is over.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Cutscene" as Screen
  Action: UIDirector -> Set "Cutscene" animation to Fade (500 ms, Linear, reverse on back: False)

Event: Function -> On "StartCutscene"
  Action: UIDirector -> Set "HUD" Hidden
  Action: UIDirector -> Go to screen "Cutscene" (Open on top)

Event: UIDirector -> On "Cutscene" opened
  Action: Timeline -> Play "Intro"

Event: Timeline -> On "Intro" finished
  Action: UIDirector -> Go back
  Action: UIDirector -> Set "HUD" Visible
```

The HUD fades in while the overlay fades out. To wait for the overlay, show the HUD in **On "Cutscene" closed** instead.

### Use Case 8: Game over with a delayed sound

**Scenario:** The sting plays and the buttons appear when the screen has faded in, not when it starts.

```
Event: System -> Trigger once while Health <= 0
  Action: UIDirector -> Go to screen "Game Over" (Open on top)

Event: UIDirector -> On "Game Over" opening
  Action: GameOverButton -> Set invisible

Event: UIDirector -> On "Game Over" opened
  Action: Audio -> Play "sting"
  Action: GameOverButton -> Set visible
```

Without *Trigger once* the action runs every tick. It would do nothing after the first time, but the event is easier to follow with it.

### Use Case 9: Tutorial with a Skip button

**Scenario:** The player steps through several pages, can go back a page, and can skip to the main menu at any time.

```
Event: NextButton -> On clicked
  Action: UIDirector -> Go to screen NextButton.target (Open on top)
  // target is "Tutorial 2", "Tutorial 3" and so on

Event: PreviousButton -> On clicked
  Action: UIDirector -> Go back

Event: SkipButton -> On clicked
  Action: UIDirector -> Go to screen "Main Menu" (Go back to it)
```

"Main Menu" has to be open already, further back. If the tutorial starts by itself, use *Replace current screen* instead.

### Use Case 10: An inventory that stays open between layouts

**Scenario:** The player walks from the overworld into a dungeon with the inventory open.

Turn on **Persist Across Layouts** and mark the container layer as **Global** in Construct 3, so both layouts have the same layers.

```
// In both layouts
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "HUD" as HUD (always visible)
  Action: UIDirector -> Set up layer "Inventory" as Screen
  // Setting up a screen that is still open does not close it

Event: Player -> On collision with DungeonDoor
  Action: System -> Go to layout "Dungeon"
```

### Use Case 11: Debug overlay

**Scenario:** While testing on a phone, you want to see what UIDirector thinks is open.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Debug" as HUD (always visible)

Event: System -> Every tick
  Action: DebugText -> Set text to "Screen: " & UIDirector.CurrentScreen & newline & "Open: " & UIDirector.ScreenCount & newline & "Popup: " & UIDirector.TopPopup & newline & "Last: " & UIDirector.LastChangedLayer & " " & UIDirector.LastChangedState
```

On a computer, the [C3 Debugger](#23-c3-debugger) shows all of this and more.

### Use Case 12: Loading screen

**Scenario:** A loading screen shows until the data has arrived, and Back must never return to it.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Loading" as Screen
  Action: UIDirector -> Set up layer "Main Menu" as Screen
  Action: UIDirector -> Go to screen "Loading" (Open on top)
  Action: AJAX -> Request "news.json" (tag: "news")

Event: AJAX -> On "news" completed
  Action: UIDirector -> Go to screen "Main Menu" (Replace current screen)
```

### Use Case 13: A "Game saved" banner

**Scenario:** A banner appears for two seconds after every save and never gets in the way.

```
Event: LocalStorage -> On item "save" set
  Action: UIDirector -> Show popup "Saved Banner" for 2 seconds

Event: UIDirector -> On "Saved Banner" closed
  Action: Audio -> Play "whoosh"
```

`Hide popup "Saved Banner"` closes it early. For several messages at once, use [notifications](#9-notifications).

### Use Case 14: Settings tabs like a strip of pages

**Scenario:** Audio, Video and Controls come in from the right, and Back slides the page in front out to the right again.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Audio" as Screen (animation: Default, tags: "tab")
  Action: UIDirector -> Set up layer "Video" as Screen (animation: Default, tags: "tab")
  Action: UIDirector -> Set up layer "Controls" as Screen (animation: Default, tags: "tab")
  Action: UIDirector -> Set animation of layers tagged "tab" to Slide Right (300 ms, Ease Out, reverse on back: False)

Event: TabButton -> On clicked
  Action: UIDirector -> Go to screen TabButton.target (Open on top)

Event: BackButton -> On clicked
  Action: UIDirector -> Go back
```

One tag sets all three. With **reverse on back** True, a page leaves to the left instead.

### Use Case 15: A "Back to Settings" label

**Scenario:** The Back button names the screen it leads to and disappears on the first one.

```
Event: UIDirector -> On "" state changed
  Action: BackText -> Set text to "Back to " & UIDirector.PreviousScreen
  Condition: System -> UIDirector.PreviousScreen = ""
    Action: BackText -> Set invisible
  Condition: System -> Else
    Action: BackText -> Set visible
```

### Use Case 16: Darken the game behind a popup

**Scenario:** Every popup and menu should darken what is behind it.

```
[UI]
    [Dim]          ← a black rectangle over the whole layout
    [Rewards]
    [Pause Menu]
```

```
// Plugin properties: Dim Layer = Dim, Dim Opacity = 60%
Event: ChestButton -> On clicked
  Action: UIDirector -> Show popup "Rewards"
  // Dim moves behind Rewards by itself. Never set it up with Set up layer.
```

### Use Case 17: Home button

**Scenario:** A Home button returns to the first screen from any depth, and closes popups on the way.

```
Event: HomeButton -> On clicked
  Action: UIDirector -> Hide popup ""
  Action: UIDirector -> Go to first screen
```

### Use Case 18: A checkout that cannot be pressed too early

**Scenario:** Players tap quickly and must not buy something while the checkout is still opening.

```
Event: UIDirector -> On "Checkout" opening
  Action: BuyButton -> Set opacity to 40

Event: UIDirector -> On "Checkout" opened
  Action: BuyButton -> Set opacity to 100

Event: Keyboard -> On Enter pressed
  Condition: UIDirector -> "Checkout" is Fully open
    Action: Functions -> Buy
```

Clicks on the layer are ignored while it animates anyway. The condition is for keys, which do not belong to a layer.

### Use Case 19: Close everything before leaving the layout

**Scenario:** **Persist Across Layouts** is on for the dungeon, but the title screen should start clean.

```
Event: ReturnToTitleButton -> On clicked
  Action: UIDirector -> Hide popup ""
  Action: UIDirector -> Go to first screen
  Action: UIDirector -> Go back
  Action: System -> Go to layout "Title"
```

With **Persist Across Layouts** off this happens by itself.

### Use Case 20: A shop that pops in

**Scenario:** The shop bounces open for a playful feel.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Shop" as Screen
  Action: UIDirector -> Set "Shop" animation to Scale Up (280 ms, Back Out, reverse on back: True)

Event: ShopButton -> On clicked
  Action: UIDirector -> Go to screen "Shop" (Open on top)

Event: CloseShopButton -> On clicked
  Action: UIDirector -> Go back
  // Reversed, so it shrinks away instead of growing
```

### Use Case 21: A different entrance for every screen

**Scenario:** Each part of the menu has its own animation, but one place decides how fast they all are.

```
// Plugin properties: Default Duration = 250, Default Easing = Ease Out
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Main Menu" as Screen (animation: Fade)
  Action: UIDirector -> Set up layer "Settings" as Screen (animation: Slide Left)
  Action: UIDirector -> Set up layer "Credits" as Screen (animation: Slide Down)
  Action: UIDirector -> Set up layer "Quit" as Popup (animation: Scale Up)
  Action: UIDirector -> Go to screen "Main Menu" (Open on top)
```

### Use Case 22: A fixed bar with sliding buttons

**Scenario:** An action bar stays at the bottom edge while its buttons slide up into it.

```
[UI]
    [Action Bar]          ← a screen
        BarAnchor         ← has the Anchor behavior
          AbilityButton   ← child of BarAnchor
          AbilityButton
```

```
// Plugin property: Anchored Objects = Stay in place
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Action Bar" as Screen
  Action: UIDirector -> Set "Action Bar" animation to Slide Down (300 ms, Ease Out, reverse on back: False)
  // Slide Down comes in from the bottom edge
  Action: UIDirector -> Go to screen "Action Bar" (Open on top)
```

The bar never moves, so it fits every screen size. Switch the property to **Move with layer** if the whole bar should slide in as one piece.

### Use Case 23: A cursor that survives a sliding screen

**Scenario:** A gamepad cursor sits on the UI layer and must not be dragged to the screen edge when that layer slides in.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Game UI" as Screen
  Action: UIDirector -> Set "Game UI" animation to Slide Right (400 ms, Ease Out, reverse on back: True)
  Action: UIDirector -> Go to screen "Game UI" (Open on top)
  // Virtual Cursor lets UIDirector move it during the animation and then takes over again
```

A cursor behavior that cannot be asked stays where it is instead, and Debug Mode reports `cannot be suspended`. See [section 15](#15-working-alongside-other-behaviors).

### Use Case 24: Pinball behind a sliding menu

**Scenario:** The pause menu slides over a pinball table, and the ball must stop and continue exactly where it was.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Pause" as Screen
  Action: UIDirector -> Set "Pause" animation to Slide Up (220 ms, Ease Out, reverse on back: False)
  Action: UIDirector -> Set game time scale to 0 while "Pause" is open

Event: PauseButton -> On clicked
  Action: UIDirector -> Go to screen "Pause" (Open on top)
```

The table is outside the container layer, so UIDirector never touches it. Even on a UI layer, objects with the Physics behavior are never moved by an animation.

### Use Case 25: Focus waits for the whole entrance

**Scenario:** Menu buttons arrive one after another, and a hint about the controls may only appear when the last one is there.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Main Menu" as Screen
  Action: UIDirector -> Set up layer "Controls Hint" as Tooltip
  Action: MenuButton -> FlourishCue: Set opening delay to Self.IID * 0.08 seconds
  Action: UIDirector -> Go to screen "Main Menu" (Open on top)

Event: UIDirector -> On "Main Menu" opened
  Action: UIDirector -> Show popup "Controls Hint" for 3 seconds
  // Runs after the layer and every FlourishCue object have finished
```

### Use Case 26: Finding out why nothing moved

**Scenario:** A slide runs and the triggers fire, but nothing on screen appears to move.

Turn on **Debug Mode**, open the layer once and read the browser console (F12):

```
[UIDirector]   behaviours visible: 4 across 3 object(s): UI_Bar[Anchor], UI_Icon[none], UI_Ball[Physics]
[UIDirector]   2 of 3 instance(s) animated, left to their behaviour: UI_Ball (Physics)
[UIDirector]   1 position-owning behaviour(s) suspended for the transition: Anchor
```

Then log your own side of it, to see whether the layer really opened:

```
Event: UIDirector -> On "" state changed
  Action: Browser -> Log UIDirector.LastChangedLayer & " is " & UIDirector.LastChangedState
```

The first line shows which objects UIDirector sees and the behaviors on them. The second shows how many it moves. Anything named after *left to their behaviour* or *held in place by Anchor* is left out on purpose, and that name is your answer. If a slide or scale has nothing at all to move, UIDirector warns even with Debug Mode off.

### Use Case 27: One popup for every question

**Scenario:** Deleting a save, quitting and buying all need a "Yes / No", and you don't want three popups.

Put the steps for asking in a function. The popup remembers which question it is showing. This is the **Confirm** layout in the example project.

```
Event: Function -> On "Ask" (Name, Message)
  Action: UIDirector -> Set "Question" data "question" to Name
  Action: UIDirector -> Set "Question" data "answer" to "cancel"
  Action: QuestionText -> Set text to Message
  Action: UIDirector -> Show popup "Question"

Event: DeleteButton -> On clicked
  Action: Functions -> Ask ("delete", "Delete your save?")

Event: QuitButton -> On clicked
  Action: Functions -> Ask ("quit", "Quit the game?")

// Yes and No
Event: AnswerButton -> On clicked
  Action: UIDirector -> Set "Question" data "answer" to AnswerButton.answer
  Action: UIDirector -> Hide popup "Question"

// What was asked, and what was the answer
Event: UIDirector -> On "Question" closed
  Condition: System -> UIDirector.LayerData("Question", "answer") = "yes"
    Condition: System -> UIDirector.LayerData("Question", "question") = "quit"
      Action: Browser -> Close
    Condition: System -> Else
    Condition: System -> UIDirector.LayerData("Question", "question") = "sure"
      Action: LocalStorage -> Remove item "save"
    Condition: System -> Else
    Condition: System -> UIDirector.LayerData("Question", "question") = "delete"
      Action: Functions -> Ask ("sure", "This cannot be undone. Are you sure?")
```

Deleting asks twice with the same popup. Keep the event that asks again last, because it changes the stored question.

### Use Case 28: Pick a reward on level up

**Scenario:** The game stops, shows three rewards and goes on once the player has picked one.

This is the **LevelUp** layout in the example project.

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Rewards" as Popup (animation: Slide Up)
  Action: UIDirector -> Set game time scale to 0 while "Rewards" is open

Event: Function -> On "LevelUp"
  Action: UIDirector -> Show popup "Rewards"

// One event for all the rewards
Event: RewardButton -> On clicked
  Action: UIDirector -> Set "Rewards" data "answer" to RewardButton.reward
  Action: UIDirector -> Hide popup "Rewards"

Event: UIDirector -> On "Rewards" closed
  Condition: System -> UIDirector.LayerData("Rewards", "answer") = "Attack"
    Action: System -> Add 2 to Attack
  Condition: System -> UIDirector.LayerData("Rewards", "answer") = "Health"
    Action: System -> Add 5 to Health
```

There is no Cancel button and no Escape event, so the player has to pick. With Menu Navigator, use its **Cancel back** in **On back pressed** while the popup is open, because its back button closes popups.

### Use Case 29: Choose how many to buy

**Scenario:** A shop popup has minus and plus buttons, and nothing is paid until the player presses Buy.

This is the **BuyAmount** layout in the example project.

```
Event: BuyPotionsButton -> On clicked
  Condition: System -> Money >= 20
    Action: System -> Set Count to 1
    Action: UIDirector -> Set "Amount" data "answer" to "cancel"
    Action: UIDirector -> Show popup "Amount"

Event: MinusButton -> On clicked
  Action: System -> Set Count to max(Count - 1, 1)

Event: PlusButton -> On clicked
  Action: System -> Set Count to min(Count + 1, floor(Money / 20))

Event: AnswerButton -> On clicked
  // answer is "buy" or "cancel"
  Action: UIDirector -> Set "Amount" data "answer" to AnswerButton.answer
  Action: UIDirector -> Hide popup "Amount"

Event: UIDirector -> On "Amount" closed
  Condition: System -> UIDirector.LayerData("Amount", "answer") = "buy"
    Action: System -> Subtract Count * 20 from Money
    Action: System -> Add Count to Potions
```

The same works for a name: put a Text Input on the popup and read its text in **On closed**.

### Use Case 30: Unsaved changes

**Scenario:** The player changed a setting and presses Back. Ask whether to save, discard or stay.

This is the **UnsavedChanges** layout in the example project.

```
Event: Function -> On "LeaveSettings"
  Condition: System -> Music = SavedMusic
    // Nothing changed, so there is nothing to ask
    Action: UIDirector -> Go back
  Condition: System -> Else
    Action: UIDirector -> Set "Unsaved" data "answer" to "cancel"
    Action: UIDirector -> Show popup "Unsaved"

Event: BackButton -> On clicked
  Action: Functions -> LeaveSettings

// Escape closes the question first
Event: Keyboard -> On Escape pressed
  Condition: UIDirector -> "Unsaved" is open
    Action: UIDirector -> Hide popup "Unsaved"
  Condition: System -> Else
  Condition: UIDirector -> "Settings" is current screen
    Action: Functions -> LeaveSettings

Event: UIDirector -> On "Unsaved" closed
  Condition: System -> UIDirector.LayerData("Unsaved", "answer") = "save"
    Action: System -> Set SavedMusic to Music
    Action: UIDirector -> Go back
  Condition: System -> UIDirector.LayerData("Unsaved", "answer") = "discard"
    Action: System -> Set Music to SavedMusic
    Action: UIDirector -> Go back
```

Cancel needs no event: the popup closes and the settings are still open. The three buttons set the answer in one event, as in Use Case 27.

### Use Case 31: Choices in a conversation

**Scenario:** A guard asks something, and what the player says changes the next line.

```
Event: Function -> On "Talk" (Name, Line, ChoiceA, ChoiceB)
  Action: UIDirector -> Set "Talk" data "question" to Name
  Action: UIDirector -> Set "Talk" data "answer" to "b"
  // Closing it another way counts as the second choice
  Action: LineText -> Set text to Line
  Action: ChoiceTextA -> Set text to ChoiceA
  Action: ChoiceTextB -> Set text to ChoiceB
  Action: UIDirector -> Show popup "Talk"

Event: Player -> On collision with Guard
  Action: Functions -> Talk ("guard", "Halt! Who goes there?", "A friend.", "None of your business.")

Event: ChoiceButton -> On clicked
  // choice is "a" or "b"
  Action: UIDirector -> Set "Talk" data "answer" to ChoiceButton.choice
  Action: UIDirector -> Hide popup "Talk"

Event: UIDirector -> On "Talk" closed
  Condition: System -> UIDirector.LayerData("Talk", "question") = "guard"
    Condition: System -> UIDirector.LayerData("Talk", "answer") = "a"
      Action: Functions -> Talk ("password", "Then you know the password.", "Swordfish.", "I forgot.")
    Condition: System -> Else
      Action: System -> Set GuardIsAngry to true
```

### Use Case 32: Answer with a gamepad

**Scenario:** The same questions, answered with a gamepad or the keyboard.

Menu Navigator needs no extra events. It focuses the first button when the popup is ready, and gives focus back when it closes.

```
Event: AnswerButton -> On clicked (ButtonKit)
  Action: UIDirector -> Set "Question" data "answer" to AnswerButton.answer
  Action: UIDirector -> Hide popup "Question"
  // Covers the mouse, touch, Enter and gamepad A
```

Menu Navigator's back button closes the popup in front. The answer is still `"cancel"` then, so **On closed** treats it like any other cancel. Leave out your own Escape event, or both will react to the same key.

### Other game use cases

**Platformer:** Keep lives and coins on a HUD, show the level name as a banner for two seconds, and open the pause screen with a time scale of 0. When the level is finished, use *Replace current screen* for the results, so Back cannot return to the level.

**Metroidvania:** Make the map, the inventory and the abilities three screens with the tag `menu`, so they share one slide. Announce a new ability with a popup that pauses the game, and list small pickups as notifications.

**Top-down shooter:** Show wave warnings as timed popups that never block aiming, and use a weapon wheel that slows the game to 0.2 while it is open. Turn collisions off when hidden for on-screen joysticks, so bullets ignore them.

**Roguelike:** Offer three rewards in a popup that stops the game, and read the choice from layer data when it closes. The death recap replaces the game screen, and a quick restart uses *Go to first screen*.

**JRPG:** Party, equipment and skill screens stack up in the back history and share one slide through a tag, so Back walks through them page by page. The battle commands can be a HUD that you hide during attack animations.

**Visual novel:** Show choices in one popup and chain the next question from **On closed**. Use a tooltip for glossary words, and keep the text box on a HUD that the player can hide to look at the artwork.

**Puzzle game:** Put the hint in a popup with a dim layer, and the level results in another one that pops in with *Scale Up*. Hide every popup before restarting, so nothing is left over from the last attempt.

**Survival crafting:** Open recipe details on top of the crafting screen, with the recipe stored as layer data. Ask for the amount in a popup, and stack up "Wood +5" messages as notifications while the player keeps gathering.

**City builder:** Give building panels *block input behind: False*, so the city stays clickable next to them. Disasters arrive as notifications in their own corner, and the game speed slows down while the budget screen is open.

**Auto battler:** Keep the board on its own layer outside the container and the shop on a screen that slides in from the bottom between rounds. Show the round result as a banner that leaves by itself before the next fight.

**Idle game:** Show "While you were away" as a popup at the start, with the earnings in its layer data. Milestones become notifications, and tabs use *Replace current screen* so Back always leaves the tab bar in one step.

**Tactics game:** Show a unit's stats as a tooltip while the mouse is over it, and its commands as a screen that pauses the action. Cancel an attack by going back, which returns to the same command list.

**Rhythm game:** Keep animations instant during a song, and give the song list and the results a bouncy *Scale Up* with tags. Start the song in **On closed** of the song list, so the animation never eats into the beat.

**Racing game:** Slide the countdown in from the top and hide the HUD until it is gone. The pause menu stops the race, and the results screen offers a rematch by going back to the first screen.

**Tower defense:** Open a tower menu as a screen that leaves the map clickable, and store the tower's number as layer data. A "Next wave" banner warns the player without blocking the placement of a last tower.

**Card game and deckbuilder:** Show an enlarged card as a tooltip, the discard pile as a screen, and "Choose one of three cards" as a popup that must be answered. FlourishCue deals the cards, and **On opened** waits until the last one has landed.

**Farming sim:** Use a calendar and a bag that slide in from opposite sides, and ask "Go to sleep?" with the same popup as every other question. Harvested crops stack up as notifications.

**Horror game:** Fade notes and diary pages in slowly with *Linear*, and do not pause the game while they are open, so reading stays tense. Hide the HUD for a scare and bring it back afterwards.

**Stealth game:** Show the detection warning as a notification that stays until the guard gives up. The map slows the game down instead of stopping it, and a tooltip explains the object the player is looking at.

**Fighting game:** Build character select, stage select and versus as screens that replace each other. A pause menu opens over the fight, and the move list opens on top of it, so Back returns to the pause menu.

**Sports game:** Show substitutions and formations as a stack of screens in a paused match, and the score as a HUD that never blocks a swipe. A goal gets a banner with a two-second time.

**Match-3:** Ask before spending a booster, show the goal of the level in a popup that slides in from the top, and offer extra moves in the same popup that shows "Out of moves", with the offer stored in layer data.

**Educational game:** Lead through a lesson with a Next and a Back button, and unlock Next in **On opened** so pupils cannot skip ahead. A wrong answer shows a hint as a tooltip instead of blocking the exercise.

**Party game:** Use one popup for all prompts and put the name of the player whose turn it is in its layer data. The scoreboard is a screen that replaces the minigame, and *Go to first screen* ends the evening.

**Point-and-click adventure:** Name the object under the mouse in a tooltip, open close-ups as screens that Back leaves again, and run conversations through one popup whose question changes each time it closes.

**Shoot 'em up:** Keep the screen free: score and bombs on a HUD, and nothing that blocks input during play. "Warning! Boss approaching" is a banner, and the continue screen counts down with the game stopped.

---

## 23. C3 Debugger

UIDirector shows its complete state in Construct's debugger. No setup is needed.

### Opening it

1. Start the project with **Debug layout** instead of **Preview layout**.
2. Click **UIDirector** in the list of objects.

The panel updates every frame, so you can watch it change while you open screens and popups.

### UIDirector: Summary

| Field | What it shows |
|---|---|
| **Active screen** | The screen in front |
| **Stack depth** | How many screens are open |
| **Open popups** | How many popups are open |
| **Active tooltip** | The tooltip being shown, or `(none)` |
| **Animating layers** | How many layers are opening or closing right now |
| **Runtime timescale** | The current time scale of the game |
| **Total tracked** | How many layers are set up |
| **Debug mode** | Whether messages go to the browser console. Click to turn it on or off while the game runs. |

### UIDirector: Focus Stack

One row for each open screen, with the front one first and marked `◀ active`. The value is the screen's state.

### UIDirector: Open Popups

One row for each popup. `⏳ auto-dismiss` marks the ones that hide themselves.

### One section for each layer

| Field | What it shows |
|---|---|
| **Role** | `normal` for a screen or HUD, `popup`, `tooltip` or `notification` |
| **State** | The state, and while it animates the direction and progress, for example `focused (opening 42%)` |
| **Prev state** | The state before that |
| **Modal** | Screens and HUDs: whether it blocks input behind |
| **Mirror on back** | Screens and HUDs: whether *reverse on back* is on |
| **Sync collisions** | Whether *collisions off when hidden* is on |
| **Anim override** | The layer's own animation, if it has one |
| **Tags** | The tags from `Set up layer` |
| **Notifications** | Notification layers: how many messages are showing |
| **Runtime timescale (on open)** | The time scale the game gets while this layer is open |
| **Runtime timescale (saved)** | The time scale that comes back when it closes |
| **data.\<key\>** | Every value stored with `Set layer data` |

To follow the same information in your own event while testing:

```
Event: UIDirector -> On "" state changed
  Action: Browser -> Log UIDirector.LastChangedLayer & ": " & UIDirector.LastChangedState
```

---

## 24. Scripting

Everything in this section is optional. All of it can be done with events.

### Getting the object

```js
const ui = runtime.objects.UIDirector.getFirstInstance();
```

`UIDirector` is the name of the object in your project. If you renamed the object, use that name.

### Reading the state

These four have the same name as in the event sheet:

```js
ui.CanGoBack();          // true while any screen is open
ui.GoBack();             // closes the current screen
ui.LastChangedLayer();   // "Settings"
ui.LastChangedState();   // "focused"
```

The other expressions cannot be called from a script. Store what you need in a variable of your own when a trigger runs, or pass it to a function from the event sheet.

### Calling actions

The other actions are methods that start with `_act`. They take plain words for roles, states and animations, not the numbers of the combo items.

```js
ui._actFocusLayer("Main Menu");       // Go to screen "Main Menu" (Open on top)
ui._actShowOverlay("Confirm", 0);     // Show popup "Confirm" for 0 seconds
ui._actHideOverlay("Confirm");        // Hide popup "Confirm"
```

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

- Animations: `"fade"`, `"slideLeft"`, `"slideRight"`, `"slideUp"`, `"slideDown"`, `"scaleDown"`, `"scaleUp"`, `"none"`.
- Easings: `"linear"`, `"easeIn"`, `"easeOut"`, `"easeInOut"`, `"quadraticOut"`, `"quarticOut"`, `"exponentialOut"`, `"circularOut"`, `"backOut"`, `"elasticOut"`, `"bounceOut"`.
- The method names used in older scripts, such as `_actTrackLayer` and `_actShowPopup`, still work.

### Listening to triggers

Use `ui.on(trigger, callback, options)`. It runs right before the trigger in the event sheet.

```js
// One layer
ui.on("OnLayerClosed", () => console.log("The settings closed"), { params: ["Settings"] });

// Any layer
ui.on("OnLayerOpened", () => console.log(ui.LastChangedLayer(), "opened"));

// Only the first time
ui.on("OnLayerOpened", () => startTutorial(), { params: ["Main Menu"], once: true });

// Stop listening: pass the same function again
function onOpened() { /* ... */ }
ui.on("OnLayerOpened", onOpened);
ui.off("OnLayerOpened", onOpened);
```

| In the event sheet | In a script |
|---|---|
| On opening | `"OnLayerOpening"` |
| On opened | `"OnLayerOpened"` |
| On closing | `"OnLayerClosing"` |
| On closed | `"OnLayerClosed"` |
| On state changed | `"OnLayerStateChanged"` |

`addEventListener` does not receive these triggers. UIDirector stays the same object on every layout, so add each listener once when the project starts, not at the start of every layout.

### Several layers

Screens are found by name, so a list and a loop set up as many as you like:

```js
for (const name of ["Audio", "Video", "Controls"]) {
  ui._actSetUpLayer(name, "normal", null, "tab");
}
ui._actSetTagAnimation("tab", "slideRight", 300, "easeOut", true);
```

### Complete example

```js
runOnStartup(async (runtime) => {
  runtime.addEventListener("afterprojectstart", () => startUi(runtime));
});

function startUi(runtime) {
  const ui = runtime.objects.UIDirector.getFirstInstance();
  let answer = "cancel";

  ui._actSetUpLayer("Main Menu", "normal", null, "");
  ui._actSetUpLayer("Settings", "normal", "slideLeft", "");
  ui._actSetUpLayer("Confirm", "popup", "scaleUp", "");
  ui._actFocusLayer("Main Menu");

  // Called by the buttons on the popup, with "yes" or "no"
  globalThis.answerQuestion = (value) => {
    answer = value;
    ui._actHideOverlay("Confirm");
  };

  ui.on("OnLayerOpening", () => { answer = "cancel"; }, { params: ["Confirm"] });
  ui.on("OnLayerClosed", () => {
    if (answer === "yes") runtime.goToLayout("Title");
  }, { params: ["Confirm"] });
}
```

---

## 25. Tips and Common Mistakes

- **Nothing happens? Look at the browser console (F12).** UIDirector warns when a layer does not exist, is not set up yet or has the wrong role. Turn on **Debug Mode** for more detail.
- **Layer names must match exactly.** `"Main Menu"` and `"main menu"` are different layers. Keep every name unique inside the container.
- **The layer must be inside the container layer**, or the **UI Container Layer** property must be blank.
- **Set up first, change later.** `Set animation`, `Set layer data` and the other layer actions need a layer that is already set up.
- **Do not fight over a layer.** The System actions *Set layer visible* and *Move layer* are undone by the next screen change.
- **Go back to it needs an open screen.** That mode only returns to a screen that is already in the back history. To open a screen for the first time use *Open on top*.
- **Set visible is for HUDs.** It does not touch the back history. For screens use `Go to screen` and `Go back`, for popups `Show popup` and `Hide popup`.
- **A tooltip that blocks clicks is a popup.** Set the layer up as a Tooltip at the start of the layout.
- **Slides are named after the side they come from.** *Slide Up* comes from the top edge, *Slide Down* from the bottom edge.
- **An anchored object does not slide with the layer** unless **Anchored Objects** is *Move with layer*. See [section 14](#14-anchored-objects).

The most common fix is one event at the start of the layout:

```
Event: System -> On start of layout
  Action: UIDirector -> Set up layer "Hint" as Tooltip
  // Without this, Show popup would treat it as a popup that blocks clicks
```

---

## 26. Upgrading from 1.3 or Earlier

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
