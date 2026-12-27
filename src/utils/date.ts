/** 本地时区的今天，YYYY-MM-DD（toISOString 是 UTC，国内早上 8 点前会变成昨天） */
export function today(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const formatDate = (date?: string): string => (date ?? '').replaceAll('-', '.')
