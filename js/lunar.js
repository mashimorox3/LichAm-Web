/**
 * Vietnamese lunisolar calendar, computed for UTC+7 (105E meridian).
 * Exact 1:1 port of vn.pham.licham.Lunar (Ho Ngoc Duc / Jean Meeus algorithm).
 */
export const TZ = 7;

export const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
export const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];

export function floorMod(a, n) {
  return ((a % n) + n) % n;
}

/** Create a local YYYY-MM-DD date object { y, m, d } without timezone shift. */
export function makeDate(y, m, d) {
  const dt = new Date(y, m - 1, d);
  return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
}

export function todaySolar() {
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

export function addDays(solar, delta) {
  const dt = new Date(solar.y, solar.m - 1, solar.d + delta);
  return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate() };
}

export function sameSolar(a, b) {
  return a && b && a.y === b.y && a.m === b.m && a.d === b.d;
}

export function daysInMonth(y, m) {
  return new Date(y, m, 0).getDate();
}

/** Day of week: 0 = Monday .. 6 = Sunday (Vietnamese calendar grid starts on Monday). */
export function dayOfWeekMon0(solar) {
  const dow = new Date(solar.y, solar.m - 1, solar.d).getDay(); // 0=Sun..6=Sat
  return (dow + 6) % 7;
}

export function weekdayNameVi(solar) {
  const names = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  return names[new Date(solar.y, solar.m - 1, solar.d).getDay()];
}

export function formatSolarKey(solar) {
  return `${solar.y}-${String(solar.m).padStart(2, '0')}-${String(solar.d).padStart(2, '0')}`;
}

export function formatSolarVi(solar) {
  return `${String(solar.d).padStart(2, '0')}/${String(solar.m).padStart(2, '0')}/${solar.y}`;
}

export function canChiYear(lunarYear) {
  return `${CAN[floorMod(lunarYear + 6, 10)]} ${CHI[floorMod(lunarYear + 8, 12)]}`;
}

export function canChiDay(solar) {
  const jd = jdFromDate(solar.d, solar.m, solar.y);
  return `${CAN[floorMod(jd + 9, 10)]} ${CHI[floorMod(jd + 1, 12)]}`;
}

export function jdFromDate(dd, mm, yy) {
  const a = Math.floor((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4)
    - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  if (jd < 2299161) {
    jd = dd + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
  }
  return jd;
}

export function jdFromSolar(solar) {
  return jdFromDate(solar.d, solar.m, solar.y);
}

/** Exact solar longitude in degrees [0, 360) at 23:59 UTC+7 of dayNumber. */
export function sunLongitudeDegrees(dayNumber) {
  const t = (dayNumber + 1.0 - 2451545.5 - TZ / 24.0) / 36525.0;
  const t2 = t * t;
  const dr = Math.PI / 180.0;
  const m = 357.52910 + 35999.05030 * t - 0.0001559 * t2 - 0.00000048 * t * t2;
  const l0 = 280.46645 + 36000.76983 * t + 0.0003032 * t2;
  let dl = (1.914600 - 0.004817 * t - 0.000014 * t2) * Math.sin(dr * m);
  dl += (0.019993 - 0.000101 * t) * Math.sin(dr * 2 * m) + 0.000290 * Math.sin(dr * 3 * m);
  let l = l0 + dl;
  l = l - 360.0 * Math.floor(l / 360.0);
  return l;
}

function newMoon(k) {
  const t = k / 1236.85;
  const t2 = t * t;
  const t3 = t2 * t;
  const dr = Math.PI / 180.0;
  let jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * t2 - 0.000000155 * t3;
  jd1 += 0.00033 * Math.sin((166.56 + 132.87 * t - 0.009173 * t2) * dr);
  const m = 359.2242 + 29.10535608 * k - 0.0000333 * t2 - 0.00000347 * t3;
  const mpr = 306.0253 + 385.81691806 * k + 0.0107306 * t2 + 0.00001236 * t3;
  const f = 21.2964 + 390.67050646 * k - 0.0016528 * t2 - 0.00000239 * t3;
  let c1 = (0.1734 - 0.000393 * t) * Math.sin(m * dr) + 0.0021 * Math.sin(2 * dr * m);
  c1 = c1 - 0.4068 * Math.sin(mpr * dr) + 0.0161 * Math.sin(dr * 2 * mpr);
  c1 = c1 - 0.0004 * Math.sin(dr * 3 * mpr);
  c1 = c1 + 0.0104 * Math.sin(dr * 2 * f) - 0.0051 * Math.sin(dr * (m + mpr));
  c1 = c1 - 0.0074 * Math.sin(dr * (m - mpr)) + 0.0004 * Math.sin(dr * (2 * f + m));
  c1 = c1 - 0.0004 * Math.sin(dr * (2 * f - m)) - 0.0006 * Math.sin(dr * (2 * f + mpr));
  c1 = c1 + 0.0010 * Math.sin(dr * (2 * f - mpr)) + 0.0005 * Math.sin(dr * (2 * mpr + m));
  let delta;
  if (t < -11) {
    delta = 0.001 + 0.000839 * t + 0.0002261 * t2 - 0.00000845 * t3 - 0.000000081 * t * t3;
  } else {
    delta = -0.000278 + 0.000265 * t + 0.000262 * t2;
  }
  return jd1 + c1 - delta;
}

function getNewMoonDay(k) {
  return Math.floor(newMoon(k) + 0.5 + TZ / 24.0);
}

function getSunLongitude(dayNumber) {
  const t = (dayNumber - 2451545.5 - TZ / 24.0) / 36525.0;
  const t2 = t * t;
  const dr = Math.PI / 180.0;
  const m = 357.52910 + 35999.05030 * t - 0.0001559 * t2 - 0.00000048 * t * t2;
  const l0 = 280.46645 + 36000.76983 * t + 0.0003032 * t2;
  let dl = (1.914600 - 0.004817 * t - 0.000014 * t2) * Math.sin(dr * m);
  dl += (0.019993 - 0.000101 * t) * Math.sin(dr * 2 * m) + 0.000290 * Math.sin(dr * 3 * m);
  let l = (l0 + dl) * dr;
  l = l - Math.PI * 2 * Math.floor(l / (Math.PI * 2));
  return Math.floor((l / Math.PI) * 6);
}

function getLunarMonth11(yy) {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = Math.floor(off / 29.530588853);
  let nm = getNewMoonDay(k);
  if (getSunLongitude(nm) >= 9) {
    nm = getNewMoonDay(k - 1);
  }
  return nm;
}

function getLeapMonthOffset(a11) {
  const k = Math.floor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i));
  do {
    last = arc;
    i++;
    arc = getSunLongitude(getNewMoonDay(k + i));
  } while (arc !== last && i < 14);
  return i - 1;
}

export function lunarMonthLength(solar) {
  const dayNumber = jdFromDate(solar.d, solar.m, solar.y);
  const k = Math.floor((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1);
  let nextStart;
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k);
    nextStart = getNewMoonDay(k + 1);
  } else {
    nextStart = getNewMoonDay(k + 2);
  }
  return nextStart - monthStart;
}

export function fromSolar(solar) {
  const dayNumber = jdFromDate(solar.d, solar.m, solar.y);
  const k = Math.floor((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k);
  }
  let a11 = getLunarMonth11(solar.y);
  let b11 = a11;
  let lunarYear;
  if (a11 >= monthStart) {
    lunarYear = solar.y;
    a11 = getLunarMonth11(solar.y - 1);
  } else {
    lunarYear = solar.y + 1;
    b11 = getLunarMonth11(solar.y + 1);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = Math.floor((monthStart - a11) / 29);
  let leap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) leap = true;
    }
  }
  if (lunarMonth > 12) lunarMonth -= 12;
  if (lunarMonth >= 11 && diff < 4) lunarYear -= 1;

  return {
    day: lunarDay,
    month: lunarMonth,
    year: lunarYear,
    leap,
    shortText() {
      return `${lunarDay}/${lunarMonth}${leap ? ' nhuận' : ''}`;
    },
    fullText() {
      return `${lunarDay}/${lunarMonth}${leap ? ' nhuận' : ''}/${lunarYear} ÂL (${canChiYear(lunarYear)})`;
    }
  };
}

const LUNAR_FESTIVALS = {
  101: 'Tết Nguyên Đán',
  201: 'Mùng 2 Tết',
  301: 'Mùng 3 Tết',
  1501: 'Rằm tháng Giêng',
  303: 'Tết Hàn Thực',
  1003: 'Giỗ Tổ Hùng Vương',
  1504: 'Lễ Phật Đản',
  505: 'Tết Đoan Ngọ',
  707: 'Thất Tịch',
  1507: 'Lễ Vu Lan',
  1508: 'Tết Trung Thu',
  909: 'Tết Trùng Cửu',
  1510: 'Tết Hạ Nguyên',
  2312: 'Ông Công Ông Táo'
};

const SOLAR_HOLIDAYS = {
  101: 'Tết Dương lịch',
  3004: 'Ngày Giải phóng',
  105: 'Quốc tế Lao động',
  209: 'Quốc khánh'
};

export function festival(solar) {
  const l = fromSolar(solar);
  if (!l.leap) {
    const f = LUNAR_FESTIVALS[l.day * 100 + l.month];
    if (f) return f;
    const tomorrow = fromSolar(addDays(solar, 1));
    if (l.month === 12 && tomorrow.day === 1 && tomorrow.month === 1) {
      return 'Giao thừa';
    }
  }
  return SOLAR_HOLIDAYS[solar.d * 100 + solar.m] || null;
}

export function isMung1(solar) {
  return fromSolar(solar).day === 1;
}

export function isRam(solar) {
  return fromSolar(solar).day === 15;
}

export function nextLunarDay(from, lunarDay, includeToday = false) {
  let d = includeToday ? from : addDays(from, 1);
  for (let i = 0; i < 40; i++) {
    if (fromSolar(d).day === lunarDay) return d;
    d = addDays(d, 1);
  }
  return d;
}

export function nextTet(from) {
  let d = from;
  for (let i = 0; i < 400; i++) {
    const l = fromSolar(d);
    if (l.day === 1 && l.month === 1 && !l.leap) return d;
    d = addDays(d, 1);
  }
  return d;
}

export function daysBetween(a, b) {
  return jdFromSolar(b) - jdFromSolar(a);
}
