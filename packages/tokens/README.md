# @dar/tokens

`theme.css` is the only place in this repository that is allowed to contain a
colour value. Components read variables.

The palette is not a list of pretty colours, it is a lightness ladder: eleven
steps, the same eleven lightness values for every hue in the system, so a hue is
chosen by step and the system stays harmonious when a hue is swapped. The steps
are in OKLCH, the hexes are the rounded output, and the maximum lightness
deviation between hues at any step is 0.0020.

Three meanings are fixed and cannot be reassigned by a component:

- **brand** (`--brand`, crimson 600) is the restaurant's voice: prices, primary
  actions, informational accents.
- **aging** (a pale crimson step, `--brand-200` / `--brand-300`) means a ticket
  is getting late.
- **ready** (`--green-600` / `--green-200`) means food is up.
- **late** (`--black`) is a black block. It is never a red block, because the
  brand already owns red.

`--black` is a material in this system, not a darker grey: full black type, black
blocks, black rules. It is what the kitchen uses when a ticket has to be seen
from three metres.
