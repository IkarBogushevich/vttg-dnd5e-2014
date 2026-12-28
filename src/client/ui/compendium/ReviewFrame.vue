<script setup lang="ts">
  defineOptions({ inheritAttrs: false });
  defineProps<{ title: string; subtitle?: string; initialWidth: number }>();
</script>
<template>
  <article
    data-card-review
    :style="{ width: initialWidth + 'px', padding: '16px', boxSizing: 'border-box' }"
  >
    <h3 class="font-bold" data-review-name>{{ title }}</h3>
    <div v-if="subtitle" class="text-muted">{{ subtitle }}</div>
    <div class="mt-3" data-review-body><slot name="body" /></div>
  </article>
</template>
