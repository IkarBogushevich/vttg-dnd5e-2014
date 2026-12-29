import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const { outputFiles } = await build({
  entryPoints: ['src/client/ui/compendium/reviewGeometry.ts'],
  bundle: true, platform: 'node', format: 'esm', write: false,
});
const { reviewGeometry } = await import('data:text/javascript;base64,' +
  Buffer.from(outputFiles[0].contents).toString('base64'));

function measure(available, outer, titleExtra = 0, bodyExtra = 0) {
  const body = { clientWidth: outer - 32, scrollWidth: outer - 32 + bodyExtra };
  const frame = {
    offsetWidth: outer, clientWidth: outer, scrollWidth: outer + titleExtra,
    querySelector: key => key === '[data-review-body]' ? body : null,
  };
  return reviewGeometry({
    clientWidth: available, scrollWidth: Math.max(outer, available),
    querySelector: key => key === '[data-card-review]' ? frame : null,
  });
}

// The old body-only check gave zero for Sewer Plague at a width of 768.
assert.equal(measure(744, 800).width, 768);
assert.equal(measure(744, 800).overflow, 56);
assert.equal(measure(744, 1000).overflow, 256);
assert.equal(measure(744, 480, 12).overflow, 12);
assert.equal(measure(744, 480, 0, 27).overflow, 27);
assert.equal(reviewGeometry().width, 0);
for (const available of [288, 352, 744, 800, 1160]) {
  for (const preferred of [480, 800, 1000]) {
    assert.equal(measure(available, Math.min(preferred, available)).overflow, 0);
  }
}

// Optional second step: check real measured dimensions in an exported TTG report.
const report = process.argv.find(arg => arg.startsWith('--report='));
if (report) {
  const data = JSON.parse(readFileSync(report.slice('--report='.length), 'utf8'));
  assert.deepEqual(data.errors, []);
  assert(data.rows.length > 0);
  for (const row of data.rows) {
    assert(row.availableWidth > 0 && row.frameWidth > 0 && row.width > 0, row.name + ' / нет размеров');
    assert(row.width <= row.frameWidth && row.frameWidth <= row.availableWidth + 2, row.name + ' / ширина');
    assert(row.overflow >= 0 && row.overflow <= 2, row.name + ' / выход за край');
  }
  console.log('TTG, проверены размеры карточек:', data.rows.length);
}
console.log('Границы окна, заголовок и текст карточек проверены на контрольных размерах.');
