# Design system

One specification for the JIIT alumni directories: the spacing, type, grid, breakpoint, radius, shadow, motion, focus and control rules the site is built to, with the numbers written down.

If a value on the site is not in this document and not in the token block at the top of `assets/css/main.css`, it is a bug. The exceptions that are allowed, and why, are listed in [§14](#14-exceptions-one-off-values-that-stay).

This document is for anyone changing a layout, a partial or a component. It is also the answer to "why is this 16px and not 14px".

## 1. Where the rules came from

Six published design systems were read for this specification, and each contributed the part it is actually best at. Every number below can be traced to one of these pages.

| System | Page read | What was taken |
|---|---|---|
| Apple Human Interface Guidelines | [Layout](https://developer.apple.com/design/human-interface-guidelines/layout), [Typography](https://developer.apple.com/design/human-interface-guidelines/typography), [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility) | The type steps and their leading, the 44×44 pt control size, the 4.5:1 contrast floor, the 17 pt default and 11 pt minimum text size, Dynamic Type behaviour, Reduce Motion behaviour, size-class thinking, "use consistent spacing" and "align elements" layout rules |
| Google Material Design 3 | [Breakpoints](https://m3.material.io/foundations/layout/applying-layout/window-size-classes), [Type scale tokens](https://m3.material.io/styles/typography/type-scale-tokens) | The five breakpoints (compact < 600, medium 600–839, expanded 840–1199, large 1200–1599, extra-large ≥ 1600 dp) and its own advice that a product should use a reduced set of about five type styles rather than all fifteen |
| Microsoft Fluent 2 | [Layout](https://fluent2.microsoft.design/layout) | The 4px base spacing ramp, as a whole; the 12-column column-grid model with gutters as multiples of the base unit; 44×44 (iOS, web) and 48×48 (Android) minimum touch targets; responsive spacing that changes with the size of the surface |
| IBM Carbon | [Spacing](https://carbondesignsystem.com/elements/spacing/overview/), [2x Grid](https://carbondesignsystem.com/elements/2x-grid/overview/), [Type sets](https://carbondesignsystem.com/elements/typography/type-sets/) | The spacing tokens above 56px (64, 80, 96), the 8px mini unit as the rhythm behind the scale, 16px page padding, the breakpoint set 320/672/1056/1312/1584 with fixed margins, and the rule that type sits on the same rhythm as spacing |
| Atlassian Design System | [Spacing](https://atlassian.design/foundations/spacing/), [Typography](https://atlassian.design/foundations/typography/) | The 8px base unit and its confirmation that the scale should be a *limited* set of values; the small/medium/large grouping of the scale (0–8px for dense UI, 12–24px for normal UI, 32–80px for layout); heading and body pairs with their line heights |
| Ant Design | [Layout](https://ant.design/docs/spec/layout), [Font](https://ant.design/docs/spec/font), [Grid](https://ant.design/components/grid) | The 24-column grid idea and its gutter rule `16 + 8n`; its breakpoints (576/768/992/1200/1600) as a cross-check; the "keep 3 to 5 type sizes in one system, be restrained" rule; proximity as the way to group |

Apple wins every question of usability and accessibility: target sizes, contrast, minimum text size, text scaling, motion and focus. The other five win the arithmetic, because Apple publishes no spacing ramp and no breakpoint table for the web.

## 2. The system in one table

| Decision | Value |
|---|---|
| Spacing base unit | 4px, with the 8px rhythm on every step from 8px up |
| Spacing scale | 0, 2, 4, 6, 8, 10, 12, 16, 20, 24, 28, 32, 36, 40, 48, 52, 56, 64, 80, 96 |
| Type steps in use | 12, 15, 17, 20, 28, plus two fluid display sizes (34–54 and 40–66) |
| Content width | 1072px; 1360px from 1024px up |
| Page gutter | 16px at every width |
| Breakpoints | 480, 640, 760, 1024, 1360 (plus two container-query steps, 460 and 660) |
| Radius | 4px, 8px, 12px, pill, circle |
| Shadow | four levels, listed in §7 |
| Motion | 120ms for a press, 160ms for an overlay, and nothing at all under `prefers-reduced-motion: reduce` |
| Focus ring | 2px solid accent, 2px offset, 2px inset inside menus |
| Control height | 44px minimum; 48px for full-width menu rows |
| Smallest text | 12px; 11px only on the map's pin labels |
| Text contrast | 4.5:1 for text up to 17px, 3:1 above it |
| Reflow | no horizontal scrolling at 320px, and no fixed widths that assume more |

## 3. Spacing

### 3.1 The scale

One scale, 4px base, eight-pixel rhythm from 16px up. It is Fluent 2's global ramp taken whole, extended at the top with Carbon's larger tokens because Fluent's ramp stops at 56px and section spacing needs more.

| Token | Value | Use |
|---|---|---|
| `--sp-0` | 0 | resets |
| `--sp-2` | 2px | optical only: a nudge that aligns an icon or a dot, never layout |
| `--sp-4` | 4px | inset inside a chip, a badge, a dot's ring |
| `--sp-6` | 6px | gap between an icon and its word, between stacked lines in a tight block |
| `--sp-8` | 8px | gap inside a control row, between a name and its metadata, list item inner gap |
| `--sp-10` | 10px | gap in a dense row, between a control and its neighbour |
| `--sp-12` | 12px | padding inside a card or a row, gap between controls |
| `--sp-16` | 16px | page gutter, padding inside a panel, gap between a card's parts |
| `--sp-20` | 20px | padding inside a wide card, gap between sections of a panel |
| `--sp-24` | 24px | gap between blocks on a page, card padding at wide sizes |
| `--sp-28` | 28px | page header padding, footer padding |
| `--sp-32` | 32px | gap between major page sections |
| `--sp-36` | 36px | space above a section heading |
| `--sp-40` | 40px | gap between large page regions |
| `--sp-48` | 48px | minimum height of a full-width menu row; large vertical gap |
| `--sp-52` | 52px | the full-screen map's top offset, where a heading and a control share a corner |
| `--sp-56` | 56px | space above the footer |
| `--sp-64` | 64px | display-size separation on the home page |
| `--sp-80` | 80px | the largest separation the site uses |
| `--sp-96` | 96px | reserved; not currently used |

### 3.2 Rules

1. Every margin, padding, gap and inset that lays out content uses a token. No exceptions in the file.
2. A value between two steps rounds to the nearer one. On a tie it rounds down: 14px becomes 12px, not 16px. Rounding down is the safe direction at 320px.
3. **Hit areas are not spacing.** A negative inset that grows a small control's tap target (`inset: -9px -12px`) is a target adjustment, not layout, and stays as pixels where the control needs its own numbers. They are listed in §14.
4. **Hairlines are borders, not spacing.** 1px borders, 2px focus rings and 2px underline offsets are not part of the scale.
5. Proximity groups: a gap of 8px or less reads as "same group"; 16px or more reads as "new group". That is Ant Design's proximity rule and it is the reason the list row keeps 8px between a name and its branch and 16px between rows.
6. Spacing may change at a breakpoint, but only by whole steps. Carbon allows jumping a step at a breakpoint; it does not allow a new value.

## 4. Type

### 4.1 The steps

Five text steps and two display sizes. Apple's Dynamic Type sizes (the Large, default column) are the source; the site uses five of them, which is what Material 3 recommends for a product and what Ant Design calls being restrained.

| Token | Size | Line height | Apple style | Where |
|---|---|---|---|---|
| `--fs-caption` | 12px | 1.45 (16px) | Caption 1 (12/16) | branch, role, place, dates, chips, legends, footers, helper text |
| `--fs-body` | 15px | 1.55 (23px) | Subhead (15/20) | running text, row names, buttons, controls, nav |
| `--fs-small` | 17px | 1.4 (24px) | Body (17/22) | a tile's title, a full-screen map heading, the one larger text on a page |
| `--fs-section` | 20px | 1.2 (25px) | Title 3 (20/25) | section headings, a career heading, the closing button in a lightbox |
| `--fs-title` | 28px | 1.15 (34px) | Title 1 (28/34) | page titles (`h1`), the year tile, a stat's number |
| `--fs-name` | clamp(34px, 5vw, 54px) | 1.1 | Large Title (34) fluid | a person's name on their own page |
| `--fs-hero` | clamp(40px, 7vw, 66px) | 1.1 | Large Title × 1.2, fluid | the home page's one display line |

The two display sizes are the only sizes above Apple's largest text style. They are a 1.2 modular step from Large Title (34 → 41, and the site's fluid range runs 40 to 66 so the hero stays exactly 1.2× the name at both ends: 40/34 and 66/54). Nothing else may be larger than 28px.

### 4.2 Rules

1. At most five text sizes on one screen. If a sixth is needed, one of the five is wrong.
2. No size may be used once. A size that appears on a single element is either the wrong size or the element needs the one beside it. (The map's 11px pin label is the documented exception, §14.)
3. Captions are the floor. Nothing in running text is smaller than 12px.
4. Uppercase labels carry 0.12em letter-spacing; display type carries -0.015em. Tracking is never invented per component.
5. Body prose is 1.55 line-height. UI text that is one line takes the Apple leading in the table above.
6. Numbers that sit in columns or compare vertically (dates, tenures, counts, table cells) use `font-variant-numeric: tabular-nums`.
7. Two families only: Inter for text, Lora for display. Nothing else is loaded, and no component names a family directly: it asks for `--font-text` or `--font-display`.
8. Text never sits below 16px in a field a phone can focus, because iOS zooms the page under that.

## 5. Grid and containers

The site is a reading site with lists, not a dashboard, so the grid is a content measure plus fractional columns, not a 24-column framework. (Ant's 24 columns and Fluent's 12 are the mental model; CONTRIBUTING.md forbids adding a framework to do it.)

| Thing | Value |
|---|---|
| Content width | 1072px, centred, 16px gutter each side |
| Wide content width | 1360px from 1024px up |
| Prose measure | 62ch (the About page); a lede is capped at 34em |
| Split layout (map beside list) | `minmax(0, 2fr) minmax(0, 3fr)`, 32px column gap, from 1024px |
| List columns | 1 column below a 460px container, 2 columns from 460px, 4 columns (the table) from 660px |
| Table column widths | 1.62fr / 1.18fr / 1fr / 100px, 14px gap |
| Card grid (stats) | 3 equal columns, 12px gap; 1 column under 760px |
| Gutters | all gutters are multiples of the 4px base, per Fluent |
| Page padding | 16px at every width (Carbon's fixed 16px padding), never a percentage |

The list's two thresholds are **container** queries, not viewport queries: the list is measured where it sits, so the same list inside a narrower column stacks at the same width it would on a phone. That is the one place where a component's breakpoint is not the viewport's.

## 6. Breakpoints

| Name | Range | What changes |
|---|---|---|
| `xs` | 0–479px | one column everywhere; letter keys and map controls are 44px; the map's panel drops its headings; rows become the phone list |
| `sm` | 480–639px | nothing structural; the career timeline's gaps tighten |
| `sm2` | 640px and below | the person header is compact: 56px photo, 8px photo radius, 16px padding, name at 28px |
| `md` | 760–1023px | the wide list (4 columns), the events two-column layout, the map's full panel |
| `lg` | 1024–1359px | the 1360px container, the map sticky beside the list, the review header's two columns |
| `xl` | 1360px and up | the container stops growing |
| container | 460px, 660px | the list switches from 1 to 2 to 4 columns |

Rules:

1. Breakpoints come from this table only. A new media query at a number not in it is a bug, with one exception: a height query for a phone held sideways (`min-width: 760px and max-height: 560px`), which is a different axis.
2. 640px and 760px are load-bearing and are not to be moved: the profile header's compact form and the wide list both switch there, and the browser tests assert both.
3. A breakpoint changes layout, not content. Nothing is hidden at a width that changes what the page says, except where the same information is already on the page in another form (the map's legend on a phone, the branch short code in a row).
4. The site reflows to 320px with no horizontal scrolling and no clipped controls. That is tested at 320, 360 and 390.

## 7. Radius, border, shadow

| Token | Value | Use |
|---|---|---|
| `--r-sm` | 4px | a badge, a letter key, a small tag |
| `--r-md` | 8px | a control, an input, a button, a row photo, a panel |
| `--r-lg` | 12px | a card, a list, a map block, the person header |
| `--r-pill` | 999px | a chip, a status pill, a filter |
| `--r-round` | 50% | a dot, an avatar disc, a close button |
| `--r-photo-narrow` | 8px | the person photo below 640px |

Borders: 1px, `--hairline` for a divider, `--control-line` for the edge of something you can press. A control's edge must be visible as an edge without relying on its label (3.4:1 against the page and against a surface, which is what `--control-line` is chosen for).

Shadow is four levels and nothing else:

| Token | Value | Use |
|---|---|---|
| `--shadow-pick` | `0 2px 8px rgba(28,26,23,.06)` | a small floating chip over the map |
| `--shadow-menu` | `0 6px 18px rgba(28,26,23,.08)` | a dropdown or menu panel |
| `--shadow-card` | `0 14px 38px rgba(28,26,23,.18)` | a card that floats over content |
| `--shadow-photo` | `0 18px 60px rgba(0,0,0,.45)` | the photo lightbox |

Dark mode changes the shadow's alpha, never its geometry, so a card does not move when the scheme changes.

## 8. Motion

| Token | Value | Use |
|---|---|---|
| `--press-duration` | 120ms | colour and border changes on press and hover |
| `--motion-overlay` | 160ms | the lightbox's fade and pop |
| `--ease-out` | `ease-out` | the overlay's entrance |

Rules:

1. A press changes colour, never position. Nothing moves under a finger.
2. Only three properties animate: `background-color`, `border-color`, `color`. No layout property is ever transitioned.
3. Under `prefers-reduced-motion: reduce` every transition duration is 0s and no animation runs. This is asserted by a test: the menu button's `transition-duration` must compute to `0s` when reduced motion is on, and `0.12s, 0.12s, 0.12s` when it is off.
4. Under reduced motion the interface still shows every state change, because state is colour, not motion.
5. No parallax, no auto-playing motion, no blinking. Apple's accessibility guidance on Reduce Motion is the rule, and it is why the map's panning is direct manipulation rather than an animation.

## 9. Focus and control states

Every interactive element has the same five states, in this order of precedence:

| State | Treatment |
|---|---|
| rest | surface, 1px `--control-line`, text in `--ink` |
| hover (only under `hover: hover`) | background `--surface-hover`; a border, where there is one, goes to `--accent` |
| pressed (`:active`, or `.is-touch-pressed` from the touch handler) | background `--surface-hover`, and the transition duration drops to 0 so the colour lands immediately |
| focus-visible | `outline: var(--focus-width) solid var(--focus-color)`, offset `var(--focus-offset)`; inside a menu the offset goes negative so the ring stays inside the panel |
| disabled | opacity 0.45, `cursor: default`, no hover change |
| selected (`aria-pressed="true"`, `aria-current`) | filled with `--accent`, text `--on-accent`; in a menu, the accent colour plus a 6px dot |

Rules:

1. A focus ring is never removed. It is only ever moved inside a control that sits against the edge of its container.
2. Focus and hover are independent: a focus ring shows at every pointer type, and reduced motion never removes it.
3. A control that opens something keeps a visible pressed/expanded state (`[aria-expanded="true"]` takes the accent).
4. Colour is never the only signal. The verified mark is a dot *and* a word on a wide screen, and a ring *and* the legend on a phone; a stale record is rust-coloured *and* carries the word.
5. Text contrast is 4.5:1 up to 17px and 3:1 above, in both schemes. `--control-line` is the token that carries the 3:1 edge requirement.

## 10. Tap targets and the text floor

| Rule | Value | Source |
|---|---|---|
| Minimum target | 44×44px, at every width | Apple (iOS 44×44 pt), Fluent (44×44 iOS/web) |
| Full-width menu row | 48px tall | Material/Fluent 48dp |
| Small disc with a grown target | the visual disc may be 26–32px if an invisible `::after` grows the target to 44px | Apple: "spacing between controls is as important as size" |
| Field font size on phones | 16px minimum | iOS zoom floor |
| Smallest text | 12px | Apple's 11pt minimum, rounded up to the scale |

A control that is smaller than 44px without a 44px target is a bug. The list of controls that use the `::after` technique, and the inset each uses, is in §14.

## 11. Components

Each component's numbers, so the same job looks the same everywhere.

**Header.** 8px vertical padding, 16px gutter, brand mark 25px, one menu at every width. The menu button is 44px tall with 12px horizontal padding and `--r-md`. The panel is `min(272px, 100vw - 32px)` wide, 8px padding, 2px between rows, `--r-md`, `--shadow-menu`. A menu row is 48px tall, 12px padding, 15px text, 600 weight, `--r-md`.

**Footer.** 28px vertical padding, 56px above it, caption text in `--ink-3`, brand line at 600 weight.

**Buttons.** 44px minimum height, 17px horizontal padding, `--r-md`, 1px accent border, accent fill, `--on-accent` text, 15px at 600 weight, no wrapping. The ghost variant swaps the fill for transparent and the border for `--control-line`. Disabled is 0.45 opacity.

**Links.** Accent colour, no underline at rest, underline on hover and on press. A link that is the whole row or the whole card inherits `--ink` and gets its underline on hover only.

**Fields.** 44px minimum height, 16px font on phones, 1px `--control-line`, `--r-md`, surface background, 12px horizontal padding. Label above the field at 12px, 600 weight, `--ink-2`. The hover border goes to `--accent`; the focus ring is the standard ring.

**Chips, badges, pills.** 44px tall as a control on a phone, 32px on a wide screen, `--r-pill`, 12px text, 600 weight, 11px horizontal padding, 1px `--control-line`. A badge is a square-cornered tag: `--r-sm`, 4px horizontal padding, uppercase at 12px.

**List row.** One row rhythm at every width, and the row's own horizontal padding is the page's 16px step at every width, so a name lines up with the breadcrumb above the list and the card text beside it. Phone: 16px horizontal and 8px vertical padding, 30px photo, 8px column gap, name 15px, branch/role/place 12px, the row itself is the link. Wide: 4 columns, 16px horizontal and 16px vertical padding, 34px photo, 12px column gap, the same type sizes. Row dividers are 1px `--hairline`; the last row has none. Hover is `--page`; press is `--raised`.

**Person header.** 28px padding, `--r-lg`, `--raised` background. Photo 76px with `--r-lg`; at 640px and below, 56px with `--r-photo-narrow` and 16px padding. Name at `--fs-name` (28px compact), branch and details at 15px. The close button is 44px on a phone, 40px with a 44px target on a wide screen, 10px from the corner.

**Career timeline.** A ruled card: `--r-lg`, 1px `--hairline`, one row per stop, 160px date column then the content, 16px vertical and 20px horizontal padding, 1px dividers. Under 640px the date moves above the content and the padding drops to 13px/16px.

**Map.** The map block is a `--r-lg` card with a 1px hairline. Controls are 44px on a phone and 32px on a wide screen, `--r-md`, `--page` background, `--control-line` border. The zoom and full-screen buttons sit 8px from the corner, 44px apart on touch. A pin's dot is 10px with a 2px ring in the map's water colour; a region pin is an 8px outline. The pin's label is 11px, the one size below the scale (§14). The card is 340px wide (300px in the split layout), `--r-lg`, `--shadow-card`, 12–14px padding, 26px avatar.

**Tables (stats).** 1px hairline card, `--r-md`, 13px/16px cell padding, tabular numerals, a `--raised` header row at 12px, the total row at 600 weight with no bottom border.

**Notices and notes.** `--raised` background, `--r-md`, 14–16px padding, 12px text, `--ink-3`. A warning swaps in the warn tokens and keeps its border.

**Events.** The calendar card and the agenda card share `--r-lg`, 1px hairline, 14px padding (20px from 760px). A day cell is 44px tall and 44px wide minimum; the selected day is filled with `--accent`; today is accent-coloured with an underline. Month controls are 44px.

**Review and edit form.** Fields stack to one column under 760px and go to `auto-fit minmax(180px, 1fr)` above it, 10px gap, labels at 12px. The action bar is sticky, `--raised`, `--r-lg`, 12px/16px padding.

## 12. Accessibility requirements

These are requirements, not suggestions; each one has a check.

1. **Reflow.** No horizontal scrolling at 320, 360 or 390px on the batch page or a person page. Tested.
2. **Text scaling.** Text sizes are in px on the scale, so browser zoom scales everything; layout holds to 200% zoom without clipping (checked at 1440 and 360 in the edit-form test).
3. **Contrast.** 4.5:1 for text up to 17px, 3:1 above it, in both schemes. `--control-line` exists so a control's edge is visible without its label.
4. **Targets.** 44×44px minimum, everywhere, including the small discs that use a grown `::after`.
5. **Focus.** Visible at every pointer type, never removed, and inside a panel it is drawn inside the panel's edge.
6. **Motion.** `prefers-reduced-motion: reduce` stops every transition and animation. Tested.
7. **Colour is never the only carrier.** Verified/stale/current states each carry a word or a shape as well as a colour.
8. **Reading order and semantics.** One `h1` per page, a skip link first in the DOM, `aria-current` on the current nav item and on today's date, `aria-pressed` on toggles.
9. **Nothing depends on hover.** Every hover affordance has a focus and a press equivalent.
10. **Text is never clipped to fit.** A control's label may wrap; a row's long words break (`overflow-wrap: anywhere`) rather than overflow.

## 13. Conflicts, and how each was resolved

**4px versus 8px base.** Fluent builds on 4px, Atlassian and Carbon on 8px. Taking both would be exactly the "mixing conflicting spacing scales" this work exists to stop. Resolved: one 4px ramp, taken from Fluent, whose large steps are already the 8px multiples Atlassian and Carbon use. Carbon's 8px mini unit survives as the *rhythm* rule (every step from 16px up is a multiple of 8), not as a second scale. Fluent's 2/6/10 values are kept because the site genuinely needs them: icon insets and dense row gaps at 4px would either collide or waste a step.

**How many type styles.** Material 3 publishes fifteen (thirty with the emphasized set), Carbon has two sets of nine, Atlassian publishes seven headings plus three body sizes, Ant recommends 3–5, Apple publishes eleven. Resolved: Apple's sizes are the source (it is the primary reference and the only one with published leading for every step), and only five are used, which is Material's own advice for a product and Ant's restraint rule. Carbon's 12px-based scale and Ant's 14px base were rejected because both would move the site's body text off the size it reads best at.

**Breakpoints.** Material says 600/840/1200/1600, Carbon 672/1056/1312/1584, Ant 576/768/992/1200/1600, Fluent publishes none for the web. None of them matches the widths where this site's layout actually breaks. Resolved: the site keeps its own five (480/640/760/1024/1360) and says so here, because two of them (640 and 760) carry layout switches that the tests assert. Material's set was the cross-check that 480–760 covers the phone range, and Ant's 576/768/992 confirmed that no useful switch was missing between them.

**Grid model.** Ant's 24 columns, Fluent's 12, Carbon's 2x. Resolved: the site keeps a content measure with fractional CSS columns and documents the fractions, because a column framework would be a dependency, and CONTRIBUTING.md does not accept one. The 4-column list table is the closest thing to a grid the site has.

**Tap target.** Apple says 44×44, Material and Fluent say 48×48 on Android. Resolved: 44 is the floor everywhere (Apple is primary and the site is a web page first), 48 is used where a row is already that tall (menu rows).

**Where Apple and the rest disagree on spacing.** Apple gives no spacing numbers for the web, only "be consistent" and "align". Resolved: Apple decides usability and accessibility questions (targets, contrast, text floor, motion, focus); the numeric scale comes from the four systems that publish one.

**Dark mode.** Material and Carbon both define a dark palette as tokens; Apple uses semantic colours that adapt. Resolved: one set of semantic tokens with a dark override, and no component repeats a rule for dark mode. The shadow changes alpha only.

## 14. Exceptions: one-off values that stay

These are the only values outside the scale, each with the reason it exists. They are also the checker's allow-list.

| Value | Where | Why |
|---|---|---|
| `1px` | borders, dividers, hairlines, and the vertical inset inside a pill or badge | a border is not spacing, and a 1px inset is the smallest optical adjustment a pill needs to keep its shape |
| `2px` | focus ring width and offset, underline offset, the pin's ring | a ring is not spacing |
| `5.75px 9.7px` | the LinkedIn and Fix-info buttons' padding | tuned in an earlier release so the button box stayed identical when the 16px icon replaced a different one; changing it moves the person page's action row |
| `11px` | the map pin's label | Apple's Caption 2 (11pt) is the smallest legible size, and the map needs a label denser than the caption step; it is the only text below 12px |
| `16px` | field font size on phones | iOS zooms the page for a focused field under 16px; this is a floor, not a choice |
| `-3px` to `-16px` | negative insets that grow a small control's hit area (`.map-card-close::after`, `.card-close::after`, `.row-out::after`, `.edit-open::after`) | hit areas are not spacing; each control's target is sized to reach 44px from its own disc |
| `9999px` | the skip link's off-screen position | not a layout value |
| `100px` | the list's fourth column (actions) | a column width, sized to the widest action pair; it is the only fixed column in the table |
| `180px`, `240px`, `272px`, `340px`, `760px` | `minmax(180px, 1fr)` for form fields, the search field's flex basis, the menu panel's max width, the map card's width, the person card's max width | component widths, not spacing; each is a size at which that component stops working |
| `3.4:1` | `--control-line` | a contrast ratio, not a length |

Everything else in the stylesheet is a token.

## 15. Checking a change against this document

Run the checker before opening a pull request:

```bash
python3 scripts/check_design_tokens.py
```

It reads `assets/css/main.css` and reports, as errors:

- a raw px value in a spacing property (`margin`, `padding`, `gap`, `top/right/bottom/left`, `inset`) that is not a token or an allow-listed exception,
- a `font-size` that is not one of the seven type tokens or an allow-listed exception,
- a `border-radius` that is not one of the radius tokens,
- a media query width that is not one of the breakpoints in §6,
- a `transition` or `animation` outside the motion rules.

And, as warnings, the things a machine can see but a person has to judge:

- a spacing token used only once in the file (a value used once is usually a component inventing its own step),
- two different tokens doing the same job in sibling components.

The part a checker cannot do is the review. Before a layout change is done, look at it at **320, 360 and 1440** in both schemes and answer:

1. Is any spacing value off the scale? (the checker's errors)
2. Do two pages doing the same job space it differently?
3. Is any type size used exactly once?
4. Does anything read differently at 320 than at 1440: a label that disappears without a replacement, a row that becomes a different shape, a control that moves to the other side?

## 16. Open items

- The map's pin label at 11px is the one size below the caption step; if the map is ever given a zoom-aware label, it should move to 12px and this exception can go.
- `--sp-96` is reserved and unused; it exists so a future full-width band has a step to use.
- The `5.75px 9.7px` button padding should be replaced by a 44px-high button at the next change to that row, which would remove the need for the exception.
