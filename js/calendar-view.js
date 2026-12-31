/**
 * 1:1 replica of Android MainActivity.java:
 * - Hero Banner (left ☰ + Moon, right Gia phả + Sự kiện, Solar Day box + Lunar lines + 3 Countdown boxes)
 * - Calendar Card (Month / Week / Year modes, swipe month, exact Android cell layout)
 * - 5 Decorated Full Unabridged Almanac Detail Cards directly inline below calendar
 * - Slide-in Left Drawer (exact 9 Android menu items + Version Footer)
 * - Floating Action Button (+) to add notes
 */
import * as Lunar from './lunar.js';
import * as Almanac from './almanac.js';
import * as Family from './family.js';
import * as Storage from './storage.js';
import * as Export from './export.js';
import { ICONS, esc, moonPhaseSvg, openModal, toast } from './ui.js';

export const APP_VERSION_NAME = '1.6.8-pwa';
export const APP_VERSION_CODE = 46;

function lunarMonthName(month) {
  if (month === 1) return 'Giêng';
  if (month === 12) return 'Chạp';
  return String(month);
}

function shortFestival(festival) {
  const map = {
    'Tết Nguyên Đán': 'Nguyên Đán',
    'Rằm tháng Giêng': 'Rằm T.Giêng',
    'Tết Hàn Thực': 'Hàn Thực',
    'Giỗ Tổ Hùng Vương': 'Giỗ Tổ',
    'Lễ Phật Đản': 'Phật Đản',
    'Tết Đoan Ngọ': 'Đoan Ngọ',
    'Lễ Vu Lan': 'Vu Lan',
    'Tết Trung Thu': 'Trung Thu',
    'Tết Trùng Cửu': 'Trùng Cửu',
    'Tết Hạ Nguyên': 'Hạ Nguyên',
    'Ông Công Ông Táo': 'Ông Táo',
    'Tết Dương lịch': 'Tết DL',
    'Ngày Giải phóng': 'Giải phóng',
    'Quốc tế Lao động': 'Lao động'
  };
  return map[festival] || festival;
}

function fmtDm(solar) {
  return `${String(solar.d).padStart(2, '0')}/${String(solar.m).padStart(2, '0')}`;
}

export function createCalendarController(ctx) {
  const today0 = Lunar.todaySolar();
  let viewMode = 1; // 0 = week, 1 = month, 2 = year
  let shownYear = today0.y;
  let shownMonth = today0.m;
  let selected = { ...today0 };
  let shownWeekStart = Lunar.addDays(selected, -Lunar.dayOfWeekMon0(selected));

  function syncShownFromSelected() {
    shownYear = selected.y;
    shownMonth = selected.m;
    shownWeekStart = Lunar.addDays(selected, -Lunar.dayOfWeekMon0(selected));
  }

  function navStep(dir) {
    if (viewMode === 0) {
      shownWeekStart = Lunar.addDays(shownWeekStart, dir * 7);
      selected = { ...shownWeekStart };
    } else if (viewMode === 2) {
      shownYear += dir;
    } else {
      const dt = new Date(shownYear, shownMonth - 1 + dir, 1);
      shownYear = dt.getFullYear();
      shownMonth = dt.getMonth() + 1;
    }
    ctx.render();
  }

  // ==================== LEFT SLIDE-IN DRAWER (Android exact) ====================
  function openDrawer() {
    const dim = document.getElementById('drawer-dim');
    const panel = document.getElementById('drawer-panel');
    if (!dim || !panel) return;
    const today = Lunar.todaySolar();
    const info = Almanac.of(today);

    const items = [
      { id: 'd-fam', icon: 'tree', label: 'Gia phả dòng họ', hi: true },
      { id: 'd-gio', icon: 'incense', label: 'Tổng hợp ngày giỗ', hi: true },
      { id: 'd-ev', icon: 'star', label: 'Sự kiện trong tháng' },
      { id: 'd-add', icon: 'add', label: 'Thêm ghi chú mới' },
      { id: 'd-conv', icon: 'swap', label: 'Đổi ngày Âm ⇄ Dương' },
      { id: 'd-ics', icon: 'bell', label: 'Đồng bộ vào lịch máy (.ics)' },
      { id: 'd-bak', icon: 'download', label: 'Sao lưu / Khôi phục' },
      { id: 'd-set', icon: 'settings', label: 'Cài đặt & Giao diện' }
    ];

    panel.innerHTML = `
      <div class="drawer-header">
        <div class="drawer-brand">${ICONS.moon} <span>Lịch Âm &amp; Gia Phả</span></div>
        <div class="drawer-sub">
          ${esc(Lunar.weekdayNameVi(today))}, ${Lunar.formatSolarVi(today)}<br/>
          ${esc(info.lunar.fullText())}
        </div>
      </div>
      <div class="drawer-menu">
        ${items.map(it => `
          <button type="button" class="drawer-item ${it.hi ? 'highlight' : ''}" id="${it.id}">
            ${ICONS[it.icon]}<span>${esc(it.label)}</span>
          </button>
        `).join('')}
      </div>
      <div class="drawer-footer">
        ${ICONS.info}
        <span>Phiên bản v${APP_VERSION_NAME} (Build ${APP_VERSION_CODE})</span>
      </div>
    `;

    dim.classList.remove('hidden');
    requestAnimationFrame(() => {
      dim.classList.add('open');
      panel.classList.add('open');
    });

    const close = () => {
      dim.classList.remove('open');
      panel.classList.remove('open');
      setTimeout(() => dim.classList.add('hidden'), 220);
    };
    dim.onclick = close;

    const bind = (id, fn) => {
      panel.querySelector(`#${id}`)?.addEventListener('click', () => {
        close();
        setTimeout(fn, 180);
      });
    };
    bind('d-fam', () => ctx.openGenealogy());
    bind('d-gio', openNotesListDialog);
    bind('d-ev', openMonthSummaryDialog);
    bind('d-add', () => openNoteEditor(null, selected));
    bind('d-conv', openConvertDialog);
    bind('d-ics', () => {
      const count = Export.exportAppleCalendarIcs(ctx.state, 8);
      if (count > 0) toast(`Đã xuất ${count} sự kiện Ngày Giỗ & Ghi chú (.ics) cho 8 năm tới!`);
      else toast('Chưa có ngày giỗ hoặc ghi chú nào để xuất.');
    });
    bind('d-bak', openBackupDialog);
    bind('d-set', openSettingsDialog);
  }

  // ==================== MAIN CALENDAR SCREEN (1:1 Android) ====================
  function renderCalendarScreen(container) {
    const today = Lunar.todaySolar();
    const todayInfo = Almanac.of(today);
    const tLunar = todayInfo.lunar;
    const tFest = Lunar.festival(today);
    const mung1 = Lunar.nextLunarDay(today, 1, false);
    const ram = Lunar.nextLunarDay(today, 15, false);
    const tet = Lunar.nextTet(Lunar.addDays(today, 1));
    const allNotes = Family.allCalendarNotes(ctx.state.notes, ctx.state.members);

    const lunarTopStr = `${tLunar.day} Tháng ${lunarMonthName(tLunar.month)}${tLunar.leap ? ' (N)' : ''} ÂL · ${todayInfo.canChiYear}`;
    const hdText = `${todayInfo.isHoangDao ? 'Hoàng Đạo · ' : 'Hắc Đạo · '}${todayInfo.spiritName}${tFest ? ' · ' + shortFestival(tFest) : ''}`;

    let calTitle = `Tháng ${shownMonth} · ${shownYear}`;
    if (viewMode === 0) {
      const endW = Lunar.addDays(shownWeekStart, 6);
      calTitle = `Tuần ${fmtDm(shownWeekStart)} – ${fmtDm(endW)}`;
    } else if (viewMode === 2) {
      calTitle = `Năm ${shownYear} · ${Lunar.canChiYear(shownYear)}`;
    }

    container.innerHTML = `
      <!-- HERO BANNER CARD (1:1 Android) -->
      <section class="hero-card">
        <div class="hero-top">
          <button type="button" class="circle-icon-hero" id="btn-drawer" aria-label="Menu">${ICONS.menu}</button>
          <div class="hero-moon-top" title="${esc(todayInfo.moonPhaseName)}">
            ${moonPhaseSvg(tLunar.day, todayInfo.monthLength, 34)}
          </div>
          <div class="hero-spacer"></div>
          <button type="button" class="hero-pill-btn gold" id="btn-open-fam">${ICONS.tree}<span>Gia phả</span></button>
          <button type="button" class="hero-pill-btn" id="btn-open-ev">${ICONS.star}<span>Sự kiện</span></button>
        </div>

        <div class="hero-main-row">
          <div class="hero-day-stack">
            <div class="hero-day-wd">${esc(Lunar.weekdayNameVi(today).toUpperCase())}</div>
            <div class="hero-day-num">${today.d}</div>
            <div class="hero-day-ym">Tháng ${today.m}/${today.y}</div>
          </div>
          <div class="hero-side-info">
            <div class="hero-lunar-line">${esc(lunarTopStr)}</div>
            <div class="hero-meta-line">Ngày ${esc(todayInfo.canChiDay)} · Tiết ${esc(todayInfo.tietKhiName)}</div>
            <div class="hero-moon-text">${esc(todayInfo.moonPhaseName)}</div>
            <div class="hero-hd-badge ${todayInfo.isHoangDao ? 'good' : ''}">
              ${todayInfo.isHoangDao ? ICONS.star : ICONS.warning}
              <span>${esc(hdText)}</span>
            </div>
          </div>
        </div>

        <div class="hero-countdown">
          <div class="hero-stat-box" data-jump-target="${mung1.y}-${mung1.m}-${mung1.d}">
            <div class="hero-stat-lbl">MÙNG 1</div>
            <div class="hero-stat-val">${fmtDm(mung1)}</div>
            <div class="hero-stat-sub">còn ${Lunar.daysBetween(today, mung1)} ngày</div>
          </div>
          <div class="hero-stat-box" data-jump-target="${ram.y}-${ram.m}-${ram.d}">
            <div class="hero-stat-lbl">RẰM</div>
            <div class="hero-stat-val">${fmtDm(ram)}</div>
            <div class="hero-stat-sub">còn ${Lunar.daysBetween(today, ram)} ngày</div>
          </div>
          <div class="hero-stat-box" data-jump-target="${tet.y}-${tet.m}-${tet.d}">
            <div class="hero-stat-lbl">TẾT NGUYÊN ĐÁN</div>
            <div class="hero-stat-val">${fmtDm(tet)}</div>
            <div class="hero-stat-sub">còn ${Lunar.daysBetween(today, tet)} ngày</div>
          </div>
        </div>
      </section>

      <!-- CALENDAR CARD (1:1 Android) -->
      <section class="card" id="cal-card">
        <div class="cal-nav">
          <button type="button" class="circle-btn-soft" id="btn-nav-prev" aria-label="Trước">${ICONS.chevronLeft}</button>
          <button type="button" class="today-pill" id="btn-nav-today">Hôm nay</button>
          <button type="button" class="month-title-btn" id="btn-nav-jump">${esc(calTitle)}</button>
          <button type="button" class="circle-btn-soft" id="btn-nav-next" aria-label="Sau">${ICONS.chevronRight}</button>
        </div>

        <div class="seg-pill-bar">
          <button type="button" class="seg-pill-btn ${viewMode === 1 ? 'active' : ''}" data-vmode="1">Tháng</button>
          <button type="button" class="seg-pill-btn ${viewMode === 0 ? 'active' : ''}" data-vmode="0">Tuần</button>
          <button type="button" class="seg-pill-btn ${viewMode === 2 ? 'active' : ''}" data-vmode="2">Cả năm</button>
        </div>

        ${viewMode !== 2 ? `
          <div class="cal-weekdays">
            <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
          </div>
          <div class="cal-grid" id="cal-grid">${viewMode === 1 ? buildMonthCells(today, allNotes) : buildWeekCells(today, allNotes)}</div>
          <div class="cal-legend-line">◆ Hoàng Đạo &nbsp;&nbsp;·&nbsp;&nbsp; ★ Giỗ / Lễ &nbsp;&nbsp;·&nbsp;&nbsp; ● Ghi chú</div>
        ` : `
          <div class="year-grid" id="year-grid">${buildYearGrid(today, allNotes)}</div>
        `}
      </section>

      <!-- FULL UNABRIDGED INLINE DAY DETAIL (5 Decorated Cards, 1:1 Android) -->
      <div id="detail-box">${buildInlineDetailHtml(allNotes)}</div>

      <!-- FLOATING ACTION BUTTON (+) -->
      <button type="button" class="fab" id="btn-cal-fab" aria-label="Thêm ghi chú">+</button>
    `;

    // Bind top hero & navigation
    container.querySelector('#btn-drawer')?.addEventListener('click', openDrawer);
    container.querySelector('#btn-open-fam')?.addEventListener('click', () => ctx.openGenealogy());
    container.querySelector('#btn-open-ev')?.addEventListener('click', openMonthSummaryDialog);
    container.querySelector('#btn-nav-prev')?.addEventListener('click', () => navStep(-1));
    container.querySelector('#btn-nav-next')?.addEventListener('click', () => navStep(1));
    container.querySelector('#btn-nav-jump')?.addEventListener('click', openJumpDialog);
    container.querySelector('#btn-nav-today')?.addEventListener('click', () => {
      selected = Lunar.todaySolar();
      syncShownFromSelected();
      ctx.render();
    });
    container.querySelector('#btn-cal-fab')?.addEventListener('click', () => openNoteEditor(null, selected));

    container.querySelectorAll('[data-jump-target]').forEach(box => {
      box.addEventListener('click', () => {
        const [y, m, d] = box.getAttribute('data-jump-target').split('-').map(Number);
        selected = { y, m, d };
        shownYear = y;
        shownMonth = m;
        viewMode = 1;
        ctx.render();
        document.getElementById('cal-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });

    container.querySelectorAll('[data-vmode]').forEach(btn => {
      btn.addEventListener('click', () => {
        viewMode = Number(btn.getAttribute('data-vmode'));
        syncShownFromSelected();
        ctx.render();
      });
    });

    container.querySelectorAll('[data-cell-solar]').forEach(cell => {
      cell.addEventListener('click', () => {
        const [y, m, d] = cell.getAttribute('data-cell-solar').split('-').map(Number);
        selected = { y, m, d };
        shownYear = y;
        shownMonth = m;
        ctx.render();
      });
    });

    container.querySelectorAll('[data-mini-month]').forEach(el => {
      el.addEventListener('click', () => {
        shownMonth = Number(el.getAttribute('data-mini-month'));
        viewMode = 1;
        ctx.render();
      });
    });

    // Bind inline detail buttons
    container.querySelector('#btn-inline-add-note')?.addEventListener('click', () => openNoteEditor(null, selected));
    container.querySelectorAll('[data-inline-edit-note]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nid = Number(btn.getAttribute('data-inline-edit-note'));
        const found = allNotes.find(n => n.id === nid);
        if (found) openNoteEditor(found);
      });
    });
    container.querySelectorAll('[data-inline-open-fam]').forEach(btn => {
      btn.addEventListener('click', () => ctx.openGenealogy());
    });

    // Swipe left/right on calendar card
    const calCard = container.querySelector('#cal-card');
    if (calCard) {
      let sx = 0, sy = 0;
      calCard.addEventListener('touchstart', (e) => {
        if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }
      }, { passive: true });
      calCard.addEventListener('touchend', (e) => {
        if (e.changedTouches.length === 1) {
          const dx = e.changedTouches[0].clientX - sx;
          const dy = e.changedTouches[0].clientY - sy;
          if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.5) navStep(dx < 0 ? 1 : -1);
        }
      }, { passive: true });
    }
  }

  function buildMonthCells(today, allNotes) {
    const first = Lunar.makeDate(shownYear, shownMonth, 1);
    const offset = Lunar.dayOfWeekMon0(first);
    const total = Lunar.daysInMonth(shownYear, shownMonth);
    const rows = Math.ceil((offset + total) / 7);
    let html = '';

    for (let i = 0; i < rows * 7; i++) {
      const date = Lunar.addDays(first, i - offset);
      const inMonth = date.m === shownMonth && date.y === shownYear;
      if (!inMonth) {
        html += '<div class="cal-cell blank"></div>';
        continue;
      }
      const l = Lunar.fromSolar(date);
      const isToday = Lunar.sameSolar(date, today);
      const isSel = Lunar.sameSolar(date, selected);
      const fest = Lunar.festival(date);
      const special = l.day === 1 || l.day === 15 || Boolean(fest);
      const isHD = Almanac.isHoangDaoDay(date);
      let hasNote = false;
      let hasGio = false;
      for (const n of allNotes) {
        if (Family.noteOccursOn(n, date)) {
          hasNote = true;
          if (n.familyId) hasGio = true;
        }
      }

      const lunarText = l.day === 1 ? `1/${l.month}${l.leap ? 'n' : ''}` : String(l.day);
      let marker = hasGio ? '★ Giỗ'
        : fest ? shortFestival(fest)
          : l.day === 1 ? 'Mùng 1'
            : l.day === 15 ? 'Rằm'
              : hasNote ? '● Ghi chú' : '';
      if (hasGio && fest) marker = `★ ${shortFestival(fest)}`;

      const cls = [
        'cal-cell',
        i % 7 === 6 ? 'is-sun' : '',
        hasGio ? 'has-gio' : '',
        isToday ? 'is-today' : '',
        isSel ? 'is-selected' : ''
      ].filter(Boolean).join(' ');

      html += `
        <button type="button" class="${cls}" data-cell-solar="${date.y}-${date.m}-${date.d}">
          <div class="cal-cell-top">
            ${isHD ? '<span class="cal-hd-diamond">◆</span>' : ''}
            <span class="cal-solar">${date.d}</span>
          </div>
          <div class="cal-lunar ${special ? 'special' : ''}">${lunarText}</div>
          <div class="cal-marker ${hasGio ? 'gio' : ''}">${esc(marker)}</div>
        </button>
      `;
    }
    return html;
  }

  function buildWeekCells(today, allNotes) {
    let html = '';
    for (let i = 0; i < 7; i++) {
      const date = Lunar.addDays(shownWeekStart, i);
      const l = Lunar.fromSolar(date);
      const isToday = Lunar.sameSolar(date, today);
      const isSel = Lunar.sameSolar(date, selected);
      const isHD = Almanac.isHoangDaoDay(date);
      const fest = Lunar.festival(date);
      const special = l.day === 1 || l.day === 15 || Boolean(fest);
      const marks = [];
      if (fest) marks.push(shortFestival(fest));
      else if (l.day === 1) marks.push('Mùng 1');
      else if (l.day === 15) marks.push('Rằm');
      let hasGio = false;
      for (const n of allNotes) {
        if (Family.noteOccursOn(n, date)) {
          if (n.familyId) hasGio = true;
          marks.push(n.familyId ? '★ Giỗ' : '● Ghi chú');
          break;
        }
      }
      const lunarText = l.day === 1 ? `1/${l.month}${l.leap ? 'n' : ''}` : String(l.day);
      const cls = ['cal-cell week-cell', i === 6 ? 'is-sun' : '', isToday ? 'is-today' : '', isSel ? 'is-selected' : ''].filter(Boolean).join(' ');
      html += `
        <button type="button" class="${cls}" data-cell-solar="${date.y}-${date.m}-${date.d}">
          ${isHD ? '<div class="cal-hd-diamond" style="font-size:8px">◆</div>' : ''}
          <div class="cal-solar">${date.d}</div>
          <div class="cal-lunar ${special ? 'special' : ''}" style="font-size:11.5px">${lunarText}</div>
          <div class="cal-marker ${hasGio ? 'gio' : ''}" style="font-size:8.5px;min-height:28px">${marks.map(esc).join('<br/>')}</div>
        </button>
      `;
    }
    return html;
  }

  function buildYearGrid(today, allNotes) {
    const wd = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    let html = '';
    for (let m = 1; m <= 12; m++) {
      const first = Lunar.makeDate(shownYear, m, 1);
      const offset = Lunar.dayOfWeekMon0(first);
      const total = Lunar.daysInMonth(shownYear, m);
      const rows = Math.ceil((offset + total) / 7);
      const isCurM = shownYear === today.y && m === today.m;
      let cells = wd.map((w, idx) => `<div class="mini-month-wd ${idx === 6 ? 'sun' : ''}">${w}</div>`).join('');
      for (let i = 0; i < rows * 7; i++) {
        const dNum = i - offset + 1;
        if (dNum < 1 || dNum > total) {
          cells += '<div></div>';
        } else {
          const dt = Lunar.makeDate(shownYear, m, dNum);
          const l = Lunar.fromSolar(dt);
          const isT = Lunar.sameSolar(dt, today);
          const hasGio = allNotes.some(n => n.familyId && Family.noteOccursOn(n, dt));
          const spec = l.day === 1 || l.day === 15 || Boolean(Lunar.festival(dt)) || hasGio;
          cells += `<div class="mini-d ${isT ? 'today' : (spec ? 'special' : '')}">${dNum}${hasGio ? '★' : ''}</div>`;
        }
      }
      html += `
        <div class="mini-month" data-mini-month="${m}">
          <div class="mini-month-title ${isCurM ? 'cur' : ''}">Tháng ${m}</div>
          <div class="mini-month-days">${cells}</div>
        </div>
      `;
    }
    return html;
  }

  function buildInlineDetailHtml(allNotes) {
    const info = Almanac.of(selected);
    const l = info.lunar;
    const fest = Lunar.festival(selected);
    const dayNotes = allNotes.filter(n => Family.noteOccursOn(n, selected));
    const monthType = info.monthLength === 30 ? 'tháng đủ 30 ngày' : 'tháng thiếu 29 ngày';
    const saoBad = info.saoRating === 'Xấu';
    const trucBad = info.trucRating.startsWith('Xấu');
    const kmBad = info.xuatHanhRating.startsWith('Xấu');

    // Card 2 events
    let evHtml = '';
    if (fest) {
      evHtml += `
        <div class="info-line-box" style="background:var(--soft-gold);border-color:var(--gold-line)">
          <span style="color:var(--gold)">${ICONS.star}</span>
          <div>
            <div style="font-weight:800;color:var(--gold)">Ngày lễ: ${esc(fest)}</div>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px">Dịp lễ truyền thống / kỷ niệm diễn ra vào ngày ${Lunar.formatSolarVi(selected)} (${esc(l.shortText())} ÂL).</div>
          </div>
        </div>
      `;
    }
    if (l.day === 1) {
      evHtml += `
        <div class="info-line-box">
          <span style="color:var(--accent)">${ICONS.moon}</span>
          <div>
            <div style="font-weight:800;color:var(--accent)">Mùng 1 tháng ${lunarMonthName(l.month)}${l.leap ? ' nhuận' : ''} ÂL</div>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px">Ngày Sóc đầu tháng âm lịch — thích hợp thắp hương lễ gia tiên, cầu bình an và khởi sự tốt lành.</div>
          </div>
        </div>
      `;
    }
    if (l.day === 15) {
      evHtml += `
        <div class="info-line-box">
          <span style="color:var(--accent)">${ICONS.moon}</span>
          <div>
            <div style="font-weight:800;color:var(--accent)">Ngày Rằm tháng ${lunarMonthName(l.month)}${l.leap ? ' nhuận' : ''} ÂL</div>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px">Ngày Vọng trăng tròn — dịp cúng rằm, tưởng nhớ tổ tiên và giữ tâm thanh tịnh.</div>
          </div>
        </div>
      `;
    }
    for (const n of dayNotes) {
      const isGio = Boolean(n.familyId);
      evHtml += `
        <div class="sub-block" style="background:${isGio ? 'var(--soft-red)' : 'var(--soft)'};border-color:${isGio ? 'var(--crimson)' : 'var(--line)'}">
          <div class="sub-block-head" style="color:${isGio ? 'var(--crimson)' : 'var(--text)'}">
            ${isGio ? ICONS.incense : ICONS.calendar}
            <span>${esc(n.title)}</span>
          </div>
          <div style="font-size:13px;color:var(--text-secondary);margin-top:6px;white-space:pre-line">${esc(Family.describeNote(n) + (n.detail ? '\n' + n.detail : ''))}</div>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
            <button type="button" class="btn-pill" style="background:var(--card);color:var(--accent);padding:6px 12px" data-inline-edit-note="${n.id}">${ICONS.edit} Sửa</button>
            ${isGio ? `<button type="button" class="btn-pill" style="background:var(--card);color:var(--jade);padding:6px 12px" data-inline-open-fam="1">${ICONS.tree} Mở gia phả</button>` : ''}
          </div>
        </div>
      `;
    }
    if (!evHtml) {
      evHtml = '<div style="font-size:13px;color:var(--muted);margin-top:10px">Không có lễ hội, ngày giỗ hay ghi chú nào trong ngày này. Bấm "Thêm ghi chú" để tạo lịch nhắc riêng.</div>';
    }

    return `
      <!-- CARD 1: TỔNG QUAN NGÀY & TỨ TRỤ CAN CHI -->
      <section class="decorated-card">
        <div class="detail-head">
          <div style="flex:1;min-width:0">
            <div class="detail-solar-title">${esc(Lunar.weekdayNameVi(selected))}, ngày ${Lunar.formatSolarVi(selected)}</div>
            <div class="detail-lunar-full">Âm lịch: Ngày ${l.day} tháng ${lunarMonthName(l.month)}${l.leap ? ' (nhuận)' : ''} năm ${esc(info.canChiYear)} (${monthType})</div>
            <div class="detail-moon-sub">${esc(info.moonPhaseName)} · ${esc(info.yearAnimal)} · Mệnh năm: ${esc(info.yearNapAm)}</div>
          </div>
          <div style="flex-shrink:0">${moonPhaseSvg(l.day, info.monthLength, 50)}</div>
        </div>

        <div class="hd-banner ${info.isHoangDao ? 'good' : ''}">
          <span style="color:${info.isHoangDao ? 'var(--green)' : 'var(--crimson)'}">${info.isHoangDao ? ICONS.star : ICONS.warning}</span>
          <div>
            <div style="font-size:13px;font-weight:800;color:${info.isHoangDao ? 'var(--green)' : 'var(--crimson)'}">
              ${info.isHoangDao ? 'NGÀY HOÀNG ĐẠO · ' : 'NGÀY HẮC ĐẠO · '}${esc(info.spiritName.toUpperCase())}
            </div>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px">${esc(info.spiritDesc)}</div>
          </div>
        </div>

        <div class="pillars-row">
          <div class="pillar-box"><div class="pillar-lbl">NĂM</div><div class="pillar-val">${esc(info.canChiYear)}</div></div>
          <div class="pillar-box"><div class="pillar-lbl">THÁNG</div><div class="pillar-val">${esc(info.canChiMonth)}</div></div>
          <div class="pillar-box"><div class="pillar-lbl">NGÀY</div><div class="pillar-val">${esc(info.canChiDay)}</div></div>
          <div class="pillar-box"><div class="pillar-lbl">GIỜ ĐẦU</div><div class="pillar-val">${esc(info.canChiHourTy)}</div></div>
        </div>

        <div class="info-line-box">
          <span style="color:var(--jade)">${ICONS.yinyang}</span>
          <div>
            <div style="font-size:13px;font-weight:800">Nạp Âm &amp; Ngũ Hành ngày</div>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px">
              ${esc(info.dayNapAm)} (Hành ${esc(info.dayElement)} — ${esc(info.dayNapAmMeaning)})<br/>
              ${esc(info.nguHanhRelation)}
            </div>
          </div>
        </div>

        <div class="info-line-box">
          <span style="color:var(--gold)">${ICONS.sun}</span>
          <div>
            <div style="font-size:13px;font-weight:800">Tiết khí: ${esc(info.tietKhiName)}</div>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px">${esc(info.tietKhiDesc)}</div>
          </div>
        </div>
      </section>

      <!-- CARD 2: SỰ KIỆN, NGÀY GIỖ & GHI CHÚ -->
      <section class="decorated-card accent-crimson">
        <div class="sec-hdr">
          <div class="sec-hdr-badge" style="color:var(--crimson)">${ICONS.star}</div>
          <div class="sec-hdr-title">Sự kiện, Ngày giỗ &amp; Ghi chú</div>
          <button type="button" class="btn-pill" id="btn-inline-add-note" style="color:var(--accent);padding:6px 11px;font-size:12px">+ Thêm ghi chú</button>
        </div>
        ${evHtml}
      </section>

      <!-- CARD 3: GIỜ HOÀNG ĐẠO & HẮC ĐẠO -->
      <section class="decorated-card accent-gold">
        <div class="sec-hdr">
          <div class="sec-hdr-badge" style="color:var(--gold)">${ICONS.clock}</div>
          <div class="sec-hdr-title">Giờ Hoàng Đạo &amp; Hắc Đạo trong ngày</div>
        </div>
        <div style="font-size:12.5px;font-weight:800;color:var(--green);margin-top:10px">6 Giờ Hoàng Đạo (Tốt — nên chọn để xuất hành, khởi sự):</div>
        <div class="hours-grid">
          ${info.gioHoangDao.map(h => `<div class="hour-pill">${ICONS.star}<span>${esc(h)}</span></div>`).join('')}
        </div>
        <div style="font-size:12.5px;font-weight:800;color:var(--muted);margin-top:12px">6 Giờ Hắc Đạo (Cần thận trọng):</div>
        <div style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;line-height:1.5">${esc(info.gioHacDao.join('  ·  '))}</div>
      </section>

      <!-- CARD 4: SAO (28 TÚ), 12 TRỰC & PHONG THỦY XUẤT HÀNH -->
      <section class="decorated-card accent-jade">
        <div class="sec-hdr">
          <div class="sec-hdr-badge" style="color:var(--jade)">${ICONS.compass}</div>
          <div class="sec-hdr-title">Sao, Trực &amp; Phong Thủy Chi Tiết</div>
        </div>

        <div class="sub-block">
          <div class="sub-block-head" style="color:${saoBad ? 'var(--crimson)' : 'var(--green)'}">${ICONS.star}<span style="color:var(--text)">Nhị Thập Bát Tú: Sao ${esc(info.saoName)} (${esc(info.saoFullName)})</span></div>
          <div class="sub-badge" style="color:${saoBad ? 'var(--crimson)' : 'var(--green)'}">${esc(info.saoRating)} · Hành ${esc(info.saoElement)}</div>
          <div style="font-size:13px;color:var(--text-secondary)">• Nên làm: ${esc(info.saoGood)}<br/>• Kiêng kỵ: ${esc(info.saoBad)}</div>
        </div>

        <div class="sub-block">
          <div class="sub-block-head" style="color:${trucBad ? 'var(--crimson)' : 'var(--jade)'}">${ICONS.notes}<span style="color:var(--text)">Thập Nhị Trực: ${esc(info.trucName)}</span></div>
          <div class="sub-badge" style="color:${trucBad ? 'var(--crimson)' : 'var(--jade)'}">${esc(info.trucRating)}</div>
          <div style="font-size:13px;color:var(--text-secondary)">• Tốt cho: ${esc(info.trucGood)}<br/>• Không nên: ${esc(info.trucBad)}</div>
        </div>

        <div class="sub-block">
          <div class="sub-block-head" style="color:var(--accent)">${ICONS.compass}<span style="color:var(--text)">Hướng Xuất Hành &amp; Tuổi Xung Khắc</span></div>
          <div class="sub-badge" style="color:var(--accent)">Phong thủy ngày ${esc(info.canChiDay)}</div>
          <div style="font-size:13px;color:var(--text-secondary)">
            • Hướng Hỷ Thần (đón niềm vui, may mắn): ${esc(info.hyThan)}<br/>
            • Hướng Tài Thần (đón tài lộc, cầu tài): ${esc(info.taiThan)}<br/>
            • Hướng Hắc Thần (nên tránh): ${esc(info.hacThan)}<br/>
            • Tuổi xung khắc trong ngày: ${esc(info.tuoiXung)}
          </div>
        </div>

        <div class="sub-block">
          <div class="sub-block-head" style="color:${kmBad ? 'var(--crimson)' : 'var(--green)'}">${ICONS.home}<span style="color:var(--text)">Xuất Hành theo Khổng Minh: Ngày ${esc(info.xuatHanhName)}</span></div>
          <div class="sub-badge" style="color:${kmBad ? 'var(--crimson)' : 'var(--green)'}">${esc(info.xuatHanhRating)}</div>
          <div style="font-size:13px;color:var(--text-secondary)">${esc(info.xuatHanhDesc)}</div>
        </div>

        <div class="nghi-box">
          <div class="sub-block-head" style="color:var(--green)">${ICONS.check}<span>VIỆC NÊN LÀM (NGHI)</span></div>
          <div style="font-size:13px;color:var(--text);margin-top:6px">${esc(info.goodActions)}</div>
        </div>

        <div class="ky-box">
          <div class="sub-block-head" style="color:var(--crimson)">${ICONS.warning}<span>VIỆC CẦN KIÊNG KỴ (KỴ)</span></div>
          <div style="font-size:13px;color:var(--text);margin-top:6px">${esc(info.badActions)}</div>
        </div>
      </section>

      <!-- CARD 5: CA DAO / DANH NGÔN MỖI NGÀY -->
      <section class="decorated-card accent-gold">
        <div class="quote-row">
          <span style="color:var(--gold);flex-shrink:0;width:22px;height:22px">${ICONS.quote}</span>
          <div class="quote-text">${esc(info.quote)}</div>
        </div>
      </section>
    `;
  }

  // ==================== DIALOGS (exact Android parity) ====================

  function openJumpDialog() {
    const months = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${i + 1 === shownMonth ? 'selected' : ''}>Tháng ${i + 1}</option>`).join('');
    openModal({
      icon: 'calendar',
      title: 'Nhảy đến Tháng / Năm',
      subtitle: 'Chọn nhanh thời điểm muốn xem lịch',
      bodyHtml: `
        <div class="form-row">
          <div class="form-group"><label class="form-label">Tháng</label><select class="select" id="jm-m">${months}</select></div>
          <div class="form-group"><label class="form-label">Năm</label><input type="number" class="input" id="jm-y" min="1900" max="2100" value="${shownYear}" /></div>
        </div>
      `,
      footerButtons: [
        { label: 'Hủy' },
        {
          label: 'Xem lịch',
          variant: 'primary',
          onClick({ close, body }) {
            shownMonth = Number(body.querySelector('#jm-m').value) || shownMonth;
            shownYear = Math.min(2100, Math.max(1900, Number(body.querySelector('#jm-y').value) || shownYear));
            selected = Lunar.makeDate(shownYear, shownMonth, Math.min(selected.d, Lunar.daysInMonth(shownYear, shownMonth)));
            viewMode = 1;
            close();
            ctx.render();
          }
        }
      ]
    });
  }

  function openConvertDialog() {
    const s0 = selected;
    const l0 = Lunar.fromSolar(s0);
    const modal = openModal({
      icon: 'swap',
      title: 'Đổi ngày Dương ⇄ Âm lịch',
      subtitle: 'Tra cứu chính xác theo lịch Việt Nam (UTC+7)',
      bodyHtml: `
        <div class="almanac-block">
          <div class="almanac-block-title">Dương lịch → Âm lịch</div>
          <div class="form-row-3">
            <input type="number" class="input" id="cv-sd" min="1" max="31" value="${s0.d}" placeholder="Ngày"/>
            <input type="number" class="input" id="cv-sm" min="1" max="12" value="${s0.m}" placeholder="Tháng"/>
            <input type="number" class="input" id="cv-sy" min="1900" max="2100" value="${s0.y}" placeholder="Năm"/>
          </div>
          <div id="cv-s2l-out" style="margin-top:8px;font-weight:800;color:var(--crimson);font-size:13.5px"></div>
        </div>

        <div class="almanac-block" style="margin-bottom:0">
          <div class="almanac-block-title">Âm lịch → Dương lịch</div>
          <div class="form-row-3">
            <input type="number" class="input" id="cv-ld" min="1" max="30" value="${l0.day}" placeholder="Ngày ÂL"/>
            <input type="number" class="input" id="cv-lm" min="1" max="12" value="${l0.month}" placeholder="Tháng ÂL"/>
            <input type="number" class="input" id="cv-ly" min="1900" max="2100" value="${l0.year}" placeholder="Năm ÂL"/>
          </div>
          <div id="cv-l2s-out" style="margin-top:8px;font-weight:800;color:var(--jade);font-size:13.5px"></div>
        </div>
      `,
      footerButtons: [
        {
          label: 'Nhảy đến ngày Dương trên',
          variant: 'primary',
          onClick({ close, body }) {
            const d = Number(body.querySelector('#cv-sd').value) || 1;
            const m = Number(body.querySelector('#cv-sm').value) || 1;
            const y = Number(body.querySelector('#cv-sy').value) || today0.y;
            selected = Lunar.makeDate(y, m, d);
            syncShownFromSelected();
            viewMode = 1;
            close();
            ctx.render();
          }
        }
      ]
    });

    const updateS2L = () => {
      const d = Number(modal.body.querySelector('#cv-sd').value) || 1;
      const m = Number(modal.body.querySelector('#cv-sm').value) || 1;
      const y = Number(modal.body.querySelector('#cv-sy').value) || 2026;
      const s = Lunar.makeDate(y, m, d);
      const l = Lunar.fromSolar(s);
      modal.body.querySelector('#cv-s2l-out').textContent = `→ Âm lịch: ${l.fullText()} (${Lunar.weekdayNameVi(s)})`;
    };
    const updateL2S = () => {
      const ld = Number(modal.body.querySelector('#cv-ld').value) || 1;
      const lm = Number(modal.body.querySelector('#cv-lm').value) || 1;
      const ly = Number(modal.body.querySelector('#cv-ly').value) || 2026;
      let cur = Lunar.makeDate(ly, 1, 1);
      const found = [];
      for (let i = 0; i < 420; i++) {
        const l = Lunar.fromSolar(cur);
        if (l.year === ly && l.month === lm && l.day === ld) {
          found.push(`${Lunar.formatSolarVi(cur)}${l.leap ? ' (tháng nhuận)' : ''}`);
        }
        cur = Lunar.addDays(cur, 1);
      }
      modal.body.querySelector('#cv-l2s-out').textContent = found.length
        ? `→ Dương lịch: ${found.join(' · ')}`
        : 'Không tồn tại ngày âm lịch này trong năm đã chọn.';
    };

    ['#cv-sd', '#cv-sm', '#cv-sy'].forEach(sel => modal.body.querySelector(sel).addEventListener('input', updateS2L));
    ['#cv-ld', '#cv-lm', '#cv-ly'].forEach(sel => modal.body.querySelector(sel).addEventListener('input', updateL2S));
    updateS2L();
    updateL2S();
  }

  function openMonthSummaryDialog() {
    const allNotes = Family.allCalendarNotes(ctx.state.notes, ctx.state.members);
    const total = Lunar.daysInMonth(shownYear, shownMonth);
    const items = [];
    for (let d = 1; d <= total; d++) {
      const s = Lunar.makeDate(shownYear, shownMonth, d);
      const l = Lunar.fromSolar(s);
      const fest = Lunar.festival(s);
      if (fest) items.push({ s, title: fest, tag: 'Lễ Tết', cls: 'purple', sub: `${l.shortText()} ÂL` });
      else if (l.day === 1) items.push({ s, title: `Mùng 1 tháng ${lunarMonthName(l.month)} ÂL`, tag: 'Mùng 1', cls: 'gold', sub: `${l.shortText()} ÂL` });
      else if (l.day === 15) items.push({ s, title: `Rằm tháng ${lunarMonthName(l.month)} ÂL`, tag: 'Rằm', cls: 'gold', sub: `${l.shortText()} ÂL` });
      for (const n of allNotes) {
        if (Family.noteOccursOn(n, s)) {
          items.push({ s, title: n.title, tag: n.isVirtualGio ? 'Ngày giỗ' : 'Ghi chú', cls: n.isVirtualGio ? 'red' : 'jade', sub: n.detail || Family.describeNote(n) });
        }
      }
    }
    const modal = openModal({
      icon: 'star',
      title: `Sự kiện Tháng ${shownMonth}/${shownYear}`,
      subtitle: `${items.length} sự kiện · Chạm để nhảy tới ngày`,
      bodyHtml: items.length
        ? items.map(it => `
            <div class="list-item" data-sum-day="${it.s.d}">
              <div style="flex:1;min-width:0">
                <div style="font-weight:800;font-size:13.5px">${esc(it.title)}</div>
                <div style="font-size:11.5px;color:var(--muted)">${Lunar.formatSolarVi(it.s)} · ${esc(it.sub)}</div>
              </div>
              <span class="badge-pill ${it.cls}">${it.tag}</span>
            </div>
          `).join('')
        : '<div style="text-align:center;color:var(--muted);padding:18px 0">Không có sự kiện nào trong tháng này.</div>'
    });
    modal.body.querySelectorAll('[data-sum-day]').forEach(el => {
      el.addEventListener('click', () => {
        selected = Lunar.makeDate(shownYear, shownMonth, Number(el.getAttribute('data-sum-day')));
        viewMode = 1;
        modal.close();
        ctx.render();
      });
    });
  }

  function openNotesListDialog() {
    const now = Lunar.todaySolar();
    const gioList = ctx.state.members
      .filter(m => m.gioDay > 0 && m.gioMonth > 0)
      .map(m => Family.virtualGioNote(m))
      .sort((a, b) => (a.month * 100 + a.day) - (b.month * 100 + b.day));
    const userNotes = [...ctx.state.notes];

    const modal = openModal({
      icon: 'incense',
      title: 'Tổng hợp Ngày giỗ & Ghi chú',
      subtitle: `${gioList.length} ngày giỗ · ${userNotes.length} ghi chú cá nhân`,
      bodyHtml: `
        <div class="almanac-block-title">Ngày giỗ gia phả (Âm lịch)</div>
        ${gioList.length ? gioList.map(n => {
          const nxt = Family.nextNoteOccurrence(n, now);
          const left = nxt ? Lunar.daysBetween(now, nxt) : null;
          return `
            <div class="list-item" data-dlg-gio="${n.familyId}">
              <div style="flex:1;min-width:0">
                <div style="font-weight:800;font-size:13.5px;color:var(--crimson)">★ ${esc(n.title)}</div>
                <div style="font-size:12px;color:var(--text-secondary)">${n.day}/${n.month} ÂL${nxt ? ` · DL sắp tới: ${Lunar.formatSolarVi(nxt)}` : ''}</div>
              </div>
              <span class="badge-pill red">${left === 0 ? 'Hôm nay' : (left !== null ? `Còn ${left}n` : '')}</span>
            </div>
          `;
        }).join('') : '<div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Chưa có ngày giỗ nào.</div>'}

        <div class="almanac-block-title" style="margin-top:12px">Ghi chú cá nhân</div>
        ${userNotes.length ? userNotes.map(n => `
          <div class="list-item" data-dlg-note="${n.id}">
            <div style="flex:1;min-width:0">
              <div style="font-weight:800;font-size:13.5px">${esc(n.title)}</div>
              <div style="font-size:12px;color:var(--text-secondary)">${esc(Family.describeNote(n))}</div>
            </div>
            <span class="badge-pill jade">Sửa</span>
          </div>
        `).join('') : '<div style="font-size:12.5px;color:var(--muted)">Chưa có ghi chú cá nhân nào.</div>'}
      `,
      footerButtons: [
        {
          label: 'Xuất lịch iPhone (.ics)',
          variant: 'jade',
          onClick() {
            const c = Export.exportAppleCalendarIcs(ctx.state, 8);
            toast(c ? `Đã xuất ${c} sự kiện (.ics) cho 8 năm!` : 'Chưa có dữ liệu để xuất.');
          }
        },
        {
          label: '+ Thêm ghi chú',
          variant: 'primary',
          onClick({ close }) {
            close();
            openNoteEditor(null, selected);
          }
        }
      ]
    });

    modal.body.querySelectorAll('[data-dlg-gio]').forEach(el => {
      el.addEventListener('click', () => {
        const m = ctx.state.members.find(x => x.id === Number(el.getAttribute('data-dlg-gio')));
        if (m) { modal.close(); openNoteEditor(Family.virtualGioNote(m)); }
      });
    });
    modal.body.querySelectorAll('[data-dlg-note]').forEach(el => {
      el.addEventListener('click', () => {
        const n = ctx.state.notes.find(x => x.id === Number(el.getAttribute('data-dlg-note')));
        if (n) { modal.close(); openNoteEditor(n); }
      });
    });
  }

  function openNoteEditor(existing = null, defaultSolar = null) {
    const baseSolar = defaultSolar || selected;
    const baseLunar = Lunar.fromSolar(baseSolar);
    const isGio = Boolean(existing?.isVirtualGio);
    const n = existing ? { ...existing } : {
      id: Date.now(),
      title: '',
      detail: '',
      lunar: true,
      day: baseLunar.day,
      month: baseLunar.month,
      year: baseLunar.year,
      repeat: Family.REPEAT_YEARLY,
      advanceDays: 1,
      hour: 19,
      minute: 0,
      familyId: 0
    };

    const footerButtons = [];
    if (existing) {
      footerButtons.push({
        label: isGio ? 'Xóa ngày giỗ' : 'Xóa',
        variant: 'danger',
        async onClick({ close }) {
          if (isGio) {
            const m = ctx.state.members.find(x => x.id === existing.familyId);
            if (m) { m.gioDay = 0; m.gioMonth = 0; await Storage.saveMembers(ctx.state.members); }
            toast('Đã xóa ngày giỗ khỏi hồ sơ');
          } else {
            ctx.state.notes = ctx.state.notes.filter(x => x.id !== existing.id);
            await Storage.saveNotes(ctx.state.notes);
            toast('Đã xóa ghi chú');
          }
          close();
          ctx.render();
        }
      });
    }
    footerButtons.push({ label: 'Hủy' });
    footerButtons.push({
      label: 'Lưu',
      variant: 'primary',
      async onClick({ close, body }) {
        const title = body.querySelector('#n-title').value.trim();
        if (!title) { toast('Vui lòng nhập tiêu đề'); return; }
        const lunar = isGio ? true : body.querySelector('#n-lunar').checked;
        const day = Math.min(31, Math.max(1, Number(body.querySelector('#n-day').value) || 1));
        const month = Math.min(12, Math.max(1, Number(body.querySelector('#n-month').value) || 1));
        const year = Number(body.querySelector('#n-year').value) || today0.y;
        const repeat = isGio ? Family.REPEAT_YEARLY : Number(body.querySelector('#n-repeat').value);
        const advanceDays = Math.max(0, Number(body.querySelector('#n-adv').value) || 0);
        const [hour, minute] = (body.querySelector('#n-time').value || '19:00').split(':').map(Number);
        const detail = body.querySelector('#n-detail')?.value.trim() || '';

        if (isGio) {
          const m = ctx.state.members.find(x => x.id === existing.familyId);
          if (m) {
            m.displayTitle = title; m.gioDay = day; m.gioMonth = month;
            m.gioAdvance = advanceDays; m.gioHour = hour || 0; m.gioMinute = minute || 0;
            await Storage.saveMembers(ctx.state.members);
            toast('Đã cập nhật ngày giỗ trong gia phả');
          }
        } else {
          const saved = { id: existing ? existing.id : Date.now(), title, detail, lunar, day, month, year, repeat, advanceDays, hour: hour || 0, minute: minute || 0, familyId: 0 };
          if (existing) ctx.state.notes = ctx.state.notes.map(x => x.id === existing.id ? saved : x);
          else ctx.state.notes.push(saved);
          await Storage.saveNotes(ctx.state.notes);
          toast(existing ? 'Đã cập nhật ghi chú' : 'Đã lưu ghi chú mới');
        }
        close();
        ctx.render();
      }
    });

    const timeVal = `${String(n.hour ?? 19).padStart(2, '0')}:${String(n.minute ?? 0).padStart(2, '0')}`;
    openModal({
      icon: 'notes',
      title: existing ? (isGio ? 'Chỉnh sửa Ngày giỗ' : 'Chỉnh sửa ghi chú') : 'Thêm ghi chú mới',
      subtitle: isGio ? 'Đồng bộ trực tiếp với hồ sơ thành viên' : 'Lịch nhắc theo Âm lịch hoặc Dương lịch',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label">Tiêu đề</label>
          <input type="text" class="input" id="n-title" value="${esc(n.title)}" placeholder="Ví dụ: Giỗ Ông nội, Cúng Rằm..." />
        </div>
        ${!isGio ? `<label class="switch-row"><span style="font-weight:700;font-size:13.5px">Tính theo Âm lịch</span><input type="checkbox" id="n-lunar" ${n.lunar ? 'checked' : ''} /></label>` : ''}
        <div class="form-row-3">
          <div class="form-group"><label class="form-label">Ngày</label><input type="number" class="input" id="n-day" min="1" max="31" value="${n.day}" /></div>
          <div class="form-group"><label class="form-label">Tháng</label><input type="number" class="input" id="n-month" min="1" max="12" value="${n.month}" /></div>
          <div class="form-group"><label class="form-label">Năm</label><input type="number" class="input" id="n-year" min="1900" max="2100" value="${n.year}" ${isGio ? 'disabled' : ''} /></div>
        </div>
        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label">Lặp lại</label>
            <select class="select" id="n-repeat" ${isGio ? 'disabled' : ''}>
              <option value="2" ${n.repeat === 2 ? 'selected' : ''}>Hằng năm</option>
              <option value="1" ${n.repeat === 1 ? 'selected' : ''}>Hằng tháng</option>
              <option value="0" ${n.repeat === 0 ? 'selected' : ''}>Một lần</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">Nhắc trước (ngày)</label><input type="number" class="input" id="n-adv" min="0" max="30" value="${n.advanceDays ?? 1}" /></div>
          <div class="form-group"><label class="form-label">Giờ nhắc</label><input type="time" class="input" id="n-time" value="${timeVal}" /></div>
        </div>
        ${!isGio ? `<div class="form-group"><label class="form-label">Nội dung chi tiết</label><textarea class="textarea" id="n-detail">${esc(n.detail)}</textarea></div>` : ''}
      `,
      footerButtons
    });
  }

  function openBackupDialog() {
    const modal = openModal({
      icon: 'download',
      title: 'Sao lưu / Khôi phục dữ liệu',
      subtitle: 'Tương thích 100% file .json hai chiều với bản Android',
      bodyHtml: `
        <button type="button" class="menu-card-btn" id="bak-export">
          <div class="modal-hdr-icon">${ICONS.download}</div>
          <div>
            <div class="menu-card-title">Xuất file sao lưu (.json)</div>
            <div class="menu-card-sub">Bao gồm toàn bộ gia phả, ảnh đại diện &amp; ghi chú</div>
          </div>
        </button>
        <button type="button" class="menu-card-btn" id="bak-import">
          <div class="modal-hdr-icon">${ICONS.upload}</div>
          <div>
            <div class="menu-card-title">Khôi phục từ file .json</div>
            <div class="menu-card-sub">Nạp trực tiếp file xuất từ điện thoại Android hoặc iPhone</div>
          </div>
        </button>
        <button type="button" class="menu-card-btn" id="bak-paste">
          <div class="modal-hdr-icon">${ICONS.edit}</div>
          <div>
            <div class="menu-card-title">Dán mã sao lưu (JSON)</div>
            <div class="menu-card-sub">Dán trực tiếp nội dung từ nút "Sao chép mã sao lưu" trên app Android</div>
          </div>
        </button>
      `
    });
    modal.body.querySelector('#bak-export').addEventListener('click', () => {
      const json = Storage.exportBackupJson(ctx.state);
      Export.downloadBlob(json, `LichAm-Backup-${Lunar.formatSolarKey(Lunar.todaySolar())}.json`, 'application/json;charset=utf-8');
      toast('Đã xuất file sao lưu .json (kèm ảnh đại diện)!');
    });
    modal.body.querySelector('#bak-import').addEventListener('click', () => {
      modal.close();
      ctx.triggerRestoreBackup();
    });
    modal.body.querySelector('#bak-paste').addEventListener('click', () => {
      modal.close();
      ctx.openPasteRestoreModal();
    });
  }

  function openSettingsDialog() {
    const mode = ctx.state.themeMode;
    openModal({
      icon: 'settings',
      title: 'Cài đặt & Giao diện',
      subtitle: `Phiên bản v${APP_VERSION_NAME} (Build ${APP_VERSION_CODE})`,
      bodyHtml: `
        <div class="form-group">
          <label class="form-label">Chế độ giao diện</label>
          <select class="select" id="set-theme">
            <option value="0" ${mode === 0 ? 'selected' : ''}>Tự động theo hệ thống</option>
            <option value="1" ${mode === 1 ? 'selected' : ''}>Chế độ Sáng (tươi sáng, rực rỡ)</option>
            <option value="2" ${mode === 2 ? 'selected' : ''}>Chế độ Tối (obsidian &amp; vàng đồng)</option>
          </select>
        </div>
        <div class="almanac-block" style="margin-bottom:0;font-size:12.5px;color:var(--text-secondary)">
          <strong>Lịch Âm &amp; Gia Phả</strong> · v${APP_VERSION_NAME} (Build ${APP_VERSION_CODE})<br/>
          Dữ liệu lưu cục bộ an toàn trên máy (IndexedDB), hoạt động offline 100%.
        </div>
      `,
      footerButtons: [
        { label: 'Hủy' },
        {
          label: 'Lưu',
          variant: 'primary',
          async onClick({ close, body }) {
            ctx.state.themeMode = Number(body.querySelector('#set-theme').value) || 0;
            await Storage.saveThemeMode(ctx.state.themeMode);
            ctx.applyTheme();
            close();
            ctx.render();
          }
        }
      ]
    });
  }

  function openIosInstallGuide() {
    openModal({
      icon: 'info',
      title: 'Cài lên màn hình chính iPhone / iPad',
      subtitle: 'Mở full-screen giống app gốc, dùng offline 100%',
      bodyHtml: `
        <div class="almanac-block" style="font-size:13.5px;line-height:1.6">
          <strong>Bước 1:</strong> Mở link bằng trình duyệt <strong>Safari</strong> trên iPhone.<br/>
          <strong>Bước 2:</strong> Chạm nút <strong>Chia sẻ (Share)</strong> ở thanh dưới cùng.<br/>
          <strong>Bước 3:</strong> Chọn <strong>Thêm vào MH chính (Add to Home Screen)</strong> → bấm <strong>Thêm</strong>.
        </div>
      `
    });
  }

  return {
    renderCalendarScreen,
    openDrawer,
    openIosInstallGuide,
    openNoteEditor
  };
}
