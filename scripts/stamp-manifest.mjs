/**
 * Проставляет в `system.json` версию релиза и ссылки на артефакты GitHub.
 *
 * Запускается в CI ПЕРЕД сборкой: `npm run build` копирует манифест в `dist/`,
 * поэтому и внутри архива, и в отдельно выложенном `system.json` окажутся уже
 * правильные значения.
 *
 * Две ссылки различаются НАМЕРЕННО:
 * - `download` — архив КОНКРЕТНОЙ версии (тег фиксирован);
 * - `manifest` — «latest» у GitHub: этот адрес всегда отдаёт манифест самого
 *   свежего релиза. Именно по нему VTTG проверяет обновления, поэтому он обязан
 *   быть постоянным и не зависеть от номера версии.
 *
 * Использование: node scripts/stamp-manifest.mjs <tag> <owner/repo>
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MANIFEST_PATH = path.join(ROOT, 'system.json');

const [tag, repository, mode] = process.argv.slice(2);

if (!tag || !repository) {
  console.error(
    'Использование: node scripts/stamp-manifest.mjs <tag> <owner/repo>',
  );

  process.exit(1);
}

// Тег вида `v1.2.3` → версия `1.2.3` (VTTG сравнивает версии по числам).
// У раннего выпуска v0.1.14 уже есть свой архив. Стабильный тег нужен
// только для GitHub, в приложении обе сборки имеют числовую версию.
const version = tag.replace(/^v/, '').replace(/-(stable|preview)$/, '');
const preview = tag === 'v0.1.14' || tag.endsWith('-preview');

if (!/^\d+(?:\.\d+)*$/.test(version)) {
  console.error(
    `Тег "${tag}" не похож на версию: ожидается v1.2.3 — иначе VTTG не сможет `
      + 'сравнить версии и не увидит обновление.',
  );

  process.exit(1);
}

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf-8'));
if ((mode === '--check-release' || tag.endsWith('-stable')) && (version !== manifest.version ||
  version !== JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version)) {
  throw new Error('Версия тега расходится с system.json или package.json');
}
if (mode === '--check-release') {
  const lock = JSON.parse(readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
  if (lock.version !== version || lock.packages[''].version !== version) {
    throw new Error('Версия тега расходится с package-lock.json');
  }
  // checkout@v4 switches to the tag's commit. The whole history is needed
  // for --is-ancestor when main has moved on since tagging.
  if (!preview) {
    try {
      execFileSync('git', ['merge-base', '--is-ancestor', 'HEAD', 'refs/remotes/origin/main'], { cwd: ROOT });
    } catch (error) {
      throw new Error('Стабильный выпуск должен входить в origin/main. Проверь историю и ветку.', { cause: error });
    }
  }
  const channel = preview ? 'preview' : 'stable';
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `channel=${channel}\n`);
  console.log(`[stamp-manifest] ${tag} → ${channel}`);
}
const releaseBase = `https://github.com/${repository}/releases`;
const archiveName = `${manifest.id}.zip`;

const stamped = {
  ...manifest,
  version,
  url: `https://github.com/${repository}`,
  // Архив ИМЕННО этой версии.
  download: `${releaseBase}/download/${tag}/${archiveName}`,
  // Постоянный адрес свежего манифеста — канал обновлений.
  manifest: `${releaseBase}/latest/download/system.json`,
  readme: `https://github.com/${repository}/blob/${tag}/README.md`,
  bugs: `https://github.com/${repository}/issues`,
  changelog: `${releaseBase}`,
  license: `https://github.com/${repository}/blob/${tag}/LICENSE`,
};

writeFileSync(MANIFEST_PATH, `${JSON.stringify(stamped, null, 2)}\n`, 'utf-8');

console.log(`[stamp-manifest] ${manifest.id} → версия ${version}`);
console.log(`[stamp-manifest] download: ${stamped.download}`);
console.log(`[stamp-manifest] manifest: ${stamped.manifest}`);
