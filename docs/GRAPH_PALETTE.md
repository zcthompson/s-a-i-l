# Graph palette

The Mobius constellation palette intentionally diverges from the app UI palette.
Data-encoding category colors identify entities; they are not UI chrome or status badges.
`lib/intelligenceGraph.ts` defines DOM category colors; `lib/mobiusPalette.ts` defines brighter WebGL pairs by the same ten category keys.
The DOM customer and domain colors map to `--brand-700` and `--neutral-500`; other categories use distinct literal hues.
WebGL materials need resolved colors and use `MOBIUS_CATEGORY_HEX` on the fixed dark `MOBIUS_SURFACE.ink` stage.
The enclosing `ConstellationCanvasFrame` shares `--radius` and `--divider` with the app; the stage and its overlay text retain the graph palette.
Risk triangles and opportunity diamonds provide a second encoding beyond color.
The palette comment says “nine” keys, but both maps currently contain ten; this note documents the implementation without changing it.
