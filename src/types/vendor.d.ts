// Declarations for dependencies whose packages do not expose usable
// types. Signatures are taken from the installed sources, not guessed:
// @georgedoescode/spline spline.js, and @splidejs/vue-splide
// src/js/index.ts plus its component files (its package.json "exports"
// map has no "types" condition, so TypeScript cannot reach the types
// it ships).

declare module '@georgedoescode/spline' {
  /** Called for each path command: "MOVE" with [x, y], "CURVE" with six coordinates. */
  export type SplineCommandCallback = (command: 'MOVE' | 'CURVE', coordinates: number[]) => void

  /**
   * Build an SVG path through the points with a Catmull-Rom spline.
   * Points are either all { x, y } objects or all [x, y] pairs; the
   * implementation decides from the first point, so mixed input is not
   * supported. With close, the path wraps back to the start.
   */
  export function spline(
    points?: Array<{ x: number; y: number }>,
    tension?: number,
    close?: boolean,
    callback?: SplineCommandCallback
  ): string
  export function spline(
    points?: Array<[number, number]>,
    tension?: number,
    close?: boolean,
    callback?: SplineCommandCallback
  ): string
}

declare module '@splidejs/vue-splide' {
  import type { App, DefineComponent, Ref } from 'vue'
  import type { ComponentConstructor, Options, Splide as SplideInstance } from '@splidejs/splide'

  export type { Options }

  export interface SplideProps {
    /** Changes the tag name. Defaults to "div". */
    tag?: string
    /** Options for the Splide instance. */
    options?: Options
    /** Registers extension components. */
    extensions?: Record<string, ComponentConstructor>
    /** Registers a transition component. */
    transition?: ComponentConstructor
    /** Whether to render a track element or not. Defaults to true. */
    hasTrack?: boolean
  }

  /** What the Splide component's setup returns. */
  export interface SplideBindings {
    splide: Ref<SplideInstance | undefined>
    root: Ref<HTMLElement | undefined>
    index: Ref<number>
    length: Ref<number>
    go: (control: number | string) => void
    sync: (target: SplideInstance) => void
  }

  export const Splide: DefineComponent<SplideProps, SplideBindings>
  export const SplideTrack: DefineComponent
  export const SplideSlide: DefineComponent

  const VueSplide: { install: (app: App) => void }
  export default VueSplide
}
