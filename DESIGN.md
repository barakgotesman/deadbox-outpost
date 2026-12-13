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

<!-- impeccable:design-map -->
Name: Deadbox Outpost
Colors: ink-950 #0a0d0a, ink-900 #12170f, ink-800 #1a2116, ink-700 #2c3627, bone #f4efe2, bone-dim #b9b39f, hazard #ffc61a, hazard-dim #c99600, blood #e5322d, ember #ff7a1a, lime #a3e635
Fonts: Bungee (display, headline, label); Barlow Condensed (body, stat)
Spacing: xs 4px, sm 8px, md 16px, lg 24px
Radius: none 0px
North Star: "The Crate Under Siege"
Rules:
- The One Meaning Rule. Red is damage, lime is health or revive, orange is combo, yellow is "act here / your score".
- The Swatch Rule. A player colour always appears as a square swatch with the name beside it, never alone: the green player is close to the health lime.
- The Word Rule. State is never colour alone: pair it with "DOWN", "AWAY", "HOST" or a segmented bar.
- The Outline Rule. Text drawn over the 3D world gets a hard 2 px black outline (`.text-outline`), never relying on contrast with the grass.
- The Case Rule. Buttons, titles and callouts are uppercase; any sentence longer than four words is sentence case.
- The Hard Shadow Rule. If a shadow has blur, it is wrong.
Elevation:
- Crate: 0 4px 0 #000
- Crate large: 0 6px 0 #000
- Crate pressed: 0 1px 0 #000
- Text outline (2 px black, 8 directions): text over the world.
- Screen-edge vignette: inset 0 0 140px rgba(229,50,45,0.75)
Don't:
- Don't use rounded corners, blurred shadows, gradients as decoration, glow or glass.
- Don't use red, lime or orange for anything but damage, health and combo.
- Don't put a player colour in a health bar, or show it without a name.
- Don't reproduce the reference game's title art, logo, HUD or type.
- Don't push per-frame data through React state; animate HUD values inside the component.
- Don't add inline help, long paragraphs or scrolling to the title or lobby.
Do:
- Do use the tokens in `src/styles/index.css`; one hazard-yellow primary per screen.
- Do give every state a word as well as a colour, and every control a visible 3 px focus outline.
- Do keep every screen scroll-free on a 568 x 320 landscape phone.
- Do keep the title backdrop calm: camera shake off, few enemies, no minigun.
- Do record any new font or asset in `docs/assets.md`.
Map: CLAUDE.md
Map: PRODUCT.md
Map: src/styles/index.css
Map: shared/config/render.ts
Map: docs/assets.md
Map: imagesRefs/
Map: shared/config
Full: .impeccable/design-full.md (read a section when you need its detail)
