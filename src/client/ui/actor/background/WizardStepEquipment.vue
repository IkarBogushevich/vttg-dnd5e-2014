<script setup lang="ts">
  import type { BackgroundEquipmentOption } from '@vtt/shared/system/dnd.js';

  import { computed } from 'vue';

  import { hasGrantableEquipment } from '@vtt/shared/system/dnd.js';

  import { BACKGROUND_WIZARD_LABELS } from '../constants';
  import StartingEquipmentOptionBody from '../StartingEquipmentOptionBody.vue';

  const props = defineProps<{
    equipmentOptions: BackgroundEquipmentOption[];
    repeatKit?: boolean;
    equipmentChoices: Record<number, number>;
  }>();

  /**
   * Выбранный вариант. `null` — ничего не выбрано: у предысторий без позиций
   * выбирать нечего, и мастер тогда просто показывает варианты текстом.
   */
  const selectedIndex = defineModel<number | null>('selectedIndex', {
    default: null,
  });
  const emit = defineEmits<{ choose: [position: number, index: number] }>();
  const selectedItems = computed(() => selectedIndex.value === null
    ? []
    : props.equipmentOptions[selectedIndex.value]?.items ?? []);

  /** Есть ли хоть у одного варианта что выдать — иначе выбор не показываем. */
  const isSelectable = computed(() =>
    props.equipmentOptions.some(hasGrantableEquipment),
  );

  /** Тег карточки варианта: выбираемый вариант — кнопка, иначе обычный блок */
  const optionTag = computed(() => (isSelectable.value ? 'button' : 'div'));

  /** Кнопке нужен явный тип, блоку — нет */
  const optionType = computed(() =>
    isSelectable.value ? 'button' : undefined,
  );

  /** Оформление карточки: выбранный вариант подсвечен */
  function optionClass(index: number): string {
    return selectedIndex.value === index
      ? 'border-primary bg-primary/10'
      : 'border-default/50 bg-elevated/30';
  }

  /**
   * Выбирает вариант. Повторный клик сохраняет комплект и сделанные выборы. У вариантов без позиций
   * выбирать нечего — нажатие там ничего не делает.
   *
   * @param index - порядковый номер варианта
   */
  function selectOption(index: number): void {
    if (!isSelectable.value) {
      return;
    }

    selectedIndex.value = index;
  }
</script>

<template>
  <div class="space-y-6">
    <div class="space-y-2">
      <h3 class="font-serif text-xl font-medium text-highlighted">
        {{ BACKGROUND_WIZARD_LABELS.equipmentTitle }}
      </h3>

      <p class="text-sm text-muted">
        {{
          repeatKit
            ? 'Предыстория уже применялась. Можно добавить только недостающие предметы. Монеты повторно не начисляются.'
            : isSelectable
            ? BACKGROUND_WIZARD_LABELS.equipmentChooseHint
            : BACKGROUND_WIZARD_LABELS.equipmentHint
        }}
      </p>
    </div>

    <div class="grid gap-4" :class="{ 'sm:grid-cols-2': equipmentOptions.length > 1 }">
      <component
        :is="optionTag"
        v-for="(option, index) in equipmentOptions"
        :key="index"
        :type="optionType"
        :aria-pressed="isSelectable ? selectedIndex === index : undefined"
        class="flex flex-col rounded-xl border p-4 text-left"
        :class="optionClass(index)"
        @click.left.exact.prevent="selectOption(index)"
      >
        <div
          class="mb-3 flex items-center justify-between border-b border-default/50 pb-2"
        >
          <span class="text-xs font-bold tracking-wider text-primary uppercase">
            {{
              equipmentOptions.length === 1 ? 'Стартовый комплект' : index === 0
                ? BACKGROUND_WIZARD_LABELS.equipmentOptionA
                : BACKGROUND_WIZARD_LABELS.equipmentOptionB
            }}
          </span>

          <UIcon
            v-if="option.goldAlternative"
            name="tabler:coins"
            class="h-5 w-5 text-warning/80"
          />

          <UIcon
            v-else
            name="tabler:backpack"
            class="h-5 w-5 text-muted"
          />
        </div>

        <StartingEquipmentOptionBody
          :option="repeatKit ? { ...option, coins: 0 } : option"
          class="flex-1"
        />

        <div
          v-if="option.goldAlternative"
          class="mt-4 flex items-center gap-2 rounded-lg bg-warning/10 px-3 py-2 text-warning"
        >
          <UIcon
            name="tabler:coin"
            class="h-5 w-5"
          />

          <span class="text-sm font-semibold"
            >{{ option.goldAlternative
            }}{{ BACKGROUND_WIZARD_LABELS.equipmentGoldSuffix }}</span
          >
        </div>
      </component>
    </div>
    <button
      v-if="isSelectable"
      type="button"
      :aria-pressed="selectedIndex === -1"
      class="rounded-lg border p-2 text-sm"
      :class="optionClass(-1)"
      @click="selectOption(-1)"
    >
      Не выдавать предметы и монеты
    </button>
    <p v-if="selectedIndex === -1" class="text-sm text-warning">
      Инвентарь и кошелёк останутся без изменений.
    </p>
    <p v-else-if="selectedItems.some(item => item.alternatives?.length)" class="text-sm text-muted">
      Проверь отмеченные варианты. В каждой группе можно выбрать один предмет.
    </p>
    <template v-for="(item, position) in selectedItems" :key="position">
      <fieldset v-if="item.alternatives?.length" class="space-y-2">
        <legend class="text-sm font-semibold text-highlighted">
          {{ item.name }} · {{ item.alternatives[equipmentChoices[position]]?.name ?? 'выбери один вариант' }}
        </legend>
        <div class="grid gap-2 sm:grid-cols-2">
          <button
            v-for="(alternative, index) in item.alternatives"
            :key="index"
            type="button"
            :aria-pressed="equipmentChoices[position] === index"
            class="rounded-lg border p-2 text-left text-sm"
            :class="equipmentChoices[position] === index ? 'border-primary bg-primary/10 text-highlighted' : 'border-default/50'"
            @click="emit('choose', position, index)"
          >
            {{ alternative.name }}{{ (alternative.quantity ?? 1) > 1 ? ' ×' + alternative.quantity : '' }}
          </button>
        </div>
      </fieldset>
    </template>
  </div>
</template>
