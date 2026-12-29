<script setup lang="ts">
  import type { TypedWebSocketClient } from '@vtt/shared';
  import type {
    BackgroundDefinition, DnDActor, DnDGameItem, StartingEquipmentItem,
  } from '@vtt/shared/system/dnd.js';
  import type { EquipmentIndex } from '../../../composables/useStartingEquipment';

  import { computed, ref, shallowRef } from 'vue';
  import { isRecord } from '@vtt/shared';
  import { missingKitItems, restoreKitDetails, suggestKitChoices } from '@vtt/shared/system/dnd.js';
  import { loadCompendiumKindByPack } from '@/core/compendiumDataClient';
  import { buildEquipmentItems, loadEquipmentIndex } from '../../../composables/useStartingEquipment';

  const props = defineProps<{ actor: DnDActor; socket: TypedWebSocketClient; isEditMode: boolean }>();
  const emit = defineEmits<{ 'update:equipment': [equipment: DnDGameItem[]] }>();
  const background = computed(() => props.actor.system.background);
  const inventory = computed(() => props.actor.equipment ?? []);
  const expanded = ref(false);
  const loading = ref(false);
  const message = ref('');
  const items = shallowRef<StartingEquipmentItem[]>([]);
  const index = shallowRef<EquipmentIndex>(new Map());
  const choices = ref<Record<number, number>>({});
  const existing = computed(() => suggestKitChoices(items.value, [], inventory.value));
  const pending = computed(() => missingKitItems(items.value, choices.value, inventory.value));
  const updated = computed(() => restoreKitDetails(
    inventory.value, background.value?.backgroundKey ?? '', items.value, index.value,
  ));
  const improved = computed(() => updated.value.filter((item, pos) => item !== inventory.value[pos]));

  function isBackground(entry: unknown): entry is BackgroundDefinition {
    return isRecord(entry) && entry.type === 'background' && entry.key === background.value?.backgroundKey;
  }

  async function toggle() {
    if (loading.value || !background.value) return;
    expanded.value = !expanded.value;
    message.value = '';
    if (!expanded.value) return;
    loading.value = true;
    items.value = [];
    try {
      const packs = await loadCompendiumKindByPack(props.socket, 'background');
      const available = packs.filter(pack => pack.entries.some(isBackground));
      const pack = available.find(p => p.packId === background.value?.packId)
        ?? available.find(p => p.packId === 'ikarushka-2014')
        ?? (available.length === 1 ? available[0] : undefined);
      const def = pack?.entries.find(isBackground);
      const options = def?.equipmentOptions;
      if (options?.length !== 1 || !options[0].items?.length) {
        message.value = 'Не найден однозначный стартовый комплект. Проверь источник предыстории.';
        return;
      }
      index.value = await loadEquipmentIndex(props.socket, pack?.packId);
      items.value = options[0].items;
      choices.value = suggestKitChoices(items.value, background.value?.toolChoices ?? [], inventory.value);
    } catch {
      message.value = 'Не удалось прочитать компендиум. Закрой проверку и повтори её после подключения.';
    } finally {
      loading.value = false;
    }
  }

  function apply() {
    if (!expanded.value || loading.value || !background.value || !pending.value) return;
    const grantedBy = { kind: 'background' as const, key: background.value.backgroundKey };
    const additions = buildEquipmentItems(index.value, pending.value).map(i => ({ ...i, grantedBy }));
    if (!additions.length && !improved.value.length) return;
    const next = [...updated.value, ...additions];
    expanded.value = false;
    emit('update:equipment', next);
    message.value = props.isEditMode ? 'Комплект обновлён в черновике. Сохрани лист.' : 'Комплект обновлён на листе.';
  }
</script>

<template>
  <div class="mb-2 text-sm">
    <UButton size="sm" variant="subtle" color="neutral" icon="tabler:backpack"
      :aria-expanded="expanded" :loading="loading" @click="toggle">
      {{ expanded ? 'Закрыть проверку' : 'Проверить комплект предыстории' }}
    </UButton>
    <p v-if="message" role="status" class="mt-1 text-muted">{{ message }}</p>
    <div v-if="expanded && !loading && items.length" class="mt-2 space-y-2 rounded-lg border border-default p-3">
      <p class="font-semibold">{{ background?.backgroundName }} · Стартовое снаряжение</p>
      <p class="text-muted">Сверь список перед восстановлением. Потраченные или проданные вещи тоже могут отсутствовать. Монеты, владения и умения останутся без изменений.</p>
      <template v-for="(item, position) in items" :key="position">
        <fieldset v-if="item.alternatives?.length && existing[position] === undefined">
          <legend class="mb-1">{{ item.name }}</legend>
          <div class="flex flex-wrap gap-1">
            <UButton v-for="(option, n) in item.alternatives" :key="n" size="sm"
              :variant="choices[position] === n ? 'solid' : 'outline'"
              :aria-pressed="choices[position] === n" @click="choices[position] = n">
              {{ option.name }}
            </UButton>
          </div>
        </fieldset>
      </template>
      <p v-if="!pending" class="text-warning">Выбери недостающие варианты.</p>
      <p v-else-if="pending.length">Добавить — {{ pending.map(i => i.name + ((i.quantity ?? 1) > 1 ? ' ×' + i.quantity : '')).join(', ') }}</p>
      <p v-if="improved.length">Заполнить пустые карточки — {{ improved.map(i => i.name).join(', ') }}</p>
      <p v-if="pending && !pending.length && !improved.length" class="text-healing">Все предметы комплекта на месте.</p>
      <UButton v-else size="sm" :disabled="!pending" @click="apply">Восстановить снаряжение</UButton>
    </div>
  </div>
</template>
