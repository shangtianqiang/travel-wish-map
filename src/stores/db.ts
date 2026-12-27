import Dexie, { type Table } from 'dexie'
import type { CityMark, PhotoCover, TravelRecord } from '../types'

export class TravelDB extends Dexie {
  records!: Table<TravelRecord, string>
  covers!: Table<PhotoCover, string>
  cityMarks!: Table<CityMark, string>

  constructor() {
    super('travel-wish-map')
    this.version(1).stores({
      records: 'id, attractionId, type, date, createdAt',
    })
    // v2：新增每个景点的封面选择，原有记录不变
    this.version(2).stores({ covers: 'attractionId' })
    // v3：新增直接标记去过的城市，原有数据不变
    this.version(3).stores({ cityMarks: 'cityId' })
  }
}

export const db = new TravelDB()
