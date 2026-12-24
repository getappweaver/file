# File Upload & Download Implementation Plan

Durable progress record for Todo #207 (`upload & download files`).

## Agreed Design Decisions

- **Entry points (File app)**: Use existing `⋮` row menus in the File tree (`Download` on file rows, `Upload here…` on folder rows). No extra toolbar buttons and no changes to `.web-file-tree-row-menu` visibility rules.
- **Upload collision policy**: Auto-rename on collision (e.g. `photo.jpg` → `photo (1).jpg`, `photo (2).jpg`, …).
- **Composer upload destination (Phase 3)**: Predefined `.appweaver/uploads/YYYY-MM-DD/` inside the active workspace, with an auto-created `.appweaver/uploads/.gitignore` containing `*` so uploads never pollute `git status`.
- **Architecture boundary**: Core (`src/`, `web/`) stays strictly plugin-agnostic via opaque HTTP transfer handles (`/api/web-transfers/v1/...`), mirroring the widget fragment transport (`src/web/fragments.ts`).
- **Existing Nostr sync commands**: Keep `/file upload` (Blossom + NIP-17) and `/file download` (`naddr`) intact. Use `textHidden` web-transfer subcommands (`export`, `import`) for local browser transfer.

## Phase 1: File App Download & Upload (Web Browser)

- [x] Core transfer protocol (`src/web/transfer-protocol.ts`) and opaque host registry (`src/web/transfers.ts`)
- [x] Core HTTP route wiring in `src/web/routes.ts` (NIP-98 authenticated `GET /api/web-transfers/v1/download/<id>` and `POST /api/web-transfers/v1/upload/<id>`) and transfer request timeout in `src/web/server.ts`
- [x] Generic client transfer helpers (`web/src/utils/transfer.ts`, `web/src/utils/download.ts`) and `web.downloadCommand` (binary handle support) + `web.uploadCommand` client actions in `web/src/commands/useCommands.ts`
- [x] File plugin `export` subcommand (`plugins/file/commands/export/`) with workspace containment + symlink `realpathSync` validation
- [x] File plugin `import` subcommand (`plugins/file/commands/import/`) with workspace containment, filename sanitization, auto-rename collision handling, and atomic temp-file writes
- [x] Wire `Download` (file row `⋮`) and `Upload here…` (folder row `⋮`) in `plugins/file/commands/tree/renderers/web.ts`
- [x] Update documentation (`docs/WEB_RENDERER.md`, `plugins/file/README.md`, `plugins/file/docs/architecture.md`, `plugins/file/commands/tree/renderers/README.md`)
- [x] Targeted ESLint (`bunx eslint --fix`) and type-check verification
- [x] User manual verification in authenticated web browser (desktop browser verified)

## Phase 2: Android Companion & PWA Support

- [x] Companion HTTPS listener (`src/web/companion.ts`) paired-device transfer endpoints for download and upload
- [x] Android Companion native bridge (`apps/android/`) for multi-file picker (`ACTION_OPEN_DOCUMENT`), streaming multipart upload, and "Save as…" download destination picker (`ACTION_CREATE_DOCUMENT`, `transfer_bridge`)
- [x] Companion UI client bridge (`web/src/socket/companion.ts`, `web/src/utils/transfer.ts`, `web/src/commands/useCommands.ts`) and mobile PWA reliability fixes (`web/src/utils/download.ts`, `web/src/utils/transfer.ts`)
- [x] Inline **Download** button under `Binary file — preview not shown.` in `plugins/file/commands/view/renderers/web.ts`
- [x] User device verification of updated Save-as download + binary preview Download button (Android Companion verified)

## Phase 3: Composer Attachments & Mobile Polish

- [x] Define plugin-agnostic `workspace-file-upload:v1` capability contract (`src/capabilities/workspace-file-upload.v1.ts`) and File plugin provider (`plugins/file/workspace-file-upload-provider.ts`) targeting `.appweaver/uploads/YYYY-MM-DD/` (auto-creating `.appweaver/uploads/.gitignore` with `*` and mention-safe auto-renamed filenames)
- [x] Always-visible Send button + compact Attach button inside `.composer-input-wrap` (`web/src/composer/components/Composer.tsx`, `web/src/composer/useComposerUpload.ts`, `web/src/App.tsx`, `web/src/styles.css`) inserting `@<relativePath>` directly into composer text
- [x] Clipboard paste (`onPaste` with `files` + `items` fallback on desktop/PWA, plus Android Companion `InputConnectionCompat` + `OnReceiveContentListener` for Gboard/clipboard images) and drag-and-drop (`onDrop` with highlight) support in composer
- [x] Inline image preview (up to 1 MB) + **Download** button for binary/image files in `plugins/file/commands/view/` (covers File tree view and `@path` resource views)
- [x] `Show ignored files` recursive reveal in File tree (`plugins/file/commands/tree/`) for empty/ignored folders and folder `⋮` menus
- [x] User device verification of desktop attach/paste/drop and Android Companion attach + Gboard image paste

## Phase 4: Inline Audio/Video Playback (Todo #566)

Buffer-first playback for imperfect connectivity: the transfer is fully downloaded to local storage, then played inline. Desktop/PWA uses OPFS (`navigator.storage`) with an in-memory blob fallback; Android Companion uses a native cache (`cacheDir/companion-media-v1`) filled through the signed transfer bridge and served to the WebView with HTTP range support — OPFS fetch is not used on Companion because WebView requests cannot reach the host or carry device proofs.

- [x] Generic `audio`/`video` WebNode tags + `poster`/`mediaCacheKey`/`mediaMimeType`/`mediaByteLength` props (`src/web/ui-schema.ts`), rendered by `WebMediaElement` (`web/src/components/web-node/WebMediaElement.tsx`)
- [x] File view detects audio/video by extension, registers a media download transfer (`plugins/file/commands/view/handler.ts`), and renders the media element with Download retained (`plugins/file/commands/view/renderers/web.ts`)
- [x] Desktop/PWA auto-buffer: authenticated fetch streamed into OPFS with progress, reused when the installed copy matches `mediaByteLength`; blob fallback when OPFS is unavailable
- [x] Companion native buffer: `transfer_prepare_media` bridge downloads via `mediaClient` (no call deadline) to cache with size validation, WebView intercept serves `/media/<hash>` with single-range 200/206/416 responses; host download request deadline disabled for FIPS buffering
- [ ] User device verification on Android Companion (buffer + seek) and desktop browser (OPFS reuse)
