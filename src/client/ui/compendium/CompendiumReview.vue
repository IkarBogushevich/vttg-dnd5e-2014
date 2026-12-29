<script setup lang="ts">
  import type { TypedWebSocketClient, CompendiumTreeNode } from '@vtt/shared';
  import type { Feature } from '@vtt/shared/system/dnd.js';
  import type { Component } from 'vue';

  import { computed, nextTick, onBeforeUnmount, onErrorCaptured, provide, ref, shallowRef } from 'vue';
  import { loadCompendiumManifests } from '@/core/compendiumDataClient';
  import { useFeatModal } from '../../composables/useFeatModal';
  import ActorDescriptionModal from '../actor/ActorDescriptionModal.vue';
  import BackgroundDetailModal from '../actor/background/BackgroundDetailModal.vue';
  import ClassDetailModal from '../actor/class/ClassDetailModal.vue';
  import EquipmentDetailModal from '../actor/EquipmentDetailModal.vue';
  import ToolDetailModal from '../actor/ToolDetailModal.vue';
  import SpeciesDetailModal from '../actor/species/SpeciesDetailModal.vue';
  import SpellDetailModal from '../actor/SpellDetailModal.vue';
  import WeaponDetailModal from '../actor/WeaponDetailModal.vue';
  import { cardReviewFrame } from './cardReview';
  import ReviewFrame from './ReviewFrame.vue';
  import { reviewGeometry } from './reviewGeometry';
  import { checkLocalRules } from './checkLocalRules';
  import { checkDmgItems } from './checkDmgItems';

  const props = defineProps<{ socket: TypedWebSocketClient }>();
  defineEmits<{ close: [] }>();
  provide(cardReviewFrame, ReviewFrame);
  const { featDescriptionProps } = useFeatModal();
  const books = ['phb-2014', 'dmg-2014'];
  const kinds = ['species', 'background', 'class', 'spell', 'feat', 'weapon', 'equipment', 'tool', 'glossary'];
  type Entry = {
    id: string; key?: string; name: string; type?: string; description?: string;
    higherLevelDescription?: string; features?: { description?: string }[];
    category?: string; nameEn?: string; sourceKey?: string;
    featGrant?: { featureDescription?: string };
    subclasses?: { key: string; description?: string; features?: {description?: string}[] }[];
  };
  type Card = { book: string; kind: string; entry: Entry; view: Component; args: object };
  type Row = {
    book: string; kind: string; id: string; name: string; issues: string[];
    tables: number; expectedTables: number; length: number; paragraphs: number;
    sourceLength: number; width: number; availableWidth: number; frameWidth: number; overflow: number;
    subclasses: {key:string; tables:number; expected:number}[];
  };
  function card(book: string, kind: string, entry: Entry): Card {
    const make = (view: Component, args: object) => ({ book, kind, entry, view, args });
    switch (kind) {
      case 'species': return make(SpeciesDetailModal, { speciesDefinition: entry, packId: book });
      case 'class': return make(ClassDetailModal, { classDefinition: entry, packId: book, reviewSubclasses: true });
      case 'background': return make(BackgroundDetailModal, { backgroundDefinition: entry });
      case 'spell': return make(SpellDetailModal, { spell: entry });
      case 'weapon': return make(WeaponDetailModal, { item: entry });
      case 'equipment': return make(EquipmentDetailModal, { item: entry });
      case 'tool': return make(ToolDetailModal, { item: entry });
      case 'feat': return make(ActorDescriptionModal, featDescriptionProps(entry as Feature));
      case 'glossary': return make(ActorDescriptionModal, {
        title: entry.name, subtitle: entry.nameEn, sourceKey: entry.sourceKey, description: entry.description,
        fields: entry.category ? [{ badges: [{ text: entry.category, color: 'neutral' }] }] : undefined,
      });
      default: throw Error(kind);
    }
  }

  const host = ref<HTMLElement>();
  const current = shallowRef<Card[]>([]);
  const records = shallowRef<Row[]>([]);
  const errors = ref<string[]>([]);
  const checks = ref<string[]>([]);
  const status = ref('Проверка содержимого карточек в этом мире');
  const running = ref(false);
  const filter = ref('');
  const issuesOnly = ref(true);
  const selected = ref('');
  const counts = computed(() => books.map(book =>
    book.slice(0, 3).toUpperCase() + ' ' + records.value.filter(r => r.book === book).length
  ).join(' · '));
  const warnings = computed(() => records.value.filter(r => r.issues.length));
  const results = computed(() => (issuesOnly.value ? warnings.value : records.value)
    .filter(r => (r.name + ' ' + r.issues.join(' ')).toLowerCase().includes(filter.value.trim().toLowerCase())));
  const totals = computed(() => records.value.reduce((n, r) => n + r.tables, 0));
  const lookup = new Map<string, Card>();
  const sections = ref<string[]>([]);
  let cancelRead: (() => void) | undefined;
  let generation = 0;
  let renderingError = '';
  onErrorCaptured((err) => {
    renderingError = String(err).slice(0, 240);
    errors.value.push(current.value.map(c => c.entry.name).join(', ') + ' — ' + renderingError);
    return false;
  });
  function stop() {
    generation++;
    cancelRead?.();
    running.value = false;
    current.value = [];
    status.value = 'Остановлено';
  }
  onBeforeUnmount(stop);

  const plain = (s: string) => s.toLowerCase().replace(/[^а-яёa-z0-9]/g, '');
  function readSection(file: string): Promise<Entry[]> {
    const socket = props.socket;
    return new Promise((resolve, reject) => {
      function cleanup() {
        clearTimeout(timer);
        socket.off('compendium:data', receive);
        cancelRead = undefined;
      }
      function receive(key: string, records: unknown[]) {
        if (key !== file) return;
        cleanup();
        resolve(records as Entry[]);
      }
      const timer = setTimeout(() => {
        cleanup();
        reject(Error('Нет ответа от раздела ' + file));
      }, 12000);
      cancelRead = () => { cleanup(); resolve([]); };
      socket.on('compendium:data', receive);
      socket.emit('compendium:request-data', file);
    });
  }
  function leaves(nodes: readonly CompendiumTreeNode[]): CompendiumTreeNode[] {
    return nodes.flatMap(n => [...(n.dataFile ? [n] : []), ...leaves(n.children ?? [])]);
  }
  function inspect(c: Card, node?: HTMLElement): Row {
    const { entry, kind, book } = c;
    const id = entry.id || entry.key || '';
    const issues: string[] = [];
    const { body, width, availableWidth, frameWidth, overflow } = reviewGeometry(node);
    const title = node?.querySelector('[data-review-name]')?.textContent ?? '';
    const text = body?.textContent ?? '';
    const clean = plain(text);
    const tables = body?.querySelectorAll('table') ?? [];
    const fragments = [entry.description, entry.higherLevelDescription, entry.featGrant?.featureDescription];
    if (kind === 'class' || kind === 'species') {
      fragments.push(...(entry.features ?? []).map(f => f.description));
    }
    const source = fragments.filter(Boolean).join('\n');
    const subclasses: {key:string; tables:number; expected:number}[] = [];
    for (const sub of entry.subclasses ?? []) {
      const el = Array.from(body?.querySelectorAll('[data-review-subclass]') ?? [])
        .find(n => n.getAttribute('data-review-subclass') === sub.key);
      const parts = [sub.description, ...(sub.features ?? []).map(f => f.description)];
      const expected = (parts.join('\n').match(/^\s*\|\s*:?-{3,}/gm) ?? []).length;
      const count = el?.querySelectorAll('table').length ?? 0;
      const contents = plain(el?.textContent ?? '');
      if (!el || count < expected || !contents) issues.push('Подкласс ' + sub.key);
      for (const part of parts) {
        const cleaned = plain((part ?? '').replace(/<[^>]+>/g,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1'));
        if (cleaned.length > 35 && (!contents.includes(cleaned.slice(0,32)) || !contents.includes(cleaned.slice(-32)))) {
          issues.push('Текст подкласса ' + sub.key);
          break;
        }
      }
      subclasses.push({key:sub.key, tables:count, expected});
    }
    const expectedTables = (source.match(/^\s*\|\s*:?-{3,}/gm) ?? []).length;
    if (!availableWidth || !frameWidth || !width || !clean || !body?.scrollHeight) issues.push('Пустое окно');
    if (renderingError) issues.push('Ошибка компонента');
    if (!id || !entry.name || plain(title) !== plain(entry.name)) issues.push('Заголовок');
    if (!entry.description?.trim()) issues.push('Нет описания');
    if (tables.length < expectedTables) issues.push('Потеря таблицы');
    if (Array.from(tables).some(t =>
      !t.rows.length || Array.from(t.rows).some(r => !r.cells.length || !r.textContent?.trim())
    )) issues.push('Пустая строка таблицы');
    if (overflow > 2) issues.push('Выход за край');
    if (/�|\b(?:undefined|NaN|land-vehicles|water-vehicles)\b|\[object Object\]|ДРИЗЗТ ДО[’']УРДЕН помимо/.test(text)) {
      issues.push('Служебный текст');
    }
    if (/\|\s*:?-{3,}:?\s*\||\*\*[^*\n]{3,}\*\*/.test(text)) issues.push('Разметка в тексте');
    for (const fragment of fragments) {
      if (!fragment) continue;
      const normalized = plain(fragment.replace(/<[^>]+>/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'));
      if (normalized.length > 35 && (!clean.includes(normalized.slice(0, 32)) || !clean.includes(normalized.slice(-32)))) {
        issues.push('Проверить начало или конец текста');
        break;
      }
    }
    return { book, kind, id, name: entry.name, issues, subclasses, length: text.length, sourceLength: source.length,
      tables: tables.length, expectedTables, paragraphs: body?.querySelectorAll('p').length ?? 0,
      width, availableWidth, frameWidth, overflow };
  }
  async function run() {
    if (running.value) return;
    const token = ++generation;
    running.value = true;
    errors.value = [];
    checks.value = [];
    records.value = [];
    lookup.clear();
    current.value = [];
    selected.value = '';
    filter.value = '';
    const rows: Row[] = [];
    try {
      sections.value = [];
      const packs = await loadCompendiumManifests(props.socket);
      if (token !== generation) return;
      const bundledId = 'ikarushka-2014';
      const useBundle = packs.some(p => p.id === bundledId) && !books.every(id => packs.some(p => p.id === id));
      for (const pack of packs) {
        if (useBundle ? pack.id !== bundledId : !books.includes(pack.id)) continue;
        for (const node of leaves(pack.tree)) {
          if (!node.dataFile) continue;
          status.value = 'Загрузка раздела ' + node.dataFile;
          const entries = await readSection(node.dataFile);
          if (token !== generation) return;
          sections.value.push([node.dataFile,node.dataKind,entries.length].join(' · '));
          if (!entries.length) errors.value.push('Пустой раздел ' + node.dataFile);
          for (const entry of entries) {
            if (entry.type === 'separator') continue;
            const kind = node.dataKind || entry.type || '';
            if (!kinds.includes(kind)) {
              const issue = 'Неизвестный тип раздела ' + node.dataFile + ' (' + kind + ')';
              if (!errors.value.includes(issue)) errors.value.push(issue);
              continue;
            }
            const book = useBundle ? entry.sourceKey + '-2014' : pack.id;
            const key = book + '/' + kind + '/' + (entry.id || entry.key);
            if (lookup.has(key)) errors.value.push('Повтор ключа ' + key);
            lookup.set(key, { ...card(pack.id, kind, entry), book });
          }
        }
      }
      const all = [...lookup.values()];
      if (useBundle) {
        const expected = { 'phb-2014': 573, 'dmg-2014': 1068 };
        for (const [book, n] of Object.entries(expected)) {
          if (all.filter(c => c.book === book).length !== n) errors.value.push('Неполный раздел ' + book);
        }
      }
      try {
        checks.value = checkLocalRules(all.filter(c => c.book === 'phb-2014').map(c => c.entry), useBundle);
        if (useBundle) checks.value.push(checkDmgItems(all.filter(c => c.book === 'dmg-2014').map(c => c.entry)));
      } catch (e) { errors.value.push('Механики — ' + String(e).slice(0,150)); }
      for (const book of books) {
        if (!all.some(c => c.book === book)) errors.value.push('Не найдена книга ' + book);
      }
      for (let i = 0; i < all.length;) {
        if (generation !== token) return;
        // A class mounts all its subclasses. Keep it separate so a render error
        // does not flag unrelated neighbours in the same frame.
        let end = i + 1;
        if (all[i].kind !== 'class') {
          while (end < all.length && end < i + 5 && all[end].kind !== 'class') end++;
        }
        const group = all.slice(i, end);
        renderingError = '';
        status.value = 'Проверено ' + i + ' из ' + all.length + ' · ' + group[0].entry.name;
        current.value = group;
        await nextTick();
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        await nextTick();
        if (generation !== token) return;
        for (const [pos, c] of group.entries()) {
          rows.push(inspect(c, host.value?.children[pos] as HTMLElement | undefined));
        }
        i += group.length;
        if (i % 25 < 5 || i === all.length) records.value = rows.slice();
      }
      status.value = 'Отрисовано ' + rows.length + ' из ' + all.length;
      issuesOnly.value = warnings.value.length > 0;
    } catch (error) {
      if (token !== generation) return;
      errors.value.push(String(error));
      status.value = 'Проверка прервана';
    } finally {
      if (token === generation) {
        records.value = rows.slice();
        current.value = [];
        running.value = false;
      }
    }
  }
  function showResults() {
    current.value = [];
    selected.value = '';
  }
  function select(row: Row) {
    const key = row.book + '/' + row.kind + '/' + row.id;
    const item = lookup.get(key);
    if (!item) return;
    selected.value = key;
    current.value = [item];
    if (host.value) host.value.scrollTo(0, 0);
  }
  function save() {
    const payload = JSON.stringify({ at: new Date().toISOString(), status: status.value,
      sections: sections.value, errors: errors.value, checks: checks.value, rows: records.value }, null, 2);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
    link.download = 'vttg-review-' + Date.now() + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
</script>

<template>
  <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-3">
    <div v-if="selected" class="flex flex-wrap items-center gap-2">
      <UButton size="sm" variant="outline" @click="showResults">К результатам</UButton>
      <UButton size="sm" color="neutral" variant="ghost" @click="$emit('close')">К списку</UButton>
    </div>
    <template v-else>
      <div class="flex flex-wrap items-center gap-2">
        <strong>Проверка карточек · 2014</strong>
        <UButton v-if="!running" size="sm" @click="run">Проверить карточки</UButton>
        <UButton v-else size="sm" @click="stop">Остановить</UButton>
        <UButton v-if="records.length && !running" size="sm" variant="outline" @click="save">Скачать отчёт</UButton>
        <UButton size="sm" color="neutral" variant="ghost" @click="$emit('close')">К списку</UButton>
      </div>
      <div>{{ status }}</div>
      <div v-if="checks.length" class="text-sm text-muted">Проверка на копии листа · {{ checks.join(' · ') }}</div>
      <div>{{ counts }} · Таблиц {{ totals }} · Замечаний по карточкам {{ warnings.length }}</div>
      <div v-if="errors.length" class="text-error">{{ errors.slice(0, 3).join(' · ') }}</div>
      <div v-if="!running && !records.length" class="text-muted">
        Здесь можно проверить содержимое карточек и вкладок без переноса записей на лист.
        Сверку правил и проверку действий проводи отдельно.
      </div>
    </template>
    <div v-show="current.length" ref="host" class="min-h-0 min-w-0 flex-1 overflow-auto"
      :inert="running" :aria-hidden="running">
      <div v-for="c in current" :key="c.book + '/' + c.kind + '/' + (c.entry.id || c.entry.key)" class="w-full min-w-0">
        <component :is="c.view" v-bind="c.args" :open="true" :z-index="1" />
      </div>
    </div>
    <template v-if="records.length && !running">
      <div v-show="!selected" class="flex flex-wrap items-center gap-2">
        <UInput v-model="filter" placeholder="Название или замечание" />
        <label><input v-model="issuesOnly" type="checkbox" /> Только с замечаниями</label>
        <span>Найдено {{ results.length }}</span>
      </div>
      <div v-show="!selected" class="min-h-0 flex-1 overflow-auto">
        <button v-for="r in results" :key="r.book + r.kind + r.id" type="button"
          class="block w-full border-b border-default p-2 text-left hover:bg-elevated" @click="select(r)">
          {{ r.name }} · {{ r.book.slice(0, 3).toUpperCase() }} · {{ r.tables }} табл.
          {{ r.issues.join(', ') }}
        </button>
      </div>
    </template>
  </div>
</template>
