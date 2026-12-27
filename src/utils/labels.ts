/** 地图标签避让：按优先级依次放置，每个标签试几个方位，都放不下就不显示 */
export interface LabelInput {
  id: string
  text: string
  /** 锚点（屏幕像素） */
  x: number
  y: number
  /** 从锚点向外让开的距离；0 表示可以直接压在锚点上 */
  gap: number
  /** 放不下时也要显示 */
  force?: boolean
}
export interface PlacedLabel extends LabelInput {
  left: number
  top: number
}

const FONT = 13
const H = 23

export function placeLabels(items: LabelInput[], width: number, height: number): PlacedLabel[] {
  const placed: { l: number; t: number; r: number; b: number }[] = []
  const out: PlacedLabel[] = []
  for (const item of items) {
    let w = 14
    for (const ch of item.text) w += ch.charCodeAt(0) > 255 ? FONT : FONT * 0.6
    const { x, y, gap } = item
    if (x < 0 || y < 0 || x > width || y > height) continue
    const side = gap + w / 2 + 2
    const vert = gap + H / 2 + 2
    const spots: [number, number][] = [
      ...(gap === 0 ? ([[0, 0], [0, H], [0, -H]] as [number, number][]) : []),
      [side, 0], [-side, 0], [0, vert], [0, -vert], [side, vert], [-side, vert], [side, -vert], [-side, -vert],
    ]
    const boxes = spots.map(([dx, dy]) => ({ l: x + dx - w / 2, t: y + dy - H / 2, r: x + dx + w / 2, b: y + dy + H / 2 }))
    const free = boxes.find(
      (q) =>
        q.l > 2 && q.t > 2 && q.r < width - 2 && q.b < height - 2 &&
        !placed.some((p) => q.l < p.r + 2 && q.r > p.l - 2 && q.t < p.b + 2 && q.b > p.t - 2),
    )
    const box = free ?? (item.force ? boxes[0] : null)
    if (!box) continue
    placed.push(box)
    out.push({ ...item, left: (box.l + box.r) / 2, top: (box.t + box.b) / 2 })
  }
  return out
}
