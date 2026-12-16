<template>
  <div id="app" class="scrim"></div>
</template>

<script lang="ts" setup></script>

<style scoped>
#app {
  display: flex;
  justify-content: center;
  align-items: center;
  position: relative;
  background-color: var(--primary-color, #171717);
  width: 100%;
  height: 100vh;
  overflow: hidden;
  /* No CSS colour transition: --primary-color is interpolated frame
     by frame in JS during a track change. */
}

.scrim {
  background: linear-gradient(to bottom, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.2) 100%);
}
</style>
