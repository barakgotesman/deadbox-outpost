---
name: Deadbox Outpost
description: Dark-ink arcade UI, built like crates and hazard tape, framing a bright blocky top-down zombie world.
colors:
  ink-950: "#0a0d0a"
  ink-900: "#12170f"
  ink-800: "#1a2116"
  ink-700: "#2c3627"
  bone: "#f4efe2"
  bone-dim: "#b9b39f"
  hazard: "#ffc61a"
  hazard-dim: "#c99600"
  blood: "#e5322d"
  ember: "#ff7a1a"
  lime: "#a3e635"
typography:
  display:
    fontFamily: "Bungee, Arial Black, Impact, sans-serif"
    fontSize: "6rem"
    fontWeight: 400
    lineHeight: 0.9
    letterSpacing: "0em"
  headline:
    fontFamily: "Bungee, Arial Black, Impact, sans-serif"
    fontSize: "3rem"
    fontWeight: 400
    lineHeight: 1
  label:
    fontFamily: "Bungee, Arial Black, Impact, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    letterSpacing: "0.05em"
  body:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.2
  stat:
    fontFamily: "Barlow Condensed, Arial Narrow, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 800
    letterSpacing: "0.05em"
rounded:
  none: "0px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.hazard}"
    textColor: "{colors.ink-950}"
    typography: "{typography.headline}"
    rounded: "{rounded.none}"
    padding: "12px 40px"
  button-primary-hover:
    backgroundColor: "#ffd750"
  button-secondary:
    backgroundColor: "{colors.ink-900}"
    textColor: "{colors.bone}"
    rounded: "{rounded.none}"
    padding: "8px 24px"
  panel:
    backgroundColor: "{colors.ink-900}"
    textColor: "{colors.bone}"
    rounded: "{rounded.none}"
    padding: "20px"
---

# Design System: Deadbox Outpost

> Companion to `CLAUDE.md`, which owns product scope, architecture and the in-world art. This file owns everything drawn **outside the 3D world**: menus, HUD, overlays, notices, type, motion and tokens. Product truth is in `PRODUCT.md`. Tokens live in `src/styles/index.css`; use the tokens, never raw hex.

## Overview

**Creative North Star: "The Crate Under Siege"**

The world is bright, saturated and chaotic: green grass, red blood, orange explosions. The UI is the opposite, a dark, heavy frame built like supply crates and hazard tape, so the action always wins the eye. Every control looks like a physical block: square, thick-bordered, with a hard shadow that collapses when pressed. Colour is a signal, never decoration.

The menu is the game itself: the real renderer plays a calm scripted fight behind the logo, so the title screen shows exactly the graphics the player will get. The UI never fights the world; it frames it, and it never needs scrolling on a phone held sideways.

**Key Characteristics:**
- Square corners everywhere, 3 px black borders, hard offset shadows with no blur.
- One accent (hazard yellow); red, lime and orange each carry one fixed meaning.
- Heavy display face for titles and big numbers, condensed bold face for everything else.
- Feedback you can feel: score rolls, multiplier punches, panels slam in.
- Fully usable on a landscape phone: two-column layouts, help in an overlay, no scrolling.

## Colors

A near-black green ink ground, warm bone text, and one hazard-yellow accent. Everything else is a signal colour that means one thing.

### Primary
- **Hazard Yellow** (#ffc61a): the one accent. Primary action, score, focus ring, panel titles, the active weapon slot, hazard stripes. Hover lightens to #ffd750.

### Secondary
- **Ember Orange** (#ff7a1a): combo and unlocks only: the multiplier, the combo bar, the unlock callout, "x2 combo" on locked weapons.
- **Blood Red** (#e5322d): damage and danger only: low health, the last fifth of the combo window, "down", "you died", "overrun".
- **Lime** (#a3e635): health and revive progress only.

### Neutral
- **Ink 950** (#0a0d0a): page and screen background, text on yellow.
- **Ink 900** (#12170f): panel fill. **Ink 800** (#1a2116): title bars, rows. **Ink 700** (#2c3627): borders, empty slots, disabled fills.
- **Bone** (#f4efe2): primary text. **Bone Dim** (#b9b39f): secondary text, at least 4.5:1 on Ink 900.
- **Hazard Dim** (#c99600): pressed or secondary yellow.

### Player identity
Owned by `shared/config/render.ts`: Orange (#f08a24), Blue (#3b8fe0), Green (#46c46a), Purple (#b45be0). These are the only colours that identify a player.

### Named Rules
**The One Meaning Rule.** Red is damage, lime is health or revive, orange is combo, yellow is "act here / your score". Never reuse one for decoration.
**The Swatch Rule.** A player colour always appears as a square swatch with the name beside it, never alone: the green player is close to the health lime. Health bars never use a player colour.
**The Word Rule.** State is never colour alone: pair it with "DOWN", "AWAY", "HOST" or a segmented bar.

## Typography

**Display Font:** Bungee (with Arial Black, Impact fallback), self-hosted.
**Body Font:** Barlow Condensed 600 / 800 (with Arial Narrow fallback), self-hosted, tabular numerals.

**Character:** Bungee is signage lettering, blocky like the world and loud enough for a logo and a score. Barlow Condensed is dense and legible at small HUD sizes, and its tabular digits keep rolling numbers from jittering.

### Hierarchy
- **Display** (Bungee, clamp up to 6rem, 0.9): the logo only.
- **Headline** (Bungee, 2-3rem, 1): screen titles, the score (clamp 1.75-3rem), game over.
- **Label** (Bungee, 0.875rem, 0.05em, uppercase): panel titles, buttons, slot keys.
- **Body** (Barlow Condensed 600, 1.125rem, 1.2): sentences, help, notices.
- **Stat** (Barlow Condensed 800, 1.25rem, 0.05em, uppercase): HUD captions, scoreboard, ammo.

### Named Rules
**The Outline Rule.** Text drawn over the 3D world gets a hard 2 px black outline (`.text-outline`), never relying on contrast with the grass.
**The Case Rule.** Buttons, titles and callouts are uppercase; any sentence longer than four words is sentence case.

## Layout

Fixed to the edges, centre clear. In game: score, multiplier and combo window top-right; pause and fullscreen top-left, co-op scoreboard under them; weapon slots bottom-centre; the player's weapon and health label follows the character. Spacing steps are 4 px. Body measure stays under about 65 characters.

**Landscape phone (the `short:` variant, height up to 520 px) is a first-class target.** Every screen fits with no scrolling: the title puts the logo on the left and buttons on the right; the host/join form and the lobby go two columns; help opens as an overlay; game over and pause tighten their padding. Touch uses a single swipeable weapon chip instead of the four-slot bar.

**Screens:** Title (live game backdrop, one dominant Play, a smaller co-op row, How to play overlay), Open/Join form, Lobby (four seats, room code, join links, Start for the host), Pause, Game over ("You died" solo, "Overrun" co-op, ranked table), Rotate prompt, and in-game notices (host away, reconnecting, you are down, unlock callout).

## Elevation & Depth

Flat blocks with hard offset shadows; no blur, no glow, no glass. Depth is a crate sitting on a surface.

### Shadow Vocabulary
- **Crate** (`box-shadow: 0 4px 0 #000`): panels and secondary buttons.
- **Crate large** (`box-shadow: 0 6px 0 #000`): the primary button, overlays, the active weapon slot.
- **Crate pressed** (`box-shadow: 0 1px 0 #000`): a pressed button, which also moves down 3 px.
- **Text outline** (2 px black, 8 directions): text over the world.
- **Screen-edge vignette** (`inset 0 0 140px rgba(229,50,45,0.75)`): the low-health pulse.

### Named Rules
**The Hard Shadow Rule.** If a shadow has blur, it is wrong. The one exception is the soft backdrop blur behind pause and connection overlays, so the paused scene stays readable.

## Shapes

Radius is 0 everywhere. Borders are 3 px solid black; the primary or focused element uses a 3 px hazard border or outline. The **hazard stripe** (45 degree yellow and ink) is reserved for system states: paused, reconnecting, host away, disconnected. Snap to the pixel grid; avoid fractional border sizes.

## Components

### Buttons
- **Shape:** square (0 px), 3 px black border, no wrap.
- **Primary:** Hazard Yellow fill, Ink 950 text, Bungee, 12 px by 40 px, large crate shadow. One per screen.
- **Secondary:** Ink 900 fill, Bone text, Ink 700 border, 8 px by 24 px; hover turns the border yellow.
- **Quiet:** translucent ink fill, Bone text, no shadow.
- **Press / focus / disabled:** press moves down 3 px and collapses the shadow (100 ms); focus shows a 3 px hazard outline offset 3 px (bone on the primary); disabled is Ink 800 with dim text and no shadow.

### Panels
Ink 900 fill, 3 px black border, large crate shadow. Optional title bar (Ink 800, Bungee yellow) and a hazard-stripe top edge for system states. They slam in over about 160 ms.

### Notices
A striped panel with a spinner for waiting states: a title line (what is happening) and a detail line (what to expect). `role="alert"` for blocking states, `role="status"` otherwise.

### HUD
- **Score:** 8-digit Bungee, rolls to its new value in 250 ms by writing the DOM directly (no React re-renders).
- **Multiplier:** `xN` in Ember; punches from 1.5x to 1x in 180 ms each time it grows.
- **Combo window:** ten segments, Ember, turning Blood in the last fifth.
- **Weapon slot:** key, gun image, ammo; active slot lifts and takes a hazard border; locked slots show a silhouette and "x2 combo".
- **Player label:** weapon, ammo and a 2-border health bar above the character.
- **Scoreboard (co-op):** swatch, name, score, health bar or the word DOWN / LEFT.

### Inputs
Ink 950 fill, 3 px black border, Barlow 2xl bold; focus shifts the border to hazard. The caret and text selection are hazard-coloured.

### Motion
Press 100 ms, overlay slam 160 ms, score roll 250 ms, multiplier punch 180 ms, low-health pulse 900 ms loop. Only transform and opacity animate. `prefers-reduced-motion` disables slam, punch, pulse and the title-horde drift and makes the score roll instant.

## Do's and Don'ts

### Do:
- **Do** use the tokens in `src/styles/index.css`; one hazard-yellow primary per screen.
- **Do** give every state a word as well as a colour, and every control a visible 3 px focus outline.
- **Do** keep every screen scroll-free on a 568 x 320 landscape phone.
- **Do** keep the title backdrop calm: camera shake off, few enemies, no minigun.
- **Do** record any new font or asset in `docs/assets.md`.

### Don't:
- **Don't** use rounded corners, blurred shadows, gradients as decoration, glow or glass.
- **Don't** use red, lime or orange for anything but damage, health and combo.
- **Don't** put a player colour in a health bar, or show it without a name.
- **Don't** reproduce the reference game's title art, logo, HUD or type. `imagesRefs/` informs scale only.
- **Don't** push per-frame data through React state; animate HUD values inside the component.
- **Don't** add inline help, long paragraphs or scrolling to the title or lobby.

## Open decisions

| Decision | Status |
|---|---|
| UI tone | Dark-ink arcade around a bright world is provisional; confirm or switch to a brighter cartoon UI |
| Combo callout wording and milestones | Not decided; pair with the combo thresholds in `shared/config` |
| Logo artwork | The type-only logo is in use; custom lettering is optional polish |
| Fonts | Bungee and Barlow Condensed are chosen; revisit only if readability suffers |
