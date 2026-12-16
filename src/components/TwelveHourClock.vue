<template>
  <div class="clock">
    <div class="clock__face">
      <span class="clock__hours">{{ hours }}</span>
      <span class="clock__colon" v-show="hours">:</span>
      <span class="clock__minutes">{{ minutes }}</span>
      <span class="clock__meridian">{{ meridian }}</span>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref, onMounted, onUnmounted } from 'vue'

const hours = ref<string | null>(null)
const minutes = ref<string | null>(null)
const meridian = ref<string>('')
let interval: ReturnType<typeof setInterval> | null = null

function getNow() {
  const now = new Date()
  let currentHours = now.getHours()
  const currentMinutes = now.getMinutes()
  meridian.value = currentHours >= 12 ? 'PM' : 'AM'
  currentHours = currentHours % 12
  currentHours = currentHours ? currentHours : 12
  hours.value = currentHours.toString()
  minutes.value = currentMinutes < 10 ? '0' + currentMinutes : currentMinutes.toString()
}

onMounted(() => {
  getNow()
  interval = setInterval(getNow, 1000)
})

onUnmounted(() => {
  if (interval !== null) clearInterval(interval)
})
</script>

<style src="@/styles/components/clock.scss" lang="scss" scoped></style>
