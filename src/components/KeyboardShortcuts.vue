<template>
  <!-- Touch first. This listed keyboard shortcuts only, on a device
       with no keyboard, and had no visible way to close it. It is
       reachable by touch from Settings now, and the gestures are the
       ones TouchScreen actually recognizes (QA Dec 15, 2026). -->
  <div class="shortcuts-overlay" @click.self="close">
    <div class="overlay-content">
      <div class="overlay-header">
        <h2>Gestures and shortcuts</h2>
        <CloseButton @click="close" />
      </div>

      <div class="overlay-columns">
        <section>
          <h3>Touch</h3>
          <ul>
            <li><strong>Swipe down</strong><span>Recents</span></li>
            <li><strong>Swipe up from the bottom</strong><span>Settings button</span></li>
            <li><strong>Swipe right</strong><span>Next track</span></li>
            <li><strong>Swipe left</strong><span>Previous track</span></li>
            <li><strong>Vertical swipe on Recents</strong><span>Close Recents</span></li>
            <li><strong>Two fingers, sideways</strong><span>Change background</span></li>
            <li><strong>Two fingers, up or down</strong><span>Change text size</span></li>
          </ul>
        </section>

        <section>
          <h3>Keyboard</h3>
          <ul>
            <li><kbd>→</kbd><span>Next track</span></li>
            <li><kbd>←</kbd><span>Previous track</span></li>
            <li><kbd>↑</kbd><span>Toggle controls</span></li>
            <li><kbd>↓</kbd><span>Toggle Recents</span></li>
            <li><kbd>Space</kbd><span>Play / pause</span></li>
            <li><kbd>Ctrl/Alt + ← →</kbd><span>Change background</span></li>
            <li><kbd>Ctrl/Alt + ↑ ↓</kbd><span>Change text size</span></li>
            <li><kbd>P</kbd><span>Progress bar</span></li>
            <li><kbd>A</kbd><span>Background animation</span></li>
            <li><kbd>?</kbd><span>This help</span></li>
            <li><kbd>Esc</kbd><span>Close help</span></li>
          </ul>
        </section>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useAppStore } from '@/stores/app'
import CloseButton from './CloseButton.vue'
const appStore = useAppStore()
function close() {
  appStore.showShortcuts = false
}
</script>

<style scoped lang="scss">
.shortcuts-overlay {
  position: fixed;
  inset: 0;
  /* Evenly scrimmed. At 0.5 the player ghosted around a panel with
     no border and no shadow. */
  background: rgba(0, 0, 0, 0.88);
  backdrop-filter: blur(12px);
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  z-index: 10000;
  padding: var(--page-margin);
  box-sizing: border-box;
}

.overlay-content {
  background: #0a0a0a;
  border: 1px solid var(--color-hairline);
  box-shadow: 0 2rem 6rem rgba(0, 0, 0, 0.7);
  font-family: var(--font-body);
  font-size: var(--type-body);
  line-height: 1.4;
  padding: var(--space-6);
  border-radius: 1.5rem;
  width: min(92rem, 100%);
  max-height: 100%;
  overflow-y: auto;
  box-sizing: border-box;

  h2 {
    font-size: var(--type-section);
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    margin: 0;
  }

  h3 {
    color: var(--color-text-muted);
    font-size: var(--type-label);
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    margin: 0 0 var(--space-3);
  }

  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }

  li {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 4rem;
    border-bottom: 1px solid var(--color-hairline);

    strong {
      font-weight: var(--font-weight-semibold);
    }

    span {
      margin-left: auto;
      color: var(--color-text-muted);
      text-align: right;
    }
  }

  kbd {
    background: #222;
    border: 1px solid var(--color-hairline);
    font-family: var(--font-body);
    font-size: var(--type-label);
    font-weight: var(--font-weight-semibold);
    padding: 0.375rem 0.75rem;
    border-radius: 0.5rem;
    white-space: nowrap;
  }
}

.overlay-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  margin-bottom: var(--space-6);
}

.overlay-columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-8);
}

@media (max-width: 1100px) {
  .overlay-columns {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
