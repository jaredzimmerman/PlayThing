<template>
  <div id="app">
    <div class="container" ref="containerRef">
      <span class="time-text"
        >{{ time }} <span class="meridian">{{ meridian }}</span></span
      >
    </div>
  </div>
</template>
<script lang="ts" setup>
import { ref, onMounted, onUnmounted, nextTick, watch } from 'vue'

const time = ref('')
const meridian = ref('')
const containerRef = ref<HTMLElement | null>(null)
let interval: any = null

function getNow() {
  const now = new Date()
  const hours = now.getHours()
  const minutes = now.getMinutes()
  const result = timeToWords(hours, minutes)
  time.value = result[0]
  meridian.value = result[1]
}
function timeToWords(hours: number, minutes: number) {
  const numbersToWords: Record<number, string> = {
    0: 'Twelve',
    1: 'One',
    2: 'Two',
    3: 'Three',
    4: 'Four',
    5: 'Five',
    6: 'Six',
    7: 'Seven',
    8: 'Eight',
    9: 'Nine',
    10: 'Ten',
    11: 'Eleven',
    12: 'Twelve',
    13: 'One',
    14: 'Two',
    15: 'Three',
    16: 'Four',
    17: 'Five',
    18: 'Six',
    19: 'Seven',
    20: 'Eight',
    21: 'Nine',
    22: 'Ten',
    23: 'Eleven',
    24: 'Twelve'
  }

  const minutesToWords: Record<number, string> = {
    0: "o'clock",
    1: 'one',
    2: 'two',
    3: 'three',
    4: 'four',
    5: 'five',
    6: 'six',
    7: 'seven',
    8: 'eight',
    9: 'nine',
    10: 'ten',
    11: 'eleven',
    12: 'twelve',
    13: 'thirteen',
    14: 'fourteen',
    15: 'fifteen',
    16: 'sixteen',
    17: 'seventeen',
    18: 'eighteen',
    19: 'nineteen',
    20: 'twenty',
    21: 'twenty-one',
    22: 'twenty-two',
    23: 'twenty-three',
    24: 'twenty-four',
    25: 'twenty-five',
    26: 'twenty-six',
    27: 'twenty-seven',
    28: 'twenty-eight',
    29: 'twenty-nine',
    30: 'thirty',
    31: 'thirty-one',
    32: 'thirty-two',
    33: 'thirty-three',
    34: 'thirty-four',
    35: 'thirty-five',
    36: 'thirty-six',
    37: 'thirty-seven',
    38: 'thirty-eight',
    39: 'thirty-nine',
    40: 'forty',
    41: 'forty-one',
    42: 'forty-two',
    43: 'forty-three',
    44: 'forty-four',
    45: 'forty-five',
    46: 'forty-six',
    47: 'forty-seven',
    48: 'forty-eight',
    49: 'forty-nine',
    50: 'fifty',
    51: 'fifty-one',
    52: 'fifty-two',
    53: 'fifty-three',
    54: 'fifty-four',
    55: 'fifty-five',
    56: 'fifty-six',
    57: 'fifty-seven',
    58: 'fifty-eight',
    59: 'fifty-nine'
  }

  let period = hours >= 12 ? 'in the afternoon' : 'in the morning'
  if (hours >= 18) {
    period = 'in the evening'
  } else if (hours >= 12) {
    period = 'in the afternoon'
  } else {
    period = 'in the morning'
  }

  hours = hours % 12
  hours = hours ? hours : 12 // the hour '0' should be '12'

  let hourWord = numbersToWords[hours]
  let minuteWord = minutes === 0 ? minutesToWords[0] : minutesToWords[minutes]

  return [`${hourWord} ${minuteWord}`, period]
}

// Scale the clock to fit the screen. Start from a large size and shrink
// until the whole phrase fits inside the viewport with a margin. This
// measures the real rendered size, so it holds no matter what the OS
// font scale or WebView text zoom does.
function fit() {
  const el = containerRef.value
  if (!el) return
  let size = Math.min(window.innerWidth * 0.12, 320)
  el.style.fontSize = `${size}px`
  const maxW = window.innerWidth * 0.92
  const maxH = window.innerHeight * 0.92
  for (let i = 0; i < 80; i++) {
    const r = el.getBoundingClientRect()
    if (r.width <= maxW && r.height <= maxH) break
    size *= 0.95
    el.style.fontSize = `${size}px`
  }
}

function scheduleFit() {
  nextTick(() => requestAnimationFrame(fit))
}

onMounted(() => {
  getNow()
  scheduleFit()
  interval = setInterval(getNow, 1000)
  window.addEventListener('resize', scheduleFit)
})

onUnmounted(() => {
  clearInterval(interval)
  window.removeEventListener('resize', scheduleFit)
})

watch([time, meridian], scheduleFit)
</script>

<style scoped>
#app {
  font-family: var(--font-body);
  background-color: #000;
  color: #fff;
  display: flex;
  justify-content: center;
  align-items: center;
  height: 100vh;
  width: 100%;
  overflow: hidden;
  /* Ignore OS-level type scaling (Android font_scale / WebView text zoom). */
  -webkit-text-size-adjust: none;
  text-size-adjust: none;
}

.container {
  color: white;
  text-align: center;
  padding: 4vh 4vw;
  box-sizing: border-box;
  -webkit-text-size-adjust: none;
  text-size-adjust: none;
}

.time-text {
  font-weight: 100;
  /* The space between the time and the meridian lives inside this span,
     so it renders at the same size as the words. Previously it was a
     bare &nbsp; between two spans, which inherited the base font size
     and rendered nearly invisible. */
  letter-spacing: 0.15em;
  line-height: 1.2;
  -webkit-text-size-adjust: none;
  text-size-adjust: none;
}

.meridian {
  color: rgb(255, 255, 255, 0.5);
}
</style>
