/**
 * Ten categorical fills for regimes. Contemporaneous regimes get different
 * slots wherever the overlap graph allows. A few distant pairs share a slot
 * because more than ten regimes can exist in one year (about 407–414):
 * 南燕 with 西凉, 北燕 with 南凉, 谯蜀 with 后燕.
 * Neighbors stay on one neutral ink so they do not spend a categorical slot.
 * Fills are saturated enough to read on the warm paper basemap (#ead9b8).
 */
export const REGIME_PALETTE = [
  "#1f4e9a",
  "#1b7a43",
  "#5b2d86",
  "#0f766e",
  "#d4650a",
  "#c1272d",
  "#a33b6b",
  "#4d6b1e",
  "#a68412",
  "#ad1457",
] as const;

const NEUTRAL = "#5e584f";

const PALETTE_INDEX: Record<string, number> = {
  吴: 0,
  仇池: 0,
  晋: 1,
  东晋: 1,
  代: 2,
  北魏: 2,
  前凉: 3,
  西秦: 3,
  成汉: 4,
  后秦: 4,
  冉魏: 4,
  宋: 4,
  汉赵: 5,
  后赵: 5,
  后燕: 5,
  谯蜀: 5,
  前赵: 6,
  前秦: 6,
  北凉: 6,
  前燕: 7,
  后凉: 7,
  胡夏: 7,
  翟魏: 8,
  南凉: 8,
  北燕: 8,
  西燕: 9,
  南燕: 9,
  西凉: 9,
};

export function displayRegimeColor(title: string): string {
  const index = PALETTE_INDEX[title];
  if (index === undefined) return NEUTRAL;
  return REGIME_PALETTE[index];
}
