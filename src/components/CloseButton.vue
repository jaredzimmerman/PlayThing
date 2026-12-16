<template>
  <!-- The close every overlay shares: a real 72px target (Settings put
       the handler on the 48px image inside a 72px box), a solid disc so
       rows never scroll under a bare X, and a pressed state a finger
       can see. -->
  <button type="button" class="close-button" :aria-label="label">
    <UiIcon name="close" />
  </button>
</template>

<script lang="ts" setup>
import UiIcon from './UiIcon.vue'

withDefaults(defineProps<{ label?: string }>(), { label: 'Close' })
</script>

<style lang="scss" scoped>
.close-button {
  width: var(--touch-min);
  height: var(--touch-min);
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 1px solid var(--color-hairline);
  border-radius: 50%;
  background: #161616;
  color: var(--color-text-primary);
  cursor: pointer;
  transition:
    background-color 0.08s ease,
    color 0.08s ease;

  svg {
    width: 2.75rem;
    height: 2.75rem;
  }

  &:active {
    background: var(--color-text-primary);
    color: #000;
  }

  &:focus-visible {
    outline: 3px solid var(--color-text-primary);
    outline-offset: 3px;
  }
}
</style>
