/** 行政区全称转常用简称：黑龙江省→黑龙江，广西壮族自治区→广西 */
export function shortProvinceName(name: string): string {
  return name
    .replace(/(省|市|特别行政区)$/, '')
    .replace(/(维吾尔|壮族|回族)?自治区$/, '')
}
