<template>
  <!-- A cover that always occupies its square. Missing and broken art
       used to collapse the tile and pull the title up to cover height
       (QA Dec 15), so the placeholder is the same box with a note in
       it, and a failed load swaps to it instead of a broken icon. -->
  <span class="cover-art">
    <img v-if="src && !failed" :src="src" alt="" @error="failed = true" />
    <UiIcon v-else name="note" class="cover-art__note" />
  </span>
</template>

<script lang="ts" setup>
import { ref, watch } from 'vue'
import UiIcon from './UiIcon.vue'

const props = withDefaults(defineProps<{ src?: string }>(), { src: '' })
const failed = ref(false)
watch(
  () => props.src,
  () => (failed.value = false)
)
</script>

<style lang="scss" scoped>
.cover-art {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 1;
  overflow: hidden;
  border-radius: var(--cover-radius, 0.75rem);
  background: #1c1c1c;
  color: var(--color-text-muted);
  box-shadow: 0 0 25px 0 rgba(0, 0, 0, 0.25);
  transition:
    transform 0.08s ease,
    filter 0.08s ease;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  &__note {
    width: 36%;
    height: 36%;
    opacity: 0.7;
  }
}
</style>
