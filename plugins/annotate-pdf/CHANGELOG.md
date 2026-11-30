# Changelog

All notable changes to the **Annotate PDF** plugin are documented here.
This project uses semantic versioning; release tags are `annotate-pdf-v<version>`.

## [1.0.9] — 2026-11-30

### Fixed
- **An in-place write can no longer damage a PDF.** The old flow rewrote the
  original file with Zotero's MuPDF-based writer *before* any check (stripping the
  annotations of a previous write in place) and then replaced it with a second
  rewrite. On some PDFs that rewrite dropped page content while keeping the text,
  and the text-only verification could not see it.
  An overwrite now happens entirely in memory: the original is read once, the
  strip and the annotation write run on copies (`pdf.importAnnotations` /
  `pdf.writeAnnotations` on a buffer), and the file on disk is replaced (renamed
  into place) only after the result passed verification. Any failure leaves the
  original byte-identical, which is why no `.bak` is needed by default.
- **Verification now checks graphics, not only text.** Every page (up to 32, then
  a spread) is rasterized before and after and compared as a 32×32 ink map; a
  region that carried ink and is blank afterwards aborts the write. This is the
  check that catches a figure disappearing from an otherwise intact page.
- **Repeated writes are a no-op.** When the file already contains exactly the
  annotations the database holds, nothing is rewritten and the file is not
  touched at all.
- **Cloud-sync races are refused.** If the file changed on disk between the read
  and the publish, the write is aborted instead of overwriting the newer copy.

### Notes
- Verification costs a few seconds per paper (2–12 s measured on 5 real papers).
- New test `scripts/dev/tests/annotate-pdf-verify-ink.js`: a page whose figure
  disappeared while its text survived must be rejected.

## [1.0.7] — 2026-11-19

### Fixed
- **Read-only leftovers are cleaned up on write.** Every time an annotated file
  is opened, Zotero imports the file's annotations as read-only ("external")
  copies; after a few writes they pile up as layered, non-editable annotations in
  the reader. An overwrite now moves read-only items that duplicate a normal
  annotation to the trash, so only the editable annotations remain. Read-only
  items with no counterpart in the file are converted into editable annotations
  instead of being lost.
  Verified on a real library: 39 affected papers fixed in place, 5,269
  annotations, none left read-only, no duplicates in the files.

## [1.0.6] — 2026-11-19

### Fixed
- **Menu marker is now a text glyph in front of the label.** Zotero's menu icon
  mechanism (`menuitem-iconic` + `--custom-menu-icon-light/dark`) produced no
  visible pixels on the reported setup even though the DOM, the CSS variables and
  the PNG were all verified correct. The entry now simply carries `🖍️` as part of
  its label, which always renders. New preference `menuIconStyle` (`glyph`,
  default, or `image` for the PNG approach).
- The plugin now watches the library item context menu itself, so the entry's
  visibility and marker are applied from the **first** time the menu is opened
  (Zotero only runs the `MenuManager.onShowing` hook from the second open).

## [1.0.5] — 2026-11-19

### Added
- **PDFs annotated in other apps are taken over instead of refused.** If the file
  already carries annotations that were not written by this item (made in another
  PDF app, or coming from another library), the in-place write now first runs
  Zotero's own "Import Annotations…" round trip: those annotations become normal,
  editable database annotations and the file is stripped of them; copies created
  for annotations this item already has are dropped again, so nothing is
  duplicated. The read-only ("external") items Zotero creates when you open an
  externally edited file are superseded by the same flow. The file then gets a
  single clean copy of everything.
  New preference `adoptForeignAnnotations` (default `true`); set it to `false` to
  restore the previous behaviour (refuse and suggest *Save Annotated Copy*).

## [1.0.4] — 2026-11-19

### Fixed
- **Menu icon, second attempt.** With 1.0.3 the icon was correct in the DOM
  (class `menuitem-iconic`, `--custom-menu-icon-light/dark` set, PNG decodable)
  yet still showed as an empty box. Two changes:
  - the icon files were renamed (`icon-menu.png` / `icon-menu-dark.png`) so the
    image cache cannot keep serving the old bytes for the same URL;
  - the `onShowing` hook now additionally sets the `src` of the item's icon
    `<image>` directly, instead of relying only on Zotero resolving the CSS
    variables.

## [1.0.3] — 2026-11-19

### Fixed
- **`this._worker is null` on the first write after starting Zotero.** Zotero
  creates its PDF worker lazily, only from `_enqueue()`/`_processQueue()`; the
  pre-write check that reads the file's embedded annotations calls the worker
  directly, so it failed when no PDF operation had run yet. The worker is now
  initialized first, with a public-API fallback for future Zotero versions.
  (Failed attempts changed nothing: the error happened before any write.)
- **Menu icon invisible.** Zotero picks `--custom-menu-icon-light/dark` from the
  color-scheme preference, while popup menus are drawn with the platform's
  (light) menu colors — so a theme-adaptive monochrome icon could end up with
  white-on-white contrast. The PNG icons now carry their own colors (accent-blue
  page with yellow highlight bars) and are visible on light and dark menus alike.

## [1.0.2] — 2026-11-19

### Fixed
- **Repeated in-place writes no longer stack duplicate annotations.** Zotero's
  annotation writer *appends* to each page's `/Annots` array, so writing the same
  annotations into the same file again (only this plugin does that — Zotero
  itself always exports into a new file) added another copy every time, making
  translucent highlights darker and darker. Before an in-place write, the
  annotations already embedded in the file are now removed via the PDF worker's
  own "transfer" pass (without touching the database) and re-written once. This
  also repairs files that were already written more than once.
- Safety: that removal runs only when every embedded annotation carries a Zotero
  key belonging to this attachment's database annotations. If the file contains
  annotations from elsewhere (made in another reader, or from another library),
  the write is refused with a clear message instead of risking their deletion —
  use *Save Annotated Copy* for such files.
- The success notification reports how many stale annotations were cleaned up.

### Changed
- **Menu icon**: PNG icons (light/dark) instead of an SVG — Zotero's menu icon
  area does not resolve `context-fill`, so the SVG showed up as an empty box.
  `scripts/dev/make-menu-icons.js` regenerates them.
- New preference `backupOnOverwrite` (default `true`): set it to `false` to write
  in place without creating a `<name>.bak.pdf` copy.
- New preference `confirmOverwrite` (default `true`): set it to `false` to skip
  the confirmation prompt for *overwrite* (one-click in-place writing).
- The overwrite confirmation text now states that linked files are never uploaded
  (no sync consequences), while Zotero-stored files may be re-uploaded; with
  backups disabled it warns that the change cannot be undone.

## [1.0.1] — 2026-11-19

### Fixed
- **The context-menu entry now works on library items.** It appears when the
  selection contains a PDF attachment *or* a regular item that has a PDF
  attached; the write then applies to that item's PDF attachments. Previously
  only PDF attachment rows were accepted.
- **Replaced the context-menu submenu with a single entry.** Zotero builds the
  item menu without an `event`, so the plugin's show/hide hook is registered as a
  `popupshowing` listener and only runs from the second open; the submenu could
  therefore show up disabled and would not expand. The entry is now one plain
  item (**Write Annotations to PDF**) that runs the `defaultAction` preference
  (`copy` / `overwrite` / `saveas` / `ask`), the same as the reader toolbar
  button. The per-mode FTL strings were removed.
- When invoked from the context menu with nothing to write, the plugin stays
  silent instead of showing a "select a PDF attachment" alert.

## [1.0.0] — 2026-11-19

First public release.

### Added
- **Item context menu** for PDF attachments (multi-select supported) →
  *Write Annotations to PDF* with three modes:
  - *Save Annotated Copy* — linked files get `<name> (annotated).pdf` next to the
    original; Zotero-stored files get an annotated copy imported as a new
    attachment of the same item (`outputDir` preference can override the target).
  - *Overwrite Original PDF…* — writes into the file itself, after creating a
    `<name>.bak.pdf` backup and asking for confirmation.
  - *Save As…* — save dialog with a prefilled name.
- **PDF reader toolbar button** (injected via `Zotero.Reader`'s `renderToolbar`
  event) that runs the `defaultAction` (copy/overwrite/ask).
- Annotations are written with Zotero's own writer
  (`Zotero.PDFWorker.export(..., transfer = false)`) as real PDF annotation
  objects with appearance streams and `/Zotero:*` round-trip keys; the database
  is never modified by the write.
- After an in-place overwrite the file's modification time is recorded as
  "already processed" (mirroring Zotero's own page operations), so the reader
  does not re-import the embedded annotations as external duplicates.
- `en-US` and `zh-CN` localization; preferences for default action, output
  directory and silent errors; `update.json` + `update_url` for update checks.

### Verified
- Automated end-to-end suite on Zotero 10.0.8 (Windows), for both the dev build
  and the release build (`scripts/dev/tests/annotate-pdf-e2e.js`):
  - copy mode produces a new PDF attachment containing all 3 test annotations;
  - round-trip check: importing the embedded annotations back yields identical
    type, color, comment and rect coordinates (incl. a multi-rect highlight and a
    Chinese comment);
  - overwrite mode: `.bak.pdf` exists, database annotation count unchanged, the
    file contains annotations, and reopening the reader creates no duplicates;
  - linked-file copy lands next to the source with the expected name and content;
  - the reader toolbar button is found in the rendered toolbar (localized title,
    28×28, mask-based icon) and clicking it produces the annotated copy;
  - the context-menu submenu builds with its three items (lazily, as designed);
  - cleanup: all created items/collections/files erased afterwards.
