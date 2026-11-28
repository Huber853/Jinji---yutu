/** Jin court reigns. Era names follow the Jin court; a year with two era names keeps the longer one. */

export type Reign = {
  from: number;
  to: number;
  court: string;
  emperor: string;
  era: string;
  eraStart: number;
};

export const REIGNS: Reign[] = [
  { from: 265, to: 274, court: "西晋", emperor: "武帝司马炎", era: "泰始", eraStart: 265 },
  { from: 275, to: 279, court: "西晋", emperor: "武帝司马炎", era: "咸宁", eraStart: 275 },
  { from: 280, to: 289, court: "西晋", emperor: "武帝司马炎", era: "太康", eraStart: 280 },
  { from: 290, to: 290, court: "西晋", emperor: "武帝 / 惠帝", era: "太熙", eraStart: 290 },
  { from: 291, to: 299, court: "西晋", emperor: "惠帝司马衷", era: "元康", eraStart: 291 },
  { from: 300, to: 300, court: "西晋", emperor: "惠帝司马衷", era: "永康", eraStart: 300 },
  { from: 301, to: 301, court: "西晋", emperor: "惠帝司马衷", era: "永宁", eraStart: 301 },
  { from: 302, to: 303, court: "西晋", emperor: "惠帝司马衷", era: "太安", eraStart: 302 },
  { from: 304, to: 305, court: "西晋", emperor: "惠帝司马衷", era: "永安", eraStart: 304 },
  { from: 306, to: 306, court: "西晋", emperor: "惠帝司马衷", era: "光熙", eraStart: 306 },
  { from: 307, to: 312, court: "西晋", emperor: "怀帝司马炽", era: "永嘉", eraStart: 307 },
  { from: 313, to: 316, court: "西晋", emperor: "愍帝司马邺", era: "建兴", eraStart: 313 },
  { from: 317, to: 317, court: "东晋", emperor: "元帝司马睿", era: "建武", eraStart: 317 },
  { from: 318, to: 321, court: "东晋", emperor: "元帝司马睿", era: "大兴", eraStart: 318 },
  { from: 322, to: 322, court: "东晋", emperor: "元帝司马睿", era: "永昌", eraStart: 322 },
  { from: 323, to: 325, court: "东晋", emperor: "明帝司马绍", era: "太宁", eraStart: 323 },
  { from: 326, to: 334, court: "东晋", emperor: "成帝司马衍", era: "咸和", eraStart: 326 },
  { from: 335, to: 342, court: "东晋", emperor: "成帝司马衍", era: "咸康", eraStart: 335 },
  { from: 343, to: 344, court: "东晋", emperor: "康帝司马岳", era: "建元", eraStart: 343 },
  { from: 345, to: 356, court: "东晋", emperor: "穆帝司马聃", era: "永和", eraStart: 345 },
  { from: 357, to: 361, court: "东晋", emperor: "穆帝司马聃", era: "升平", eraStart: 357 },
  { from: 362, to: 362, court: "东晋", emperor: "哀帝司马丕", era: "隆和", eraStart: 362 },
  { from: 363, to: 365, court: "东晋", emperor: "哀帝司马丕", era: "兴宁", eraStart: 363 },
  { from: 366, to: 370, court: "东晋", emperor: "海西公司马奕", era: "太和", eraStart: 366 },
  { from: 371, to: 372, court: "东晋", emperor: "简文帝司马昱", era: "咸安", eraStart: 371 },
  { from: 373, to: 375, court: "东晋", emperor: "孝武帝司马曜", era: "宁康", eraStart: 373 },
  { from: 376, to: 396, court: "东晋", emperor: "孝武帝司马曜", era: "太元", eraStart: 376 },
  { from: 397, to: 401, court: "东晋", emperor: "安帝司马德宗", era: "隆安", eraStart: 397 },
  { from: 402, to: 404, court: "东晋", emperor: "安帝司马德宗", era: "元兴", eraStart: 402 },
  { from: 405, to: 418, court: "东晋", emperor: "安帝司马德宗", era: "义熙", eraStart: 405 },
  { from: 419, to: 420, court: "东晋", emperor: "恭帝司马德文", era: "元熙", eraStart: 419 },
];

export function reignOf(year: number): Reign | undefined {
  return REIGNS.find((r) => year >= r.from && year <= r.to);
}

/** Nine spans already listed in the README. Short labels are those phrases, tightened to fit a band. */
export type EraBand = {
  from: number;
  to: number;
  short: string;
  label: string;
  band: string;
};

export const ERA_BANDS: EraBand[] = [
  { from: 265, to: 279, short: "吴晋", label: "西晋与孙吴并立", band: "#e7d7c8" },
  { from: 280, to: 303, short: "太康", label: "灭吴后的统一", band: "#d5e4d6" },
  { from: 304, to: 310, short: "汉赵", label: "汉赵、成汉兴起，八王之乱的尾声", band: "#f0d4c6" },
  { from: 311, to: 316, short: "永嘉", label: "永嘉之乱到长安出降", band: "#f0d0cb" },
  { from: 317, to: 349, short: "江左", label: "东晋立国，前凉、前燕、后赵、成汉并立", band: "#d3e3ec" },
  { from: 350, to: 351, short: "冉魏", label: "冉魏、前秦", band: "#ead6e6" },
  { from: 352, to: 375, short: "燕秦", label: "前燕、前秦先后据北", band: "#d9dced" },
  { from: 376, to: 383, short: "前秦", label: "前秦统一北方，直到淝水", band: "#f3e0c4" },
  { from: 384, to: 420, short: "分裂", label: "淝水后的分裂，到刘裕入长安、刘宋代晋", band: "#e2e6d2" },
];

const CN = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

function cnOrdinal(n: number): string {
  if (n <= 0) return String(n);
  if (n < 10) return CN[n];
  if (n === 10) return "十";
  if (n < 20) return `十${CN[n - 10]}`;
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return `${CN[tens]}十${ones ? CN[ones] : ""}`;
}

export function eraLabel(year: number): string {
  const reign = reignOf(year);
  if (!reign) return `公元${year}年`;
  const n = year - reign.eraStart + 1;
  const era = n === 1 ? `${reign.era}元年` : `${reign.era}${cnOrdinal(n)}年`;
  return `${reign.court} · ${reign.emperor} · ${era}`;
}
