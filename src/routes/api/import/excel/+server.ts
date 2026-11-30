import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { generateImportTemplate, parseImportWorkbook } from '$lib/server/import';
import { importTransactions } from '$lib/server/db';

const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** GET → download the empty import template (.xlsx). */
export const GET: RequestHandler = async () => {
	const buf = await generateImportTemplate();
	return new Response(new Uint8Array(buf), {
		headers: {
			'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
			'Content-Disposition': 'attachment; filename="Warung-Prana-Template-Import.xlsx"'
		}
	});
};

/**
 * POST multipart/form-data:
 *   file    – .xlsx in template format
 *   mode    – "append" (default) | "replace"
 *   dry_run – "1" to only validate & summarize without saving
 * The import is all-or-nothing: any row error aborts it.
 */
export const POST: RequestHandler = async ({ request }) => {
	let form: FormData;
	try {
		form = await request.formData();
	} catch {
		return json({ error: 'Upload file Excel tidak valid' }, { status: 400 });
	}

	const file = form.get('file');
	if (!(file instanceof File) || file.size === 0) {
		return json({ error: 'Pilih file Excel (.xlsx) terlebih dahulu' }, { status: 400 });
	}
	if (file.size > MAX_FILE_BYTES) {
		return json({ error: 'Ukuran file maksimal 10 MB' }, { status: 400 });
	}

	const mode = form.get('mode') === 'replace' ? 'replace' : 'append';
	const dryRun = form.get('dry_run') === '1';

	try {
		const parsed = await parseImportWorkbook(await file.arrayBuffer());
		const base = { summary: parsed.summary, errors: parsed.errors.slice(0, 50), error_count: parsed.errors.length };

		if (dryRun) return json({ ok: true, dry_run: true, ...base });

		if (parsed.errors.length > 0) {
			return json(
				{ error: `Ada ${parsed.errors.length} baris bermasalah, perbaiki dulu lalu upload ulang`, ...base },
				{ status: 400 }
			);
		}
		if (parsed.rows.length === 0) {
			return json({ error: 'Tidak ada baris transaksi di file', ...base }, { status: 400 });
		}

		const result = importTransactions(parsed.rows, { replace: mode === 'replace' });
		return json({ ok: true, mode, ...result, ...base });
	} catch (err) {
		const msg = err instanceof Error ? err.message : 'Gagal import Excel';
		return json({ error: msg }, { status: 400 });
	}
};
