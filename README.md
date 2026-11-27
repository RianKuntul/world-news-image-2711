# The World in One Day — Friday 27 November 2026

[![make.fun](https://make.fun/badge/news-image-20261127.svg)](https://make.fun/bounty/news-image-20261127)
[![Rank](https://make.fun/badge/news-image-20261127/RianKuntul/world-news-image-2711/rank.svg)](https://make.fun/bounty/news-image-20261127)
[![Reward](https://make.fun/badge/news-image-20261127/RianKuntul/world-news-image-2711/reward.svg)](https://make.fun/bounty/news-image-20261127)

A newspaper front page summing up the world's news of Friday 27 November
2026 in a single 1024x1024 image, drawn entirely in code by `draw.ts`
(its own PNG encoder, its own 5x7 bitmap font, no assets, no network).

Lead story: New Zealand's final election count delivers a hung parliament —
Luxon's coalition and the Labour-led bloc tie at 65 seats each in the
130-seat house, and the new centrist Opportunity Party, with seven seats,
decides who governs. The seat chart shows the split and the 66-seat
majority line.

Also covered: Houthi strikes on Saudi oil (Jazan refinery hit, one worker
killed; Ras Tanura claimed), the diesel tanker Med Emre capsizing off Ibiza,
the Cairo ring-road fuel tanker fire (31 killed), the Indonesia gold mine
flood (14 dead, 12 missing), the US approving a $621.9M F-16 package for
Ukraine, South Korea's central bank raising rates — plus Kim Jong Un's
nuclear vow, Thanksgiving storms in the US and Gérard Depardieu's trial in
the "Also today" strip.

Run it with:

```sh
node draw.ts        # renders entry.png (1024x1024, under 1 MiB)
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # copies it to out/entry.png
```

`main.ts` (Node 22, standard library only) copies `entry.png` to
`$MAKEFUN_OUTPUT_DIR/entry.png` (or `/output/entry.png`). Both runs write
the same bytes.
