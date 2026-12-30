/**
 * App entry point: initializes IndexedDB state, theme, Service Worker OTA updater,
 * iOS Safari Home-Screen install prompt, Backup/Restore JSON handler, and tabs.
 */
import * as Storage from './storage.js';
import { createCalendarController } from './calendar-view.js';
import { createGenealogyController } from './genealogy-view.js';
import { ICONS, esc, openModal, toast } from './ui.js';

let activeTab = 'calendar'; // 'calendar' | 'genealogy' | 'notes'

const ctx = {
  state: null,
  calendar: null,
  genealogy: null,
  applyTheme,
  render,
  triggerRestoreBackup
};

function applyTheme() {
  const mode = ctx.state?.themeMode || 0;
  const sysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = mode === 2 || (mode === 0 && sysDark);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', dark ? '#0B0D12' : '#C92424');
}

function render() {
  const main = document.getElementById('main-view');
  if (!main || !ctx.state) return;

  document.querySelectorAll('.bottom-nav .nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-tab') === activeTab);
  });

  if (activeTab !== 'genealogy') {
    ctx.genealogy.cleanupTree();
  }

  if (activeTab === 'calendar') {
    ctx.calendar.renderCalendarTab(main);
  } else if (activeTab === 'genealogy') {
    ctx.genealogy.renderGenealogyTab(main);
  } else {
    ctx.calendar.renderNotesTab(main);
  }
}

function triggerRestoreBackup() {
  const input = document.getElementById('file-restore-json');
  input.value = '';
  input.onchange = async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const summary = Storage.inspectBackupJson(text);
      openModal({
        icon: 'upload',
        title: 'Xác nhận khôi phục dữ liệu',
        subtitle: summary.exportedAt ? `Bản sao lưu lúc ${summary.exportedAt}` : file.name,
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
    } catch (err) {
      toast('File không hợp lệ: ' + (err?.message || err));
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
    <span>Cài <strong>Lịch Âm</strong> lên màn hình chính iPhone để dùng offline full-screen</span>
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
            document.getElementById('btn-reload-sw')?.addEventListener('click', () => {
              window.location.reload();
            });
          }
        });
      });
    } catch {
      // Service worker registration skipped on unsupported context
    }
  });
}

async function boot() {
  document.getElementById('nav-icon-calendar').innerHTML = ICONS.calendar;
  document.getElementById('nav-icon-genealogy').innerHTML = ICONS.tree;
  document.getElementById('nav-icon-notes').innerHTML = ICONS.notes;

  ctx.state = await Storage.loadAppState();
  ctx.calendar = createCalendarController(ctx);
  ctx.genealogy = createGenealogyController(ctx);

  applyTheme();
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (ctx.state.themeMode === 0) applyTheme();
    });
  }

  document.querySelectorAll('.bottom-nav .nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      activeTab = btn.getAttribute('data-tab');
      render();
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  });

  setupIosInstallBanner();
  registerServiceWorker();
  render();
}

boot();
