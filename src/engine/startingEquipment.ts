/**
 * Стартовое снаряжение предыстории и класса — позициями, а не строкой.
 *
 * Вариант снаряжения приезжает из компендиума в двух видах сразу: готовая
 * строка для чтения (`description`) и разбор по позициям (`items`/`coins`).
 * Источник правды — позиции: их правит форма, по ним мастер кладёт предметы в
 * инвентарь, их же видит игрок в мастере. Строка остаётся запасным видом для
 * записей БЕЗ позиций (старые паки, свои предыстории) — по ним автовыдавать
 * нечего, и показать, кроме строки, тоже нечего.
 *
 * @module system/dnd/startingEquipment
 */

import type { DnDGameItem } from './dndEntities.js';
import type { DnDCurrency } from './types.js';

/**
 * Разделы компендиума, в которых живут предметы стартового снаряжения. Один
 * список на всех: по нему позиция и ищется при выдаче, и выбирается в форме.
 */
export const STARTING_EQUIPMENT_ITEM_KINDS = [
  'equipment',
  'weapon',
  'tool',
] as const;

/** Позиция варианта стартового снаряжения. */
export interface StartingEquipmentItem {
  /** Одна позиция на выбор, например молитвенник либо молитвенный барабан. */
  alternatives?: StartingEquipmentItem[];
  /**
   * Слаг страницы предмета на сайте (`dagger-phb`) — по нему позиция ищется в
   * компендиуме. Пусто — свободное уточнение вроде «древние карты»: карточки за
   * ним нет, и в инвентарь оно ложится обычным предметом по названию.
   */
  url?: string;
  /** Название предмета */
  name: string;
  /** Количество; по умолчанию 1 */
  quantity?: number;
  /** Уточнение к позиции («по вашему выбору»), записанное в мире */
  note?: string;
  /**
   * То же уточнение из компендиума TTG: выгрузка сайта отдаёт его под этим
   * именем. Читать через {@link startingEquipmentNote}.
   */
  description?: string;
}

/**
 * Уточнение к позиции: записанное в мире (`note`) либо пришедшее из компендиума
 * (`description`). Без второго «по вашему выбору» у позиций из компендиума
 * терялось.
 *
 * @param item - позиция варианта
 * @returns уточнение; нет — пустая строка
 */
export function startingEquipmentNote(item: StartingEquipmentItem): string {
  return (item.note ?? item.description ?? '').trim();
}

/**
 * Вариант стартового снаряжения — общая часть предыстории и класса. Свои поля
 * (метка варианта у класса, золотая альтернатива у предыстории) остаются в их
 * собственных типах.
 */
export interface StartingEquipmentOption {
  /** Видимая строка варианта с живыми ссылками на карточки */
  description: string;
  /** Позиции варианта; пусто — автовыдавать нечего */
  items?: StartingEquipmentItem[];
  /** Количество ЗОЛОТЫХ монет варианта: стартовые деньги везде золотые */
  coins?: number;
}

/** Неполный выбор нельзя незаметно заменить общим названием или первым предметом. */
export function chooseStartingEquipment(
  items: StartingEquipmentItem[],
  selection: Record<number, number>,
): StartingEquipmentItem[] | null {
  const resolved: StartingEquipmentItem[] = [];
  for (const [index, item] of items.entries()) {
    if (!item.alternatives?.length) {
      resolved.push(item);
      continue;
    }
    const choice = item.alternatives[selection[index]];
    if (!choice) return null;
    resolved.push(choice);
  }
  return resolved;
}

/** Вариант уже выданной группы или однозначное совпадение с владением.
 * Номера вариантов определяем по ссылкам, а не по порядку в справочнике. */
export function suggestKitChoices(
  items: StartingEquipmentItem[],
  tools: readonly string[],
  inventory: readonly DnDGameItem[] = [],
): Record<number, number> {
  const result: Record<number, number> = {};
  for (const [pos, item] of items.entries()) {
    const options = item.alternatives;
    if (!options?.length) continue;
    const held = options.findIndex(opt => inventory.some(i => matchesKitItem(i, opt)));
    if (held !== -1) {
      result[pos] = held;
      continue;
    }
    const matches = options.filter(opt => opt.url && tools.includes(opt.url.replace(/-phb$/, '')));
    if (matches.length === 1) result[pos] = options.indexOf(matches[0]);
  }
  return result;
}

function matchesKitItem(held: DnDGameItem, item: StartingEquipmentItem): boolean {
  if (held.name === item.name || held.name === item.url) return true;
  if (item.url === 'club-phb' && held.name === 'Дубинка') return true;
  return !!held.baseToolType && item.url === held.baseToolType + '-phb';
}

/** Повторная выдача только недостающих позиций. Не изменяет исходные записи.
 * Любой уже полученный вариант закрывает всю свою группу выбора. */
export function missingKitItems(
  items: StartingEquipmentItem[],
  choices: Record<number, number>,
  inventory: readonly DnDGameItem[],
): StartingEquipmentItem[] | null {
  const resolved = chooseStartingEquipment(items, choices);
  if (!resolved) return null;
  const missing: StartingEquipmentItem[] = [];
  const available = inventory.map(i => i.quantity ?? 1);
  for (const [pos, selected] of resolved.entries()) {
    let needed = startingEquipmentQuantity(selected);
    const options = items[pos].alternatives;
    const candidates = options?.length ? options : [selected];
    for (const [index, held] of inventory.entries()) {
      if (!candidates.some(candidate => matchesKitItem(held, candidate))) continue;
      const taken = Math.min(needed, Math.max(0, available[index]));
      available[index] -= taken;
      needed -= taken;
      if (!needed) break;
    }
    if (needed) missing.push({ ...selected, quantity: needed });
  }
  return missing;
}

/** До 0.1.12 при отсутствии карточки создавался простой пустой предмет.
 * Обновляем только такие заглушки этой предыстории по запросу игрока.
 * Уникальный id, количество, состояние и дополнительные поля остаются на листе. */
export function restoreKitDetails(
  inventory: readonly DnDGameItem[],
  backgroundKey: string,
  items: StartingEquipmentItem[],
  index: ReadonlyMap<string, DnDGameItem>,
): DnDGameItem[] {
  const options = items.flatMap(item => item.alternatives?.length ? item.alternatives : [item]);
  return inventory.map(held => {
    if (held.grantedBy?.kind !== 'background' || held.grantedBy.key !== backgroundKey
      || held.type !== 'equipment' || held.rarity !== 'none' || held.description !== ''
      || held.weight !== 0 || held.cost !== '' || held.isReadOnly) return held;
    const opt = options.find(item => held.name === item.name || held.name === item.url);
    const record = opt?.url ? index.get(opt.url.toLowerCase()) : undefined;
    if (!opt || !record?.description || record.isMagical) return held;
    return {
      ...record, ...held, name: opt.name, type: record.type, description: record.description,
      cost: record.cost, rarity: record.rarity, weight: record.weight, isReadOnly: false,
    };
  });
}

/** Количество позиции с поправкой на незаполненное поле. */
export function startingEquipmentQuantity(item: StartingEquipmentItem): number {
  const quantity = item.quantity;

  return quantity === undefined || quantity < 1 ? 1 : Math.round(quantity);
}

/**
 * Есть ли у варианта что выдавать автоматически. Вариант без позиций и без
 * монет — только текст: мастер покажет его, но в инвентарь ничего не положит.
 *
 * @param option - вариант снаряжения
 */
export function hasGrantableEquipment(
  option: StartingEquipmentOption,
): boolean {
  return Boolean(option.items?.length) || Boolean(option.coins);
}

/** -1 means an explicit opt-out. null means a decision is still required. */
export function initialBackgroundKit(options: StartingEquipmentOption[], alreadyGranted: boolean): number | null {
  if (alreadyGranted && options.some(hasGrantableEquipment)) return -1;
  return options.length === 1 && hasGrantableEquipment(options[0]) ? 0 : null;
}

/** Treat unanswered kit and item choices separately from an intentional skip. */
export function resolveBackgroundKit(
  options: StartingEquipmentOption[],
  index: number | null,
  choices: Record<number, number>,
): { items: StartingEquipmentItem[]; coins: number } | null {
  if (index === -1 || !options.some(hasGrantableEquipment)) return { items: [], coins: 0 };
  if (index === null || !options[index]) return null;
  const option = options[index];
  const items = chooseStartingEquipment(option.items ?? [], choices);
  return items && { items, coins: option.coins ?? 0 };
}

/**
 * Кошелёк после стартовых денег выбранного варианта. Монеты варианта
 * добавляются к тому, что уже есть, а не заменяют кошелёк: предыстория и
 * класс дают деньги по отдельности, и вторые не должны стирать первые.
 *
 * @param currency - кошелёк персонажа до выдачи
 * @param coins - золотые монеты варианта; не больше нуля — выдавать нечего
 * @returns новый кошелёк; исходный не меняется
 */
export function addStartingCoins(
  currency: DnDCurrency,
  coins: number,
): DnDCurrency {
  if (coins <= 0) {
    return currency;
  }

  return { ...currency, gp: currency.gp + Math.round(coins) };
}
