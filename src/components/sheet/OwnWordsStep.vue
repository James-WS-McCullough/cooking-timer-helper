<script setup lang="ts">
import { onMounted, ref } from 'vue'

// An alert in the cook's own words. Kept as written: it's the card's headline, and Sizzle
// reads it out as it is, with none of her usual variations.
const words = defineModel<string>({ required: true })

const field = ref<HTMLInputElement>()
onMounted(() => field.value?.focus({ preventScroll: true }))
</script>

<template>
  <input
    ref="field"
    v-model="words"
    class="field"
    maxlength="60"
    autocomplete="off"
    autocapitalize="sentences"
    enterkeyhint="done"
    placeholder="Take it out to rest"
    aria-label="Your reminder"
    aria-describedby="own-words-note"
  />
  <p id="own-words-note" class="aside">Sizzle says it word for word</p>
</template>

<style scoped>
.field {
  flex-shrink: 0;
}

.aside {
  margin: 0;
  color: var(--text-dim);
}
</style>
