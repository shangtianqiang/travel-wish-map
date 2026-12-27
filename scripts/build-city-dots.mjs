#!/usr/bin/env node
/**
 * 生成统计页的点阵数据 src/data/geo/city-dots.json：全国市、州、地区、盟及省直辖县市，
 * 每个点归到所在的城市。边界只在生成时用，不打包进网页。
 *
 *   node scripts/build-city-dots.mjs <存放边界文件的目录>
 *
 * 目录里缺的 {省 adcode}_full.json 会从阿里 DataV.GeoAtlas 下载。直辖市与港澳台直接用省界。
 */
import { access, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASE = 'https://geo.datav.aliyun.com/areas_v3/bound'
const WHOLE = new Set([110000, 120000, 310000, 500000, 710000, 810000, 820000])
const STEP = 10.4
const dir = process.argv[2]
if (!dir) throw new Error('请给出存放边界文件的目录')

async function provinceFile(adcode) {
  const file = path.join(dir, `${adcode}.json`)
  if (!(await access(file).then(() => true, () => false))) {
    const res = await fetch(`${BASE}/${adcode}_full.json`)
    if (!res.ok) throw new Error(`${res.status} ${adcode}`)
    await writeFile(file, await res.text())
  }
  return JSON.parse(await readFile(file, 'utf8'))
}

const ETHNIC = '朝鲜|土家|柯尔克孜|哈萨克|蒙古|布依|哈尼|景颇|傈僳|苗|藏|羌|彝|侗|壮|傣|白|回|黎'
/** 去掉后缀后会和省名混淆，或只剩两个字读不通的 */
const NAMES = { 220200: '吉林市', 632500: '海南州', 152200: '兴安盟' }
const shortCity = (adcode, name) =>
  NAMES[adcode] ??
  name.replace(new RegExp(`((${ETHNIC})族?)+自治[州县]$`), '').replace(/(市|地区|林区|盟|县)$/, '')

// 借 Vite 载入网站自己的投影，保证点和地图对得上
const vite = await createServer({ root: ROOT, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
const { land, polygonsOf, isSouthSea, project, MAP_W, MAP_H } = await vite.ssrLoadModule('/src/utils/atlas.ts')
const { shortProvinceName } = await vite.ssrLoadModule('/src/utils/geo.ts')
const { cities } = JSON.parse(await readFile(path.join(ROOT, 'src/data/cities.json'), 'utf8'))
const known = new Map(cities.map((c) => [c.adcode, c]))

const places = []
for (const p of land) {
  const province = shortProvinceName(p.name)
  const units = WHOLE.has(p.adcode)
    ? [{ adcode: p.adcode, name: province, geometry: p.geometry }]
    : (await provinceFile(p.adcode)).features.map((f) => ({
        adcode: f.properties.adcode,
        name: shortCity(f.properties.adcode, f.properties.name),
        center: f.properties.center,
        geometry: f.geometry,
      }))
  for (const u of units) {
    const old = known.get(u.adcode)
    const polys = polygonsOf(u.geometry)
      .filter((q) => !isSouthSea(q[0]))
      .map((q) => {
        const rings = q.map((r) => r.map(([lng, lat]) => project(lng, lat)))
        const xs = rings[0].map((v) => v[0])
        const ys = rings[0].map((v) => v[1])
        return { rings, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
      })
    const big = polys.slice().sort((a, b) => (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]) - (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]))[0]
    const at = old?.center ?? u.center
    const xy = at ? project(at[0], at[1]) : [(big.box[0] + big.box[2]) / 2, (big.box[1] + big.box[3]) / 2]
    places.push({ id: old?.id ?? `c${u.adcode}`, name: old?.name ?? u.name, province, adcode: u.adcode, xy, polys, dots: [] })
  }
}
const lost = cities.filter((c) => !places.some((p) => p.id === c.id))
if (lost.length) throw new Error(`对不上的城市：${lost.map((c) => c.name)}`)

function contains(polys, x, y) {
  return polys.some(({ rings, box }) => {
    if (x < box[0] || y < box[1] || x > box[2] || y > box[3]) return false
    let inside = false
    for (const r of rings)
      for (let i = 0, j = r.length - 1; i < r.length; j = i++)
        if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside
    return inside
  })
}
for (let row = 0, y = 6; y < MAP_H; y += STEP * 0.866, row++)
  for (let x = row % 2 ? 6 + STEP / 2 : 6; x < MAP_W; x += STEP) places.find((p) => contains(p.polys, x, y))?.dots.push([x, y])

// 小城市可能一个点都没落到：从点多的邻居那里借最近的一个，附近没有就补一个
let borrowed = 0
let added = 0
for (const p of places) {
  // 三沙在主图范围之外，由网页画进南海附图
  if (p.dots.length || p.xy[1] > MAP_H) continue
  let best = null
  for (const q of places)
    if (q.dots.length > 1)
      for (const d of q.dots) {
        const r = Math.hypot(d[0] - p.xy[0], d[1] - p.xy[1])
        if (!best || r < best.r) best = { q, d, r }
      }
  if (best && best.r < STEP * 1.7) {
    best.q.dots.splice(best.q.dots.indexOf(best.d), 1)
    p.dots.push(best.d)
    borrowed++
  } else {
    p.dots.push(p.xy)
    added++
  }
}

const r1 = (n) => Math.round(n * 10) / 10
const out = places.map((p) => ({ id: p.id, name: p.name, province: p.province, adcode: p.adcode, at: p.xy.map(r1), dots: p.dots.flat().map(r1) }))
const text = `[\n${out.map((p) => JSON.stringify(p)).join(',\n')}\n]\n`
await writeFile(path.join(ROOT, 'src/data/geo/city-dots.json'), text)
await vite.close()

const names = out.map((p) => p.name)
console.log({
  places: out.length, dots: out.reduce((n, p) => n + p.dots.length / 2, 0), borrowed, added, kb: Math.round(text.length / 1024),
  noDots: out.filter((p) => !p.dots.length).map((p) => p.name),
  sameName: names.filter((n, i) => names.indexOf(n) !== i),
})
