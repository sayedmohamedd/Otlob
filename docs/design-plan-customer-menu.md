# Design plan: the customer menu screen

Written before any code, per the frontend-design pass. Scope of this plan: the one
screen this round builds, `apps/web` at `/t/[qr]`, a phone browser, Arabic, RTL,
opened from a QR code on a table. Other screens get their own plan when they are
built.

## The subject and the job

A guest at a table in a Cairo restaurant, phone in one hand, people talking
around them, mobile data. They scanned a code and the phone already knows which
table they are at. The screen has one job: get food into a cart in fifteen
seconds, with no instructions, in Arabic, without losing their place when they
add something.

What the subject actually looks like: a printed menu on a clipboard, a kitchen
ticket on a rail, a hand-written bill. Not a delivery app. Those three objects
carry the typography this screen borrows.

## Colour

Six values, all from the approved Crimson tokens. Nothing else is allowed on
this screen, and the CSS never writes a raw hex: it reads the token variables.

| Token     | Hex       | Where it appears on this screen                                                        |
| --------- | --------- | -------------------------------------------------------------------------------------- |
| `--paper` | `#f5f4f3` | The page. Warm, not white, so a phone at full brightness in a lit room does not glare. |
| `--card`  | `#fefdfd` | The dish sheet and the cart bar, the only two raised surfaces.                         |
| `--ink`   | `#23211f` | Dish names, section titles, body. 14.6:1 on paper.                                     |
| `--ink-2` | `#5f5a56` | Descriptions, Latin names, secondary labels. 6.2:1 on paper.                           |
| `--brand` | `#b54c5e` | Prices and the primary action. Nothing else. 4.60:1 with paper type on it.             |
| `--black` | `#100e0c` | The table chip. One small block, the same material the kitchen uses for a late ticket. |

The accent budget is the point: crimson appears in exactly two roles. If a third
thing wants colour, it does not get it.

## Type

One Arabic family, one Latin, one mono, all self-hosted through `next/font`:

- **IBM Plex Sans Arabic** for everything Arabic: dish names, descriptions,
  buttons, sheet titles.
- **IBM Plex Sans** for the Latin secondary name under each dish, because a
  Cairo menu prints both and the Latin line is set smaller and quieter.
- **IBM Plex Mono** for numerals only: prices, the table number, item counts.
  This is the thermal-ticket vernacular of the subject and it keeps a column of
  prices aligned without any layout trick.

Scale (phone, 390): 11 meta, 13 description, 15 button and body, 17 dish name,
20 table number, 24 sheet title. Arabic line-height 1.6 for descriptions, 1.35
for names. Weights: 400 body, 500 labels, 600 names and prices, 700 section
titles. No italics, no all-caps, no letterspaced labels: Arabic does not have
case and letterspacing breaks its joins.

Numbers are Latin digits everywhere, in their own LTR isolation, because the
waiter reads the same bill on another screen.

## Layout

Phone, 390 wide, RTL. One column. Prices sit at the inline-end (the left edge in
RTL) with a dotted leader running from the dish name to the price, the way a
printed carte does it.

```
┌─────────────────────────────────────┐
│ مطعم الدار                    ┌────┐ │  header, sticky, paper
│ فرع المهندسين · مفتوح         │طاولة│ │  restaurant 17/600
│                               │ 12 │ │  table chip: black block, mono 20
│                               └────┘ │
├─────────────────────────────────────┤
│ كشري   مشاوي   أكل بيتي   حلويات    │  category strip, sticky, text only
│ ▔▔▔▔▔                               │  active: ink + 2px crimson rule
├─────────────────────────────────────┤
│ كشري باللحم ······· 95              │  name 17/600, leader dots, price mono 17/600
│ Koshari with beef                   │  Latin 12, ink-2
│ أرز وعدس ومكرونة وصلصة وبصل مقرمش   │  description 13, ink-2, 1.6
│                              ┌────┐ │  add: 44x44, 1.5px crimson, + in crimson
│                              │ +  │ │
│                              └────┘ │
├─────────────────────────────────────┤  hairline --rule between rows
│ فتة باللحمة ······· 130             │
│ ...                                 │
└─────────────────────────────────────┘
│ صنفين · 145 ج.م        [ اعرض السلة ]│  cart bar, card, hairline top, only when non-empty
└─────────────────────────────────────┘
```

Dish sheet, opened by tapping a row that has choices (rises from the bottom, the
one orchestrated motion on the screen):

```
┌─────────────────────────────────────┐
│ كشري باللحم                    ✕    │  title 24/700
│ Koshari with beef                   │
│ أرز وعدس ومكرونة وصلصة وبصل مقرمش   │
│                                     │
│ الحجم                    مطلوب      │  group label 15/600 + rule
│ ┌───────────────┬─────────────────┐ │
│ │ وسط           │ كبير   +25      │ │  single: full-width split, crimson
│ └───────────────┴─────────────────┘ │  fill on the chosen one
│ إضافات                              │
│ [x] شطة زيادة        [ ] بصل زيادة  │  multi: checkbox rows, 44 tall
│ ملاحظة للمطبخ                       │
│ ┌─────────────────────────────────┐ │
│ └─────────────────────────────────┘ │
├─────────────────────────────────────┤
│ ┌────┐                              │
│ │ − 2 +│         [ أضف للسلة · 190 ]│  sticky footer, mono total
│ └────┘                              │
└─────────────────────────────────────┘
```

Alignment: everything start-aligned (right edge in RTL). Prices are the only
thing pushed to the opposite edge, which is what makes the column readable at a
glance. Nothing is centred.

## Principles

1. A dish row is a line in a printed menu, not a card. No cards, no shadows, no
   rounded container around a row. Hairlines between rows, and a 1px ring at
   partial alpha around anything that needs an edge.
2. One accent, two roles: price and primary action.
3. The table number is the loudest thing above the fold, because it is the one
   fact on this screen that can be wrong, and food goes to the wrong table when
   it is.
4. The cart bar is always reachable and adding a dish never navigates away. A
   guest with friends at the table adds six things and must not have to find
   their place again.
5. Sold-out is stated in words and in structure, never by colour alone: the row
   greys, the add button goes away, and the word "خلص النهاردة" appears.

## Where the boldness goes, and what was cut

The memorable element is the ledger: dotted leaders from dish name to a mono
price, with the Latin name underneath. Everything else is quiet: no dish photos,
no badges, no promo strip, no category icons, no star ratings.

Cut on purpose, before shipping: dish photos (there is no image pipeline in this
round, and photos would double row height and slow the scan), a search field
(22 dishes fit in one scroll with six categories), a language switcher on the
screen (the URL carries `?lang=`), a hero banner, and a floating cart pill.

## Review against the generic default

Checked the plan against what this brief would produce by default, and changed
three things:

1. **The default is a two-column photo card grid with 16px radius and a soft
   shadow.** Replaced with text rows and leader dots. On a phone the grid shows
   four dishes per screen; the ledger shows eight, and it is the printed-carte
   device this subject actually uses.
2. **The default is filled pill chips for categories.** Kept, deliberately, as a
   swipeable band of outlined pills with the active one filled black: the band is
   the only way to change category on a phone, so it has to be a thumb target,
   and black keeps crimson for the price and the primary action.
3. **The default puts the accent on five elements.** Here crimson is on prices
   and the primary action only. The table chip is black, which is the system's
   heavy material, so the accent stays scarce.

Also avoided: the cream-plus-serif-plus-terracotta cluster (the palette is
already fixed and is not that), tracked-out uppercase eyebrows, numbered
sections, "WORD — fragment" labels, and arrows appended to button text.

## Self-critique during the build

- At 360 wide the leader must not collapse to nothing; the price keeps its own
  column and the name truncates to two lines.
- A long Arabic dish name must not push the price off the row.
- The sheet footer must not cover the last modifier group on a short screen.
- Every target is at least 44 by 44. Focus rings are visible. `prefers-reduced-
motion` turns the sheet into an instant appearance.
- Contrast is measured, not assumed: ink 14.6, ink-2 6.2, paper on crimson 4.60,
  paper on black 17.5.

## Round two: the section band, the facts row, and round corners

The screen was rebuilt once against a reference site (paranova-beta.vercel.app).
What changed, and why it is not a new palette:

**The section header is an object, not a tab.** Each category opens with its
name, an outlined pill carrying how many dishes are in it (`24 صنف`), and a
hairline that runs to the end of the row. It replaced the tab strip as the thing
that says where you are, and it is repeated on the wide screen where every
category is on one page.

**A facts row per dish, and only real facts.** Under the description sits one
line of small muted text: weight, calories, heat, prep time, separated by 1px
dots. Every value comes from the API. `weight_grams`, `calories` and
`heat_level` are nullable columns, and null means the kitchen has not stated it,
so the row shows nothing rather than a plausible number nobody checked. In the
seed exactly one dish carries a weight, because the bottle is the one portion the
menu itself states.

**Radius, one scale.** `--r-xs` 6 (checkbox), `--r-sm` 10 (inputs, table chip),
`--r` 14 (every button, the stepper, the note field), `--r-lg` 20 (sheets, the
cart bar), `--r-pill` for chips and badges. A 44px button at radius 14 is
rounded on purpose and is not a capsule.

**Rings, not shadows.** `--ring` and `--ring-soft` are 1px lines of ink at 16%
and 9% alpha. A soft shadow turns to mud on a phone in restaurant light; a
hairline still reads.

**One motion.** When the category changes on a phone, its rows rise 10px and
settle, staggered 26ms, once, on a 340ms `cubic-bezier(0.16, 1, 0.3, 1)`. Nothing
else on the screen moves, nothing is triggered by scrolling, and
`prefers-reduced-motion` removes it entirely.

**The breakpoint changes the interaction, not the width.** At 768 and up the
categories share one page in two printed columns and the pills jump to a section.
Below it, one category is on screen at a time and a sideways thumb moves to the
next one; the page is never a squeezed strip of both.
