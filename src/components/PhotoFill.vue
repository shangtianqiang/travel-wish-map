<script setup lang="ts">
/** 铺满容器的封面：照片没到或没有照片时，用底色加所在省份的轮廓 */
import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'
import { attractionById } from '../data'
import { cityOf, useAtlasStore } from '../stores/atlas'
import type { PhotoOption } from '../types'
import { provinceByName } from '../utils/atlas'
import { bestLoaded, loadPhoto, photoFailed } from '../utils/photoLoader'
import { tintOf, type PhotoWidth } from '../utils/photos'

const props = defineProps<{
  attractionId: string
  width: PhotoWidth
  /** 不传则用景点当前的封面 */
  photo?: PhotoOption
  priority?: number
}>()
const atlas = useAtlasStore()
const photo = computed(() => props.photo ?? atlas.coverOf(props.attractionId))
const src = computed(() => photo.value && bestLoaded(photo.value, props.width))
const loading = computed(() => !!photo.value && !src.value && !photoFailed(photo.value, props.width))
const region = computed(() => provinceByName.get(cityOf(props.attractionId)?.province ?? ''))
const viewBox = computed(() => {
  const [x0, y0, x1, y1] = region.value?.box ?? [0, 0, 1, 1]
  return `${x0} ${y0} ${x1 - x0} ${y1 - y0}`
})

/** 滚到附近才请求，长列表不会一次要几十张 */
const root = ref<HTMLElement | null>(null)
const near = ref(false)
let observer: IntersectionObserver | null = null
onMounted(() => {
  observer = new IntersectionObserver(
    ([e]) => {
      near.value = e.isIntersecting
    },
    { rootMargin: '150px' },
  )
  observer.observe(root.value!)
})
onBeforeUnmount(() => observer?.disconnect())
watchEffect(() => {
  if (near.value && photo.value && !photoFailed(photo.value, props.width))
    void loadPhoto(photo.value, props.width, props.priority)
})
</script>

<template>
  <span ref="root" class="fill" :class="{ loading }" :style="{ background: tintOf(attractionId) }">
    <svg v-if="!src && region" :viewBox="viewBox" aria-hidden="true"><path :d="region.d" /></svg>
    <img v-if="src" :src="src" :alt="attractionById.get(attractionId)?.name" />
  </span>
</template>

<style scoped>
.fill { display: block; position: relative; overflow: hidden; }
img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; animation: show .25s; }
svg { position: absolute; inset: 14%; width: 72%; height: 72%; fill: #fff; opacity: .22; }
.loading svg { animation: wait 1.2s ease-in-out infinite alternate; }
@keyframes show { from { opacity: 0; } }
@keyframes wait { from { opacity: .1; } to { opacity: .34; } }
</style>
