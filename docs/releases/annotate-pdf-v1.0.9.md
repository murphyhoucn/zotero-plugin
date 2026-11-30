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

## ⚠️ 中文说明（请先读这一节）

**1.0.5–1.0.7 的「覆盖原文件」会损坏 PDF。** 旧流程在**任何校验之前**就用 Zotero 的
MuPDF 写入器把原文件**原地重写**了一遍（目的是清掉上次写入的标注），随后再覆盖一次；
某些 PDF 在这一步会**丢失页面的图/矢量内容而文字还在**，而当时的校验只比"每页文字长度"
（墨量只抽查"无文字页"），于是损坏结果被判为"校验通过"写回。若同时关闭了
`backupOnOverwrite`，就没有任何回退。**受影响的是 PDF 文件本身；Zotero 数据库里的标注从未被改动。**

**1.0.9 修复了这个缺陷：**
- 原文件只在开始时读一次，去标注与写标注全部在**内存副本**上完成；
- 只有通过逐页校验（页数 + 每页文字 + **每页 32×32 墨量网格**渲染比对）才写回；
- 写回是「同目录临时文件 + 原子替换」，**校验不过就中止、原文件逐字节不变**；
- 文件已与数据库一致时**直接跳过**（重复点击不再重写文件）；
- 写入期间文件被云同步改动则**拒绝写入**，不覆盖较新的版本。

**仍然需要更多测试支持（beta）。** 本版只在测试夹具 + 5 篇真实论文上验证过。建议先在
副本上试几篇；如果某篇被拦下并提示 *“Write aborted: … integrity check”*，说明 Zotero 的
重写确实会伤到它——**原文件没有被动过**，请把该文件名（或 PDF 的 `/Producer`）反馈过来，
以便继续调优判定阈值。

---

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
