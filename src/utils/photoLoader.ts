/**
 * 照片加载：排队、限流重试、存入浏览器缓存。
 *
 * Wikimedia 对短时间内的大量请求会返回 429，直接写 <img src> 时点开一个省就可能
 * 有一批照片空白；它的响应也没有缓存期限。这里统一控制并发与间隔，被限流就整体
 * 停一会儿再试，成功的照片存进 Cache Storage，之后打开不再走网络。
 */
import { shallowReactive } from 'vue'
import type { PhotoOption } from '../types'
import { failedPhotos, sized, type PhotoWidth } from './photos'

const CACHE = 'twm-photos-v1'
const MAX_ACTIVE = 4
const GAP = 150
const MAX_TRIES = 10
const TIMEOUT = 20000
const RETRY_AFTER = 60000

interface Job {
  url: string
  key: string
  priority: number
  order: number
  tries: number
  done: (src: string | null) => void
}

/** 地址 → 可直接显示的 blob 地址；null 表示这次没加载出来 */
const results = shallowReactive(new Map<string, string | null>())
const pending = new Map<string, { job: Job; promise: Promise<string | null> }>()
let queue: Job[] = []
let active = 0
let order = 0
let nextStart = 0
let timer: ReturnType<typeof setTimeout> | null = null

const openCache = () => ('caches' in globalThis ? caches.open(CACHE).catch(() => null) : Promise.resolve(null))

function pump() {
  if (timer || active >= MAX_ACTIVE || !queue.length) return
  const delay = nextStart - Date.now()
  if (delay > 0) {
    timer = setTimeout(() => {
      timer = null
      pump()
    }, delay)
    return
  }
  // 正在看的大图优先，其次是最近请求的
  queue.sort((a, b) => b.priority - a.priority || b.order - a.order)
  const job = queue.shift()!
  nextStart = Date.now() + GAP
  active += 1
  void run(job).finally(() => {
    active -= 1
    pump()
  })
  pump()
}

async function run(job: Job) {
  job.tries += 1
  let status = 0
  try {
    const res = await fetch(job.url, { referrerPolicy: 'no-referrer', credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT) })
    status = res.status
    if (res.ok) {
      const copy = res.clone()
      const blob = await res.blob()
      void openCache().then((c) => c?.put(job.url, copy)).catch(() => {})
      return job.done(URL.createObjectURL(blob))
    }
  } catch {
    /* 断网、超时，或限流响应不带跨域头：都按可重试处理 */
  }
  if (status === 404 || status === 410) {
    failedPhotos.add(job.key)
    return job.done(null)
  }
  if (job.tries >= MAX_TRIES || !navigator.onLine) {
    job.done(null)
    // 过一会儿清掉失败标记，还在屏幕上的照片会自动再试
    setTimeout(() => {
      if (results.get(job.url) === null) results.delete(job.url)
    }, RETRY_AFTER)
    return
  }
  // 整个队列一起让一让，否则其他请求会继续触发限流
  nextStart = Math.max(nextStart, Date.now() + Math.min(700 * job.tries, 3000))
  queue.push(job)
}

/** 加载一张照片，返回 blob 地址；失败返回 null */
export function loadPhoto(photo: PhotoOption, width: PhotoWidth, priority = 0): Promise<string | null> {
  if (photo.mine) return Promise.resolve(photo.url)
  const url = sized(photo.url, width)
  const ready = results.get(url)
  if (ready) return Promise.resolve(ready)
  const waiting = pending.get(url)
  if (waiting) {
    waiting.job.priority = Math.max(waiting.job.priority, priority)
    waiting.job.order = ++order
    return waiting.promise
  }
  const job: Job = { url, key: photo.key, priority, order: ++order, tries: 0, done: () => {} }
  const promise = new Promise<string | null>((resolve) => {
    job.done = (src) => {
      results.set(url, src)
      pending.delete(url)
      resolve(src)
    }
  })
  pending.set(url, { job, promise })
  void (async () => {
    const hit = await openCache().then((c) => c?.match(url)).catch(() => undefined)
    if (hit) return job.done(URL.createObjectURL(await hit.blob()))
    queue.push(job)
    pump()
  })()
  return promise
}

const WIDTHS: PhotoWidth[] = [960, 500, 250]

/** 当前能显示的最清晰的一张：目标尺寸还没到时先用已有的小图 */
export function bestLoaded(photo: PhotoOption, width: PhotoWidth): string | undefined {
  if (photo.mine) return photo.url
  const own = results.get(sized(photo.url, width))
  if (own) return own
  for (const w of WIDTHS) {
    const src = results.get(sized(photo.url, w))
    if (src) return src
  }
}

export const photoFailed = (photo: PhotoOption, width: PhotoWidth): boolean =>
  !photo.mine && results.get(sized(photo.url, width)) === null

/** 网络恢复后，清掉失败标记让界面重新请求 */
export function retryFailed() {
  for (const [url, src] of [...results]) if (src === null) results.delete(url)
}
if (typeof window !== 'undefined') window.addEventListener('online', retryFailed)
