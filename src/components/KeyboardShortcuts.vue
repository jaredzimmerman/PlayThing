<template>
  <div class="shortcuts-overlay" @click.self="close">
    <div class="overlay-content">
      <h2>Keyboard Shortcuts</h2>
      <ul>
        <li><kbd>ArrowRight</kbd> Next track (Ctrl/Alt+ArrowRight change background)</li>
        <li><kbd>ArrowLeft</kbd> Previous track (Ctrl/Alt+ArrowLeft change background)</li>
        <li><kbd>ArrowUp</kbd> Toggle controls (Ctrl/Alt+ArrowUp decrease text size)</li>
        <li><kbd>ArrowDown</kbd> Toggle recents (Ctrl/Alt+ArrowDown increase text size)</li>
        <li><kbd>Space</kbd> Play/Pause</li>
        <li><kbd>P</kbd> Toggle progress bar</li>
        <li><kbd>A</kbd> Toggle background animation</li>
        <li><kbd>?</kbd> Show this help</li>
        <li><kbd>Esc</kbd> Close help</li>
      </ul>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useAppStore } from '@/stores/app'
const appStore = useAppStore()
function close() {
  appStore.showShortcuts = false
}
</script>

<style scoped>
.shortcuts-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  z-index: 10000;
}
.overlay-content {
  background: #000;
  /* v3: on the 10-foot type scale (was inherited 16px) */
  font-family: var(--font-body);
  font-size: var(--type-body);
  line-height: 1.5;
  padding: var(--space-6);
  border-radius: 12px;
  max-width: 90vw;
}
.overlay-content ul {
  list-style: none;
  padding: 0;
}
.overlay-content li {
  margin-bottom: var(--space-2);
}
.overlay-content kbd {
  background: #333;
  font-family: var(--font-body);
  padding: 0.375rem 0.625rem;
  border-radius: 6px;
  margin-right: var(--space-2);
}
</style>
