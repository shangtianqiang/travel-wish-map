<script setup lang="ts">
defineProps<{ size: number }>()
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 32 32" aria-hidden="true" style="flex: none">
    <rect width="32" height="32" rx="7" fill="#ffd800" />
    <path d="M16 27C9.5 19.5 7 16 7 12.5a9 9 0 0 1 18 0C25 16 22.5 19.5 16 27Z" fill="#111" />
    <circle cx="16" cy="12.5" r="3.6" fill="#ffd800" />
  </svg>
</template>
