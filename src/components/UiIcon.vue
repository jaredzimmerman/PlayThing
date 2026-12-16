<template>
  <!-- One stroked icon set for the overlays and settings (QA Dec 15:
       text plus and x, an image close, an SVG chevron, and a play
       triangle as the selection mark all sat on the same screens).
       currentColor, so a pressed or ink flipped control carries its
       icon with it. -->
  <svg
    class="ui-icon"
    viewBox="0 0 48 48"
    fill="none"
    stroke="currentColor"
    stroke-width="4"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <template v-if="name === 'close'">
      <path d="M13 13 35 35" />
      <path d="M35 13 13 35" />
    </template>
    <path v-else-if="name === 'check'" d="M9 25.5 19.5 36 39 12.5" />
    <template v-else-if="name === 'plus'">
      <path d="M24 10v28" />
      <path d="M10 24h28" />
    </template>
    <path v-else-if="name === 'minus'" d="M10 24h28" />
    <path v-else-if="name === 'chevron-right'" d="M18 9l15 15-15 15" />
    <path v-else-if="name === 'chevron-left'" d="M30 9 15 24l15 15" />
    <path v-else-if="name === 'chevron-down'" d="M9 18l15 15 15-15" />
    <template v-else-if="name === 'note'">
      <path d="M19 38V12l19-4v25" />
      <circle cx="13.5" cy="38" r="5.5" />
      <circle cx="32.5" cy="33" r="5.5" />
    </template>
  </svg>
</template>

<script lang="ts" setup>
defineProps<{
  name:
    | 'close'
    | 'check'
    | 'plus'
    | 'minus'
    | 'chevron-right'
    | 'chevron-left'
    | 'chevron-down'
    | 'note'
}>()
</script>

<style scoped>
.ui-icon {
  display: block;
  flex: none;
}
</style>
