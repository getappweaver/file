# Changelog

All notable changes for each version are listed under the corresponding `v*.*.*` tag.
Tags and this file are updated by the post-commit hook when you commit with `--patch`, `--minor`, or `--major` (see CONTRIBUTING.md).
You can also run `bun run release:changelog` to rewrite this file from tags.

## [v4.11.0] - 2026-12-26

- feat: restore File tree and view across session switches (32251aa)

## [v4.10.0] - 2026-12-24

- feat: add file path copying and media previews (eb570bb)

## [v4.9.0] - 2026-12-21

- feat: add file transfer commands, composer upload provider, image preview, and show ignored files (a3780fc)

## [v4.8.1] - 2026-12-18

- fix: reuse parameterized forms in the File tree (3f0dab1)

## [v4.8.0] - 2026-12-18

- feat: open file views in modal timeline or dock (c794865)

## [v4.7.0] - 2026-12-09

- feat: load File Tree pages using widget fragments (a5201b6)

## [v4.6.1] - 2026-12-08

- fix: resolve line anchors in resource-view links (66cbe14)

## [v4.6.0] - 2026-11-06

- feat: render markdown links (7518a2d)

## [v4.5.0] - 2026-10-26

- feat: implemented universal search via search.v1 capability (8e198bd)

## [v4.4.0] - 2026-10-19

- feat: markdown table rendering via src/web/markdown-table (093982a)

## [v4.3.0] - 2026-10-18

- feat: added refresh button to file and diff view (4931f25)

## [v4.2.0] - 2026-10-07

- chore: required changes for core v14 (00af8dc)

## [v4.1.0] - 2026-09-29

- feat: provides workspace-file-view capability (4975264)

## [v4.0.0] - 2026-09-03

- feat: replace legacy bottom-up documentation pipeline (03bf9f6)

## [v3.6.0] - 2026-08-30

- feat: new fuzzy file name search provider (1e409c6)

## [v3.5.1] - 2026-08-30

- fix: open document in the widget unless "open in timeline" is clicked (cba60b4)

## [v3.5.0] - 2026-08-27

- Using new PluginContext PluginAgentService (9e03926)

## [v3.4.1] - 2026-08-19

- fix: lint (b9d554f)

## [v3.4.0] - 2026-08-15

- feat: support nested repositories in file commands (53a60cb)

## [v3.3.1] - 2026-07-15

- docs: update interactive demo link (048feea)

## [v3.3.0] - 2026-06-14

- feat: add file story demos (6918fcb)

## [v3.2.0] - 2026-06-05

- feat: initialize git for file diff previews (f1e3237)

## [v3.1.0] - 2026-06-04

- feat: add file tree create and delete actions (e994438)

## [v3.0.1] - 2026-06-04

- fix: restore file view line spacing (d6d4494)

## [v3.0.0] - 2026-06-04

- feat: add web file management workflows (e98487c)

## [v2.2.7] - 2026-05-23

- docs: add demo links (9806e2d)

## [v2.2.6] - 2026-05-23

- fix: respect expanded file story paths (c49aa51)

## [v2.2.5] - 2026-05-21

- feat: add file widget help (c5bb538)

## [v2.2.4] - 2026-05-20

- fix: tolerate missing file tree entries (04f342c)

## [v2.2.3] - 2026-05-20

- chore: add appweaver plugin metadata (4136247)

## [v2.2.2] - 2026-05-20

- chore: add plugin title metadata (b982658)

## [v2.2.1] - 2026-05-20

- chore: update appweaver plugin metadata (181c992)

## [v2.2.0] - 2026-05-16

- feat: copy file line references (3a5d6cc)

## [v2.1.1] - 2026-05-13

- fix: improve file tree output navigation (d8dd182)

## [v2.1.0] - 2026-05-11

- feat: add git history timeline diffs (40a3fad)

## [v2.0.5] - 2026-05-09

- fix: improve file diff web controls (270fdec)

## [v2.0.4] - 2026-05-09

- docs: clarify file search examples (13e4dea)

## [v2.0.3] - 2026-05-09

- fix: make file search literal by default (2aee4da)

## [v2.0.2] - 2026-05-08

- fix: support client view plugin outputs (4f2d38c)

## [v2.0.1] - 2026-05-06

- new contrib setup script, show pwd before tree --patch (9cc1f85)
- small fix --patch (8568a93)
- bottomup docs system: write-as-you-go, summarize tool, two-pass prep (f6273d8)
- fix pass2 stale check typo: compare subtreeHash to itself (36aa386)
- feat: two-pass mode, improved skill instructions, fix pass2 stale check (e9a74ce)
- bottomup + topdown + summarize commands (e96c9ff)
- bottomup docs updated, summary is generated (2f7e33a)
- refactor (7b82ac0)
- docs updated (0323a26)
- $msg (8daf67f)
- added licence (ce6f005)

## [v1.1.0] - 2026-03-22

- cli utility for general use (d2b741a)

## [v1.0.1] - 2026-03-22

- docs (d8255bf)
- bumped version (646ffe5)

## [v1.0.0] - 2026-03-20

- release with file upload, download, and tree subcommands (33b29d3)
