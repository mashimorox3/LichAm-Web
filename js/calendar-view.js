/**
 * Calendar, Full Traditional Almanac Day Detail, Notes & Ngày Giỗ Manager,
 * Main Settings Menu (Theme, Backup/Restore JSON, Apple Calendar .ics, About).
 */
import * as Lunar from './lunar.js';
import * as Almanac from './almanac.js';
import * as Family from './family.js';
import * as Storage from './storage.js';
import * as Export from './export.js';
import { ICONS, esc, moonPhaseSvg, openModal, toast } from './ui.js';

export const APP_VERSION_NAME = '1.6.0-pwa';
export const APP_VERSION_CODE = 41;

export function createCalendarController(ctx) {
  const today = Lunar.todaySolar();
  let viewYear = today.y;
  let viewMonth = today.m;
  let selected = { ...today };

  function getNotesOnDate(solar) {
    const all = Family.allCalendarNotes(ctx.state.notes, ctx.state.members);
    return all.filter(n => Family.noteOccursOn(n, solar));
  }

  function getUpcomingEvents(daysAhead = 45) {
    const all = Family.allCalendarNotes(ctx.state.notes, ctx.state.members);
    const out = [];
    const now = Lunar.todaySolar();
    for (let i = 0; i <= daysAhead; i++) {
      const d = Lunar.addDays(now, i);
      const fest = Lunar.festival(d);
      if (fest) {
        out.push({ solar: d, daysLeft: i, kind: 'fest', title: fest, sub: Lunar.fromSolar(d).shortText() + ' ÂL' });
      }
      for (const n of all) {
        if (Family.noteOccursOn(n, d)) {
          out.push({
            solar: d,
            daysLeft: i,
            kind: n.isVirtualGio ? 'gio' : 'note',
            title: n.title,
            sub: n.detail || Family.describeNote(n),
            note: n
          });
        }
      }
    }
    return out;
  }

  function renderCalendarTab(container) {
    const info = Almanac.of(selected);
    const now = Lunar.todaySolar();
    const isTodaySelected = Lunar.sameSolar(selected, now);
    const dayNotes = getNotesOnDate(selected);
    const upcoming = getUpcomingEvents(45);
    const nextTet = Lunar.nextTet(now);
    const daysToTet = Lunar.daysBetween(now, nextTet);
    const nextRam = Lunar.nextLunarDay(now, 15, true);
    const nextM1 = Lunar.nextLunarDay(now, 1, true);

    // Build month calendar cells (Monday-first 6 rows or 5 rows)
    const firstOfMonth = Lunar.makeDate(viewYear, viewMonth, 1);
    const lead = Lunar.dayOfWeekMon0(firstOfMonth);
    const totalDays = Lunar.daysInMonth(viewYear, viewMonth);
    const cellCount = lead + totalDays <= 35 ? 35 : 42;
    const allNotes = Family.allCalendarNotes(ctx.state.notes, ctx.state.members);

    let gridHtml = '';
    for (let i = 0; i < cellCount; i++) {
      const cellDate = Lunar.addDays(firstOfMonth, i - lead);
      const inMonth = cellDate.m === viewMonth && cellDate.y === viewYear;
      const dow = i % 7;
      const isToday = Lunar.sameSolar(cellDate, now);
      const isSel = Lunar.sameSolar(cellDate, selected);
      const ld = Lunar.fromSolar(cellDate);
      const isHD = Almanac.isHoangDaoDay(cellDate);
      const fest = Lunar.festival(cellDate);
      const notesHere = allNotes.filter(n => Family.noteOccursOn(n, cellDate));
      const hasGio = notesHere.some(n => n.isVirtualGio);
      const hasUserNote = notesHere.some(n => !n.isVirtualGio);

      const lunarLbl = ld.day === 1 ? `${ld.day}/${ld.month}${ld.leap ? 'N' : ''}` : String(ld.day);
      const lunarSpecial = ld.day === 1 || ld.day === 15;

      const classes = [
        'cal-cell',
        inMonth ? '' : 'other-month',
        dow === 6 ? 'is-sun' : '',
        dow === 5 ? 'is-sat' : '',
        isToday ? 'is-today' : '',
        isSel ? 'is-selected' : ''
      ].filter(Boolean).join(' ');

      gridHtml += `
        <button type="button" class="${classes}" data-solar="${cellDate.y}-${cellDate.m}-${cellDate.d}">
          <span class="cal-solar">${cellDate.d}</span>
          <span class="cal-lunar ${lunarSpecial ? 'special' : ''}">${lunarLbl}</span>
          <span class="cal-dots">
            ${isHD ? '<span class="cal-dot hd"></span>' : ''}
            ${hasGio ? '<span class="cal-dot gio"></span>' : ''}
            ${hasUserNote ? '<span class="cal-dot note"></span>' : ''}
            ${fest ? '<span class="cal-dot fest"></span>' : ''}
          </span>
        </button>
      `;
    }

    container.innerHTML = `
      <section class="hero-card">
        <div class="hero-top-row">
          <div class="hero-left-meta">
            <div class="hero-app-label">Lịch Vạn Niên · v${APP_VERSION_NAME}</div>
          </div>
          <div class="hero-right-tools">
            <div class="hero-moon-wrap" title="${esc(info.moonPhaseName)}">
              ${moonPhaseSvg(info.lunar.day, info.monthLength, 28)}
            </div>
            <button type="button" class="icon-btn-hero" id="btn-open-menu" aria-label="Menu">
              ${ICONS.menu}
            </button>
          </div>
        </div>

        <div class="hero-main-date" id="hero-open-detail">
          <div>
            <div class="hero-solar-big">${selected.d}</div>
            <div class="hero-solar-sub">${esc(Lunar.weekdayNameVi(selected))}, Tháng ${selected.m}/${selected.y}</div>
          </div>
          <div class="hero-lunar-box">
            <div class="hero-lunar-big">${esc(info.lunar.shortText())} ÂL</div>
            <div class="hero-lunar-canchi">Ngày ${esc(info.canChiDay)} · Tháng ${esc(info.canChiMonth)}</div>
            <div class="hero-lunar-canchi">Năm ${esc(info.canChiYear)}</div>
          </div>
        </div>

        <div class="hero-moon-line">
          <span>${esc(info.moonPhaseName)}</span>
          <span>Tiết ${esc(info.tietKhiName)}</span>
        </div>

        <div class="hero-chips">
          <span class="hero-chip ${info.isHoangDao ? 'good' : ''}">
            ${info.isHoangDao ? '★ Hoàng Đạo' : '● Hắc Đạo'} · ${esc(info.spiritName)}
          </span>
          <span class="hero-chip">${esc(info.trucName)}</span>
          <span class="hero-chip">Sao ${esc(info.saoName)}</span>
          ${info.festival ? `<span class="hero-chip good">🎉 ${esc(info.festival)}</span>` : ''}
        </div>
      </section>

      <section class="card card-gold" id="cal-swipe-zone">
        <div class="cal-toolbar">
          <div class="cal-nav-group">
            <button type="button" class="icon-btn" id="btn-prev-month" aria-label="Tháng trước">${ICONS.chevronLeft}</button>
            <button type="button" class="cal-month-btn" id="btn-pick-month">Tháng ${viewMonth} / ${viewYear}</button>
            <button type="button" class="icon-btn" id="btn-next-month" aria-label="Tháng sau">${ICONS.chevronRight}</button>
          </div>
          <div class="cal-nav-group">
            ${!isTodaySelected ? '<button type="button" class="btn-pill btn-accent-sm" id="btn-go-today">Hôm nay</button>' : ''}
            <button type="button" class="btn-pill gold" id="btn-day-detail-quick" style="padding:6px 11px;font-size:12px;">Chi tiết</button>
          </div>
        </div>

        <div class="cal-weekdays">
          <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
        </div>
        <div class="cal-grid" id="cal-grid">${gridHtml}</div>

        <div class="cal-legend">
          <span><i class="cal-dot hd"></i> Hoàng đạo</span>
          <span><i class="cal-dot gio"></i> Ngày giỗ</span>
          <span><i class="cal-dot note"></i> Ghi chú</span>
          <span><i class="cal-dot fest"></i> Ngày lễ</span>
        </div>
      </section>

      ${dayNotes.length ? `
        <section class="card">
          <div class="section-hdr">
            <span class="section-title">${ICONS.bell} Sự kiện ngày ${selected.d}/${selected.m}</span>
            <button type="button" class="btn-pill btn-accent-sm" id="btn-add-note-day">+ Ghi chú</button>
          </div>
          ${dayNotes.map(n => `
            <div class="list-item" data-open-note="${n.id}">
              <div style="flex:1;min-width:0">
                <div style="font-weight:800;font-size:14px">${esc(n.title)}</div>
                <div style="font-size:12px;color:var(--text-secondary);margin-top:2px">${esc(n.detail || Family.describeNote(n))}</div>
              </div>
              <span class="badge-pill ${n.isVirtualGio ? 'red' : 'jade'}">${n.isVirtualGio ? 'Ngày giỗ' : 'Ghi chú'}</span>
            </div>
          `).join('')}
        </section>
      ` : ''}

      <section class="quick-grid">
        <div class="mini-card gold-tint" id="card-open-almanac" style="cursor:pointer">
          <div class="mini-k">Ngũ hành · Nạp âm</div>
          <div class="mini-v">${esc(info.dayNapAm)}</div>
          <div class="mini-s">${esc(info.dayNapAmMeaning)}</div>
        </div>
        <div class="mini-card jade-tint" id="card-open-fengshui" style="cursor:pointer">
          <div class="mini-k">Hướng xuất hành</div>
          <div class="mini-v">Hỷ: ${esc(info.hyThan)}</div>
          <div class="mini-s">Tài: ${esc(info.taiThan)}</div>
        </div>
        <div class="mini-card">
          <div class="mini-k">Mùng 1 · Rằm kế tiếp</div>
          <div class="mini-v">Rằm: ${nextRam.d}/${nextRam.m}</div>
          <div class="mini-s">Mùng 1: ${nextM1.d}/${nextM1.m}</div>
        </div>
        <div class="mini-card">
          <div class="mini-k">Đếm ngược Tết ÂL</div>
          <div class="mini-v">${daysToTet === 0 ? 'Chúc Mừng Năm Mới!' : `Còn ${daysToTet} ngày`}</div>
          <div class="mini-s">Tết ${Lunar.fromSolar(nextTet).year} (${nextTet.d}/${nextTet.m}/${nextTet.y})</div>
        </div>
      </section>

      <div class="quote-card">“${esc(info.quote)}”</div>

      <section class="card">
        <div class="section-hdr">
          <span class="section-title">${ICONS.calendar} Sắp diễn ra (45 ngày tới)</span>
          <button type="button" class="btn-pill" id="btn-month-events" style="padding:5px 10px;font-size:11.5px;">Sự kiện tháng</button>
        </div>
        ${upcoming.length ? upcoming.slice(0, 6).map(ev => `
          <div class="list-item" data-jump-solar="${ev.solar.y}-${ev.solar.m}-${ev.solar.d}">
            <div style="flex:1;min-width:0">
              <div style="font-weight:800;font-size:13.5px">${esc(ev.title)}</div>
              <div style="font-size:11.5px;color:var(--muted)">${Lunar.formatSolarVi(ev.solar)} · ${esc(ev.sub)}</div>
            </div>
            <span class="badge-pill ${ev.kind === 'gio' ? 'red' : (ev.kind === 'fest' ? 'purple' : 'jade')}">
              ${ev.daysLeft === 0 ? 'Hôm nay' : `Còn ${ev.daysLeft}n`}
            </span>
          </div>
        `).join('') : '<div style="font-size:13px;color:var(--muted);text-align:center;padding:8px 0">Chưa có ngày giỗ hoặc ghi chú nào trong 45 ngày tới.</div>'}
      </section>
    `;

    // Bindings
    container.querySelector('#btn-open-menu')?.addEventListener('click', openMainMenu);
    container.querySelector('#hero-open-detail')?.addEventListener('click', () => openDayDetailModal(selected));
    container.querySelector('#btn-day-detail-quick')?.addEventListener('click', () => openDayDetailModal(selected));
    container.querySelector('#card-open-almanac')?.addEventListener('click', () => openDayDetailModal(selected));
    container.querySelector('#card-open-fengshui')?.addEventListener('click', () => openDayDetailModal(selected));
    container.querySelector('#btn-month-events')?.addEventListener('click', openMonthEventsModal);
    container.querySelector('#btn-add-note-day')?.addEventListener('click', () => openNoteEditor(null, selected));

    container.querySelector('#btn-prev-month')?.addEventListener('click', () => shiftMonth(-1));
    container.querySelector('#btn-next-month')?.addEventListener('click', () => shiftMonth(1));
    container.querySelector('#btn-pick-month')?.addEventListener('click', openMonthYearPicker);
    container.querySelector('#btn-go-today')?.addEventListener('click', () => {
      const t = Lunar.todaySolar();
      selected = t;
      viewYear = t.y;
      viewMonth = t.m;
      ctx.render();
    });

    container.querySelectorAll('.cal-cell').forEach(btn => {
      btn.addEventListener('click', () => {
        const [y, m, d] = btn.getAttribute('data-solar').split('-').map(Number);
        const tapped = { y, m, d };
        if (Lunar.sameSolar(selected, tapped)) {
          openDayDetailModal(tapped);
        } else {
          selected = tapped;
          viewYear = y;
          viewMonth = m;
          ctx.render();
        }
      });
    });

    container.querySelectorAll('[data-open-note]').forEach(el => {
      el.addEventListener('click', () => {
        const id = Number(el.getAttribute('data-open-note'));
        const all = Family.allCalendarNotes(ctx.state.notes, ctx.state.members);
        const found = all.find(n => n.id === id);
        if (found) openNoteEditor(found);
      });
    });

    container.querySelectorAll('[data-jump-solar]').forEach(el => {
      el.addEventListener('click', () => {
        const [y, m, d] = el.getAttribute('data-jump-solar').split('-').map(Number);
        selected = { y, m, d };
        viewYear = y;
        viewMonth = m;
        ctx.render();
        openDayDetailModal(selected);
      });
    });

    // Horizontal swipe on calendar card to change month
    const swipeZone = container.querySelector('#cal-swipe-zone');
    if (swipeZone) {
      let sx = 0, sy = 0;
      swipeZone.addEventListener('touchstart', (e) => {
        if (e.touches.length === 1) {
          sx = e.touches[0].clientX;
          sy = e.touches[0].clientY;
        }
      }, { passive: true });
      swipeZone.addEventListener('touchend', (e) => {
        if (e.changedTouches.length === 1) {
          const dx = e.changedTouches[0].clientX - sx;
          const dy = e.changedTouches[0].clientY - sy;
          if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            shiftMonth(dx < 0 ? 1 : -1);
          }
        }
      }, { passive: true });
    }
  }

  function shiftMonth(delta) {
    const dt = new Date(viewYear, viewMonth - 1 + delta, 1);
    viewYear = dt.getFullYear();
    viewMonth = dt.getMonth() + 1;
    ctx.render();
  }

  function openMonthYearPicker() {
    const months = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${i + 1 === viewMonth ? 'selected' : ''}>Tháng ${i + 1}</option>`).join('');
    openModal({
      icon: 'calendar',
      title: 'Chọn tháng & năm',
      subtitle: 'Nhảy nhanh đến bất kỳ tháng nào từ 1900 đến 2100',
      bodyHtml: `
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Tháng</label>
            <select class="select" id="pick-m">${months}</select>
          </div>
          <div class="form-group">
            <label class="form-label">Năm</label>
            <input type="number" class="input" id="pick-y" min="1900" max="2100" value="${viewYear}" />
          </div>
        </div>
      `,
      footerButtons: [
        { label: 'Hủy' },
        {
          label: 'Chuyển tới',
          variant: 'primary',
          onClick({ close, body }) {
            const m = Number(body.querySelector('#pick-m').value) || viewMonth;
            const y = Math.min(2100, Math.max(1900, Number(body.querySelector('#pick-y').value) || viewYear));
            viewMonth = m;
            viewYear = y;
            selected = Lunar.makeDate(y, m, Math.min(selected.d, Lunar.daysInMonth(y, m)));
            close();
            ctx.render();
          }
        }
      ]
    });
  }

  function openDayDetailModal(solar) {
    const info = Almanac.of(solar);
    const notes = getNotesOnDate(solar);
    const bodyHtml = `
      <div class="almanac-block" style="background:var(--soft-gold);border-color:var(--gold-line)">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
          <div>
            <div style="font-size:18px;font-weight:800;color:var(--text)">${esc(info.lunar.fullText())}</div>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-top:2px">
              ${esc(info.moonPhaseName)} · Tháng ${info.monthLength} ngày
            </div>
          </div>
          <div style="flex-shrink:0">${moonPhaseSvg(info.lunar.day, info.monthLength, 40)}</div>
        </div>
        ${info.festival ? `<div style="margin-top:8px"><span class="badge-pill purple">🎉 ${esc(info.festival)}</span></div>` : ''}
      </div>

      ${notes.length ? `
        <div class="almanac-block">
          <div class="almanac-block-title">${ICONS.bell} Ngày giỗ &amp; Ghi chú hôm nay</div>
          ${notes.map(n => `
            <div class="list-item" data-detail-note="${n.id}">
              <div style="flex:1;min-width:0">
                <div style="font-weight:800;font-size:13.5px">${esc(n.title)}</div>
                <div style="font-size:12px;color:var(--text-secondary)">${esc(n.detail || Family.describeNote(n))}</div>
              </div>
              <span class="badge-pill ${n.isVirtualGio ? 'red' : 'jade'}">${n.isVirtualGio ? 'Giỗ' : 'Ghi chú'}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <div class="almanac-block">
        <div class="almanac-block-title">${ICONS.calendar} Can Chi · Nạp Âm · Tiết Khí</div>
        <div class="almanac-kv">
          <div class="almanac-k">Năm</div><div class="almanac-v">${esc(info.canChiYear)} · ${esc(info.yearAnimal)} (${esc(info.yearNapAm)})</div>
          <div class="almanac-k">Tháng</div><div class="almanac-v">${esc(info.canChiMonth)}</div>
          <div class="almanac-k">Ngày</div><div class="almanac-v">${esc(info.canChiDay)} · Giờ đầu: ${esc(info.canChiHourTy)}</div>
          <div class="almanac-k">Nạp âm ngày</div><div class="almanac-v">${esc(info.dayNapAm)} (${esc(info.dayElement)}) — ${esc(info.dayNapAmMeaning)}</div>
          <div class="almanac-k">Ngũ hành</div><div class="almanac-v">${esc(info.nguHanhRelation)}</div>
          <div class="almanac-k">Tiết khí</div><div class="almanac-v">${esc(info.tietKhiName)} — ${esc(info.tietKhiDesc)}</div>
        </div>
      </div>

      <div class="almanac-block">
        <div class="almanac-block-title">${ICONS.star} Ngày ${info.isHoangDao ? 'Hoàng Đạo' : 'Hắc Đạo'} · ${esc(info.spiritName)}</div>
        <div style="font-size:13px;color:var(--text-secondary)">${esc(info.spiritDesc)}</div>
      </div>

      <div class="almanac-block">
        <div class="almanac-block-title">${ICONS.clock} Giờ Hoàng Đạo (6 giờ tốt)</div>
        <div class="hours-grid">
          ${info.gioHoangDao.map(h => `<div class="hour-chip">★ ${esc(h)}</div>`).join('')}
        </div>
        <div class="almanac-block-title" style="margin-top:10px;color:var(--muted)">Giờ Hắc Đạo</div>
        <div class="hours-grid">
          ${info.gioHacDao.map(h => `<div class="hour-chip bad">${esc(h)}</div>`).join('')}
        </div>
      </div>

      <div class="almanac-block">
        <div class="almanac-block-title">${ICONS.sparkle} Trực &amp; Nhị Thập Bát Tú (28 Sao)</div>
        <div class="almanac-kv">
          <div class="almanac-k">${esc(info.trucName)}</div><div class="almanac-v">${esc(info.trucRating)}</div>
          <div class="almanac-k">Trực nên</div><div class="almanac-v">${esc(info.trucGood)}</div>
          <div class="almanac-k">Trực kỵ</div><div class="almanac-v">${esc(info.trucBad)}</div>
          <div class="almanac-k">Sao ${esc(info.saoName)}</div><div class="almanac-v">${esc(info.saoFullName)} (Hành ${esc(info.saoElement)} · ${esc(info.saoRating)})</div>
          <div class="almanac-k">Sao thuận</div><div class="almanac-v">${esc(info.saoGood)}</div>
          <div class="almanac-k">Sao kỵ</div><div class="almanac-v">${esc(info.saoBad)}</div>
        </div>
      </div>

      <div class="almanac-block">
        <div class="almanac-block-title">${ICONS.compass} Phong Thủy &amp; Xuất Hành</div>
        <div class="almanac-kv">
          <div class="almanac-k">Hỷ Thần</div><div class="almanac-v">${esc(info.hyThan)}</div>
          <div class="almanac-k">Tài Thần</div><div class="almanac-v">${esc(info.taiThan)}</div>
          <div class="almanac-k">Hắc Thần</div><div class="almanac-v">${esc(info.hacThan)}</div>
          <div class="almanac-k">Tuổi xung</div><div class="almanac-v">${esc(info.tuoiXung)}</div>
          <div class="almanac-k">Khổng Minh</div><div class="almanac-v">${esc(info.xuatHanhName)} (${esc(info.xuatHanhRating)}) — ${esc(info.xuatHanhDesc)}</div>
        </div>
      </div>

      <div class="almanac-block">
        <div class="almanac-block-title" style="color:var(--green)">✓ Việc nên làm</div>
        <div style="font-size:13px;color:var(--text);margin-bottom:8px">${esc(info.goodActions)}</div>
        <div class="almanac-block-title" style="color:var(--crimson)">✕ Việc nên kiêng kỵ</div>
        <div style="font-size:13px;color:var(--text-secondary)">${esc(info.badActions)}</div>
      </div>
    `;

    const modal = openModal({
      icon: 'calendar',
      title: `${Lunar.weekdayNameVi(solar)}, ${Lunar.formatSolarVi(solar)}`,
      subtitle: `${info.lunar.shortText()} ÂL · Ngày ${info.canChiDay}`,
      bodyHtml,
      footerButtons: [
        {
          label: '+ Thêm ghi chú ngày này',
          variant: 'primary',
          onClick({ close }) {
            close();
            openNoteEditor(null, solar);
          }
        }
      ]
    });

    modal.body.querySelectorAll('[data-detail-note]').forEach(el => {
      el.addEventListener('click', () => {
        const id = Number(el.getAttribute('data-detail-note'));
        const all = Family.allCalendarNotes(ctx.state.notes, ctx.state.members);
        const found = all.find(n => n.id === id);
        if (found) {
          modal.close();
          openNoteEditor(found);
        }
      });
    });
  }

  function openMonthEventsModal() {
    const allNotes = Family.allCalendarNotes(ctx.state.notes, ctx.state.members);
    const total = Lunar.daysInMonth(viewYear, viewMonth);
    const items = [];
    for (let d = 1; d <= total; d++) {
      const s = Lunar.makeDate(viewYear, viewMonth, d);
      const fest = Lunar.festival(s);
      if (fest) items.push({ solar: s, title: fest, tag: 'Lễ Tết', cls: 'purple', sub: Lunar.fromSolar(s).shortText() + ' ÂL' });
      for (const n of allNotes) {
        if (Family.noteOccursOn(n, s)) {
          items.push({
            solar: s,
            title: n.title,
            tag: n.isVirtualGio ? 'Ngày giỗ' : 'Ghi chú',
            cls: n.isVirtualGio ? 'red' : 'jade',
            sub: n.detail || Family.describeNote(n)
          });
        }
      }
    }
    const modal = openModal({
      icon: 'bell',
      title: `Sự kiện Tháng ${viewMonth}/${viewYear}`,
      subtitle: `${items.length} sự kiện trong tháng`,
      bodyHtml: items.length
        ? items.map(it => `
            <div class="list-item" data-ev-day="${it.solar.d}">
              <div style="flex:1;min-width:0">
                <div style="font-weight:800;font-size:14px">${esc(it.title)}</div>
                <div style="font-size:12px;color:var(--muted)">${Lunar.formatSolarVi(it.solar)} · ${esc(it.sub)}</div>
              </div>
              <span class="badge-pill ${it.cls}">${it.tag}</span>
            </div>
          `).join('')
        : '<div style="text-align:center;color:var(--muted);padding:20px 0">Không có ngày lễ, ngày giỗ hay ghi chú nào trong tháng này.</div>'
    });
    modal.body.querySelectorAll('[data-ev-day]').forEach(el => {
      el.addEventListener('click', () => {
        const day = Number(el.getAttribute('data-ev-day'));
        selected = Lunar.makeDate(viewYear, viewMonth, day);
        modal.close();
        ctx.render();
        openDayDetailModal(selected);
      });
    });
  }

  function renderNotesTab(container) {
    const gioNotes = ctx.state.members
      .filter(m => m.gioDay > 0 && m.gioMonth > 0)
      .sort((a, b) => (a.gioMonth * 100 + a.gioDay) - (b.gioMonth * 100 + b.gioDay))
      .map(m => Family.virtualGioNote(m));

    const userNotes = [...ctx.state.notes];
    const now = Lunar.todaySolar();

    container.innerHTML = `
      <section class="clan-banner">
        <div class="clan-banner-top">
          <div>
            <h1 class="clan-title">Ghi chú &amp; Lịch Ngày Giỗ</h1>
            <div class="clan-sub">${gioNotes.length} ngày giỗ gia phả · ${userNotes.length} ghi chú cá nhân</div>
          </div>
          <button type="button" class="icon-btn-hero" id="btn-notes-menu" aria-label="Menu">${ICONS.menu}</button>
        </div>
        <div class="clan-stats-bar">
          <div class="clan-actions-row">
            <button type="button" class="chip-hero-btn" id="btn-export-ics">${ICONS.bell} Nạp Lịch iPhone (.ics)</button>
            <button type="button" class="chip-hero-btn" id="btn-new-note">+ Thêm ghi chú</button>
          </div>
        </div>
      </section>

      <section class="card card-gold">
        <div class="section-hdr">
          <span class="section-title">${ICONS.star} Lịch Ngày Giỗ hằng năm (Âm lịch)</span>
          <span class="badge-pill red">${gioNotes.length} ngày</span>
        </div>
        ${gioNotes.length ? gioNotes.map(n => {
          const nextOcc = Family.nextNoteOccurrence(n, now);
          const left = nextOcc ? Lunar.daysBetween(now, nextOcc) : null;
          return `
            <div class="list-item" data-edit-gio="${n.familyId}">
              <div style="flex:1;min-width:0">
                <div style="font-weight:800;font-size:14px">${esc(n.title)}</div>
                <div style="font-size:12px;color:var(--text-secondary)">${n.day}/${n.month} ÂL${nextOcc ? ` · DL sắp tới: ${Lunar.formatSolarVi(nextOcc)}` : ''}</div>
                ${n.detail ? `<div style="font-size:11.5px;color:var(--muted);margin-top:2px">${esc(n.detail)}</div>` : ''}
              </div>
              <span class="badge-pill red">${left === 0 ? 'Hôm nay' : (left !== null ? `Còn ${left}n` : `${n.day}/${n.month}`)}</span>
            </div>
          `;
        }).join('') : '<div style="font-size:13px;color:var(--muted);text-align:center;padding:12px 0">Ngày giỗ sẽ tự đồng bộ từ hồ sơ thành viên trong tab Gia Phả.</div>'}
      </section>

      <section class="card">
        <div class="section-hdr">
          <span class="section-title">${ICONS.notes} Ghi chú &amp; Lịch nhắc cá nhân</span>
          <span class="badge-pill jade">${userNotes.length} mục</span>
        </div>
        ${userNotes.length ? userNotes.map(n => {
          const nextOcc = Family.nextNoteOccurrence(n, now);
          const left = nextOcc ? Lunar.daysBetween(now, nextOcc) : null;
          return `
            <div class="list-item" data-edit-note="${n.id}">
              <div style="flex:1;min-width:0">
                <div style="font-weight:800;font-size:14px">${esc(n.title)}</div>
                <div style="font-size:12px;color:var(--text-secondary)">${esc(Family.describeNote(n))}</div>
                ${n.detail ? `<div style="font-size:11.5px;color:var(--muted);margin-top:2px">${esc(n.detail)}</div>` : ''}
              </div>
              ${left !== null ? `<span class="badge-pill jade">${left === 0 ? 'Hôm nay' : `Còn ${left}n`}</span>` : ''}
            </div>
          `;
        }).join('') : '<div style="font-size:13px;color:var(--muted);text-align:center;padding:12px 0">Chưa có ghi chú cá nhân. Bấm "+ Thêm ghi chú" để tạo mới.</div>'}
      </section>

      <div class="card" style="background:var(--soft-alt);border-color:color-mix(in srgb,var(--jade) 40%,transparent)">
        <div style="font-size:12.5px;font-weight:800;color:var(--jade);margin-bottom:4px">Mẹo nhận chuông nhắc trên iPhone</div>
        <div style="font-size:12px;color:var(--text-secondary)">
          Bấm <strong>Nạp Lịch iPhone (.ics)</strong> để tự động tính sẵn lịch dương 8 năm tới cho toàn bộ Ngày Giỗ &amp; Ghi chú rồi thêm 1 chạm vào ứng dụng Lịch (Apple Calendar) — iPhone sẽ đổ chuông nhắc đúng giờ ngay cả khi không mở web.
        </div>
      </div>
    `;

    container.querySelector('#btn-notes-menu')?.addEventListener('click', openMainMenu);
    container.querySelector('#btn-new-note')?.addEventListener('click', () => openNoteEditor(null, selected));
    container.querySelector('#btn-export-ics')?.addEventListener('click', () => {
      const count = Export.exportAppleCalendarIcs(ctx.state, 8);
      if (count > 0) toast(`Đã xuất ${count} sự kiện (.ics) cho 8 năm tới!`);
      else toast('Chưa có ngày giỗ hoặc ghi chú nào để xuất.');
    });

    container.querySelectorAll('[data-edit-note]').forEach(el => {
      el.addEventListener('click', () => {
        const id = Number(el.getAttribute('data-edit-note'));
        const note = ctx.state.notes.find(n => n.id === id);
        if (note) openNoteEditor(note);
      });
    });

    container.querySelectorAll('[data-edit-gio]').forEach(el => {
      el.addEventListener('click', () => {
        const fid = Number(el.getAttribute('data-edit-gio'));
        const m = ctx.state.members.find(x => x.id === fid);
        if (m) openNoteEditor(Family.virtualGioNote(m));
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
            if (m) {
              m.gioDay = 0;
              m.gioMonth = 0;
              await Storage.saveMembers(ctx.state.members);
              toast('Đã xóa ngày giỗ khỏi hồ sơ thành viên');
            }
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
        if (!title) {
          toast('Vui lòng nhập tiêu đề');
          return;
        }
        const lunar = isGio ? true : body.querySelector('#n-lunar').checked;
        const day = Math.min(31, Math.max(1, Number(body.querySelector('#n-day').value) || 1));
        const month = Math.min(12, Math.max(1, Number(body.querySelector('#n-month').value) || 1));
        const year = Number(body.querySelector('#n-year').value) || new Date().getFullYear();
        const repeat = isGio ? Family.REPEAT_YEARLY : Number(body.querySelector('#n-repeat').value);
        const advanceDays = Math.max(0, Number(body.querySelector('#n-adv').value) || 0);
        const [hour, minute] = (body.querySelector('#n-time').value || '19:00').split(':').map(Number);
        const detail = body.querySelector('#n-detail').value.trim();

        if (isGio) {
          const m = ctx.state.members.find(x => x.id === existing.familyId);
          if (m) {
            m.displayTitle = title;
            m.gioDay = day;
            m.gioMonth = month;
            m.gioAdvance = advanceDays;
            m.gioHour = hour || 0;
            m.gioMinute = minute || 0;
            await Storage.saveMembers(ctx.state.members);
            toast('Đã cập nhật ngày giỗ trong hồ sơ gia phả');
          }
        } else {
          const saved = {
            id: existing ? existing.id : Date.now(),
            title,
            detail,
            lunar,
            day,
            month,
            year,
            repeat,
            advanceDays,
            hour: hour || 0,
            minute: minute || 0,
            familyId: 0
          };
          if (existing) {
            ctx.state.notes = ctx.state.notes.map(x => x.id === existing.id ? saved : x);
          } else {
            ctx.state.notes.push(saved);
          }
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
      subtitle: isGio ? 'Đồng bộ trực tiếp với hồ sơ thành viên trong Gia phả' : 'Hỗ trợ lặp hằng năm/tháng theo Âm lịch hoặc Dương lịch',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label">Tiêu đề</label>
          <input type="text" class="input" id="n-title" value="${esc(n.title)}" placeholder="Ví dụ: Giỗ Ông nội, Sinh nhật, Cúng Rằm..." />
        </div>
        ${!isGio ? `
          <label class="switch-row">
            <span style="font-weight:700;font-size:13.5px">Tính theo Âm lịch</span>
            <input type="checkbox" id="n-lunar" ${n.lunar ? 'checked' : ''} />
          </label>
        ` : ''}
        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label">Ngày</label>
            <input type="number" class="input" id="n-day" min="1" max="31" value="${n.day}" />
          </div>
          <div class="form-group">
            <label class="form-label">Tháng</label>
            <input type="number" class="input" id="n-month" min="1" max="12" value="${n.month}" />
          </div>
          <div class="form-group">
            <label class="form-label">Năm</label>
            <input type="number" class="input" id="n-year" min="1900" max="2100" value="${n.year}" ${isGio ? 'disabled' : ''} />
          </div>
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
          <div class="form-group">
            <label class="form-label">Nhắc trước (ngày)</label>
            <input type="number" class="input" id="n-adv" min="0" max="30" value="${n.advanceDays ?? 1}" />
          </div>
          <div class="form-group">
            <label class="form-label">Giờ nhắc</label>
            <input type="time" class="input" id="n-time" value="${timeVal}" />
          </div>
        </div>
        ${!isGio ? `
          <div class="form-group">
            <label class="form-label">Nội dung chi tiết</label>
            <textarea class="textarea" id="n-detail" placeholder="Ghi chú thêm...">${esc(n.detail)}</textarea>
          </div>
        ` : `<div style="font-size:12px;color:var(--muted)">Chi tiết ngày mất, pháp danh, mộ phần được quản lý trong hồ sơ thành viên.</div>`}
      `,
      footerButtons
    });
  }

  function openMainMenu() {
    const mode = ctx.state.themeMode;
    const modeText = mode === 1 ? 'Chế độ Sáng (tươi sáng)' : (mode === 2 ? 'Chế độ Tối (sang trọng)' : 'Tự động theo hệ thống');
    const modal = openModal({
      icon: 'menu',
      title: 'Cài đặt & Tiện ích',
      subtitle: `Lịch Âm & Gia Phả · v${APP_VERSION_NAME} (Build ${APP_VERSION_CODE})`,
      bodyHtml: `
        <button type="button" class="menu-card-btn" id="m-theme">
          <div class="modal-hdr-icon">${ICONS.sun}</div>
          <div>
            <div class="menu-card-title">Giao diện Sáng / Tối</div>
            <div class="menu-card-sub">Hiện tại: ${modeText} (chạm để đổi)</div>
          </div>
        </button>

        <button type="button" class="menu-card-btn" id="m-backup">
          <div class="modal-hdr-icon">${ICONS.download}</div>
          <div>
            <div class="menu-card-title">Sao lưu dữ liệu (.json)</div>
            <div class="menu-card-sub">Xuất toàn bộ gia phả, ảnh đại diện &amp; ghi chú — tương thích 100% Android</div>
          </div>
        </button>

        <button type="button" class="menu-card-btn" id="m-restore">
          <div class="modal-hdr-icon">${ICONS.upload}</div>
          <div>
            <div class="menu-card-title">Khôi phục từ file sao lưu (.json)</div>
            <div class="menu-card-sub">Nhập trực tiếp file .json xuất từ điện thoại Android hoặc bản PWA</div>
          </div>
        </button>

        <button type="button" class="menu-card-btn" id="m-ics">
          <div class="modal-hdr-icon">${ICONS.bell}</div>
          <div>
            <div class="menu-card-title">Xuất lịch Ngày Giỗ cho iPhone (.ics)</div>
            <div class="menu-card-sub">Nạp 8 năm ngày giỗ &amp; ghi chú vào Apple Calendar để nhận chuông nhắc</div>
          </div>
        </button>

        <button type="button" class="menu-card-btn" id="m-ios-guide">
          <div class="modal-hdr-icon">${ICONS.info}</div>
          <div>
            <div class="menu-card-title">Hướng dẫn cài lên màn hình chính iPhone</div>
            <div class="menu-card-sub">Chạy full-screen có icon riêng, dùng offline 100% không cần mạng</div>
          </div>
        </button>

        <div class="almanac-block" style="margin-top:10px;margin-bottom:0">
          <div class="almanac-block-title">${ICONS.info} Thông tin phiên bản</div>
          <div style="font-size:12.5px;color:var(--text-secondary)">
            <strong>Lịch Âm &amp; Gia Phả</strong> · Phiên bản <strong>${APP_VERSION_NAME}</strong> (Build <strong>${APP_VERSION_CODE}</strong>)<br/>
            Lưu trữ nội bộ riêng tư (IndexedDB) trên thiết bị của bạn · Không gửi dữ liệu gia phả lên máy chủ.
          </div>
        </div>
      `
    });

    modal.body.querySelector('#m-theme').addEventListener('click', async () => {
      ctx.state.themeMode = (ctx.state.themeMode + 1) % 3;
      await Storage.saveThemeMode(ctx.state.themeMode);
      ctx.applyTheme();
      modal.close();
      openMainMenu();
    });

    modal.body.querySelector('#m-backup').addEventListener('click', () => {
      const json = Storage.exportBackupJson(ctx.state);
      const dateTag = Lunar.formatSolarKey(Lunar.todaySolar());
      Export.downloadBlob(json, `LichAm-Backup-${dateTag}.json`, 'application/json;charset=utf-8');
      toast('Đã xuất file sao lưu .json (kèm ảnh đại diện)!');
    });

    modal.body.querySelector('#m-restore').addEventListener('click', () => {
      modal.close();
      ctx.triggerRestoreBackup();
    });

    modal.body.querySelector('#m-ics').addEventListener('click', () => {
      const count = Export.exportAppleCalendarIcs(ctx.state, 8);
      if (count > 0) toast(`Đã tạo file lịch .ics (${count} sự kiện cho 8 năm)!`);
      else toast('Chưa có ngày giỗ hoặc ghi chú để xuất.');
    });

    modal.body.querySelector('#m-ios-guide').addEventListener('click', () => {
      modal.close();
      openIosInstallGuide();
    });
  }

  function openIosInstallGuide() {
    openModal({
      icon: 'info',
      title: 'Cài lên màn hình chính iPhone / iPad',
      subtitle: 'Trải nghiệm full-screen như ứng dụng gốc, dùng offline 100%',
      bodyHtml: `
        <div class="almanac-block">
          <div style="font-size:13.5px;line-height:1.6">
            <strong>Bước 1:</strong> Mở đường link ứng dụng bằng trình duyệt <strong>Safari</strong> trên iPhone.<br/>
            <strong>Bước 2:</strong> Chạm nút <strong>Chia sẻ (Share)</strong> — biểu tượng ô vuông có mũi tên hướng lên ở thanh dưới cùng Safari.<br/>
            <strong>Bước 3:</strong> Cuộn xuống và chọn <strong>Thêm vào MH chính (Add to Home Screen)</strong>.<br/>
            <strong>Bước 4:</strong> Bấm <strong>Thêm (Add)</strong> góc trên phải. Biểu tượng Lịch Âm sẽ xuất hiện ngay trên màn hình chính!
          </div>
        </div>
        <div class="almanac-block" style="margin-bottom:0;background:var(--soft-gold);border-color:var(--gold-line)">
          <div style="font-size:12.5px;color:var(--text-secondary)">
            <strong>Mẹo chuyển dữ liệu từ Android sang iPhone:</strong> Trên app Android vào <em>Menu ☰ → Sao lưu dữ liệu</em> để xuất file <code>.json</code>, gửi sang iPhone rồi mở bản PWA chọn <em>Menu ☰ → Khôi phục từ file sao lưu</em>.
          </div>
        </div>
      `
    });
  }

  return {
    renderCalendarTab,
    renderNotesTab,
    openMainMenu,
    openIosInstallGuide,
    openDayDetailModal,
    openNoteEditor
  };
}
