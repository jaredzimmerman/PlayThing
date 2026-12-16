<template>
  <span class="loading-spinner" role="status" :aria-label="label"></span>
</template>

<script lang="ts" setup>
withDefaults(defineProps<{ label?: string }>(), { label: 'Loading' })
</script>

<style lang="scss" scoped>
.loading-spinner {
  display: inline-block;
  flex: none;
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  border: 4px solid rgba(255, 255, 255, 0.25);
  border-top-color: currentColor;
  animation: loading-spin 0.8s linear infinite;
}

@keyframes loading-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .loading-spinner {
    animation-duration: 2.4s;
  }
}
</style>
