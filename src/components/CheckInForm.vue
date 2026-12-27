<script setup lang="ts">
/** 记录一次到访；传入 record 时为编辑 */
import { computed, onBeforeUnmount, ref } from 'vue'
import { useRecordsStore } from '../stores/records'
import type { TravelRecord } from '../types'
import { today } from '../utils/date'

const props = defineProps<{ attractionId: string; record?: TravelRecord }>()
const emit = defineEmits<{ done: [] }>()
const records = useRecordsStore()

const date = ref(props.record?.date ?? today())
const note = ref(props.record?.note ?? '')
const files = ref<{ file: File; url: string }[]>([])
const confirming = ref(false)
const saving = ref(false)
const error = ref('')
const canSave = computed(() => !!date.value && !saving.value)

function pick(e: Event) {
  const input = e.target as HTMLInputElement
  for (const file of input.files ?? [])
    if (file.type.startsWith('image/')) files.value.push({ file, url: URL.createObjectURL(file) })
  input.value = ''
}
function drop(i: number) {
  URL.revokeObjectURL(files.value[i].url)
  files.value.splice(i, 1)
}
onBeforeUnmount(() => files.value.forEach((f) => URL.revokeObjectURL(f.url)))

async function run(task: () => Promise<void>, failure: string) {
  saving.value = true
  error.value = ''
  try {
    await task()
    emit('done')
  } catch {
    error.value = failure
  } finally {
    saving.value = false
  }
}
const save = () =>
  run(
    () =>
      props.record
        ? records.updateRecord(props.record.id, { date: date.value, note: note.value.trim() })
        : records.checkIn({
            attractionId: props.attractionId,
            date: date.value,
            note: note.value,
            photos: files.value.map((f) => f.file),
          }),
    '没有保存成功，浏览器存储空间可能不足。可以少选几张照片再试。',
  )
const remove = () => run(() => records.removeRecord(props.record!.id), '没有删除成功，请刷新页面再试。')
</script>

<template>
  <form @submit.prevent="save">
    <label>哪天去的<input v-model="date" type="date" required :max="today()" /></label>
    <label>想记点什么<textarea v-model="note" rows="2" placeholder="可以不写" /></label>
    <div v-if="!record" class="photos">
      <button v-for="(f, i) in files" :key="f.url" type="button" :aria-label="`移除第 ${i + 1} 张照片`" @click="drop(i)">
        <img :src="f.url" alt="" /><b aria-hidden="true">×</b>
      </button>
      <label class="add">加上自己拍的照片<input type="file" accept="image/*" multiple @change="pick" /></label>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div class="row">
      <button class="btn btn-main" :disabled="!canSave">保存</button>
      <button type="button" class="btn btn-line" @click="emit('done')">取消</button>
      <button v-if="record && !confirming" type="button" class="link" @click="confirming = true">删除这次记录</button>
      <button v-else-if="record" type="button" class="danger" @click="remove">确定删除，不能恢复</button>
    </div>
  </form>
</template>

<style scoped>
form { background: #fff; color: var(--ink); border-radius: 12px; padding: 16px; display: grid; gap: 12px; }
label { display: grid; gap: 4px; font-size: 14px; color: var(--ink-2); }
input[type='date'], textarea { width: 100%; border: 1.5px solid var(--line); border-radius: 8px; padding: 8px 10px; font-size: 16px; color: var(--ink); background: #fff; resize: vertical; }
.photos { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.photos button { position: relative; width: 52px; height: 52px; }
.photos img { width: 100%; height: 100%; object-fit: cover; border-radius: 6px; display: block; }
.photos b { position: absolute; right: -5px; top: -5px; width: 18px; height: 18px; border-radius: 50%; background: var(--ink); color: #fff; font-size: 13px; line-height: 17px; text-align: center; }
.add { padding: 9px 14px; border: 1.5px dashed #9aa4aa; border-radius: 8px; color: var(--ink); cursor: pointer; position: relative; }
.add input { position: absolute; inset: 0; opacity: 0; width: 100%; cursor: pointer; }
.add:focus-within { outline: 3px solid #1673ff; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.error, .danger { color: var(--danger); }
.danger { font-weight: 600; }
</style>
