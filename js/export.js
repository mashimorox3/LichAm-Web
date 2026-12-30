/**
 * Export utilities:
 * 1. Backup .json (100% compatible with Android LichAm v1.6.0)
 * 2. 3-sheet Excel SpreadsheetML (.xls)
 * 3. Apple Calendar / iOS Reminders (.ics) with 10 years of exact solar dates for lunar Ngày Giỗ & Notes
 * 4. Ceremonial printable Family Tree & Roster PDF (browser Print / Save PDF on iOS Safari)
 */
import * as Lunar from './lunar.js';
import * as Family from './family.js';
import * as Kinship from './kinship.js';
import * as Storage from './storage.js';

export function downloadBlob(content, filename, mimeType) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

function xmlEsc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rowXml(cells, styleId = '') {
  const st = styleId ? ` ss:StyleID="${styleId}"` : '';
  return `<Row>${cells.map(c => `<Cell${st}><Data ss:Type="String">${xmlEsc(c)}</Data></Cell>`).join('')}</Row>`;
}

export function exportExcel(state) {
  const { members, clan } = state;
  const map = Family.byId(members);
  const gens = Family.generations(members);
  const sides = Family.computeSides(members, clan.selfId);

  const sorted = [...members].sort((a, b) => {
    const ga = gens.get(a.id) || 1;
    const gb = gens.get(b.id) || 1;
    if (ga !== gb) return ga - gb;
    return a.name.localeCompare(b.name, 'vi');
  });

  const sheet1Rows = [
    rowXml(['Đời', 'Họ và tên', 'Vai vế', 'Giới tính', 'Bên', 'Tình trạng', 'Ngày sinh', 'Ngày mất ÂL', 'Ngày giỗ ÂL', 'Cha', 'Mẹ', 'Vợ/Chồng', 'Pháp danh', 'Quê quán', 'Mộ phần / Nơi ở', 'Ghi chú'], 'hdr'),
    ...sorted.map(m => {
      const sideCode = sides.get(m.id) || m.side;
      const sideLabel = sideCode === 'ngoai' ? 'Bên ngoại' : (sideCode === 'both' ? 'Cả hai' : 'Bên nội');
      const father = map.get(m.fatherId)?.name || '';
      const mother = map.get(m.motherId)?.name || '';
      const spouses = Family.allSpousesOf(members, m)
        .map(sp => sp.name + (Family.isDivorcedPair(m, sp) ? ' (đã ly dị)' : ''))
        .join(', ');
      const role = Kinship.shortRole(members, clan.selfId, m);
      return rowXml([
        `Đời ${gens.get(m.id) || 1}`,
        m.name,
        role,
        m.gender,
        sideLabel,
        m.alive ? 'Còn sống' : 'Đã khuất',
        m.birth || (m.birthLunar ? `${m.birthLunar} ÂL` : ''),
        m.deathLunar || '',
        m.gioDay && m.gioMonth ? `${m.gioDay}/${m.gioMonth} ÂL` : '',
        father,
        mother,
        spouses,
        m.phapDanh || '',
        m.hometown || '',
        m.alive ? (m.address || '') : (m.grave || ''),
        m.bio || ''
      ]);
    })
  ];

  const gioMembers = members
    .filter(m => m.gioDay > 0 && m.gioMonth > 0)
    .sort((a, b) => (a.gioMonth * 100 + a.gioDay) - (b.gioMonth * 100 + b.gioDay));

  const sheet2Rows = [
    rowXml(['Ngày giỗ (ÂL)', 'Tiêu đề', 'Thành viên', 'Ngày mất ÂL', 'Pháp danh', 'Mộ phần', 'Nhắc lịch'], 'hdr'),
    ...gioMembers.map(m => rowXml([
      `${m.gioDay}/${m.gioMonth} ÂL`,
      m.displayTitle || `Giỗ ${m.name}`,
      m.name,
      m.deathLunar || '',
      m.phapDanh || '',
      m.grave || '',
      `Trước ${m.gioAdvance ?? 1} ngày lúc ${String(m.gioHour ?? 19).padStart(2, '0')}:${String(m.gioMinute ?? 0).padStart(2, '0')}`
    ]))
  ];

  const maxGen = Math.max(0, ...[...gens.values()]);
  const aliveCount = members.filter(m => m.alive).length;
  const sheet3Rows = [
    rowXml(['Mục thông tin', 'Giá trị'], 'hdr'),
    rowXml(['Tên dòng họ', clan.title || '']),
    rowXml(['Mô tả', clan.desc || '']),
    rowXml(['Nguyên quán', clan.origin || '']),
    rowXml(['Nhà thờ họ', clan.ancestralHall || '']),
    rowXml(['Gia huấn', clan.precepts || '']),
    rowXml(['Tổng số thành viên', String(members.length)]),
    rowXml(['Số thế hệ (Đời)', String(maxGen)]),
    rowXml(['Còn sống / Đã khuất', `${aliveCount} / ${members.length - aliveCount}`]),
    rowXml(['Số ngày giỗ hằng năm', String(gioMembers.length)])
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="hdr">
      <Font ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#8F1D22" ss:Pattern="Solid"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="Thanh vien"><Table>${sheet1Rows.join('')}</Table></Worksheet>
  <Worksheet ss:Name="Lich ngay gio"><Table>${sheet2Rows.join('')}</Table></Worksheet>
  <Worksheet ss:Name="Thong tin dong ho"><Table>${sheet3Rows.join('')}</Table></Worksheet>
</Workbook>`;

  const dateTag = Lunar.formatSolarKey(Lunar.todaySolar());
  downloadBlob(xml, `GiaPha-${dateTag}.xls`, 'application/vnd.ms-excel;charset=utf-8');
}

/**
 * Generate an .ics calendar file for Apple Calendar (iPhone / iPad / Mac)
 * containing exact solar occurrences for the next 8 years of all Ngày Giỗ & Notes,
 * complete with VALARM notifications!
 */
export function exportAppleCalendarIcs(state, yearsAhead = 8) {
  const allNotes = Family.allCalendarNotes(state.notes, state.members);
  const start = Lunar.todaySolar();
  const endYear = start.y + yearsAhead;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LichAm GiaPha//PWA v1.6.0//VI',
    'CALSCALE:GREGORIAN',
    'X-WR-CALNAME:Lịch Âm & Ngày Giỗ Gia Phả',
    'X-WR-TIMEZONE:Asia/Ho_Chi_Minh'
  ];

  const pad = n => String(n).padStart(2, '0');
  const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  const dtStamp = `${start.y}${pad(start.m)}${pad(start.d)}T000000Z`;
  let count = 0;

  let cursor = Lunar.makeDate(start.y, 1, 1);
  while (cursor.y <= endYear) {
    for (const note of allNotes) {
      if (Family.noteOccursOn(note, cursor)) {
        const nextD = Lunar.addDays(cursor, 1);
        const ds = `${cursor.y}${pad(cursor.m)}${pad(cursor.d)}`;
        const de = `${nextD.y}${pad(nextD.m)}${pad(nextD.d)}`;
        const uid = `licham-${note.id}-${ds}@licham.pwa`;
        const summary = note.title + (note.lunar ? ` (${note.day}/${note.month} ÂL)` : '');
        const desc = [Family.describeNote(note), note.detail].filter(Boolean).join('\n');
        const advDays = Math.max(0, Number(note.advanceDays ?? 1));
        const remHour = Number(note.hour ?? 19);
        const remMin = Number(note.minute ?? 0);
        // Trigger relative to 00:00 of event day: e.g., 1 day before at 19:00 = -PT5H
        const triggerMins = advDays * 24 * 60 - (remHour * 60 + remMin);
        const sign = triggerMins >= 0 ? '-' : '';
        const absM = Math.abs(triggerMins);
        const th = Math.floor(absM / 60);
        const tm = absM % 60;

        lines.push(
          'BEGIN:VEVENT',
          `UID:${uid}`,
          `DTSTAMP:${dtStamp}`,
          `DTSTART;VALUE=DATE:${ds}`,
          `DTEND;VALUE=DATE:${de}`,
          `SUMMARY:${icsEsc(summary)}`,
          `DESCRIPTION:${icsEsc(desc)}`,
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:${icsEsc(summary)}`,
          `TRIGGER:${sign}PT${th}H${tm}M`,
          'END:VALARM',
          'END:VEVENT'
        );
        count++;
      }
    }
    cursor = Lunar.addDays(cursor, 1);
  }

  lines.push('END:VCALENDAR');
  const dateTag = Lunar.formatSolarKey(start);
  downloadBlob(lines.join('\r\n'), `LichGio-LichAm-${dateTag}.ics`, 'text/calendar;charset=utf-8');
  return count;
}

/** Open a ceremonial printable report (Save as PDF via iOS Safari Share -> Print -> Save to Files). */
export function openPrintableReport(state, treeSvgMarkup) {
  const { members, clan } = state;
  const gens = Family.generations(members);
  const sides = Family.computeSides(members, clan.selfId);
  const sorted = [...members].sort((a, b) => ((gens.get(a.id) || 1) - (gens.get(b.id) || 1)) || a.name.localeCompare(b.name, 'vi'));

  const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rowsHtml = sorted.map(m => {
    const g = gens.get(m.id) || 1;
    const role = Kinship.shortRole(members, clan.selfId, m);
    const av = Storage.getAvatarDataUrl(m.avatar);
    const side = sides.get(m.id) || m.side;
    const sideLbl = side === 'ngoai' ? 'Ngoại' : (side === 'both' ? 'Cả hai' : 'Nội');
    return `<tr>
      <td>Đời ${g}</td>
      <td><div class="nm">${av ? `<img src="${av}" class="av">` : ''}<strong>${esc(m.name)}</strong>${role ? ` <span class="badge">${esc(role)}</span>` : ''}</div></td>
      <td>${esc(m.gender)}</td>
      <td>${sideLbl}</td>
      <td>${esc(Family.memberYearsText(m))}</td>
      <td>${m.gioDay && m.gioMonth ? `${m.gioDay}/${m.gioMonth} ÂL` : ''}</td>
      <td>${esc(m.grave || m.address || m.hometown || '')}</td>
    </tr>`;
  }).join('');

  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>${esc(clan.title)}</title>
  <style>
    body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#231914;background:#fffaf2;margin:0;padding:24px;}
    .banner{border:2px solid #b42318;border-radius:14px;padding:18px 22px;text-align:center;background:linear-gradient(135deg,#fff6e5,#ffebd2);margin-bottom:20px;}
    h1{margin:0 0 6px;color:#991b1b;font-size:24px;}
    .sub{color:#56453a;font-size:13px;margin:2px 0;}
    .tree-box{border:1px solid #e8c57b;border-radius:12px;background:#fff;padding:12px;overflow:auto;margin-bottom:22px;text-align:center;}
    .tree-box svg{max-width:100%;height:auto;}
    table{width:100%;border-collapse:collapse;font-size:12px;background:#fff;}
    th,td{border:1px solid #e5d2b5;padding:7px 8px;text-align:left;vertical-align:middle;}
    th{background:#8f1d22;color:#fff;}
    .nm{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
    .av{width:24px;height:24px;border-radius:50%;object-fit:cover;}
    .badge{background:#fff0db;color:#9a3412;border:1px solid #f0c286;border-radius:999px;padding:1px 6px;font-size:10px;}
    .toolbar{display:flex;gap:10px;justify-content:center;margin-bottom:16px;}
    .toolbar button{padding:9px 18px;border-radius:999px;border:none;background:#b42318;color:#fff;font-weight:600;cursor:pointer;}
    @media print{.toolbar{display:none;}body{padding:0;background:#fff;}}
  </style></head><body>
  <div class="toolbar"><button onclick="window.print()">In / Lưu thành PDF</button></div>
  <div class="banner">
    <h1>${esc(clan.title)}</h1>
    ${clan.desc ? `<div class="sub">${esc(clan.desc)}</div>` : ''}
    ${clan.origin ? `<div class="sub">Nguyên quán: ${esc(clan.origin)}</div>` : ''}
    ${clan.precepts ? `<div class="sub" style="font-style:italic;margin-top:6px">"${esc(clan.precepts)}"</div>` : ''}
  </div>
  ${treeSvgMarkup ? `<div class="tree-box">${treeSvgMarkup}</div>` : ''}
  <table><thead><tr><th>Đời</th><th>Họ và tên</th><th>Giới</th><th>Bên</th><th>Năm sinh / mất</th><th>Ngày giỗ</th><th>Mộ phần / Địa chỉ</th></tr></thead>
  <tbody>${rowsHtml}</tbody></table></body></html>`;

  const w = window.open('', '_blank');
  if (w) {
    w.document.open();
    w.document.write(html);
    w.document.close();
  } else {
    downloadBlob(html, `GiaPha-${Lunar.formatSolarKey(Lunar.todaySolar())}.html`, 'text/html;charset=utf-8');
  }
}
