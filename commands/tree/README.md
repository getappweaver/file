# commands/tree

Manages the file tree subcommand: parsing depth/target/ext/expanded/reveal arguments, resolving and validating the workspace target, building filtered text trees and lazily-expandable web directory listings with IGNORE/.gitignore filtering, and decorating rows with aggregated git status for CLI and web surfaces.

The web widget opens at the requested directory with up to 32 immediate entries
per page. Expand a folder or select **Load more** to fetch another page over the
[widget fragment transport](../../../../docs/WEB_RENDERER.md#widget-fragment-transport).
The inline filter covers loaded entries; use the tree's search action to search
deeper. Android fragment loading requires the 0.1.16 APK or later.

## Documentation

- [Architecture and source map](docs/architecture.md)

## Local modules

- [renderers](renderers/README.md)
