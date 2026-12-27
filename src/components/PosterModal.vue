<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useAtlasStore } from '../stores/atlas'
import { today } from '../utils/date'
import { renderPoster } from '../utils/poster'

const emit = defineEmits<{ close: [] }>()
const atlas = useAtlasStore()
const dialog = ref<HTMLDialogElement | null>(null)
const url = ref('')
const failed = ref(false)
let closed = false

onMounted(async () => {
  dialog.value?.showModal()
  try {
    const canvas = await renderPoster({
      wishes: atlas.wishes,
      visited: atlas.visited,
      tiles: atlas.provinceTiles,
      coverOf: atlas.coverOf,
    })
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
    if (!blob) throw new Error('empty canvas')
    if (!closed) url.value = URL.createObjectURL(blob)
  } catch {
    failed.value = true
  }
})
onBeforeUnmount(() => {
  closed = true
  if (url.value) URL.revokeObjectURL(url.value)
})
</script>

<template>
  <dialog ref="dialog" aria-label="心愿地图海报" @close="emit('close')" @click.self="dialog?.close()">
    <div class="box">
      <img v-if="url" :src="url" alt="心愿地图海报预览" />
      <p v-else-if="failed" class="wait" role="alert">海报没有生成成功。关掉后再试一次。</p>
      <p v-else class="wait">正在把照片拼到海报上…</p>
      <div class="row">
        <a v-if="url" class="btn btn-main" :href="url" :download="`旅游心愿地图-${today()}.png`">保存图片</a>
        <button class="btn btn-line" @click="dialog?.close()">关闭</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
dialog { margin: auto; border: 0; padding: 0; background: none; color: #fff; max-width: 94vw; max-height: 96dvh; }
dialog::backdrop { background: #000c; }
.box { display: grid; gap: 16px; justify-items: center; }
img { display: block; max-width: 90vw; max-height: calc(96dvh - 80px); }
.wait { width: min(70vw, 420px); aspect-ratio: 3/4; display: grid; place-items: center; background: #fff; color: var(--ink); }
.row { display: flex; gap: 10px; }
.btn { text-decoration: none; }
</style>
