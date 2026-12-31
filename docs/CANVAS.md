# Subjective C Canvas

Run `npm ci` and `npm run playground`. Open [Canvas](http://127.0.0.1:4321/canvas) on the default port. The comparison playground at the root can transfer its current records with **Open working copy in Canvas**. This uses a one-time session storage entry in the same tab. The two copies are independent.

![Canvas with the same inventory rendered in three systems](assets/canvas.png)

## Reference ranking

Ranked for this job by how much of the editing workflow each reference covers, whether its primitives can ship with this repository, and whether the result can be measured against a public source.

| Rank | Reference | What shipped | Where it differs |
| --- | --- | --- | --- |
| 1 | Figma Design and [Simple Design System](https://github.com/figma/sds/tree/05525f75192a3aa5d5690c5e41277ebd19d2efe1/src) | Pages, layers, a zoomable canvas, a floating tool palette, selection and a properties panel. The card view uses Figma’s actual SDS theme, card, button, text and image CSS. | SDS is Figma’s public example system. The editor chrome is a reconstruction. Frames represent compiled plans and records, without freehand vector editing. |
| 2 | Apple [Lists and tables](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables) and [NavigationSplitView](https://developer.apple.com/documentation/swiftui/navigationsplitview) | A touch list with disclosure controls, inset separators and detail editing. Small screens start on this view when opening a fresh canvas. | Browser controls and system font fallbacks. Secondary text is darker for contrast. |
| 3 | Vercel [Geist Table](https://vercel.com/geist/table), [materials](https://vercel.com/geist/materials) and [colors](https://vercel.com/geist/colors) | Geist Sans and Mono, Vercel’s published Next.js DevTools light tokens, a 12 px surface radius, tabular prices and compact actions. | The documented geistcn package was unavailable from the configured npm registry. The semantic table uses local markup. |

[Copied source, exact revisions and licenses](../packages/runtime/src/systems/vendor/README.md) · [Sample photo sources](../examples/playground/canvas/photos/README.md)

## Work with a document

- Choose **+** beside Pages to compile a new page. Use **Edit brief** to recompile the current one. Recompiling rebuilds its rows from source. Undo restores the previous state.
- Open a record, change the price and save. All views update together. Search across name, detail and amount. The saved filter and sort controls appear when the brief declares them.
- Choose a frame title, **Focus frame**, then **Prototype**. On a phone, use the bottom system selector to cycle views. Each page has a separate 30-change undo history.
- On desktop use **V** to select, **H** to pan, **Shift+1** to fit, **/** to search, **Cmd/Ctrl+Z** to undo, and **Cmd/Ctrl+Shift+Z** to redo. Escape leaves the prototype.
- **Export** downloads a standalone HTML document. It starts in the selected view, supports switching renderers and editing, and embeds the active page's source, all its rows including filtered ones, the current query, bundled sample photos, styles, fonts and licenses. Review the contents before sharing. Export again after making changes. Reloading discards in-memory edits.

The canvas is a local collection editor. It does not generate arbitrary application logic, call an external model or sync with a database. Each system consumes the same compiler and planner as the comparison playground. [The runtime integration](../packages/runtime/README.md#system-collections) is independently importable.

## Reproduce the visual checks

Run `npm run browser:install` once. Run `node tests/canvas.mjs` to check the browser dimensions, shared records, independent pages, undo, accessibility, phone width and offline export. For the isolated three-row Apple illustration, [download the reference PNG](https://developer.apple.com/tutorials/images/com.apple.HIG/disclosure-indicator-in-list@2x.png) and run the following command.

```sh
node scripts/compare-apple.mjs /path/to/disclosure-indicator-in-list@2x.png /tmp/render.png
```

The 352 CSS pixel fixture uses a 2× device scale, 30 px margins, 292 px list width, 52 px rows and 28 px radius. A Linux Chromium run produced 9,456 differing RGBA pixels of 304,128. The count includes the flat background, and font rasterization varies by platform. Only this one isolated fixture was compared pixel by pixel. No whole-app pixel equivalence is claimed.
