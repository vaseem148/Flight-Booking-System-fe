<script lang="ts">
const PATHS = {
  arrow: 'M4 12h15M13 5.5 19.5 12 13 18.5',
  back: 'M20 12H5M11 5.5 4.5 12 11 18.5',
  down: 'm6 9.5 6 6 6-6',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  check: 'm4.5 12.5 5 5 10-11',
  swap: 'M7 4 3.5 7.5 7 11M3.5 7.5H18M17 13l3.5 3.5L17 20M20.5 16.500H6',
  bag: 'M5 8h14v12H5zM9 8V4.500h6V8M9 12v4M15 12v4',
  seat: 'M7 4v9h9l2 7M7 13l-1.5 7M7 4h3.500v6',
  clock: 'M12 7.500V12l3.5 2M12 3.500a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z',
  plane: 'M3 13.5 21 5l-5 15-4-6.500zM12 13.5 21 5',
  gate: 'M5 20V4h14v16M9 20V9h6v11M3 20h18',
  print: 'M7 8.500V4h10v4.500M7 17H4V8.500h16V17h-3M7 14h10v6H7z',
  bell: 'M6 16.500V11a6 6 0 0 1 12 0v5.500l1.5 2h-15zM10 20.500h4',
  card: 'M3 6h18v12H3zM3 10h18M6.5 14.500H11',
  lounge: 'M5 11V6h14v5M3 11h4v4h10v-4h4v7H3z',
  undo: 'M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11H9',
  out: 'M9 4H4v16h5M13 8l4 4-4 4M17 12H8',
} as const;
export type IconName = keyof typeof PATHS;
</script>
<script setup lang="ts">
defineProps<{ name: IconName; size?: number }>();
</script>

<template>
  <svg
    :width="size ?? 22"
    :height="size ?? 22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="square"
    stroke-linejoin="miter"
    aria-hidden="true"
  >
    <path :d="PATHS[name]" />
  </svg>
</template>
