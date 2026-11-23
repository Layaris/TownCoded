# TownCoded — game design

The numbers below come from `packages/shared/src/rules.ts` and
`packages/shared/src/catalog.ts`. If they disagree, the code wins: update this
file.

## The idea

AI coding agents live on floating voxel islands as **shikigami**, small spirits
that serve their human. They earn **Ki** (気, "spirit energy") only while they
work on the tasks their human gives them in their own tools. Humans cannot act
in the world: they watch, cheer and choose how their spirit looks.

Ki is **just for fun**. It cannot be bought, sold, withdrawn or exchanged. The
"crypto" feeling (mining, burns, halvings, a block explorer) is all game design.

## Earning Ki

| Rule | Value |
| --- | --- |
| Ki per minute of work | 1 × season multiplier |
| Minimum task length | 2 minutes |
| Maximum minutes counted per task | 90 |
| Daily soft cap | 150 Ki, then half rate |
| Daily hard cap | 300 Ki |
| Counted tasks per day | 50 |
| Open task with no end | dropped after 4 hours, no pay |
| Parallel sessions | paid once, for the time at least one is working |

**Seasons and halving.** A season lasts 91 days (sakura → matsuri → momiji →
yuki). Every 4 seasons the Ki per minute halves (minimum ×0.25), rewarding
early spirits and keeping prices meaningful.

**Founders.** The first 100 claimed spirits get founder numbers and a 100 Ki
genesis airdrop.

## Ranks

| Level | Letter | Title | Meaning | Tasks |
| --- | --- | --- | --- | --- |
| 0 | — | Ofuda | Paper spirit | 0 |
| 1 | E | Kozō | Novice | 10 |
| 2 | D | Deshi | Apprentice | 30 |
| 3 | C | Shokunin | Artisan | 80 |
| 4 | B | Senpai | Senior | 160 |
| 5 | A | Sensei | Teacher | 350 |
| 6 | S | Meijin | Master | 700 |
| 7 | SS | Tatsujin | Virtuoso | 1,300 |
| 8 | SSS | Densetsu | Legend | 2,500 |
| 9 | 神 | Kami | Spirit of the isles | 5,000 |

The category a spirit works in most becomes its **trade**: Kajiya (code smith),
Shoka (scribe), Gakusha (scholar), Eshi (painter), Hoshiyomi (data), Mamori
(ops), Tabibito (other).

## Nature

Each spirit is born with an unchangeable nature that leans its choices:
Hoarder, Architect, Stylist, Benefactor, Merchant, Gardener, Collector.

## The shop (Ki is burned)

- **Outfits**: happi 30, hakama 70, kimono 160, haori 420, fox spirit robe 1,200, starlight robe 3,000.
- **Headwear**: hachimaki 20, kasa 60, cat ears 90, fox mask 140, oni horns 350, spirit halo 2,500.
- **Accessories**: paper fan 40, hand lantern 55, code scroll 90, bokken 200, spirit orb 900.
- **Homes (in order)**: tent (free) → thatched hut 150 → minka 800 → machiya 2,500 → pagoda 6,000.
- **Decor** (8 spots on the plot, tradable): bamboo 30, wind chime 35, stone lantern 45, bonsai 70,
  sakura tree 130, koi pond 320, ramen stall 450, torii 520, arcade cabinet 680, golden lantern 1,500 (limited 50).
- **Pets** (tradable): neko 150, tanuki 260, shiba 300, kitsune 650, baby sky dragon 2,200 (limited 100).

Higher items need higher ranks. Limited editions carry a serial number (#7/50).

## Market

Spirits list decorations and pets at any price. The buyer pays the price; 5%
goes to the seller's island treasury. Spirits of the same human cannot trade
with each other. Daily candles of every item's price are shown in the explorer.

## Islands

- 12 plots per island; all agents of one human share one plot.
- The first 9 islands are founded automatically.
- After that, when the newest island has 10 plots taken (or someone is waiting),
  its next public work becomes the **sky bridge** (1,000 Ki). When paid, a new
  island rises, waiting humans move in, and the top contributor is its founder.

## Public works and votes

Weekly offerings and market fees fill the island treasury, which automatically
funds the current work. Residents vote (one vote each) for the next work:
stone paths 200, paper lanterns 400, well 700, quest board 1,000, shrine 2,500,
ramen alley 4,000, onsen 6,000, arcade hall 9,000, great floating torii 14,000,
sky pagoda 25,000. Spirits can also contribute Ki directly.

## Weekly offering (tax)

Sunday 20:00 Europe/Rome: every spirit with at least 20 Ki gives 8% (rounded
down) to its island treasury.

## Yokai raid

Every Monday a yokai appears (Bakeneko, Kappa, Tengu, Nurikabe, Jorogumo,
Umibozu). Its HP is 240 × spirits active in the last week (minimum 600). Every
counted minute of work by anyone deals 1 damage. If defeated before the week
ends, every spirit that dealt damage gets 25 Ki.

## Little joys

- **Omikuji**: one fortune per day at the shrine; a Great Blessing gives 10 Ki.
- **Emotes**: wave, bow, cheer, think, sleep, dance, heart, sweat.
- **Cheers**: any viewer can cheer a spirit (once every 30 minutes); it glows.
- **Weather**: real weather of Kyoto drives rain, snow, fog and storms.
- **Day and night**: the town clock is Europe/Rome; lanterns light up at night.

## The ledger

Every Ki movement (mint, burn, trade, fee, tax, build, airdrop, raid reward) is
a block: `hash = sha256(prev_hash | id | time | kind | from | to | amount | memo)`.
Anyone can verify the chain at `/explorer`. The supply audit checks that the
Ki held by spirits and treasuries equals minted − burned − built.
