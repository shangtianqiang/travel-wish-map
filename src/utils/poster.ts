import { shortName } from '../data'
import type { Tile } from '../stores/atlas'
import type { PhotoOption } from '../types'
import { INSET_H, INSET_W, insetLandPath, insetSeaPath, MAP_H, MAP_W, provinceRegions, seaPath } from './atlas'
import { formatDate, today } from './date'
import { loadPhoto } from './photoLoader'
import { tintOf } from './photos'

export interface PosterInput {
  wishes: string[]
  visited: string[]
  tiles: Map<string, Tile>
  coverOf: (id: string) => PhotoOption | undefined
}

const W = 1200
const M = 70
const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif'

/** 单张照片最多等 20 秒，失败就用底色，不影响整张海报 */
function loadImage(photo: PhotoOption): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    const timer = setTimeout(() => resolve(null), 20000)
    const finish = (v: HTMLImageElement | null) => {
      clearTimeout(timer)
      resolve(v)
    }
    img.onload = () => finish(img)
    img.onerror = () => finish(null)
    void loadPhoto(photo, 500, 1).then((src) => (src ? (img.src = src) : finish(null)))
  })
}

/** 把地名排成多行；超出行数时末尾写“等 N 处” */
function flow(ctx: CanvasRenderingContext2D, ids: string[], width: number, gap: number, maxLines: number) {
  const names = ids.map(shortName)
  const lines: string[][] = [[]]
  let x = 0
  for (const [i, name] of names.entries()) {
    const w = ctx.measureText(name).width
    const last = lines.length === maxLines
    const reserve = last && i < names.length - 1 ? ctx.measureText('等 000 处').width + gap : 0
    if (x > 0 && x + w + reserve > width) {
      if (last) {
        lines[lines.length - 1].push(`等 ${names.length} 处`)
        break
      }
      lines.push([])
      x = 0
    }
    lines[lines.length - 1].push(name)
    x += w + gap
  }
  return lines
}

export async function renderPoster({ wishes, visited, tiles, coverOf }: PosterInput): Promise<HTMLCanvasElement> {
  const been = new Set(visited)
  const images = new Map<string, HTMLImageElement | null>()
  await Promise.all(
    [...tiles].map(async ([name, tile]) => {
      const cover = coverOf(tile.attractionId)
      images.set(name, cover ? await loadImage(cover) : null)
    }),
  )

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const nameFont = `600 34px ${FONT}`
  ctx.font = nameFont
  const groups = [
    { title: `想去 ${wishes.length} 个地方`, lines: wishes.length ? flow(ctx, wishes, W - M * 2, 30, 5) : [], mark: false },
    { title: `去过 ${visited.length} 个地方`, lines: visited.length ? flow(ctx, visited, W - M * 2, 30, 4) : [], mark: true },
  ].filter((g) => g.lines.length)

  const k = (W - M * 2) / MAP_W
  const mapTop = 230
  const listTop = mapTop + MAP_H * k + 50
  const H = Math.max(1500, listTop + groups.reduce((h, g) => h + 56 + g.lines.length * 56 + 34, 0) + 60)
  canvas.width = W
  canvas.height = H

  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#111'
  ctx.font = `600 96px ${FONT}`
  ctx.fillText('我的心愿地图', M - 6, 160)
  ctx.font = `400 26px ${FONT}`
  ctx.textAlign = 'right'
  ctx.fillText(formatDate(today()), W - M, 158)
  ctx.textAlign = 'left'

  ctx.save()
  ctx.translate(M, mapTop)
  ctx.scale(k, k)
  ctx.lineJoin = 'round'
  for (const p of provinceRegions) {
    const path = new Path2D(p.d)
    ctx.fillStyle = '#e3e8ea'
    ctx.fill(path)
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 1.4
    ctx.stroke(path)
  }
  // 断续线的南段在附图里，主图只画到地图下沿
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, MAP_W, MAP_H)
  ctx.clip()
  ctx.fillStyle = '#b4bdc2'
  ctx.fill(new Path2D(seaPath))
  ctx.restore()
  const filled = provinceRegions
    .filter((p) => tiles.has(p.name))
    .sort((a, b) => Number(been.has(tiles.get(a.name)!.attractionId)) - Number(been.has(tiles.get(b.name)!.attractionId)))
  for (const p of filled) {
    const id = tiles.get(p.name)!.attractionId
    const path = new Path2D(p.d)
    const img = images.get(p.name)
    ctx.save()
    ctx.clip(path)
    ctx.fillStyle = tintOf(id)
    ctx.fill(path)
    if (img) {
      const [x0, y0, x1, y1] = p.box
      const s = Math.max((x1 - x0) / img.width, (y1 - y0) / img.height)
      ctx.drawImage(img, (x0 + x1 - img.width * s) / 2, (y0 + y1 - img.height * s) / 2, img.width * s, img.height * s)
    }
    ctx.restore()
    ctx.strokeStyle = been.has(id) ? '#ffd800' : '#fff'
    ctx.lineWidth = been.has(id) ? 3.4 : 2
    ctx.stroke(path)
  }
  ctx.translate(914, MAP_H - 118)
  ctx.scale(0.76, 0.76)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, INSET_W, INSET_H)
  ctx.clip()
  ctx.fillStyle = '#e3e8ea'
  ctx.fill(new Path2D(insetLandPath))
  ctx.fillStyle = '#7d888e'
  ctx.strokeStyle = '#7d888e'
  ctx.lineWidth = 0.9
  ctx.fill(new Path2D(insetSeaPath))
  ctx.stroke(new Path2D(insetSeaPath))
  ctx.restore()
  ctx.strokeStyle = '#7d888e'
  ctx.lineWidth = 1.2
  ctx.strokeRect(0, 0, INSET_W, INSET_H)
  ctx.fillStyle = '#565d63'
  ctx.font = `400 12px ${FONT}`
  ctx.textAlign = 'right'
  ctx.fillText('南海诸岛', INSET_W - 6, INSET_H - 7)
  ctx.restore()

  let y = listTop
  for (const g of groups) {
    ctx.fillStyle = '#565d63'
    ctx.font = `400 26px ${FONT}`
    ctx.fillText(g.title, M, y + 26)
    y += 56
    ctx.font = nameFont
    for (const line of g.lines) {
      let x = M
      for (const name of line) {
        const w = ctx.measureText(name).width
        if (g.mark) {
          ctx.fillStyle = '#ffd800'
          ctx.fillRect(x - 4, y + 24, w + 8, 14)
        }
        ctx.fillStyle = '#111'
        ctx.fillText(name, x, y + 34)
        x += w + 30
      }
      y += 56
    }
    y += 34
  }
  if (!groups.length) {
    ctx.fillStyle = '#111'
    ctx.font = nameFont
    ctx.fillText('还没有心愿，第一站想去哪里？', M, y + 34)
  }
  return canvas
}
