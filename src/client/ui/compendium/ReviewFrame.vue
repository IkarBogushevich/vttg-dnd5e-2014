<script setup lang="ts">
  defineOptions({ inheritAttrs: false });
  defineProps<{ title: string; subtitle?: string; initialWidth: number }>();
</script>
<template>
  <article
    data-card-review
    :style="{ maxWidth: initialWidth + 'px' }"
  >
    <h3 class="font-bold" data-review-name>{{ title }}</h3>
    <div v-if="subtitle" class="text-muted">{{ subtitle }}</div>
    <div class="mt-3" data-review-body><slot name="body" /></div>
  </article>
</template>

<style scoped>
  [data-card-review] {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    padding: 16px;
    overflow-wrap: anywhere;
  }
</style>
