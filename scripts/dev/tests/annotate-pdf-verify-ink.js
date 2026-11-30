/*
 * Focused checks for the v1.0.9 write pipeline:
 *
 *  1. the strengthened verification rejects a PDF whose TEXT is intact but
 *     whose FIGURE disappeared (the exact damage reported for v1.0.7/1.0.8);
 *  2. it does not flag a page that merely gained an annotation;
 *  3. a second overwrite of an up-to-date file is a no-op (same bytes);
 *
 * Run: bash scripts/dev/run-job.sh scripts/dev/tests/annotate-pdf-verify-ink.js 90
 */
(async () => {
	const Z = Zotero;
	const A = (typeof AnnotatePDF !== "undefined" && AnnotatePDF) || Z.AnnotatePDF;
	if (!A) {
		throw new Error("AnnotatePDF API not found (is the dev build installed?)");
	}
	const report = { steps: [] };
	const step = async (name, fn) => {
		const t0 = Date.now();
		try {
			const value = await fn();
			report.steps.push({ name, ok: true, ms: Date.now() - t0, value });
		}
		catch (e) {
			report.steps.push({
				name,
				ok: false,
				ms: Date.now() - t0,
				error: (e && (e.message || e.stack)) || String(e),
			});
		}
	};
	const newKey = () => Z.DataObjectUtilities.generateKey();

	/**
	 * Minimal one-page PDF: a text line, plus - optionally - a large dark
	 * rectangle and a rule (i.e. "a figure" whose loss must be detected).
	 */
	const build = (opts) => {
		const enc = (s) => new TextEncoder().encode(s);
		const chunks = [];
		let offset = 0;
		const offsets = {};
		const push = (s) => {
			const b = enc(s);
			chunks.push(b);
			offset += b.length;
		};
		push("%PDF-1.4\n");
		offsets[1] = offset; push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
		offsets[2] = offset; push("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
		offsets[3] = offset; push(
			"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792]"
			+ " /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R"
			+ (opts.annot ? " /Annots [6 0 R]" : "")
			+ " >>\nendobj\n");
		let stream = "BT /F1 18 Tf 72 700 Td (Text survives) Tj ET\n";
		if (opts.figure) {
			stream += "q 0.1 0.1 0.1 rg 80 180 450 260 re f Q\n"
				+ "0.2 0.2 0.2 RG 3 w 80 470 m 530 470 l S\n";
		}
		offsets[4] = offset; push(
			"4 0 obj\n<< /Length " + stream.length + " >>\nstream\n" + stream + "endstream\nendobj\n");
		offsets[5] = offset; push("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");
		if (opts.annot) {
			offsets[6] = offset;
			push("6 0 obj\n<< /Type /Annot /Subtype /Highlight /Rect [100 600 400 620]"
				+ " /QuadPoints [100 620 400 620 100 600 400 600] /C [1 1 0] /F 4 >>\nendobj\n");
		}
		const objCount = opts.annot ? 7 : 6;
		const xrefOffset = offset;
		let xref = "xref\n0 " + objCount + "\n0000000000 65535 f \n";
		for (let i = 1; i < objCount; i++) {
			xref += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
		}
		push(xref);
		push("trailer\n<< /Size " + objCount + " /Root 1 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF\n");
		const total = chunks.reduce((n, b) => n + b.length, 0);
		const out = new Uint8Array(total);
		let pos = 0;
		for (const b of chunks) {
			out.set(b, pos);
			pos += b.length;
		}
		return out;
	};

	const good = build({ figure: true, annot: false });
	const noFigure = build({ figure: false, annot: false });
	const withAnnot = build({ figure: true, annot: true });

	/* 1. control: identical bytes must pass ---------------------------------- */
	await step("verify-identical-passes", async () => {
		const r = await A.verifyRewrite(good, good, "");
		return {
			ok: r.ok,
			pages: r.pages,
			renderedPages: r.renderedPages,
			sampled: r.sampled,
		};
	});

	/* 2. the reported damage: text kept, figure gone -> must be rejected ------ */
	await step("verify-catches-lost-figure", async () => {
		const r = await A.verifyRewrite(good, noFigure, "");
		return {
			blocked: r.ok === false,
			reason: r.reason,
			failures: (r.failures || []).map(f => ({
				page: f.page, kind: f.kind, lostCells: f.lostCells,
				before: f.before, after: f.after,
			})),
		};
	});

	/* 3. a page that only gained a highlight must NOT be rejected ------------- */
	await step("verify-allows-added-annotation", async () => {
		const r = await A.verifyRewrite(good, withAnnot, "");
		return { ok: r.ok, failures: (r.failures || []).slice(0, 3) };
	});

	/* 4. real pipeline: write, then a second write must be a byte-level no-op -- */
	await step("overwrite-is-idempotent", async () => {
		const pdfPath = PathUtils.join(PathUtils.tempDir, "ap-verify-test.pdf");
		await IOUtils.write(pdfPath, build({ figure: true, annot: false }));
		const collection = new Z.Collection();
		collection.libraryID = Z.Libraries.userLibraryID;
		collection.name = "AnnotatePDF Verify " + Date.now();
		await collection.saveTx();
		let attachment = null;
		try {
			attachment = await Z.Attachments.importFromFile({
				file: Z.File.pathToFile(pdfPath),
				libraryID: Z.Libraries.userLibraryID,
				collections: [collection.id],
				title: "ap-verify-test",
			});
			await Z.Annotations.saveFromJSON(attachment, {
				key: newKey(),
				type: "highlight",
				text: "x",
				comment: "verify comment",
				color: "#ffd400",
				pageLabel: "1",
				sortIndex: "00001|000100|00201",
				position: { pageIndex: 0, rects: [[300, 400, 420, 412]] },
				authorName: "tester",
			});
			const srcPath = await attachment.getFilePathAsync();
			const r1 = await A.writeOverwrite(attachment, srcPath, "");
			const st1 = await IOUtils.stat(srcPath);
			const embedded = (await A.readEmbeddedAnnotations(srcPath, "", attachment.id)).length;
			const r2 = await A.writeOverwrite(attachment, srcPath, "");
			const st2 = await IOUtils.stat(srcPath);
			return {
				first: {
					status: r1.status,
					count: r1.count,
					unchanged: r1.unchanged === true,
					embeddedAfterWrite: embedded,
					verifiedPages: r1.verifiedPages,
					renderedPages: r1.renderedPages,
					sampled: r1.sampled,
				},
				second: {
					status: r2.status,
					unchanged: r2.unchanged === true,
				},
				fileUntouchedBySecondWrite: st1.size === st2.size
					&& st1.lastModified === st2.lastModified,
			};
		}
		finally {
			try {
				if (attachment) {
					const anns = attachment.getAnnotations().map(a => a.id);
					if (anns.length) {
						await Z.Items.erase(anns);
					}
					await Z.Items.erase([attachment.id]);
				}
				await collection.eraseTx();
			}
			catch (e) {
				Zotero.logError(e);
			}
			await IOUtils.remove(pdfPath, { ignoreAbsent: true }).catch(() => {});
		}
	});

	done(report);
})();
