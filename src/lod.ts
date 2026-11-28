/**
 * Semantic zoom for names. Leaflet zoom: the national frame is about 4, max is 10.
 *
 * | zoom    | 郡 names | 县 names |
 * | ------- | -------- | -------- |
 * | < 5.5   | hidden   | hidden   |
 * | >= 5.5  | shown    | hidden   |  medium
 * | >= 7.0  | shown    | shown    |  closer
 *
 * Dots may appear slightly before their names. Collision priority, lowest first
 * (kept): capitals and regime names, then 州, 郡, 县, then passes, towns, rivers, and people.
 * A name that does not fit is omitted whole. Person markers use the full name.
 */
export const LABEL_LOD = {
  zhouName: 5.4,
  junName: 5.5,
  xianName: 7.0,
  passName: 6.2,
  cityName: 5.8,
  junPoint: 5.1,
  xianPoint: 6.2,
  passPoint: 5.4,
} as const;

export const LABEL_PRIORITY = {
  capital: 0,
  zhou: 1,
  jun: 2,
  xian: 3,
  other: 4,
} as const;
