/**
 * 内联线性图标集（24×24 viewBox，stroke=currentColor，随文字颜色/主题着色）。
 * 图形基于 Lucide（ISC License）并做了精简。
 */
export const ICON_PATHS = {
  image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
} satisfies Record<string, string>

export type IconName = keyof typeof ICON_PATHS
