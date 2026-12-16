import { prepareCampaign } from '$lib/campaign-purposes';
import { campaignDestination, validCampaignDetails } from './campaign-write';

export const maxCsvBytes = 256 * 1024;
export const maxCsvRows = 100;

export async function readCampaignCsv(request: Request) {
	const reader = request.body?.getReader();
	if (!reader) throw new Error('Choose a CSV file.');
	const decoder = new TextDecoder('utf-8', { fatal: true });
	let csv = '';
	let size = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > maxCsvBytes) throw new Error('Choose a CSV file up to 256 KB.');
			csv += decoder.decode(value, { stream: true });
		}
		return csv + decoder.decode();
	} finally {
		await reader.cancel().catch(() => {});
		reader.releaseLock();
	}
}

function csvRecords(csv: string) {
	const records: { line: number; fields: string[]; malformed: boolean }[] = [];
	let fields: string[] = [];
	let field = '';
	let line = 1;
	let start = 1;
	let quoted = false;
	let closed = false;
	let malformed = false;

	for (let index = 0; index <= csv.length; index++) {
		const char = csv[index];
		if (quoted && char !== undefined) {
			if (char === '"' && csv[index + 1] === '"') {
				field += '"';
				index++;
			} else if (char === '"') {
				quoted = false;
				closed = true;
			} else {
				field += char;
				if (char === '\n' || (char === '\r' && csv[index + 1] !== '\n')) line++;
			}
			continue;
		}
		if (char === ',' || char === '\n' || char === '\r' || char === undefined) {
			fields.push(field);
			if (char !== ',') {
				if (fields.length > 1 || field.trim() || malformed || quoted || closed) {
					records.push({ line: start, fields, malformed: malformed || quoted });
					if (records.length > maxCsvRows + 1)
						throw new Error('Import up to 100 data rows per CSV file.');
				}
				if (char === '\r' && csv[index + 1] === '\n') index++;
				start = ++line;
				fields = [];
				malformed = false;
			}
			field = '';
			closed = false;
		} else if (char === '"' && !field && !closed) {
			quoted = true;
		} else {
			if (closed || char === '"') malformed = true;
			field += char;
		}
	}
	return records;
}

export function previewCampaignCsv(csv: string, origin: string) {
	const [header, ...records] = csvRecords(csv);
	const columns = header?.fields.map((value) => value.trim().toLowerCase()) ?? [];
	const titleIndex = columns.indexOf('title');
	const urlIndex = columns.indexOf('url');
	const descriptionIndex = columns.indexOf('description');
	if (
		header?.malformed ||
		titleIndex < 0 ||
		urlIndex < 0 ||
		new Set(columns).size !== columns.length ||
		columns.some((name) => !['title', 'url', 'description'].includes(name))
	)
		throw new Error('Use the CSV headers title and url, with an optional description column.');
	if (!records.length) throw new Error('Add at least one campaign row.');

	return records.map(({ line, fields, malformed }) => {
		const title = fields[titleIndex]?.trim() ?? '';
		const description = fields[descriptionIndex] ?? '';
		const url = fields[urlIndex]?.trim() ?? '';
		try {
			if (malformed || fields.length !== columns.length)
				throw new Error('Check the CSV quotes and number of columns.');
			if (!validCampaignDetails(title, description))
				throw new Error(
					'Enter a title up to 200 characters and a description up to 5,000 characters.'
				);
			if (url.length > 5000 || url.includes('\0'))
				throw new Error('Enter a URL up to 5,000 characters.');
			const prepared = prepareCampaign('url', { url });
			const destination = campaignDestination(prepared.destination, origin);
			return { line, title, description, url, destination };
		} catch (error) {
			return {
				line,
				title,
				url,
				error: error instanceof Error ? error.message : 'Invalid campaign row.'
			};
		}
	});
}
