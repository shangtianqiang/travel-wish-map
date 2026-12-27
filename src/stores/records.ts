import { defineStore } from 'pinia'
import { toRaw } from 'vue'
import type { AttractionStatus, RecordType, TravelRecord } from '../types'
import { today } from '../utils/date'
import { db } from './db'

const newId = (): string =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

/**
 * 用户打卡/心愿数据层。所有方法 async——将来接 CloudBase 云同步时
 * 只替换这里的实现（db 调用换成远端 API），UI 层不变。
 */
export const useRecordsStore = defineStore('records', {
  state: () => ({
    records: [] as TravelRecord[],
    /** attractionId -> 用户选的封面 key */
    covers: new Map<string, string>(),
    /** 直接标记去过的城市 */
    cityMarks: new Set<string>(),
    loaded: false,
  }),

  getters: {
    /** attractionId -> 该景点的所有记录 */
    recordsByAttraction(state): Map<string, TravelRecord[]> {
      const map = new Map<string, TravelRecord[]>()
      for (const r of state.records) {
        const list = map.get(r.attractionId)
        if (list) list.push(r)
        else map.set(r.attractionId, [r])
      }
      return map
    },

    /** attractionId -> 状态：lit > wish > none */
    statusOf(): (attractionId: string) => AttractionStatus {
      const byA = this.recordsByAttraction
      return (attractionId) => {
        const list = byA.get(attractionId)
        if (!list) return 'none'
        if (list.some((r) => r.type === 'visit')) return 'lit'
        return 'wish'
      }
    },
  },

  actions: {
    async load() {
      const [records, covers, marks] = await Promise.all([
        db.records.toArray(),
        db.covers.toArray(),
        db.cityMarks.toArray(),
      ])
      this.records = records
      this.covers = new Map(covers.map((c) => [c.attractionId, c.key]))
      this.cityMarks = new Set(marks.map((m) => m.cityId))
      this.loaded = true
    },

    async setWish(attractionId: string, wished: boolean) {
      const existing = await db.records
        .where('attractionId')
        .equals(attractionId)
        .filter((r) => r.type === 'wish')
        .first()
      if (wished && !existing) {
        await db.records.add({
          id: newId(),
          attractionId,
          type: 'wish' as RecordType,
          createdAt: Date.now(),
        })
      } else if (!wished && existing) {
        await db.records.delete(existing.id)
      }
      await this.load()
    },

    async checkIn(input: { attractionId: string; date?: string; note?: string; photos?: Blob[] }) {
      // IndexedDB 的结构化克隆无法克隆 Vue 的响应式 Proxy（包括 Proxy 数组），
      // 入库前必须还原成原生数组与原始 Blob/File，否则会抛 DataCloneError。
      const photos = input.photos?.length
        ? input.photos.map((p) => toRaw(p))
        : undefined
      await db.records.add({
        id: newId(),
        attractionId: input.attractionId,
        type: 'visit',
        date: input.date || today(),
        note: input.note?.trim() || undefined,
        photos,
        createdAt: Date.now(),
      })
      // 打卡后自动移除同景点心愿（心愿达成）
      const wish = await db.records
        .where('attractionId')
        .equals(input.attractionId)
        .filter((r) => r.type === 'wish')
        .first()
      if (wish) await db.records.delete(wish.id)
      await this.load()
    },

    async setCover(attractionId: string, key: string) {
      await db.covers.put({ attractionId, key })
      this.covers.set(attractionId, key)
    },

    async setCityMark(cityId: string, visited: boolean) {
      if (visited) await db.cityMarks.put({ cityId, createdAt: Date.now() })
      else await db.cityMarks.delete(cityId)
      await this.load()
    },

    async removeRecord(recordId: string) {
      await db.records.delete(recordId)
      await this.load()
    },

    async updateRecord(recordId: string, patch: Partial<Pick<TravelRecord, 'date' | 'note'>>) {
      await db.records.update(recordId, patch)
      await this.load()
    },
  },
})
