---
name: "PAMALI — Desa Tanpa Nama"
description: "A rain-soaked village, cut lettering and quiet controls for first-person horror."
colors:
  blood: "#c54837"
  marker: "#cf4938"
  choice: "#832c22"
  choice-hover: "#a53729"
  choice-text: "#fff0d6"
  ember: "#ed9a71"
  brass: "#debd87"
  player: "#e6c784"
  teammate: "#92c3b5"
  down: "#db523e"
  voice-live: "#426450"
  road-fog: "#38515b"
  house-fog: "#344854"
  night: "#080d0f"
  paper: "#e9e3d6"
  dim: "#babbb0"
  line: "#b3b9a332"
  menu-idle: "#c2c1b8"
  menu-active: "#fff4df"
  panel-text: "#dcd9d0"
  field-ink: "#0d1516e3"
  field-text: "#e8dfd0"
  tile-ink: "#9894840b"
  tile-text: "#e5e1d4"
  inline-text: "#d4d3c9"
  icon: "#c5c9c0"
  touch: "#070d0f63"
  key-ink: "#07101270"
  key-text: "#ece8da"
typography:
  menu:
    fontFamily: 'Georgia, "Times New Roman", serif'
    fontSize: "clamp(18px, min(1.73vw, 3vh), 32px)"
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: ".074em"
  headline:
    fontFamily: 'Georgia, "Times New Roman", serif'
    fontSize: "clamp(30px, 4.62vh, 53px)"
    fontWeight: 400
    lineHeight: 1.13
    letterSpacing: ".025em"
  title:
    fontFamily: 'Georgia, "Times New Roman", serif'
    fontSize: "22px"
    fontWeight: 400
    lineHeight: 1.22
    letterSpacing: ".046em"
  place:
    fontFamily: 'Georgia, "Times New Roman", serif'
    fontSize: "clamp(21px, 3vh, 36px)"
    fontWeight: 400
    lineHeight: 1.25
    letterSpacing: ".035em"
  action:
    fontFamily: 'Georgia, "Times New Roman", serif'
    fontSize: "17px"
    fontWeight: 400
    letterSpacing: ".048em"
  body:
    fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif'
    fontSize: "clamp(14px, 1.9vh, 17px)"
    fontWeight: 400
    lineHeight: 1.58
  field:
    fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif'
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.58
    letterSpacing: ".035em"
  hud:
    fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif'
    fontSize: "clamp(13px, 1.76vh, 18px)"
    fontWeight: 400
    lineHeight: 1.35
  key:
    fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif'
    fontSize: ".87em"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: ".02em"
rounded:
  field: "1px"
  key: "3px"
  circle: "50%"
spacing:
  tight: "6px"
  compact: "8px"
  control: "12px"
  header: "16px"
  fork: "24px"
components:
  menu-choice:
    textColor: "{colors.menu-idle}"
    typography: "{typography.menu}"
  menu-choice-active:
    textColor: "{colors.menu-active}"
    padding: "0 2em 0 46px"
  button-primary:
    backgroundColor: "{colors.choice}"
    textColor: "{colors.choice-text}"
    typography: "{typography.action}"
    padding: ".64em 1.69em"
  button-primary-hover:
    backgroundColor: "{colors.choice-hover}"
  button-tile:
    backgroundColor: "{colors.tile-ink}"
    textColor: "{colors.tile-text}"
    typography: "{typography.body}"
    padding: ".71em 1.13em"
  button-inline:
    textColor: "{colors.inline-text}"
    padding: ".4em 0"
  button-icon:
    textColor: "{colors.icon}"
    width: "42px"
    height: "42px"
  text-input:
    backgroundColor: "{colors.field-ink}"
    textColor: "{colors.field-text}"
    typography: "{typography.field}"
    rounded: "{rounded.field}"
    padding: "10px 11px"
    width: "100%"
  slider-thumb:
    backgroundColor: "{colors.brass}"
    width: "11px"
    height: "11px"
  keycap:
    backgroundColor: "{colors.key-ink}"
    textColor: "{colors.key-text}"
    typography: "{typography.key}"
    rounded: "{rounded.key}"
    padding: ".28em .42em"
  button-talk:
    width: "100%"
    padding: ".71em 1.13em"
    backgroundColor: "{colors.tile-ink}"
    textColor: "{colors.tile-text}"
  button-talk-active:
    backgroundColor: "{colors.voice-live}"
  button-touch:
    width: "48px"
    height: "48px"
    rounded: "{rounded.circle}"
    backgroundColor: "{colors.touch}"
    textColor: "{colors.paper}"
  button-touch-use:
    width: "60px"
    height: "60px"
    rounded: "{rounded.circle}"
---

# Design System: PAMALI — Desa Tanpa Nama

## Overview

**Creative North Star: "The village gate in the rain"**

Desa Sukamaju is visible before the player moves. Fog softens the road beyond the gate. Two lamps pick out the wet wood and paving. The interface takes its colors from those lights, the old lettering overhead and a red thread tied into a seal.

Keep the way ahead visible. A player can glance at a place name or the dashboard without losing sight of the road. When the player stops to study a clue, soften the village behind the text. Even with the journal open, the player can see where the lamps are.

**Key Characteristics:**

- Procedural scenery, weather and carved lettering.
- Cool mist around small pools of lamplight.
- A red diamond that moves with the menu selection.
- Fine rules, square controls and a clear line of sight.

## Colors

### Primary

Thread red traces the loading line. A brighter seal marks the current menu choice. Use the deeper red fill for a dialog’s main action, with a lighter red on hover and ivory lettering throughout.

### Secondary

Ember marks keyboard focus. Brass picks out a slider thumb. Gold identifies the player on the village map, where a small triangular pointer shows facing direction.

### Tertiary

Jade marks teammates. Injury red takes precedence for anyone down. In the lobby, a held microphone button turns green while the player speaks.

### Neutral

Road and house mist are the renderer’s starting colors before lightning and atmospheric shading. Night fills the canvas during startup. Warm paper and faded paper distinguish instructions from supporting detail. Use translucent ink behind fields, keys and touch targets. Thin gray rules divide rows without closing them in.

**The Selection Rule.** Pair the change from gray to ivory with a diamond, an indent and a fading underline so the selected line remains recognizable without color.

## Typography

The PAMALI wordmark is a drawing. Six letter contours are filled on a canvas (1740 × 510), weathered with seeded noise and scored with vertical cuts. Preserve its proportions. Set the village subtitle in widely spaced serif capitals (.33em tracking).

Georgia carries menu choices, place names, dialog headings and the main action. Trebuchet MS carries instructions, compact labels and gameplay text. Use the smaller serif section title inside a dialog and italic serif for a note or quotation. Use tabular figures for changing values and key hints.

**The Lettering Rule.** Keep the cuts and stains in the wordmark. Set instructions and names in clean type. Let players select and copy the room code.

## Layout

The viewport holds the scene, weather, lens shading and interface in separate layers. On a wide screen the menu sits on the shaded left edge. On portrait screens up to 760px wide it moves to the lower part of the scene, leaving the gate visible above. Short landscape screens up to 575px high tighten the menu rhythm.

Center dialogs within the viewport. A single column fits a form (up to 500px). The field journal spans two equal columns (up to 864px) with the map first. Stack them at 700px and below and limit the map height to 38vh. Scroll the body inside the dialog so its heading and close control stay in view.

Place the task at upper left and the journal shortcut opposite it. Keep the task brief (up to 34ch). On foot, put vitals at lower left and group status at lower right. Lift both above touch controls. With a fine pointer and a wide view (at least 970px and 3∶2), split driving controls around the instrument cluster.

## Elevation & Depth

The scene supplies depth through fog, overlapping silhouettes and reflected light. A directional gradient darkens the menu side. Small text shadows keep the heads-up display legible over rain. A radial wash and backdrop blur (6px) let the player read a dialog while the village remains visible. The spirit viewer removes that blur so details stay sharp.

**The Sightline Rule.** Keep persistent information at the edges. Reserve the center for aim, nearby interactions and temporary cues.

## Shapes

Thin rules and square corners define actions and lists. Fields have a barely softened edge. Keycaps are more rounded. The seal, slider thumb and interaction marks share a diamond silhouette. Touch actions, the stick and the aiming point are circles. Draw icons with rounded joins and line caps on a square grid (24 × 24).

## Components

### Menu

Pointer entry, focus and arrow keys move the same marker. It slides into view as the selected label shifts right. The sound and fullscreen buttons stay at the foot of the screen. Use a short color change for their hover and focus states.

### Dialog actions

Use a filled button for the main action, an outlined tile for an alternative or puzzle choice and a plain text action for returning. Keep the buttons tall enough for a tap (45px minimum for the main button, 46px for tiles). Other than the menu’s own selection treatment, keyboard focus uses an ember outline (1px with a 5px offset). Disabled buttons fade to 44% opacity.

### Fields and voice

Pair a left label with a dark field on the right. Space a five-character room code generously and show it in uppercase. Give range inputs a narrow track, a diamond thumb and a right-aligned value. The lobby pairs each name with microphone state, role and, for other players, a mute control. Put voice errors beside the controls.

### Journal and gameplay

Draw the village map in SVG with a dashed road, outlined buildings and labeled landmarks. Pair each repair with its location and a clue. A check and a crossed-out name mark a recovered part. During play, show prompts below the aiming point and use a thin progress bar for held actions. On touch screens put the stick on the left and the larger hand button on the right.

### Motion

Dialogs enter with a short rise and blur that clears as the text settles. Place names use a slower entrance. Honor reduced motion by removing CSS animations and transitions. The separate game setting reduces flashes and camera shake.

## Do's and Don'ts

### Do

- Do draw scenery, spirits and the title in code.
- Do keep the road and instrument needles visible between driving controls.
- Do reinforce important state changes with a symbol, text or a change of position.

### Don't

- Don't package reference photographs as game artwork.
- Don't apply weathering to form values, dialogue captions or instructions.
- Don't place a transient message over a puzzle control or dialog heading.
