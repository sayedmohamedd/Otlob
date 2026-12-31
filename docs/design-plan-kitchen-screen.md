# Design plan: the kitchen screen

Written before the code, for `apps/web` at `/kds/[station]`. A fixed screen in a
kitchen, landscape, no mouse, read from three metres by someone holding a pan.

## The subject and the job

Not a dashboard. A rail of paper tickets, and the expediter's job: what is new,
what is cooking, what is up, and what has been waiting too long. The screen's one
job is to answer those four questions without anyone touching anything, and to be
impossible to ignore when the answer is "too long".

## Colour

Three states, three materials, all from the approved tokens:

| State                  | Material                                  | Why                                                                                                                                            |
| ---------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| fresh                  | `--card` on `--paper`, ink type           | It is not a problem yet.                                                                                                                       |
| aging (100% of target) | `--brand-100` block, `--brand-300` border | The brand's pale step means "getting late".                                                                                                    |
| late (150% of target)  | `--black` block, `--paper` type           | A black block is the heaviest thing in this system. It is not red, because red is the brand's voice and a red ticket would read as decoration. |
| ready                  | the same card, all items checked          | Food is up; the ticket is not a problem either.                                                                                                |

Nothing else carries colour. The bump button is crimson on a fresh or aging
ticket and paper-on-black on a late one, because that is the only thing the chef
touches on a black card.

## Type and scale

Read at three metres, so the scale is not the phone's: the table number is 68px
in Plex Mono bold, the age is 28px mono, item names are 24px, notes 18px, and the
bump button is 64px tall. Mono for every number, always, so the ages line up in a
column and a 1 and a 7 cannot be confused at a glance.

Nothing on this screen is smaller than 15px, and no control is smaller than 44px.
A chef with gloves on bumps a ticket with the side of a hand.

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│ المطبخ  مشروبات  12:05            [متصل] [الصوت شغال]        │
├──────────────────────────────────────────────────────────────┤
│ الصالة  [12 طلبات] [7 قاعدين]                                │
├───────────────┬───────────────┬──────────────────────────────┤
│ جاهز 1        │ على النار 0   │ جديد 2                       │
│ ┌───────────┐ │               │ ┌──────────────────────────┐ │
│ │طاولة   دور│ │               │ │طاولة 12  دور 2   01:03   │ │  <- black
│ │  12    1  │ │               │ │1× عرقسوس                 │ │
│ │ 01:03     │ │               │ │2× مياه                   │ │
│ │1× شاي     │ │               │ │[ خلص · امسح التذكرة ]    │ │
│ │[ خلص ]    │ │               │ └──────────────────────────┘ │
│ └───────────┘ │               │ ┌──────────────────────────┐ │
│               │               │ │طاولة 12  دور 3   00:06   │ │  <- fresh
└───────────────┴───────────────┴──────────────────────────────┘
```

Three columns, oldest first inside each. The floor strip above the columns is the
only other information on the screen: which tables are working and how far along
they are, so the expediter knows whether to plate or to hold.

## The alarm

A late ticket is only loud if someone is looking, and in a real kitchen nobody is.
So crossing the late threshold plays a three-beep tone, and it repeats every 30
seconds until the ticket is bumped or the sound is muted.

Browsers will not start audio without a gesture. The screen therefore shows one of
three states, always visible: **شغّل صوت التأخير** (not armed yet), **الصوت شغال**
(armed), **الصوت مقفول** (muted). A kitchen that believes the alarm is armed when
it is not is worse off than one that knows.

## Realtime, and what happens when it breaks

The stream is an invalidation signal, not a state payload: it says a ticket
changed, and the screen re-reads the list. Gap detection is therefore free — a
missed event costs at most one refresh — and a duplicated one changes nothing.

The header always says which of the three it is doing: **متصل**, **بيوصل…**,
**بيحدّث كل ٥ ثواني**. When the stream drops the screen polls every five seconds
and says so, rather than showing a stale board with a confident face.

## What was cut

No dish photos, no charts, no all-day counts, no filters, no search, no settings.
The all-day board and the sold-out toggle are their own screens in the design and
belong to Phase 3. This screen shows one station's live tickets and nothing else.
