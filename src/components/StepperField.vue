<template>
  <!-- Presence calibration was bare number inputs: on a touch Portal
       that meant a keyboard for a one step change (QA Dec 15, 2026). -->
  <div class="stepper">
    <span class="stepper__label" :id="id">{{ label }}</span>
    <div class="stepper__control">
      <button
        type="button"
        :disabled="modelValue <= min"
        :aria-label="`Decrease ${label}`"
        @click="stepBy(-1)"
      >
        <UiIcon name="minus" />
      </button>
      <input
        type="number"
        :min="min"
        :max="max"
        :step="step"
        :value="display"
        :aria-labelledby="id"
        @change="onInput"
      />
      <button
        type="button"
        :disabled="modelValue >= max"
        :aria-label="`Increase ${label}`"
        @click="stepBy(1)"
      >
        <UiIcon name="plus" />
      </button>
      <span v-if="suffix" class="stepper__suffix">{{ suffix }}</span>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import UiIcon from './UiIcon.vue'

const props = withDefaults(
  defineProps<{
    label: string
    modelValue: number
    min: number
    max: number
    step?: number
    decimals?: number
    suffix?: string
  }>(),
  { step: 1, decimals: 0, suffix: '' }
)
const emit = defineEmits<{ 'update:modelValue': [value: number] }>()

const id = computed(() => `stepper-${props.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`)
const display = computed(() => props.modelValue.toFixed(props.decimals))

function clamp(value: number) {
  const rounded = Number(value.toFixed(Math.max(props.decimals, 2)))
  return Math.min(props.max, Math.max(props.min, rounded))
}

function stepBy(direction: 1 | -1) {
  emit('update:modelValue', clamp(props.modelValue + direction * props.step))
}

function onInput(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value)) emit('update:modelValue', clamp(value))
}
</script>

<style lang="scss" scoped>
.stepper {
  margin: var(--space-3) 0;

  &__label {
    display: block;
    color: var(--color-text-muted);
    font-family: var(--font-body);
    font-size: var(--type-label);
    font-weight: var(--font-weight-semibold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    margin-bottom: var(--space-1);
  }

  &__control {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--row-height);

    button {
      width: var(--touch-min);
      height: var(--touch-min);
      flex: none;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      border: 2px solid rgba(255, 255, 255, 0.45);
      border-radius: 50%;
      background: none;
      color: var(--color-text-primary);
      cursor: pointer;
      transition:
        background-color 0.08s ease,
        color 0.08s ease;

      svg {
        width: 2rem;
        height: 2rem;
      }

      &:active:not(:disabled) {
        background: #fff;
        color: #000;
      }

      &:focus-visible {
        outline: 3px solid var(--color-text-primary);
        outline-offset: 3px;
      }

      &:disabled {
        cursor: default;
        opacity: 0.35;
      }
    }

    input {
      width: 11rem;
      box-sizing: border-box;
      background: none;
      border: none;
      border-bottom: 1px solid rgba(255, 255, 255, 0.35);
      color: var(--color-text-primary);
      font-family: var(--font-body);
      font-size: var(--type-row);
      font-variant-numeric: tabular-nums;
      text-align: center;
      min-height: var(--touch-min);
      padding: 0 0.125rem;
      outline: none;

      &:focus {
        border-bottom: 3px solid #fff;
      }

      &::-webkit-inner-spin-button,
      &::-webkit-outer-spin-button {
        -webkit-appearance: none;
        margin: 0;
      }
    }
  }

  &__suffix {
    color: var(--color-text-muted);
    font-family: var(--font-body);
    font-size: var(--type-row-sub);
  }
}
</style>
