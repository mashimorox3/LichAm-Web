/**
 * App entry point: 1:1 Android Activity navigation model
 * (MainActivity Calendar Screen <-> GenealogyActivity Screen, Left Drawer, no bottom bar).
 */
import * as Storage from './storage.js';
import { createCalendarController } from './calendar-view.js';
import { createGenealogyController } from './genealogy-view.js';
import { esc, openModal, toast } from './ui.js';

let activeScreen = 'calendar'; // 'calendar' | 'genealogy'

const ctx = {
  state: null,
  calendar: null,
  genealogy: null,
  applyTheme,
  render,
  openCalendar,
  openGenealogy,
  triggerRestoreBackup,
  openPasteRestoreModal
};

function applyTheme() {
  const mode = ctx.state?.themeMode || 0;
  const sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = mode === 2 || (mode === 0 && sysDark);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', dark ? '#0B0D12' : '#FFF7EC');
}

function openCalendar() {
  activeScreen = 'calendar';
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function openGenealogy() {
  activeScreen = 'genealogy';
  try { history.pushState({ screen: 'genealogy' }, '', '#giapha'); } catch { /* ignore */ }
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function render() {
  const main = document.getElementById('main-view');
  if (!main || !ctx.state) return;

  main.classList.toggle('genealogy-mode', activeScreen === 'genealogy');

  if (activeScreen !== 'genealogy') {
    ctx.genealogy.cleanupTree();
    ctx.calendar.renderCalendarScreen(main);
  } else {
    ctx.genealogy.renderGenealogyScreen(main);
  }
}

function confirmAndRestoreText(text, sourceLabel) {
  const summary = Storage.inspectBackupJson(text);
  openModal({
    icon: 'upload',
    title: 'Xác nhận khôi phục dữ liệu',
    subtitle: summary.exportedAt ? `Bản sao lưu lúc ${summary.exportedAt}` : sourceLabel,
    bodyHtml: `
      <div class="almanac-block" style="margin-bottom:0;font-size:13.5px;line-height:1.6">
        ${summary.clanTitle ? `<strong>Dòng họ:</strong> ${esc(summary.clanTitle)}<br/>` : ''}
        <strong>Thành viên gia phả:</strong> ${summary.members}<br/>
        <strong>Ảnh đại diện đính kèm:</strong> ${summary.avatars}<br/>
        <strong>Ghi chú cá nhân:</strong> ${summary.notes}<br/><br/>
        <span style="color:var(--muted);font-size:12px">Dữ liệu hiện tại trên thiết bị này sẽ được thay thế bằng bản sao lưu này. Gemini API Key được giữ nguyên.</span>
      </div>
    `,
    footerButtons: [
      { label: 'Hủy' },
      {
        label: 'Khôi phục ngay',
        variant: 'primary',
        async onClick({ close }) {
          try {
            const res = await Storage.restoreBackupJson(text);
            ctx.state = res.state;
            applyTheme();
            close();
            render();
            toast(`Đã khôi phục ${res.summary.members} thành viên & ${res.summary.avatars} ảnh đại diện!`);
          } catch (e) {
            toast('Lỗi khôi phục: ' + (e?.message || e));
          }
        }
      }
    ]
  });
}

function openPasteRestoreModal() {
  openModal({
    icon: 'upload',
    title: 'Dán dữ liệu sao lưu (JSON)',
    subtitle: 'Dùng khi sao chép từ nút "Sao chép mã sao lưu" trên app Android',
    bodyHtml: `
      <div class="form-group" style="margin-bottom:0">
        <label class="form-label">Dán toàn bộ nội dung JSON sao lưu vào đây</label>
        <textarea class="textarea" id="paste-bak-json" style="min-height:160px;font-family:monospace;font-size:12.5px" placeholder='{"app": "LichAm", "data": {...}}'></textarea>
      </div>
    `,
    footerButtons: [
      { label: 'Hủy' },
      {
        label: 'Kiểm tra & Khôi phục',
        variant: 'primary',
        onClick({ close, body }) {
          const text = body.querySelector('#paste-bak-json').value.trim();
          if (!text) { toast('Vui lòng dán nội dung JSON sao lưu'); return; }
          try {
            close();
            confirmAndRestoreText(text, 'Dữ liệu dán trực tiếp');
          } catch (err) {
            toast('Dữ liệu JSON không hợp lệ: ' + (err?.message || err));
          }
        }
      }
    ]
  });
}

function triggerRestoreBackup(useAny = false) {
  const input = document.getElementById(useAny ? 'file-restore-any' : 'file-restore-json');
  input.value = '';
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await Storage.readBackupFileText(file);
      confirmAndRestoreText(text, file.name);
    } catch (err) {
      const mime = file.type || '(không rõ MIME)';
      const mod = file.lastModified ? new Date(file.lastModified).toLocaleString('vi-VN') : '(không rõ)';
      openModal({
        icon: 'warning',
        title: 'Không đọc được file sao lưu',
        subtitle: `${file.name} (${file.size} byte)`,
        bodyHtml: `
          <div class="almanac-block" style="margin-bottom:0;font-size:12.5px;line-height:1.55;white-space:pre-line">
            <strong>Thông tin file trình duyệt nhận được:</strong>
            • Loại: ${esc(mime)}
            • Dung lượng: ${file.size} byte
            • Thời điểm sửa: ${esc(mod)}

            <strong>Chi tiết lỗi:</strong>
            ${esc(err?.message || String(err))}
          </div>
        `,
        footerButtons: [
          {
            label: useAny ? 'Thử chọn file (.json/.txt)' : 'Thử chọn tất cả tệp',
            onClick({ close }) {
              close();
              triggerRestoreBackup(!useAny);
            }
          },
          {
            label: 'Dán mã JSON trực tiếp',
            variant: 'primary',
            onClick({ close }) {
              close();
              openPasteRestoreModal();
            }
          }
        ]
      });
    }
  };
  input.click();
}

function setupIosInstallBanner() {
  const ua = navigator.userAgent || '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const dismissed = localStorage.getItem('licham_ios_banner_dismissed') === '1';
  const el = document.getElementById('ios-install-banner');
  if (!el || !isIos || isStandalone || dismissed) return;

  el.classList.remove('hidden');
  el.innerHTML = `
    <span>Cài <strong>Lịch Âm</strong> lên màn hình chính iPhone (full-screen offline)</span>
    <div style="display:flex;gap:6px;flex-shrink:0">
      <button type="button" class="btn-pill btn-accent-sm" id="btn-ios-how">Cách cài</button>
      <button type="button" class="btn-pill" id="btn-ios-hide" style="padding:5px 9px;font-size:11px">✕</button>
    </div>
  `;
  el.querySelector('#btn-ios-how').addEventListener('click', () => ctx.calendar.openIosInstallGuide());
  el.querySelector('#btn-ios-hide').addEventListener('click', () => {
    localStorage.setItem('licham_ios_banner_dismissed', '1');
    el.classList.add('hidden');
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            const banner = document.getElementById('update-banner');
            banner?.classList.remove('hidden');
            document.getElementById('btn-reload-sw')?.addEventListener('click', () => window.location.reload());
          }
        });
      });
    } catch { /* ignore */ }
  });
}

async function boot() {
  ctx.state = await Storage.loadAppState();
  ctx.calendar = createCalendarController(ctx);
  ctx.genealogy = createGenealogyController(ctx);

  applyTheme();
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (ctx.state.themeMode === 0) applyTheme();
    });
  }

  window.addEventListener('popstate', () => {
    if (activeScreen === 'genealogy') {
      activeScreen = 'calendar';
      render();
    }
  });

  if (window.location.hash === '#giapha') {
    activeScreen = 'genealogy';
  }

  registerServiceWorker();
  render();
}

boot();
