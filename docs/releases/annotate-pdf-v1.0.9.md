# Annotate PDF v1.0.9 — Release Report

| | |
|---|---|
| Release tag | `annotate-pdf-v1.0.9` |
| Release date | 2026-11-30 |
| Plugin ID | `annotate-pdf@local` |
| Artifact | [`annotate-pdf.xpi`](https://github.com/murphyhoucn/zotero-plugin/releases/download/annotate-pdf-v1.0.9/annotate-pdf.xpi) |
| SHA-256 | `9ef76385de1e03989170216cc32578286241b7e12d27522b1864f9fcea0c338d` |
| Compatibility | Zotero 8.0 – 10.x (verified on Zotero 10.0.8, Windows 11) |
| License | AGPL-3.0 |

## ⚠️ Read this first: what went wrong before 1.0.9

**In-place overwrite in 1.0.5–1.0.7 could destroy page content.** The old flow
rewrote the original PDF with Zotero's MuPDF-based writer **before any check**
(to strip the annotations of a previous write) and then replaced it with a second
rewrite. On some PDFs that rewrite dropped a page's figures/vector art while
keeping its text.

The integrity check that existed at the time compared **page text only** (and the
ink ratio of *text-free* pages), so a page that kept its text but lost its
figures was reported as "verified" and written back. With `backupOnOverwrite`
turned off there was no copy to fall back to.

**If you used an earlier version for in-place overwrite, check the affected
papers.** If they were synced to Nutstore, the previous file version can be
restored from the web UI (*Version history* on the file). The damage is not
caused by the PDF reader or by Zotero itself — the annotations in the Zotero
database were never touched.

## What 1.0.9 changes

1. **The original file is never written to during the operation.** It is read
   once; stripping previous annotations and writing the new ones both run on
   in-memory copies (`pdf.importAnnotations` / `pdf.writeAnnotations` on a
   buffer).
2. **Verification checks graphics, not just text.** Every page (up to 32 pages,
   then a spread; the result reports `sampled`) is rendered before and after and
   compared as a 32×32 ink map. Regions that carried ink before and are blank
   afterwards abort the write. Added highlights can only add ink, so they cannot
   mask a loss.
3. **Publication is atomic.** The verified bytes go to a sibling temp file that
   is renamed over the original. Any failure leaves the file byte-identical.
4. **Repeated writes are a no-op.** If the file already contains exactly the
   annotations the database holds, nothing is rewritten.
5. **Cloud-sync races are refused.** If the file's size/mtime changed between
   read and publish, the write is aborted instead of clobbering the newer copy.
6. The old in-place helpers (`removeEmbeddedAnnotations`,
   `stripPreviousEmbeddedAnnotations`) now return bytes instead of writing files.

`.bak` is therefore no longer required; the `backupOnOverwrite` preference
(default `true`) is still honoured.

## Verification performed

| Check | Result |
|---|---|
| End-to-end suite (`scripts/dev/tests/annotate-pdf-e2e.js`, 25 steps: copy / overwrite / cold worker / no-backup / twice-no-stacking / foreign adoption / reader toolbar / menu / linked file) | 25/25 pass |
| New damage test (`scripts/dev/tests/annotate-pdf-verify-ink.js`): a page whose figure disappeared while its text survived | **rejected** — `lostCells: 288`, ink `0.249 → 0.003` |
| Same test: a page that only gained a highlight | **accepted** (no false positive) |
| Same test: second overwrite of an up-to-date file | `unchanged: true`, file size+mtime untouched |
| Five real papers (Springer / ICCV / NeurIPS / CVPR 10 MB / Chinese journal) through the full write path | 5/5 `status: ok`, every page verified, source files unchanged |
| Cost of verification | 2.5–12 s per paper (median 3–4 s) |

## ⚠️ Still needs more testing

This release **fixes the known failure mode and is safe by construction** — a
write that would lose content is refused instead of published. But it has only
been exercised on a small set of documents (the test fixtures plus five real
papers), so treat it as **beta**:

- Try it on **copies** (or with `backupOnOverwrite` on) for the first few papers
  of an important library.
- If a write is refused with *"Write aborted: the rewritten PDF failed the
  integrity check"*, the original was **not** modified — please report that file
  (or at least its producer, e.g. the `/Producer` value) so the check can be
  tuned.
- Page rasterisation is capped at 32 pages per document; longer documents are
  checked on a spread of pages (`sampled: true` in the result).
- Encrypted PDFs are still refused (open them once in Zotero and enter the
  password first).
- Very slow first write on GPU-less machines is expected: verification renders
  every page twice.

## Upgrade

- Automatic: `update.json` in this repository points at
  `annotate-pdf-v1.0.9/annotate-pdf.xpi`.
- Manual: download the artifact, Zotero → *Tools → Plugins → Install Plugin
  From File…*, then restart Zotero.

Release artifact is built by `scripts/build.sh` (the dev self-test channel is
**not** included; verified with `unzip -l`).
