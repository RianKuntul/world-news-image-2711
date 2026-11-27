# world-news-image-2711

[![make.fun](https://make.fun/badge/news-image-20261127.svg)](https://make.fun/bounty/news-image-20261127)
[![Rank](https://make.fun/badge/news-image-20261127/RianKuntul/world-news-image-2711/rank.svg)](https://make.fun/bounty/news-image-20261127)
[![Reward](https://make.fun/badge/news-image-20261127/RianKuntul/world-news-image-2711/reward.svg)](https://make.fun/bounty/news-image-20261127)

One image that sums up Friday 27 November 2026 world news, drawn entirely
by code — no photographs, no copied artwork.

A navy masthead names the day, then a hero story on New Zealand's final
election count — the ruling coalition one seat short of a majority at 65
of 130 seats, with a 130-dot parliament chart coloured by bloc — a 2x2 grid
covering Mount Mayon's eruption in the Philippines, the Houthi claim of a
strike on Saudi Arabia's Ras Tanura oil hub, a Russian military plane crash
in Siberia that killed 19, and a mine flood in Indonesia that killed 13
with 13 still trapped, plus an "Also Today" strip: a diesel tanker
capsizing off Ibiza, and the US having approved nearly 900,000 AI chips
for China, as disclosed by a House panel.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Writes the entry to `$MAKEFUN_OUTPUT_DIR/entry.png` (default `/output/entry.png`):
a 1024x1024 PNG, well under the 1 MiB limit. The image is drawn by
`draw.ts` — a small software rasteriser and a hand-rolled PNG encoder in
pure Node standard library — and `main.ts` copies the drawn `entry.png`
to the output directory, so both runs write the same bytes.
