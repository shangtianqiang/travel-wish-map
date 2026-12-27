import { reactive } from 'vue'
import { attractionById, attractionPhotos } from '../data'
import type { AttractionCategory, PhotoOption, TravelRecord } from '../types'

/** 已从 Wikimedia 删除（404）的照片，自动换下一张 */
export const failedPhotos = reactive(new Set<string>())

const objectUrls = new Map<string, string>()

/** 自己拍的照片（记录里的 Blob）→ 可显示的地址；同一张只创建一次 */
function ownPhotoUrl(key: string, blob: Blob): string {
  let url = objectUrls.get(key)
  if (!url) objectUrls.set(key, (url = URL.createObjectURL(blob)))
  return url
}

/** 记录删除后回收地址 */
export function releaseOwnPhotos(records: TravelRecord[]) {
  const alive = new Set(records.map((r) => r.id))
  for (const [key, url] of objectUrls) {
    if (alive.has(key.slice(0, key.lastIndexOf(':')))) continue
    URL.revokeObjectURL(url)
    objectUrls.delete(key)
  }
}

export const recordPhotos = (r: TravelRecord): PhotoOption[] =>
  (r.photos ?? []).map((blob, i) => {
    const key = `${r.id}:${i}`
    return { key, url: ownPhotoUrl(key, blob), mine: true }
  })

/** 自己拍的排在前面，其后是 Commons 照片 */
export function photoOptions(attractionId: string, records: TravelRecord[] = []): PhotoOption[] {
  const mine = records.flatMap(recordPhotos)
  const commons = (attractionPhotos.get(attractionId) ?? []).map((p) => ({
    key: p.title,
    url: p.url,
    mine: false,
  }))
  return [...mine, ...commons].filter((p) => !failedPhotos.has(p.key))
}

export type PhotoWidth = 250 | 500 | 960

/** Commons 缩略图按需取小图；原图不足 960px 的地址不含尺寸，原样返回 */
export const sized = (url: string, width: PhotoWidth): string =>
  url.replace(/\/960px-/, `/${width}px-`)

const TINTS: Record<AttractionCategory, string> = {
  历史古迹: '#8c3b2e',
  自然风光: '#2f6f5e',
  园林: '#4f7a3a',
  宗教寺庙: '#8a5a1f',
  古镇村落: '#5b5f73',
  博物馆: '#3d5a80',
  城市地标: '#2c5d8f',
  主题乐园: '#8a3f78',
  街区: '#a04b2b',
}

/** 没有可用照片时的底色 */
export const tintOf = (attractionId: string): string =>
  TINTS[attractionById.get(attractionId)?.category ?? '自然风光'] ?? '#2f6f5e'
