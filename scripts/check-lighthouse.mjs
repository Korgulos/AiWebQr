import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [url, ...files] = process.argv.slice(2);
assert.equal(files.length, 3, 'Expected three Lighthouse reports');
const reports = await Promise.all(
	files.map(async (file) => JSON.parse(await readFile(file, 'utf8')))
);

for (const report of reports) {
	assert.ok(!report.runtimeError, report.runtimeError?.message);
	assert.equal(report.finalDisplayedUrl, url, 'Lighthouse landed on an unexpected URL');
}

const metrics = [
	['SEO', (report) => (report.categories.seo.score ?? NaN) * 100, '>= 90', (value) => value >= 90],
	[
		'Performance',
		(report) => (report.categories.performance.score ?? NaN) * 100,
		'>= 60',
		(value) => value >= 60
	],
	[
		'Largest Contentful Paint (ms)',
		(report) => report.audits['largest-contentful-paint'].numericValue,
		'<= 4000',
		(value) => value <= 4000
	],
	[
		'Cumulative Layout Shift',
		(report) => report.audits['cumulative-layout-shift'].numericValue,
		'<= 0.25',
		(value) => value <= 0.25
	],
	['Accessibility', (report) => (report.categories.accessibility.score ?? NaN) * 100],
	['Best practices', (report) => (report.categories['best-practices'].score ?? NaN) * 100]
];

console.log('### Mobile Lighthouse');
console.log(`\n${url}\n`);
console.log('| Metric | Median | Budget | Result |');
console.log('| --- | ---: | ---: | --- |');
for (const [label, measure, budget, passes] of metrics) {
	const values = reports.map(measure).sort((a, b) => a - b);
	assert.ok(values.every(Number.isFinite), `Missing ${label} measurements`);
	const median = values[1];
	const failed = passes && !passes(median);
	console.log(
		`| ${label} | ${Number(median.toFixed(3))} | ${budget ?? '—'} | ${failed ? 'Fail' : budget ? 'Pass' : 'Recorded'} |`
	);
	if (failed) process.exitCode = 1;
}
