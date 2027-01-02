/**
 * 1:1 replica of Android GenealogyActivity.java:
 * - Full-screen Genealogy screen with ← Back button, Ceremonial Banner, [Excel] [PDF] [AI]
 * - 4 Horizontal Pill Tabs: Danh sách | Sơ đồ cây | Xưng hô | Tổng quan
 * - List tab: horizontal filter chips (Bên nội/Bên ngoại/Tất cả bên | Còn sống/Đã khuất + branches),
 *   side color legend, search pill, collapsible ĐỜI N rows, 2px side-colored member cards
 * - Tree tab: Bên nội | Bên ngoại only, legend, full-height SVG tree + bottom-left [⊡][+][-][👤] controls
 * - Kinship tab: inline A/B selectors, 2 result boxes, bloodline path + full table relative to "Tôi"
 * - Overview tab: 3×2 Statistics grid, Upcoming Gio timeline, Tộc phả & Gia huấn + "Tôi" switcher
 * - Full v1.6.0 Profile, Edit (with Xóa hồ sơ safely inside), and Gemini AI auto portrait cropping!
 */
import * as Lunar from './lunar.js';
import * as Family from './family.js';
import * as Kinship from './kinship.js';
import * as Storage from './storage.js';
import * as Gemini from './gemini.js';
import * as Export from './export.js';
import * as Tree from './tree.js';
import { ICONS, esc, openModal, toast, avatarHtml } from './ui.js';

export function createGenealogyController(ctx) {
  let activeTab = 0; // 0=List, 1=Tree, 2=Kinship, 3=Overview
  let sideFilter = 'noi'; // noi | ngoai | all
  let treeSideFilter = 'noi'; // noi | ngoai only
  let statusFilter = 'all'; // all | alive | deceased
  let branchFilter = '';
  let query = '';
  let highlightMemberId = 0;
  const profileStack = [];
  let listScrollY = 0;
  let kinshipA = 0;
  let kinshipB = 0;
  const collapsedGens = new Set();
  let activeTreeController = null;

  function cleanupTree() {
    if (activeTreeController) {
      activeTreeController.destroy();
      activeTreeController = null;
    }
  }

  function renderGenealogyScreen(container) {
    cleanupTree();
    const { members, clan } = ctx.state;
    const sides = Family.computeSides(members, clan.selfId);
    const gens = Family.generations(members);
    const maxGen = Math.max(0, ...[...gens.values()]);
    const gioCount = members.filter(m => m.gioDay > 0 && m.gioMonth > 0).length;

    container.innerHTML = `
      <!-- CEREMONIAL HEADER BANNER (1:1 Android) -->
      <section class="clan-banner">
        <div class="clan-top-row">
          <button type="button" class="circle-icon-hero" id="btn-gen-back" style="width:36px;height:36px" aria-label="Quay lại">${ICONS.back}</button>
          <div style="flex:1;min-width:0">
            <h1 class="clan-title">${esc(clan.title || 'Gia phả dòng họ')}</h1>
            ${clan.desc ? `<div class="clan-desc">${esc(clan.desc)}</div>` : ''}
          </div>
          <button type="button" class="circle-icon-hero" id="btn-edit-clan" style="width:34px;height:34px;color:var(--hero-gold)" title="Sửa thông tin dòng họ">${ICONS.edit}</button>
        </div>

        <div class="clan-act-col">
          <div class="clan-stats-text">${members.length} thành viên · ${maxGen} đời · ${gioCount} ngày giỗ</div>
          <div class="clan-btn-row">
            <button type="button" class="hero-pill-btn" id="btn-excel">${ICONS.download}<span>Excel</span></button>
            <button type="button" class="hero-pill-btn" id="btn-pdf">${ICONS.notes}<span>PDF</span></button>
            <button type="button" class="hero-pill-btn gold" id="btn-ai" style="background:rgba(255,215,0,0.22)">${ICONS.sparkle}<span>AI</span></button>
          </div>
        </div>
      </section>

      ${members.length === 0 ? `
        <div class="empty-state">
          <div style="font-size:34px">🌳</div>
          <h3>Chưa có dữ liệu gia phả trên thiết bị này</h3>
          <p>Dữ liệu được lưu riêng tư 100% cục bộ trên máy của bạn. Hãy nhập ngay file sao lưu <code>.json</code> từ điện thoại Android hoặc thêm thành viên đầu tiên.</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
            <button type="button" class="btn-pill primary" id="btn-empty-restore">${ICONS.upload} Nhập file sao lưu .json</button>
            <button type="button" class="btn-pill gold" id="btn-empty-add">+ Thêm thành viên đầu tiên</button>
          </div>
        </div>
      ` : `
        <!-- 4 MAIN MODE TABS (1:1 Android) -->
        <div class="gen-tabs-4">
          <button type="button" class="gen-tab-btn ${activeTab === 0 ? 'active' : ''}" data-gtab="0">Danh sách</button>
          <button type="button" class="gen-tab-btn ${activeTab === 1 ? 'active' : ''}" data-gtab="1">Sơ đồ cây</button>
          <button type="button" class="gen-tab-btn ${activeTab === 2 ? 'active' : ''}" data-gtab="2">Xưng hô</button>
          <button type="button" class="gen-tab-btn ${activeTab === 3 ? 'active' : ''}" data-gtab="3">Tổng quan</button>
        </div>

        <div id="gen-tab-body" style="flex:1;display:flex;flex-direction:column"></div>
      `}

      ${activeTab !== 2 ? '<button type="button" class="fab" id="btn-gen-fab" aria-label="Thêm thành viên">+</button>' : ''}
    `;

    container.querySelector('#btn-gen-back')?.addEventListener('click', () => ctx.openCalendar());
    container.querySelector('#btn-edit-clan')?.addEventListener('click', openClanEditor);
    container.querySelector('#btn-ai')?.addEventListener('click', openAiMenu);
    container.querySelector('#btn-excel')?.addEventListener('click', () => {
      Export.exportExcel(ctx.state);
      toast('Đã xuất file Excel (.xls) 3 trang!');
    });
    container.querySelector('#btn-pdf')?.addEventListener('click', () => {
      const treeData = Tree.buildTreeSvg({
        members: ctx.state.members,
        clan: ctx.state.clan,
        sideTab: treeSideFilter,
        dark: false,
        focusId: 0
      });
      Export.openPrintableReport(ctx.state, treeData.svg);
    });
    container.querySelector('#btn-gen-fab')?.addEventListener('click', () => {
      const preset = activeTab === 1 ? treeSideFilter : (sideFilter === 'all' ? 'noi' : sideFilter);
      openMemberEditor(null, null, preset);
    });
    container.querySelector('#btn-empty-restore')?.addEventListener('click', () => ctx.triggerRestoreBackup());
    container.querySelector('#btn-empty-add')?.addEventListener('click', () => openMemberEditor(null));

    container.querySelectorAll('[data-gtab]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeTab = Number(btn.getAttribute('data-gtab'));
        renderGenealogyScreen(container);
      });
    });

    const body = container.querySelector('#gen-tab-body');
    if (body) {
      if (activeTab === 0) renderListTab(body, sides);
      else if (activeTab === 1) renderTreeTab(body);
      else if (activeTab === 2) renderKinshipTab(body);
      else renderOverviewTab(body, sides);
    }
  }

  function sideLegendHtml(extraHint = '') {
    return `
      <div class="side-legend-row">
        <span class="legend-item"><i class="legend-dot" style="background:var(--side-noi)"></i>Bên nội</span>
        <span class="legend-item"><i class="legend-dot" style="background:var(--side-ngoai)"></i>Bên ngoại</span>
        <span class="legend-item"><i class="legend-dot" style="background:var(--side-both)"></i>Cả hai</span>
        ${extraHint ? `<span style="color:var(--muted);font-weight:500">· ${esc(extraHint)}</span>` : ''}
      </div>
    `;
  }

  // ==================== TAB 1: MEMBER DIRECTORY ====================
  function renderListTab(host, sides) {
    const { members } = ctx.state;
    const branches = Family.allBranches(members);

    host.innerHTML = `
      <div class="filter-strip">
        <button type="button" class="filter-chip ${sideFilter === 'noi' ? 'active' : ''}" data-sf="noi">Bên nội</button>
        <button type="button" class="filter-chip ${sideFilter === 'ngoai' ? 'active' : ''}" data-sf="ngoai">Bên ngoại</button>
        <button type="button" class="filter-chip ${sideFilter === 'all' ? 'active' : ''}" data-sf="all">Tất cả bên</button>
        <div class="filter-sep"></div>
        <button type="button" class="filter-chip ${statusFilter === 'alive' ? 'active' : ''}" data-st="alive">Còn sống</button>
        <button type="button" class="filter-chip ${statusFilter === 'deceased' ? 'active' : ''}" data-st="deceased">Đã khuất / Giỗ</button>
        ${branches.map(b => `<button type="button" class="filter-chip ${branchFilter === b ? 'active' : ''}" data-br="${esc(b)}">Chi: ${esc(b)}</button>`).join('')}
      </div>

      ${sideLegendHtml('Viền ô theo bên')}

      <div class="search-pill-wrap">
        ${ICONS.search}
        <input type="search" class="search-pill-input" id="gen-search" value="${esc(query)}" placeholder="Tìm tên, tên húy, pháp danh, chi phái, nơi mộ…" />
      </div>

      <div id="gen-list-items"></div>
      <div class="list-spacer-fab"></div>
    `;

    const renderItems = () => {
      const box = host.querySelector('#gen-list-items');
      const vis = Family.filterBySide(members, sides, sideFilter);
      const gen = Family.generations(vis);
      const maxGen = Math.max(1, ...[...gen.values()]);
      const q = query.trim().toLowerCase();
      let html = '';
      let shown = 0;

      for (let g = 1; g <= maxGen; g++) {
        const inGen = vis.filter(m => {
          if ((gen.get(m.id) || 1) !== g) return false;
          if (statusFilter === 'alive' && !m.alive) return false;
          if (statusFilter === 'deceased' && m.alive && !m.gioDay) return false;
          if (branchFilter && m.branch !== branchFilter) return false;
          if (q && ![m.name, m.tenHuy, m.phapDanh, m.branch, m.roleTitle, m.hometown, m.grave, m.job].some(v => String(v || '').toLowerCase().includes(q))) {
            return false;
          }
          return true;
        });
        if (!inGen.length) continue;
        inGen.sort((a, b) => ((a.order || 9999) - (b.order || 9999)) || a.name.localeCompare(b.name, 'vi'));
        // Vợ xếp ngay sau chồng (trừ vợ/chồng cũ đã ly dị)
        inGen.forEach(m => { m._afterHusband = false; });
        const orderedGen = [];
        const emitted = new Set();
        const inGenIds = new Set(inGen.map(m => m.id));
        const wivesOf = (husband) => Family.allSpousesOf(members, husband)
          .filter(sp => sp.gender === 'Nữ' && inGenIds.has(sp.id)
            && !Family.isDivorcedPair(husband, sp));
        for (const m of inGen) {
          if (emitted.has(m.id)) continue;
          if (m.gender === 'Nữ') {
            const husband = Family.allSpousesOf(members, m)
              .find(sp => sp.gender === 'Nam' && inGenIds.has(sp.id)
                && !Family.isDivorcedPair(m, sp));
            if (husband && !emitted.has(husband.id)) continue; // chờ xếp sau chồng
          }
          orderedGen.push(m); emitted.add(m.id);
          if (m.gender === 'Nam') {
            for (const wife of wivesOf(m)) {
              if (!emitted.has(wife.id)) {
                wife._afterHusband = true;
                orderedGen.push(wife); emitted.add(wife.id);
              }
            }
          }
        }
        for (const m of inGen) if (!emitted.has(m.id)) orderedGen.push(m);

        const isCol = !q && collapsedGens.has(g);
        html += `
          <div class="gen-group ${isCol ? 'collapsed' : ''}" data-gen-box="${g}">
            <button type="button" class="gen-row-btn" data-toggle-gen="${g}">
              <span class="gen-pill-lbl">ĐỜI ${g}</span>
              <span class="gen-count-lbl">${inGen.length} thành viên</span>
              <span class="gen-toggle-lbl">${isCol ? '▸ Mở' : '▾ Thu gọn'}</span>
            </button>
            <div class="gen-body">
              ${orderedGen.map(m => renderMemberCard(m, sides.get(m.id) || m.side)).join('')}
            </div>
          </div>
        `;
        shown += inGen.length;
      }

      box.innerHTML = shown
        ? html
        : '<div style="text-align:center;color:var(--muted);padding:32px 16px;font-size:13.5px">Không tìm thấy thành viên nào khớp bộ lọc. Bấm + để thêm thành viên mới.</div>';

      box.querySelectorAll('[data-toggle-gen]').forEach(btn => {
        btn.addEventListener('click', () => {
          const g = Number(btn.getAttribute('data-toggle-gen'));
          const grp = btn.closest('.gen-group');
          const willCol = !grp.classList.contains('collapsed');
          if (willCol) collapsedGens.add(g); else collapsedGens.delete(g);
          grp.classList.toggle('collapsed', willCol);
          btn.querySelector('.gen-toggle-lbl').textContent = willCol ? '▸ Mở' : '▾ Thu gọn';
        });
      });

      box.querySelectorAll('[data-member-card]').forEach(card => {
        card.addEventListener('click', () => openMemberProfile(Number(card.getAttribute('data-member-card'))));
      });
    };

    host.querySelectorAll('[data-sf]').forEach(btn => {
      btn.addEventListener('click', () => {
        sideFilter = btn.getAttribute('data-sf');
        if (sideFilter !== 'all') treeSideFilter = sideFilter;
        renderListTab(host, sides);
      });
    });
    host.querySelectorAll('[data-st]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-st');
        statusFilter = statusFilter === val ? 'all' : val;
        renderListTab(host, sides);
      });
    });
    host.querySelectorAll('[data-br]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-br');
        branchFilter = branchFilter === val ? '' : val;
        renderListTab(host, sides);
      });
    });
    host.querySelector('#gen-search')?.addEventListener('input', (e) => {
      query = e.target.value;
      renderItems();
    });

    renderItems();
  }

  function renderMemberCard(m, effSide) {
    const members = ctx.state.members;
    const role = Kinship.shortRole(members, ctx.state.clan.selfId, m);
    const badgeStr = m.roleTitle || role;
    const avUrl = Storage.getAvatarDataUrl(m.avatar);
    const sideLbl = effSide === 'ngoai' ? 'Ngoại' : (effSide === 'both' ? 'Cả hai' : 'Nội');
    const sideColVar = effSide === 'ngoai' ? 'var(--side-ngoai)' : (effSide === 'both' ? 'var(--side-both)' : 'var(--side-noi)');
    const sideSoftVar = effSide === 'ngoai' ? 'var(--side-ngoai-soft)' : (effSide === 'both' ? 'var(--side-both-soft)' : 'var(--side-noi-soft)');

    let sub = `${m.gender === 'Nam' ? '♂ ' : '♀ '}${Family.memberYearsText(m)}`;
    for (const sp of Family.allSpousesOf(members, m)) {
      const div = Family.isDivorcedPair(m, sp);
      sub += (div ? '  ·  ⚮ ' : '  ·  ⚭ ') + sp.name + (div ? ' (Đã ly dị)' : '');
    }

    return `
      ${m._afterHusband ? `<div aria-hidden="true" style="position:relative;height:24px;margin:-6px 0 -6px;z-index:2">
          <span style="position:absolute;left:50%;top:0;bottom:0;width:3px;transform:translateX(-50%);background:var(--gold);border-radius:3px"></span>
          <span style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:var(--bg,#141821);border:2px solid var(--gold);border-radius:999px;padding:0 7px;color:var(--gold);font-size:13px;font-weight:800;line-height:18px">⚭</span>
        </div>` : ''}
      <div class="member-card side-${effSide}" data-member-card="${m.id}">
        ${avatarHtml(m, effSide, '', avUrl)}
        <div class="member-info">
          <div class="member-name-row">
            <span class="member-name">${esc(m.name)}</span>
            ${badgeStr ? `<span class="badge-pill" style="background:${sideSoftVar};color:${sideColVar};border-color:${sideColVar}">${esc(badgeStr)}</span>` : ''}
          </div>
          <div class="member-sub">${esc(sub)}</div>
          <div class="member-tags">
            <span class="badge-pill" style="background:${sideSoftVar};color:${sideColVar}">${sideLbl}</span>
            ${m.branch ? `<span class="badge-pill gold">${esc(m.branch)}</span>` : ''}
            ${m.gioDay && m.gioMonth ? `<span class="badge-pill red">★ Giỗ ${m.gioDay}/${m.gioMonth} ÂL</span>` : ''}
          </div>
        </div>
        <span style="color:var(--muted);width:18px;height:18px;flex-shrink:0">${ICONS.chevronRight}</span>
      </div>
    `;
  }

  // ==================== TAB 2: CEREMONIAL FAMILY TREE ====================
  function renderTreeTab(host) {
    cleanupTree();
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    const treeData = Tree.buildTreeSvg({
      members: ctx.state.members,
      clan: ctx.state.clan,
      sideTab: treeSideFilter,
      dark,
      focusId: highlightMemberId
    });
    const hiMember = highlightMemberId ? ctx.state.members.find(m => m.id === highlightMemberId) : null;

    host.innerHTML = `
      <div class="filter-strip">
        <button type="button" class="filter-chip ${treeSideFilter === 'noi' ? 'active' : ''}" data-tsf="noi">Bên nội</button>
        <button type="button" class="filter-chip ${treeSideFilter === 'ngoai' ? 'active' : ''}" data-tsf="ngoai">Bên ngoại</button>
      </div>
      ${sideLegendHtml('')}
      ${hiMember ? `
        <button type="button" class="btn-pill gold" id="btn-clear-hi" style="align-self:flex-start;margin-top:6px">
          ${ICONS.tree} Đang soi nhánh trực hệ: ${esc(hiMember.name)} (bấm bỏ lọc)
        </button>
      ` : ''}

      <div style="font-size:12px;color:var(--muted);margin:2px 0 6px">💡 Nhấn giữ thẻ thành viên rồi kéo thả lên người khác để liên kết nhanh; sơ đồ tự khớp lại đời.</div>
      <div class="tree-shell">
        <div class="tree-viewport" id="tree-viewport">
          <div class="tree-stage" id="tree-stage">
            ${treeData.count ? treeData.svg : '<div style="padding:36px;text-align:center;color:var(--muted)">Chưa có thành viên ở nhánh này.</div>'}
          </div>
        </div>
        <div class="tree-controls-bl">
          <button type="button" class="tree-ctrl-btn" id="btn-t-fit" style="color:var(--accent)" title="Vừa khung">${ICONS.fit}</button>
          <button type="button" class="tree-ctrl-btn" id="btn-t-in" title="Phóng to">${ICONS.zoomIn}</button>
          <button type="button" class="tree-ctrl-btn" id="btn-t-out" title="Thu nhỏ">${ICONS.zoomOut}</button>
          ${ctx.state.clan.selfId ? `<button type="button" class="tree-ctrl-btn" id="btn-t-me" style="color:var(--crimson);background:var(--soft-red);border-color:var(--crimson)" title="Về vị trí Tôi">${ICONS.user}</button>` : ''}
        </div>
      </div>
    `;

    host.querySelectorAll('[data-tsf]').forEach(btn => {
      btn.addEventListener('click', () => {
        treeSideFilter = btn.getAttribute('data-tsf');
        sideFilter = treeSideFilter;
        renderTreeTab(host);
      });
    });
    host.querySelector('#btn-clear-hi')?.addEventListener('click', () => {
      highlightMemberId = 0;
      renderTreeTab(host);
    });

    if (treeData.count) {
      const vp = host.querySelector('#tree-viewport');
      const stage = host.querySelector('#tree-stage');
      activeTreeController = Tree.attachPanZoom(vp, stage, treeData.width, treeData.height, treeData.roots, (id) => openMemberProfile(id), (dragId, targetId) => openDropLinkMenu(dragId, targetId));
      host.querySelector('#btn-t-fit')?.addEventListener('click', () => activeTreeController?.fit());
      host.querySelector('#btn-t-in')?.addEventListener('click', () => activeTreeController?.zoomIn());
      host.querySelector('#btn-t-out')?.addEventListener('click', () => activeTreeController?.zoomOut());
      host.querySelector('#btn-t-me')?.addEventListener('click', () => {
        const selfId = Family.resolveSelfId(ctx.state.members, ctx.state.clan.selfId, ctx.state.clan.selfName);
        if (!activeTreeController?.centerOn(selfId)) {
          toast('Thành viên "Tôi" không nằm trong nhánh đang lọc');
        }
      });
    }
  }


  // Kéo thả trên sơ đồ: thả hồ sơ A lên B -> chọn kiểu liên kết, tự cập nhật toàn cây
  function openDropLinkMenu(dragId, targetId) {
    const a = ctx.state.members.find(m => m.id === dragId);
    const b = ctx.state.members.find(m => m.id === targetId);
    if (!a || !b) return;
    const apply = async (kind) => {
      const members = ctx.state.members;
      if (kind === 'child') {
        if (Family.wouldCreateCycle(members, a.id, b.id)) { toast('Liên kết tạo vòng lặp huyết thống!'); return; }
        if (b.gender === 'Nam') a.fatherId = b.id; else a.motherId = b.id;
      } else if (kind === 'parent') {
        if (Family.wouldCreateCycle(members, b.id, a.id)) { toast('Liên kết tạo vòng lặp huyết thống!'); return; }
        if (a.gender === 'Nam') b.fatherId = a.id; else b.motherId = a.id;
      } else if (kind === 'spouse') {
        Family.addSpouseLink(members, a.id, b.id, false);
      } else if (kind === 'sibling') {
        if (!b.fatherId && !b.motherId) { toast(`${b.name} chưa có cha/mẹ để nối anh chị em`); return; }
        if ((a.fatherId && b.fatherId && a.fatherId !== b.fatherId)
            || (a.motherId && b.motherId && a.motherId !== b.motherId)) {
          toast(`${a.name} đã có cha/mẹ khác — gỡ quan hệ cũ trước khi nối anh chị em`);
          return;
        }
        if (!a.fatherId) a.fatherId = b.fatherId;
        if (!a.motherId) a.motherId = b.motherId;
      } else if (kind === 'unlink-parents') {
        a.fatherId = 0; a.motherId = 0;
      }
      await Storage.saveMembers(members);
      toast(`Đã liên kết ${a.name} ↔ ${b.name}, sơ đồ tự khớp lại đời`);
      ctx.render();
    };
    const btn = (kind, label) => ({ label, onClick({ close }) { close(); apply(kind); } });
    openModal({
      icon: 'users',
      title: `Liên kết ${a.name} với ${b.name}`,
      subtitle: 'Chọn quan hệ, toàn bộ sơ đồ và hồ sơ tự cập nhật theo',
      bodyHtml: '<div style="font-size:13px;color:var(--text-secondary)">Thả hồ sơ lên người khác để nối quan hệ nhanh. Đời trên/dưới tự giãn khớp sau khi liên kết.</div>',
      footerButtons: [
        btn('child', `${a.name} là con của ${b.name}`),
        btn('parent', `${a.name} là cha/mẹ của ${b.name}`),
        btn('spouse', 'Vợ / Chồng'),
        btn('sibling', 'Anh chị em ruột'),
        btn('unlink-parents', `Gỡ cha/mẹ của ${a.name}`),
        { label: 'Hủy' }
      ]
    });
  }

  // ==================== TAB 3: INLINE KINSHIP CALCULATOR (1:1 Android) ====================
  function renderKinshipTab(host) {
    const members = ctx.state.members;
    if (members.length < 2) {
      host.innerHTML = '<div class="card" style="text-align:center;color:var(--muted);padding:24px">Cần ít nhất 2 thành viên trong gia phả để tra cứu xưng hô.</div>';
      return;
    }

    if (!kinshipA || !members.some(m => m.id === kinshipA)) {
      kinshipA = ctx.state.clan.selfId || members[0].id;
    }
    if (!kinshipB || !members.some(m => m.id === kinshipB) || kinshipB === kinshipA) {
      kinshipB = (members.find(m => m.id !== kinshipA) || members[0]).id;
    }

    const opts = (sel) => members.map(m => `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
    const self = ctx.state.clan.selfId ? members.find(m => m.id === ctx.state.clan.selfId) : null;
    const gen = Family.generations(members);
    const sorted = [...members].sort((x, y) => ((gen.get(x.id) || 1) - (gen.get(y.id) || 1)) || x.name.localeCompare(y.name, 'vi'));

    host.innerHTML = `
      <section class="decorated-card">
        <div class="sec-hdr" style="margin-bottom:10px">
          <span style="color:var(--accent);width:20px;height:20px">${ICONS.users}</span>
          <div class="sec-hdr-title">Tra cứu Xưng hô &amp; Mối quan hệ</div>
        </div>
        <div class="form-group">
          <label class="form-label">Người thứ nhất (A)</label>
          <select class="select" id="kin-a">${opts(kinshipA)}</select>
        </div>
        <div class="form-group">
          <label class="form-label">Người thứ hai (B)</label>
          <select class="select" id="kin-b">${opts(kinshipB)}</select>
        </div>
        <div id="kin-result"></div>
      </section>

      ${self ? `
        <section class="decorated-card accent-gold">
          <div style="font-size:14.5px;font-weight:800;color:var(--accent);margin-bottom:6px">
            Bảng vai vế so với ${esc(self.name)} (Gốc "Tôi")
          </div>
          ${sorted.filter(m => m.id !== self.id).map(m => {
            const role = Kinship.shortRole(members, self.id, m);
            return `
              <div class="list-item" data-kin-open="${m.id}">
                <div style="flex:1;font-size:13px">${esc(m.name)} (Đời ${gen.get(m.id) || 1})</div>
                <div style="font-size:12.5px;font-weight:800;color:${role ? 'var(--crimson)' : 'var(--muted)'}">${esc(role || 'Chưa nối')}</div>
              </div>
            `;
          }).join('')}
        </section>
      ` : ''}
    `;

    const update = () => {
      kinshipA = Number(host.querySelector('#kin-a').value);
      kinshipB = Number(host.querySelector('#kin-b').value);
      const a = members.find(m => m.id === kinshipA);
      const b = members.find(m => m.id === kinshipB);
      const r = Kinship.compute(members, kinshipA, kinshipB);
      const box = host.querySelector('#kin-result');
      if (!r) {
        box.innerHTML = `<div class="ky-box" style="font-size:13px">Hai thành viên này chưa có đường liên kết Cha / Mẹ / Vợ chồng trong cây gia phả. Hãy mở hồ sơ thành viên và dùng nút "Nối người có sẵn".</div>`;
        return;
      }
      box.innerHTML = `
        <div class="kin-pair-row">
          <div class="kin-box a">
            <div style="font-size:11px;color:var(--text-secondary)">${esc(a.name)} gọi ${esc(b.name)} là:</div>
            <div style="font-size:16.5px;font-weight:800;color:var(--crimson);margin-top:5px">${esc(r.aCallsB)}</div>
          </div>
          <div class="kin-box b">
            <div style="font-size:11px;color:var(--text-secondary)">${esc(b.name)} gọi ${esc(a.name)} là:</div>
            <div style="font-size:16.5px;font-weight:800;color:var(--jade);margin-top:5px">${esc(r.bCallsA)}</div>
          </div>
        </div>
      `;
    };

    host.querySelector('#kin-a').addEventListener('change', update);
    host.querySelector('#kin-b').addEventListener('change', update);
    host.querySelectorAll('[data-kin-open]').forEach(el => {
      el.addEventListener('click', () => openMemberProfile(Number(el.getAttribute('data-kin-open'))));
    });
    update();
  }

  // ==================== TAB 4: CLAN OVERVIEW & STATS (1:1 Android) ====================
  function renderOverviewTab(host, sides) {
    const { members, clan } = ctx.state;
    const gen = Family.generations(members);
    const maxGen = Math.max(0, ...[...gen.values()]);
    let male = 0, female = 0, alive = 0, deceased = 0, noi = 0, ngoai = 0, both = 0;
    for (const m of members) {
      if (m.gender === 'Nam') male++; else female++;
      if (m.alive) alive++; else deceased++;
      const s = sides.get(m.id) || m.side;
      if (s === 'ngoai') ngoai++; else if (s === 'both') both++; else noi++;
    }

    const today = Lunar.todaySolar();
    const upcomingGio = members
      .filter(m => m.gioDay > 0 && m.gioMonth > 0)
      .map(m => {
        const nxt = Family.nextNoteOccurrence(Family.virtualGioNote(m), today);
        return { m, nxt, days: nxt ? Lunar.daysBetween(today, nxt) : 9999 };
      })
      .sort((a, b) => a.days - b.days);

    const self = clan.selfId ? members.find(m => m.id === clan.selfId) : null;

    host.innerHTML = `
      <section class="decorated-card">
        <div class="sec-hdr">
          <span style="color:var(--accent);width:19px;height:19px">${ICONS.users}</span>
          <div class="sec-hdr-title">Thống kê Gia phả</div>
        </div>
        <div class="stats-grid-3">
          <div class="stat-tile"><div class="stat-tile-val" style="color:var(--accent)">${members.length}</div><div class="stat-tile-lbl">Tổng thành viên</div></div>
          <div class="stat-tile"><div class="stat-tile-val" style="color:var(--gold)">${maxGen}</div><div class="stat-tile-lbl">Số thế hệ (Đời)</div></div>
          <div class="stat-tile"><div class="stat-tile-val" style="color:var(--jade)">${alive} / ${deceased}</div><div class="stat-tile-lbl">Sống / Khuất</div></div>
          <div class="stat-tile"><div class="stat-tile-val">${male} / ${female}</div><div class="stat-tile-lbl">Nam / Nữ</div></div>
          <div class="stat-tile"><div class="stat-tile-val" style="color:var(--crimson)">${noi} / ${ngoai}</div><div class="stat-tile-lbl">Nội / Ngoại</div></div>
          <div class="stat-tile"><div class="stat-tile-val" style="color:var(--purple)">${both}</div><div class="stat-tile-lbl">Cả hai bên</div></div>
        </div>
      </section>

      <section class="decorated-card">
        <div class="sec-hdr">
          <span style="color:var(--accent);width:19px;height:19px">${ICONS.edit}</span>
          <div class="sec-hdr-title">Đồng bộ kiểu viết tên</div>
        </div>
        <div style="font-size:12.5px;color:var(--text-secondary);margin:6px 0 10px">Áp dụng cho tên của toàn bộ ${members.length} thành viên gia phả.</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn-pill primary" id="btn-name-upper">IN HOA TOÀN BỘ</button>
          <button type="button" class="btn-pill" id="btn-name-title">In Hoa Chữ Cái Đầu</button>
        </div>
      </section>

      <section class="decorated-card accent-crimson">
        <div class="sec-hdr">
          <span style="color:var(--crimson);width:19px;height:19px">${ICONS.incense}</span>
          <div class="sec-hdr-title">Lịch Ngày Giỗ Sắp Tới</div>
        </div>
        ${upcomingGio.length ? upcomingGio.map(({ m, nxt, days }) => `
          <div class="sub-block" style="background:var(--soft-red);border-color:var(--crimson);cursor:pointer" data-ov-member="${m.id}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <strong style="color:var(--crimson);font-size:14px">★ ${esc(m.name)}</strong>
              <strong style="color:var(--gold);font-size:12px">${days === 0 ? 'HÔM NAY' : `Còn ${days} ngày`}</strong>
            </div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:3px">
              Giỗ ${m.gioDay}/${m.gioMonth} ÂL${nxt ? ` · Dương lịch: ${Lunar.formatSolarVi(nxt)}` : ''}
            </div>
          </div>
        `).join('') : '<div style="font-size:13px;color:var(--muted);margin-top:8px">Chưa có thành viên nào khai báo ngày giỗ.</div>'}
      </section>

      <section class="decorated-card accent-gold">
        <div class="sec-hdr">
          <span style="color:var(--gold);width:19px;height:19px">${ICONS.temple}</span>
          <div class="sec-hdr-title">Tộc phả &amp; Gia huấn</div>
          <button type="button" class="btn-pill" id="btn-ov-edit-clan" style="padding:5px 11px;color:var(--accent)">${ICONS.edit} Sửa</button>
        </div>
        ${clan.origin ? `<div style="font-size:13px;margin-top:8px">Quê gốc: ${esc(clan.origin)}</div>` : ''}
        ${clan.ancestralHall ? `<div style="font-size:13px;margin-top:4px">Nhà thờ họ / Từ đường: ${esc(clan.ancestralHall)}</div>` : ''}
        ${clan.precepts ? `
          <div class="sub-block" style="background:var(--soft-gold);border-color:var(--gold-line)">
            <div style="font-size:10.5px;font-weight:800;color:var(--gold)">GIA HUẤN / TỘC ƯỚC</div>
            <div class="quote-text" style="margin-top:5px">${esc(clan.precepts)}</div>
          </div>
        ` : ''}
        <div class="list-item" style="margin-top:10px;cursor:default">
          <div style="flex:1;font-size:13px;font-weight:800">Gốc xưng hô ("Tôi"): ${esc(self ? self.name : 'Chưa chọn')}</div>
          <button type="button" class="btn-pill" id="btn-pick-self" style="background:var(--card);color:var(--accent);padding:6px 12px">${ICONS.user} Đổi</button>
        </div>
      </section>

      <div class="list-spacer-fab"></div>
    `;

    host.querySelectorAll('[data-ov-member]').forEach(el => {
      el.addEventListener('click', () => openMemberProfile(Number(el.getAttribute('data-ov-member'))));
    });
    const syncNameCase = async (upper) => {
      for (const m of ctx.state.members) {
        m.name = upper ? m.name.trim().replace(/\s+/g, ' ').toUpperCase() : Family.titleCase(m.name);
      }
      await Storage.saveMembers(ctx.state.members);
      toast(upper ? 'Đã đồng bộ tên thành IN HOA' : 'Đã đồng bộ tên thành In Hoa Chữ Cái Đầu');
      ctx.render();
    };
    host.querySelector('#btn-name-upper')?.addEventListener('click', () => syncNameCase(true));
    host.querySelector('#btn-name-title')?.addEventListener('click', () => syncNameCase(false));
    host.querySelector('#btn-ov-edit-clan')?.addEventListener('click', openClanEditor);
    host.querySelector('#btn-pick-self')?.addEventListener('click', openPickSelfModal);
  }

  function openPickSelfModal() {
    const members = ctx.state.members;
    const modal = openModal({
      icon: 'user',
      title: 'Chọn thành viên gốc ("Tôi")',
      subtitle: 'Dùng làm mốc tính vai vế và tự chia Bên nội / Bên ngoại',
      bodyHtml: members.map(m => {
        const cur = m.id === ctx.state.clan.selfId;
        return `
          <div class="list-item" style="${cur ? 'background:var(--soft-gold);border-color:var(--accent)' : ''}" data-ps-id="${m.id}">
            <div style="flex:1;font-weight:${cur ? '800' : '600'};color:${cur ? 'var(--accent)' : 'var(--text)'}">${esc(m.name)}</div>
            ${cur ? '<span style="font-size:11.5px;font-weight:800;color:var(--gold)">Đang chọn</span>' : ''}
          </div>
        `;
      }).join('')
    });
    modal.body.querySelectorAll('[data-ps-id]').forEach(el => {
      el.addEventListener('click', async () => {
        ctx.state.clan.selfId = Number(el.getAttribute('data-ps-id'));
        await Storage.saveClanInfo(ctx.state.clan);
        toast('Đã cập nhật gốc xưng hô "Tôi"');
        modal.close();
        ctx.render();
      });
    });
  }

  // ==================== MEMBER PROFILE, EDIT, LINK, AI (v1.6.0 exact) ====================

  function openMemberProfile(memberId, fromJump = false) {
    if (!fromJump) { profileStack.length = 0; listScrollY = window.scrollY; }
    const members = ctx.state.members;
    const map = Family.byId(members);
    const m = map.get(memberId);
    if (!m) return;

    const sides = Family.computeSides(members, ctx.state.clan.selfId);
    const gens = Family.generations(members);
    const side = sides.get(m.id) || m.side;
    const gen = gens.get(m.id) || 1;
    const role = Kinship.shortRole(members, ctx.state.clan.selfId, m);
    const avUrl = Storage.getAvatarDataUrl(m.avatar);
    const sideLbl = side === 'ngoai' ? 'Bên ngoại' : (side === 'both' ? 'Cả hai bên' : 'Bên nội');

    const details = [];
    if (m.roleTitle) details.push(`Danh hiệu: ${m.roleTitle}`);
    if (m.tenHuy) details.push(`Tên húy / tự: ${m.tenHuy}`);
    if (m.phapDanh) details.push(`Pháp danh: ${m.phapDanh}`);
    if (m.birth) details.push(`Ngày sinh (DL): ${m.birth}`);
    if (m.birthLunar) details.push(`Ngày sinh (ÂL): ${m.birthLunar}`);
    if (!m.alive && m.deathLunar) details.push(`Ngày mất: ${m.deathLunar} ÂL`);
    if (!m.alive && m.deathSolar) details.push(`Ngày mất (DL): ${m.deathSolar}`);
    if (m.gioDay && m.gioMonth) {
      details.push(`Ngày giỗ hằng năm: ${m.gioDay}/${m.gioMonth} ÂL (nhắc trước ${m.gioAdvance ?? 1} ngày lúc ${String(m.gioHour ?? 19).padStart(2, '0')}:${String(m.gioMinute ?? 0).padStart(2, '0')})`);
    }
    if (m.hometown) details.push(`Quê quán: ${m.hometown}`);
    if (m.address && m.alive) details.push(`Nơi ở hiện tại: ${m.address}`);
    if (m.grave) details.push(`Nơi an táng / mộ phần: ${m.grave}`);
    if (m.phone) details.push(`Điện thoại: ${m.phone}`);
    if (m.job) details.push(`Nghề nghiệp: ${m.job}`);
    if (m.branch) details.push(`Chi / nhánh: ${m.branch}`);
    if (m.bio) details.push(`Ghi chú: ${m.bio}`);

    const relRows = [];
    if (m.fatherId && map.has(m.fatherId)) relRows.push({ role: 'Cha', target: map.get(m.fatherId), del: 'father' });
    if (m.motherId && map.has(m.motherId)) relRows.push({ role: 'Mẹ', target: map.get(m.motherId), del: 'mother' });

    const spouses = Family.allSpousesOf(members, m);
    for (const sp of spouses) {
      const div = Family.isDivorcedPair(m, sp);
      relRows.push({
        role: (sp.gender === 'Nữ' ? 'Vợ' : 'Chồng') + (div ? ' cũ' : ''),
        target: sp,
        del: 'spouse',
        staticPill: div ? 'Đã ly dị' : ''
      });
    }

    for (const sib of Family.siblingsOf(members, m)) {
      relRows.push({ role: Kinship.siblingLabel(m, sib), target: sib });
    }

    const children = Family.childrenOf(members, m.id);
    const hasMultiSpouses = spouses.length > 1;
    children.forEach((ch, idx) => {
      let sub = '';
      if (hasMultiSpouses) {
        const otherId = ch.fatherId === m.id ? ch.motherId : ch.fatherId;
        const otherParent = otherId ? map.get(otherId) : null;
        if (otherParent) sub = (otherParent.gender === 'Nữ' ? 'Mẹ: ' : 'Cha: ') + otherParent.name;
      }
      relRows.push({ role: `Con thứ ${idx + 1}`, target: ch, sub, del: 'child', dragChild: true });
    });

    const modal = openModal({
      icon: 'user',
      title: m.name,
      subtitle: `Đời ${gen} · ${sideLbl} · ${m.alive ? 'Còn sống' : 'Đã khuất'}`,
      bodyHtml: `
        <div class="almanac-block" style="display:flex;align-items:center;gap:14px;background:var(--side-${side}-soft);border-color:var(--side-${side})">
          <div id="prof-avatar-tap" style="cursor:pointer" title="Chạm để đổi ảnh đại diện">
            ${avatarHtml(m, side, 'lg', avUrl)}
          </div>
          <div style="min-width:0;flex:1">
            <div style="font-size:17px;font-weight:800">${esc(m.name)}</div>
            <div style="font-size:12.5px;color:var(--text-secondary);margin-top:2px">Đời ${gen} · ${esc(m.gender)} · ${sideLbl} · ${m.alive ? 'Còn sống' : 'Đã khuất'}</div>
            ${role ? `<div style="margin-top:4px;font-size:13px;font-weight:800;color:var(--side-${side})">Vai vế: ${esc(role)}</div>` : ''}
          </div>
        </div>

        ${details.length ? `<div class="almanac-block">${details.map(line => `<div style="font-size:13px;margin-bottom:4px">• ${esc(line)}</div>`).join('')}</div>` : ''}

        <div class="almanac-block">
          <div class="almanac-block-title">${ICONS.users} Mối quan hệ gia đình (chạm để mở hồ sơ)</div>
          ${relRows.length ? relRows.map(r => `
            <div class="rel-row" data-jump-member="${r.target.id}" ${r.dragChild ? `draggable="true" data-drag-child="${r.target.id}" title="Kéo thả để sắp xếp thứ tự con"` : ''}>
              <div class="rel-role">${esc(r.role)}</div>
              <div class="rel-name">
                <div>${esc(r.target.name)}</div>
                ${r.sub ? `<div class="rel-sub">${esc(r.sub)}</div>` : ''}
              </div>
              ${r.staticPill ? `<span class="badge-pill red">${esc(r.staticPill)}</span>` : ''}
              ${r.dragChild ? '<span style="color:var(--muted);cursor:grab;padding:4px 2px" title="Kéo thả sắp xếp">⠿</span>' : ''}
              ${r.del ? `<button type="button" class="btn-pill danger" data-del-rel="${r.del}:${r.target.id}" title="Xóa quan hệ này" style="padding:4px 9px">✕</button>` : ''}
              <span style="color:var(--muted);font-weight:700">›</span>
            </div>
          `).join('') : '<div style="font-size:12.5px;color:var(--muted)">Chưa liên kết quan hệ gia đình.</div>'}
        </div>

        <div style="margin-top:10px">
          <div class="almanac-block-title">Thêm / Liên kết nhanh</div>
          <div class="quick-chips">
            <button type="button" class="btn-pill" data-quick="child">+ Con</button>
            <button type="button" class="btn-pill" data-quick="spouse">∞ Vợ/Chồng</button>
            <button type="button" class="btn-pill" data-quick="sibling">+ Anh/Chị/Em</button>
            ${!m.fatherId ? '<button type="button" class="btn-pill" data-quick="father">+ Cha</button>' : ''}
            ${!m.motherId ? '<button type="button" class="btn-pill" data-quick="mother">+ Mẹ</button>' : ''}
            <button type="button" class="btn-pill gold" data-quick="link-existing">Nối người có sẵn</button>
            <button type="button" class="btn-pill jade" data-quick="focus-tree">Soi nhánh trên cây</button>
            ${ctx.state.clan.selfId !== m.id ? '<button type="button" class="btn-pill" data-quick="set-self">Đặt làm "Tôi"</button>' : ''}
          </div>
        </div>
      `,
      footerButtons: [
        ...(profileStack.length ? [{
          label: '← Quay lại hồ sơ trước',
          onClick({ close }) {
            const prevId = profileStack.pop();
            close();
            openMemberProfile(prevId, true);
          }
        }] : []),
        {
          label: 'Đóng',
          onClick({ close }) {
            profileStack.length = 0;
            close();
            requestAnimationFrame(() => window.scrollTo(0, listScrollY));
          }
        },
        {
          label: 'Chỉnh sửa',
          variant: 'primary',
          onClick({ close }) { close(); openMemberEditor(m); }
        }
      ]
    });

    modal.body.querySelector('#prof-avatar-tap')?.addEventListener('click', () => {
      pickAvatarForMember(m, () => { modal.close(); ctx.render(); openMemberProfile(m.id); });
    });

    modal.body.querySelectorAll('[data-del-rel]').forEach(btnEl => {
      btnEl.addEventListener('click', async (e) => {
        e.stopPropagation();
        const [kind, tidRaw] = btnEl.getAttribute('data-del-rel').split(':');
        const tid = Number(tidRaw);
        const target = ctx.state.members.find(x => x.id === tid);
        if (!target) return;
        Family.blockLink(m, target);
        if (kind === 'father') m.fatherId = 0;
        else if (kind === 'mother') m.motherId = 0;
        else if (kind === 'spouse') Family.removeSpouseLink(ctx.state.members, m.id, tid);
        else if (kind === 'child') {
          if (target.fatherId === m.id) target.fatherId = 0;
          if (target.motherId === m.id) target.motherId = 0;
        }
        await Storage.saveMembers(ctx.state.members);
        toast(`Đã xóa quan hệ với ${target.name}`);
        modal.close(); ctx.render(); openMemberProfile(m.id);
      });
    });

    // Kéo thả sắp xếp thứ tự con: các dòng khác tự dồn nhường chỗ theo vị trí kéo,
    // thả ra ghi order 1..n vào hồ sơ từng con
    let dragRow = null;
    let suppressChildClickUntil = 0;
    modal.body.querySelectorAll('[data-drag-child]').forEach(row => {
      row.style.transition = 'transform .18s ease, opacity .18s ease';
      row.addEventListener('dragstart', (e) => {
        dragRow = row;
        e.dataTransfer.effectAllowed = 'move';
        requestAnimationFrame(() => { row.style.opacity = '0.45'; });
      });
      row.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (!dragRow || dragRow === row) return;
        const rect = row.getBoundingClientRect();
        const after = e.clientY > rect.top + rect.height / 2;
        // Dồn các dòng khác lên/xuống nhường chỗ cho vị trí thả dự kiến
        if (after && row.nextSibling !== dragRow) row.after(dragRow);
        else if (!after && row.previousSibling !== dragRow) row.before(dragRow);
      });
      row.addEventListener('dragend', async () => {
        suppressChildClickUntil = Date.now() + 400;
        if (!dragRow) return;
        dragRow.style.opacity = '';
        dragRow = null;
        const orderedIds = [...modal.body.querySelectorAll('[data-drag-child]')]
          .map(r => Number(r.getAttribute('data-drag-child')));
        const kids = Family.childrenOf(ctx.state.members, m.id);
        const before = kids.map(k => k.id).join(',');
        if (orderedIds.join(',') === before) return;
        orderedIds.forEach((id, i) => {
          const kid = ctx.state.members.find(x => x.id === id);
          if (kid) kid.order = i + 1;
        });
        await Storage.saveMembers(ctx.state.members);
        // Cập nhật nhãn tại chỗ, hộp hồ sơ giữ nguyên không nháy
        modal.body.querySelectorAll('[data-drag-child]').forEach((r, i) => {
          const roleEl = r.querySelector('.rel-role');
          if (roleEl) roleEl.textContent = `Con thứ ${i + 1}`;
        });
        toast('Đã sắp xếp lại thứ tự con, danh xưng tự cập nhật');
      });
    });

    modal.body.querySelectorAll('[data-jump-member]').forEach(row => {
      row.addEventListener('click', () => {
        if (Date.now() < suppressChildClickUntil) return;
        const id = Number(row.getAttribute('data-jump-member'));
        profileStack.push(m.id);
        modal.close();
        openMemberProfile(id, true);
      });
    });

    modal.body.querySelectorAll('[data-quick]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const act = btn.getAttribute('data-quick');
        if (act === 'set-self') {
          ctx.state.clan.selfId = m.id;
          await Storage.saveClanInfo(ctx.state.clan);
          toast(`Đã đặt "${m.name}" làm gốc xưng hô "Tôi"`);
          modal.close(); ctx.render(); openMemberProfile(m.id);
        } else if (act === 'focus-tree') {
          highlightMemberId = m.id;
          treeSideFilter = side === 'ngoai' ? 'ngoai' : 'noi';
          activeTab = 1;
          modal.close(); ctx.render();
        } else if (act === 'link-existing') {
          modal.close(); openLinkExistingModal(m);
        } else {
          modal.close(); openMemberEditor(null, { relation: act, anchor: m });
        }
      });
    });
  }

  function pickAvatarForMember(member, onDone) {
    const input = document.getElementById('file-avatar-pick');
    input.value = '';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const b64 = await Storage.fileToAvatarBase64(file);
        const old = member.avatar;
        const fname = `m_${member.id}_${Date.now() % 100000}.jpg`;
        await Storage.saveAvatarBase64(fname, b64);
        if (old && old !== fname) await Storage.deleteAvatar(old);
        member.avatar = fname;
        await Storage.saveMembers(ctx.state.members);
        toast('Đã cập nhật ảnh đại diện!');
        if (onDone) onDone();
      } catch (err) { toast('Không đọc được ảnh: ' + (err?.message || err)); }
    };
    input.click();
  }

  function openMemberEditor(existing = null, quickPreset = null, defaultSide = 'noi') {
    const members = ctx.state.members;
    const m = existing ? Family.normalizeMember(existing) : Family.normalizeMember({
      id: Date.now(),
      side: quickPreset?.anchor ? quickPreset.anchor.side : defaultSide
    });

    if (!existing && quickPreset) {
      const anchor = quickPreset.anchor;
      if (quickPreset.relation === 'child') {
        if (anchor.gender === 'Nam') {
          m.fatherId = anchor.id;
          if (anchor.spouseId && !Family.isDivorced(anchor, anchor.spouseId)) m.motherId = anchor.spouseId;
        } else {
          m.motherId = anchor.id;
          if (anchor.spouseId && !Family.isDivorced(anchor, anchor.spouseId)) m.fatherId = anchor.spouseId;
        }
        m.order = Family.childrenOf(members, anchor.id).length + 1;
      } else if (quickPreset.relation === 'spouse') {
        m.gender = anchor.gender === 'Nam' ? 'Nữ' : 'Nam';
        m.spouseId = anchor.id;
      } else if (quickPreset.relation === 'sibling') {
        m.fatherId = anchor.fatherId;
        m.motherId = anchor.motherId;
      } else if (quickPreset.relation === 'father') m.gender = 'Nam';
      else if (quickPreset.relation === 'mother') m.gender = 'Nữ';
    }

    const others = members.filter(x => x.id !== m.id).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    const parentOpts = (selectedId, preferredGender) =>
      `<option value="0">— Chưa chọn —</option>` +
      others
        .filter(x => !preferredGender || x.gender === preferredGender || x.id === selectedId)
        .map(x => `<option value="${x.id}" ${x.id === selectedId ? 'selected' : ''}>${esc(x.name)}</option>`)
        .join('');

    const existingSpouses = existing ? Family.allSpousesOf(members, existing) : [];
    let pendingAvatarBase64 = null;
    let removeAvatarFlag = false;

    const footerButtons = [];
    if (existing) {
      footerButtons.push({
        label: 'Xóa hồ sơ',
        variant: 'danger',
        onClick({ close }) {
          openModal({
            icon: 'info',
            title: 'Xác nhận xóa hồ sơ',
            subtitle: existing.name,
            bodyHtml: `<div style="font-size:13.5px">Bạn có chắc muốn xóa hồ sơ <strong>${esc(existing.name)}</strong> khỏi gia phả không?</div>`,
            footerButtons: [
              { label: 'Hủy' },
              {
                label: 'Xóa vĩnh viễn',
                variant: 'danger',
                async onClick({ close: closeConfirm }) {
                  if (existing.avatar) await Storage.deleteAvatar(existing.avatar);
                  ctx.state.members = ctx.state.members.filter(x => x.id !== existing.id);
                  for (const o of ctx.state.members) {
                    if (o.fatherId === existing.id) o.fatherId = 0;
                    if (o.motherId === existing.id) o.motherId = 0;
                    if (o.spouseId === existing.id) o.spouseId = o.extraSpouseIds.length ? o.extraSpouseIds.shift() : 0;
                    o.extraSpouseIds = o.extraSpouseIds.filter(id => id !== existing.id);
                    o.divorcedSpouseIds = o.divorcedSpouseIds.filter(id => id !== existing.id);
                  }
                  if (ctx.state.clan.selfId === existing.id) {
                    ctx.state.clan.selfId = 0;
                    await Storage.saveClanInfo(ctx.state.clan);
                  }
                  await Storage.saveMembers(ctx.state.members);
                  toast(`Đã xóa hồ sơ ${existing.name}`);
                  closeConfirm(); close(); ctx.render();
                }
              }
            ]
          });
        }
      });
    }
    footerButtons.push({ label: 'Hủy' });
    footerButtons.push({
      label: 'Lưu',
      variant: 'primary',
      async onClick({ close, body }) {
        const name = body.querySelector('#f-name').value.trim();
        if (!name) { toast('Vui lòng nhập họ và tên'); return; }
        const fatherId = Number(body.querySelector('#f-father').value) || 0;
        const motherId = Number(body.querySelector('#f-mother').value) || 0;
        if (Family.wouldCreateCycle(members, m.id, fatherId) || Family.wouldCreateCycle(members, m.id, motherId)) {
          toast('Quan hệ cha/mẹ tạo vòng lặp không hợp lệ!'); return;
        }
        m.name = name;
        m.gender = body.querySelector('#f-gender').value;
        m.side = body.querySelector('#f-side').value;
        m.alive = body.querySelector('#f-alive').checked;
        if (existing) {
          const byId = (id) => ctx.state.members.find(x => x.id === id);
          if (existing.fatherId && existing.fatherId !== fatherId && byId(existing.fatherId)) {
            Family.blockLink(m, byId(existing.fatherId));
          }
          if (existing.motherId && existing.motherId !== motherId && byId(existing.motherId)) {
            Family.blockLink(m, byId(existing.motherId));
          }
        }
        m.fatherId = fatherId;
        m.motherId = motherId;
        m.order = Math.max(0, Number(body.querySelector('#f-order').value) || 0);
        m.birth = body.querySelector('#f-birth').value.trim();
        m.birthLunar = body.querySelector('#f-birth-lunar').value.trim();
        m.deathLunar = body.querySelector('#f-death-lunar').value.trim();
        m.gioDay = Math.min(30, Math.max(0, Number(body.querySelector('#f-gio-day').value) || 0));
        m.gioMonth = Math.min(12, Math.max(0, Number(body.querySelector('#f-gio-month').value) || 0));
        m.phapDanh = body.querySelector('#f-phapdanh').value.trim();
        m.tenHuy = body.querySelector('#f-tenhuy').value.trim();
        m.roleTitle = body.querySelector('#f-roletitle').value.trim();
        m.branch = body.querySelector('#f-branch').value.trim();
        m.hometown = body.querySelector('#f-hometown').value.trim();
        m.address = body.querySelector('#f-address').value.trim();
        m.grave = body.querySelector('#f-grave').value.trim();
        m.phone = body.querySelector('#f-phone').value.trim();
        m.job = body.querySelector('#f-job').value.trim();
        m.bio = body.querySelector('#f-bio').value.trim();

        if (pendingAvatarBase64) {
          const oldAv = m.avatar;
          const fname = `m_${m.id}_${Date.now() % 100000}.jpg`;
          await Storage.saveAvatarBase64(fname, pendingAvatarBase64);
          if (oldAv && oldAv !== fname) await Storage.deleteAvatar(oldAv);
          m.avatar = fname;
        } else if (removeAvatarFlag && m.avatar) {
          await Storage.deleteAvatar(m.avatar);
          m.avatar = '';
        }

        if (existing) {
          const idx = ctx.state.members.findIndex(x => x.id === existing.id);
          if (idx >= 0) ctx.state.members[idx] = m;
        } else {
          ctx.state.members.push(m);
        }

        if (!existing && quickPreset) {
          const anchor = ctx.state.members.find(x => x.id === quickPreset.anchor.id);
          if (anchor) {
            if (quickPreset.relation === 'spouse') {
              Family.addSpouseLink(ctx.state.members, anchor.id, m.id, Boolean(body.querySelector('#f-new-spouse-div')?.checked));
            } else if (quickPreset.relation === 'father') {
              anchor.fatherId = m.id;
              if (anchor.motherId) Family.addSpouseLink(ctx.state.members, m.id, anchor.motherId, false);
            } else if (quickPreset.relation === 'mother') {
              anchor.motherId = m.id;
              if (anchor.fatherId) Family.addSpouseLink(ctx.state.members, anchor.fatherId, m.id, false);
            }
          }
        }

        body.querySelectorAll('[data-spouse-div-toggle]').forEach(chk => {
          Family.setDivorced(ctx.state.members, m.id, Number(chk.getAttribute('data-spouse-div-toggle')), chk.checked);
        });
        const addSpSelect = body.querySelector('#f-add-spouse');
        if (addSpSelect) {
          const chosenSpouse = Number(addSpSelect.value) || 0;
          const prevPrimary = existingSpouses[0]?.id || 0;
          if (prevPrimary && chosenSpouse !== prevPrimary) {
            const prev = ctx.state.members.find(x => x.id === prevPrimary);
            if (prev) Family.blockLink(m, prev);
            Family.removeSpouseLink(ctx.state.members, m.id, prevPrimary);
          }
          if (chosenSpouse) {
            Family.addSpouseLink(ctx.state.members, m.id, chosenSpouse, Boolean(body.querySelector('#f-add-spouse-div')?.checked));
          }
        }

        await Storage.saveMembers(ctx.state.members);
        toast(existing ? 'Đã lưu hồ sơ thành viên' : 'Đã thêm thành viên mới');
        close(); ctx.render();
        openMemberProfile(m.id, true);
      }
    });

    const curAvUrl = Storage.getAvatarDataUrl(m.avatar);
    const modal = openModal({
      icon: 'edit',
      title: existing ? `Chỉnh sửa: ${existing.name}` : 'Thêm thành viên mới',
      subtitle: 'Hồ sơ chi tiết & liên kết gia phả',
      bodyHtml: `
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">
          <div id="edit-av-preview">${avatarHtml(m, m.side, 'lg', curAvUrl)}</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            <button type="button" class="btn-pill gold" id="btn-edit-pick-av">${ICONS.image} Chọn ảnh đại diện</button>
            ${curAvUrl ? '<button type="button" class="btn-pill danger" id="btn-edit-clear-av">Gỡ ảnh</button>' : ''}
          </div>
        </div>
        <div class="form-group"><label class="form-label">Họ và tên *</label><input type="text" class="input" id="f-name" value="${esc(m.name)}" /></div>
        <div class="form-row-3">
          <div class="form-group"><label class="form-label">Giới tính</label><select class="select" id="f-gender"><option value="Nam" ${m.gender === 'Nam' ? 'selected' : ''}>Nam</option><option value="Nữ" ${m.gender === 'Nữ' ? 'selected' : ''}>Nữ</option></select></div>
          <div class="form-group"><label class="form-label">Nhánh</label><select class="select" id="f-side"><option value="noi" ${m.side === 'noi' ? 'selected' : ''}>Bên nội</option><option value="ngoai" ${m.side === 'ngoai' ? 'selected' : ''}>Bên ngoại</option><option value="both" ${m.side === 'both' ? 'selected' : ''}>Cả hai</option></select></div>
          <div class="form-group"><label class="form-label">Thứ tự con</label><input type="number" class="input" id="f-order" min="0" max="30" value="${m.order}" /></div>
        </div>
        <label class="switch-row"><span style="font-weight:700;font-size:13.5px">Còn sống</span><input type="checkbox" id="f-alive" ${m.alive ? 'checked' : ''} /></label>
        ${!existing && quickPreset?.relation === 'spouse' ? `<label class="switch-row"><span style="font-weight:700;font-size:13.5px">Đã ly dị với ${esc(quickPreset.anchor.name)}</span><input type="checkbox" id="f-new-spouse-div" /></label>` : ''}
        <div class="form-row">
          <div class="form-group"><label class="form-label">Cha</label><select class="select" id="f-father">${parentOpts(m.fatherId, 'Nam')}</select></div>
          <div class="form-group"><label class="form-label">Mẹ</label><select class="select" id="f-mother">${parentOpts(m.motherId, 'Nữ')}</select></div>
        </div>
        ${existingSpouses.length ? `
          <div class="almanac-block">
            <div class="almanac-block-title">Quan hệ Vợ / Chồng hiện tại</div>
            ${existingSpouses.map(sp => `<label class="switch-row" style="margin-bottom:6px"><span style="font-size:13px;font-weight:700">${esc(sp.name)} · <span style="color:var(--muted)">Đã ly dị</span></span><input type="checkbox" data-spouse-div-toggle="${sp.id}" ${Family.isDivorcedPair(existing, sp) ? 'checked' : ''} /></label>`).join('')}
          </div>
        ` : ''}
        ${others.length ? `
          <div class="form-group">
            <label class="form-label">Vợ/Chồng (người có sẵn)</label>
            <select class="select" id="f-add-spouse"><option value="0">— Chưa chọn —</option>${others.map(o => `<option value="${o.id}" ${existingSpouses[0] && o.id === existingSpouses[0].id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select>
            <label class="switch-row" style="margin-top:6px"><span style="font-size:12.5px">Đánh dấu quan hệ mới này là Đã ly dị</span><input type="checkbox" id="f-add-spouse-div" /></label>
          </div>
        ` : ''}
        <div class="form-row">
          <div class="form-group"><label class="form-label">Ngày sinh (DL)</label><input type="text" class="input" id="f-birth" value="${esc(m.birth)}" placeholder="dd/mm/yyyy" /></div>
          <div class="form-group"><label class="form-label">Ngày sinh (ÂL)</label><input type="text" class="input" id="f-birth-lunar" value="${esc(m.birthLunar)}" /></div>
        </div>
        <div class="form-row-3">
          <div class="form-group"><label class="form-label">Ngày mất ÂL</label><input type="text" class="input" id="f-death-lunar" value="${esc(m.deathLunar)}" /></div>
          <div class="form-group"><label class="form-label">Ngày giỗ ÂL</label><input type="number" class="input" id="f-gio-day" min="0" max="30" value="${m.gioDay}" /></div>
          <div class="form-group"><label class="form-label">Tháng giỗ ÂL</label><input type="number" class="input" id="f-gio-month" min="0" max="12" value="${m.gioMonth}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Pháp danh</label><input type="text" class="input" id="f-phapdanh" value="${esc(m.phapDanh)}" /></div>
          <div class="form-group"><label class="form-label">Tên húy / tự</label><input type="text" class="input" id="f-tenhuy" value="${esc(m.tenHuy)}" /></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Chức tước / danh hiệu</label><input type="text" class="input" id="f-roletitle" value="${esc(m.roleTitle)}" /></div>
          <div class="form-group"><label class="form-label">Chi / nhánh</label><input type="text" class="input" id="f-branch" value="${esc(m.branch)}" /></div>
        </div>
        <div class="form-group"><label class="form-label">Quê quán</label><input type="text" class="input" id="f-hometown" value="${esc(m.hometown)}" /></div>
        <div class="form-group"><label class="form-label">Nơi ở hiện tại</label><input type="text" class="input" id="f-address" value="${esc(m.address)}" /></div>
        <div class="form-group"><label class="form-label">Nơi an táng / mộ phần</label><input type="text" class="input" id="f-grave" value="${esc(m.grave)}" /></div>
        <div class="form-row">
          <div class="form-group"><label class="form-label">Điện thoại</label><input type="tel" class="input" id="f-phone" value="${esc(m.phone)}" /></div>
          <div class="form-group"><label class="form-label">Nghề nghiệp</label><input type="text" class="input" id="f-job" value="${esc(m.job)}" /></div>
        </div>
        <div class="form-group"><label class="form-label">Tiểu sử / ghi chú</label><textarea class="textarea" id="f-bio">${esc(m.bio)}</textarea></div>
      `,
      footerButtons
    });

    modal.body.querySelector('#btn-edit-pick-av')?.addEventListener('click', () => {
      const input = document.getElementById('file-avatar-pick');
      input.value = '';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          pendingAvatarBase64 = await Storage.fileToAvatarBase64(file);
          removeAvatarFlag = false;
          modal.body.querySelector('#edit-av-preview').innerHTML = avatarHtml(m, m.side, 'lg', `data:image/jpeg;base64,${pendingAvatarBase64}`);
        } catch (err) { toast('Không đọc được ảnh: ' + (err?.message || err)); }
      };
      input.click();
    });
    modal.body.querySelector('#btn-edit-clear-av')?.addEventListener('click', () => {
      pendingAvatarBase64 = null; removeAvatarFlag = true;
      modal.body.querySelector('#edit-av-preview').innerHTML = avatarHtml(m, m.side, 'lg', '');
    });
  }

  function openLinkExistingModal(anchor) {
    const others = ctx.state.members.filter(x => x.id !== anchor.id).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    if (!others.length) { toast('Chưa có thành viên khác để nối'); return; }
    openModal({
      icon: 'link',
      title: `Nối quan hệ cho ${anchor.name}`,
      subtitle: 'Chọn thành viên có sẵn trong gia phả',
      bodyHtml: `
        <div class="form-group"><label class="form-label">Thành viên cần nối</label><select class="select" id="lnk-target">${others.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select></div>
        <div class="form-group"><label class="form-label">Vai trò đối với ${esc(anchor.name)}</label><select class="select" id="lnk-role"><option value="spouse">Vợ / Chồng</option><option value="spouse_div">Vợ cũ / Chồng cũ (Đã ly dị)</option><option value="father">Cha</option><option value="mother">Mẹ</option><option value="child">Con</option></select></div>
      `,
      footerButtons: [
        { label: 'Hủy' },
        {
          label: 'Liên kết',
          variant: 'primary',
          async onClick({ close, body }) {
            const target = ctx.state.members.find(x => x.id === Number(body.querySelector('#lnk-target').value));
            const role = body.querySelector('#lnk-role').value;
            if (!target) return;
            if (role === 'spouse' || role === 'spouse_div') Family.addSpouseLink(ctx.state.members, anchor.id, target.id, role === 'spouse_div');
            else if (role === 'father') { if (Family.wouldCreateCycle(ctx.state.members, anchor.id, target.id)) { toast('Tạo vòng lặp!'); return; } anchor.fatherId = target.id; }
            else if (role === 'mother') { if (Family.wouldCreateCycle(ctx.state.members, anchor.id, target.id)) { toast('Tạo vòng lặp!'); return; } anchor.motherId = target.id; }
            else if (role === 'child') { if (Family.wouldCreateCycle(ctx.state.members, target.id, anchor.id)) { toast('Tạo vòng lặp!'); return; } if (anchor.gender === 'Nam') target.fatherId = anchor.id; else target.motherId = anchor.id; }
            await Storage.saveMembers(ctx.state.members);
            toast('Đã nối quan hệ!');
            close(); ctx.render(); openMemberProfile(anchor.id);
          }
        }
      ]
    });
  }

  function openClanEditor() {
    const c = ctx.state.clan;
    openModal({
      icon: 'edit',
      title: 'Thông tin dòng họ',
      bodyHtml: `
        <div class="form-group"><label class="form-label">Tên dòng họ</label><input type="text" class="input" id="c-title" value="${esc(c.title)}" /></div>
        <div class="form-group"><label class="form-label">Mô tả ngắn</label><input type="text" class="input" id="c-desc" value="${esc(c.desc)}" /></div>
        <div class="form-group"><label class="form-label">Quê gốc / Nguyên quán</label><input type="text" class="input" id="c-origin" value="${esc(c.origin)}" /></div>
        <div class="form-group"><label class="form-label">Nhà thờ họ / Từ đường</label><input type="text" class="input" id="c-hall" value="${esc(c.ancestralHall)}" /></div>
        <div class="form-group"><label class="form-label">Gia huấn / Tộc ước</label><textarea class="textarea" id="c-precepts">${esc(c.precepts)}</textarea></div>
      `,
      footerButtons: [
        { label: 'Hủy' },
        {
          label: 'Lưu',
          variant: 'primary',
          async onClick({ close, body }) {
            ctx.state.clan = {
              ...ctx.state.clan,
              title: body.querySelector('#c-title').value.trim() || 'Gia phả dòng họ',
              desc: body.querySelector('#c-desc').value.trim(),
              origin: body.querySelector('#c-origin').value.trim(),
              ancestralHall: body.querySelector('#c-hall').value.trim(),
              precepts: body.querySelector('#c-precepts').value.trim()
            };
            await Storage.saveClanInfo(ctx.state.clan);
            toast('Đã lưu thông tin dòng họ');
            close(); ctx.render();
          }
        }
      ]
    });
  }

  // ---- Trợ lý AI Gia Phả (Live Progress + Auto Portrait Cropping) ----------

  function openAiMenu() {
    const hasKey = Boolean(Storage.getGeminiApiKey());
    const modal = openModal({
      icon: 'sparkle',
      title: 'Trợ lý AI gia phả',
      subtitle: hasKey ? 'Gemini sẵn sàng · Tự động cắt ảnh đại diện từ giấy tờ' : 'Chưa nhập Gemini API Key',
      bodyHtml: `
        <button type="button" class="menu-card-btn" id="ai-gallery">
          <div class="modal-hdr-icon">${ICONS.image}</div>
          <div><div class="menu-card-title">Quét thông tin từ ảnh có sẵn</div><div class="menu-card-sub">Đọc CCCD, hộ chiếu, giấy khai sinh, sổ gia phả... &amp; tự cắt ảnh đại diện</div></div>
        </button>
        <button type="button" class="menu-card-btn" id="ai-camera">
          <div class="modal-hdr-icon">${ICONS.camera}</div>
          <div><div class="menu-card-title">Chụp ảnh lấy thông tin trực tiếp</div><div class="menu-card-sub">Mở máy ảnh chụp nhanh giấy tờ, căn cước, ghi chép để AI trích xuất</div></div>
        </button>
        <button type="button" class="menu-card-btn" id="ai-text">
          <div class="modal-hdr-icon">${ICONS.notes}</div>
          <div><div class="menu-card-title">Trích xuất từ đoạn văn bản</div><div class="menu-card-sub">Dán tin nhắn hoặc danh sách thành viên để AI nhập hộ</div></div>
        </button>
        <button type="button" class="menu-card-btn" id="ai-chat">
          <div class="modal-hdr-icon">${ICONS.sparkle}</div>
          <div><div class="menu-card-title">Hỏi đáp AI về gia phả</div><div class="menu-card-sub">Hỏi xưng hô, tổng hợp ngày giỗ, văn khấn gia tiên</div></div>
        </button>
        <button type="button" class="menu-card-btn" id="ai-key">
          <div class="modal-hdr-icon">${ICONS.edit}</div>
          <div><div class="menu-card-title">Cài đặt Gemini API Key</div><div class="menu-card-sub">${hasKey ? 'Đã lưu khóa cục bộ trên máy này (chạm để đổi)' : 'Nhập khóa từ Google AI Studio'}</div></div>
        </button>
      `
    });
    const reqKey = (cb) => {
      if (!Storage.getGeminiApiKey()) { modal.close(); openGeminiKeyModal(() => openAiMenu()); }
      else { modal.close(); cb(); }
    };
    modal.body.querySelector('#ai-gallery').addEventListener('click', () => reqKey(() => triggerAiImagePick('file-ai-gallery')));
    modal.body.querySelector('#ai-camera').addEventListener('click', () => reqKey(() => triggerAiImagePick('file-ai-camera')));
    modal.body.querySelector('#ai-text').addEventListener('click', () => reqKey(openAiTextExtract));
    modal.body.querySelector('#ai-chat').addEventListener('click', () => reqKey(openAiChatModal));
    modal.body.querySelector('#ai-key').addEventListener('click', () => { modal.close(); openGeminiKeyModal(); });
  }

  function openGeminiKeyModal(onSaved = null) {
    openModal({
      icon: 'sparkle',
      title: 'Cài đặt Gemini API Key',
      subtitle: 'Lưu cục bộ trên thiết bị, không xuất vào file backup',
      bodyHtml: `<div class="form-group"><label class="form-label">Gemini API Key</label><input type="password" class="input" id="g-key" value="${esc(Storage.getGeminiApiKey())}" placeholder="AIzaSy..." autocomplete="off" /></div>`,
      footerButtons: [
        { label: 'Hủy' },
        {
          label: 'Lưu khóa',
          variant: 'primary',
          onClick({ close, body }) {
            Storage.setGeminiApiKey(body.querySelector('#g-key').value);
            toast('Đã lưu Gemini API Key!');
            close(); if (onSaved) onSaved();
          }
        }
      ]
    });
  }

  function triggerAiImagePick(inputId) {
    const input = document.getElementById(inputId);
    input.value = '';
    input.onchange = () => { const f = input.files?.[0]; if (f) runAiImageScan(f); };
    input.click();
  }

  async function runAiImageScan(file) {
    const modal = openModal({
      icon: 'sparkle',
      title: 'AI đang phân tích hình ảnh',
      subtitle: 'Trích xuất thông tin & tự động cắt ảnh đại diện',
      closeOnBackdrop: false,
      bodyHtml: `
        <div id="ai-preview-wrap" style="margin-bottom:10px"></div>
        <div id="ai-status-row" style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:13.5px"><span class="spinner"></span><span id="ai-status-text">Đang chuẩn bị ảnh…</span></div>
        <div class="ai-log-box" id="ai-log"></div>
        <div id="ai-portraits-section" class="hidden" style="margin-top:12px">
          <div class="almanac-block-title">Ảnh đại diện cắt từ giấy tờ</div>
          <div class="ai-portraits-strip" id="ai-portraits-strip"></div>
          <label class="switch-row" style="margin-top:8px"><span style="font-size:13px;font-weight:700">Cập nhật ảnh đại diện này vào hồ sơ</span><input type="checkbox" id="ai-apply-avatars" checked /></label>
        </div>
        <div id="ai-summary-list" style="margin-top:10px"></div>
      `
    });
    const logEl = modal.body.querySelector('#ai-log');
    const statusText = modal.body.querySelector('#ai-status-text');
    const statusRow = modal.body.querySelector('#ai-status-row');
    const addLog = (msg) => {
      statusText.textContent = msg;
      const line = document.createElement('div');
      line.className = 'ai-log-line';
      line.textContent = `• ${msg}`;
      logEl.appendChild(line);
      logEl.scrollTop = logEl.scrollHeight;
    };
    try {
      const prepared = await Gemini.prepareScanImage(file);
      modal.body.querySelector('#ai-preview-wrap').innerHTML = `<img src="${prepared.dataUrl}" class="ai-thumb" alt="Ảnh đang quét" />`;
      addLog(`Đã tối ưu ảnh (${prepared.width}×${prepared.height}px)`);
      const raw = await Gemini.generate({ prompt: Gemini.EXTRACT_IMAGE_PROMPT, imageBase64: prepared.base64, jsonMode: true, onStatus: addLog });
      addLog('Đang phân tích hồ sơ & vùng khuôn mặt…');
      const extracted = Gemini.parseExtractedJson(raw);
      if (!extracted.length) throw new Error('Không tìm thấy thông tin thành viên trong ảnh');

      const croppedByIndex = new Map();
      extracted.forEach((item, idx) => {
        if (item.portraitBox) {
          const crop = Storage.cropPortraitFromBox(prepared.canvas, item.portraitBox);
          if (crop) croppedByIndex.set(idx, crop);
        }
      });

      statusRow.innerHTML = `<span style="color:var(--green);font-weight:800">✓ Đã nhận diện ${extracted.length} hồ sơ${croppedByIndex.size ? ` & ${croppedByIndex.size} ảnh đại diện` : ''}</span>`;
      addLog('Hoàn tất! Kiểm tra bên dưới rồi bấm Nhập vào gia phả.');

      if (croppedByIndex.size > 0) {
        modal.body.querySelector('#ai-portraits-section').classList.remove('hidden');
        modal.body.querySelector('#ai-portraits-strip').innerHTML = [...croppedByIndex.entries()].map(([idx, crop]) => `
          <div class="ai-portrait-item"><img src="${crop.dataUrl}" alt="${esc(extracted[idx].name)}" /><span>${esc(extracted[idx].name)}</span></div>
        `).join('');
      }
      modal.body.querySelector('#ai-summary-list').innerHTML = extracted.map(it => `
        <div class="almanac-block" style="margin-bottom:6px">
          <div style="font-weight:800;font-size:14px">${esc(it.name)} <span class="badge-pill">${esc(it.gender)}</span></div>
          <div style="font-size:12px;color:var(--text-secondary);margin-top:3px">${esc([it.birth && `Sinh: ${it.birth}`, it.hometown && `Quê: ${it.hometown}`, it.address && `Nơi ở: ${it.address}`].filter(Boolean).join(' · ') || 'Hồ sơ mới')}</div>
        </div>
      `).join('');

      const footer = document.createElement('div');
      footer.className = 'modal-footer';
      footer.innerHTML = `<button type="button" class="btn-pill" id="ai-c">Hủy</button><button type="button" class="btn-pill primary" id="ai-ok">Nhập vào gia phả (${extracted.length})</button>`;
      modal.dialog.appendChild(footer);
      footer.querySelector('#ai-c').addEventListener('click', () => modal.close());
      footer.querySelector('#ai-ok').addEventListener('click', () => {
        const applyAv = Boolean(modal.body.querySelector('#ai-apply-avatars')?.checked);
        modal.close();
        processExtractedWithDuplicateCheck(extracted, applyAv ? croppedByIndex : new Map());
      });
    } catch (err) {
      statusRow.innerHTML = `<span style="color:var(--crimson);font-weight:800">✕ Lỗi: ${esc(err?.message || err)}</span>`;
      const footer = document.createElement('div');
      footer.className = 'modal-footer';
      footer.innerHTML = `<button type="button" class="btn-pill primary" id="ai-retry">Thử quét lại</button>`;
      modal.dialog.appendChild(footer);
      footer.querySelector('#ai-retry').addEventListener('click', () => { modal.close(); runAiImageScan(file); });
    }
  }

  function openAiTextExtract() {
    openModal({
      icon: 'notes',
      title: 'Trích xuất gia phả từ văn bản',
      bodyHtml: `<textarea class="textarea" id="ai-paste" style="min-height:140px" placeholder="Dán danh sách hoặc ghi chép thành viên..."></textarea>`,
      footerButtons: [
        { label: 'Hủy' },
        {
          label: 'Phân tích AI',
          variant: 'primary',
          async onClick({ close, body }) {
            const txt = body.querySelector('#ai-paste').value.trim();
            if (!txt) { toast('Vui lòng nhập văn bản'); return; }
            close();
            const prog = openModal({ icon: 'sparkle', title: 'AI đang phân tích', bodyHtml: '<div style="display:flex;align-items:center;gap:8px"><span class="spinner"></span><span>Đang trích xuất…</span></div>' });
            try {
              const raw = await Gemini.generate({ prompt: `${Gemini.EXTRACT_TEXT_PROMPT}\n\n${txt}`, jsonMode: true });
              const extracted = Gemini.parseExtractedJson(raw);
              prog.close();
              if (!extracted.length) { toast('Không tìm thấy thành viên nào'); return; }
              processExtractedWithDuplicateCheck(extracted, new Map());
            } catch (e) { prog.close(); toast('Lỗi AI: ' + (e?.message || e)); }
          }
        }
      ]
    });
  }

  function processExtractedWithDuplicateCheck(extracted, croppedByIndex) {
    const decisions = new Map();
    const dups = [];
    extracted.forEach((item, idx) => {
      const match = ctx.state.members.find(m => m.name.trim().toLowerCase() === item.name.trim().toLowerCase());
      if (match) dups.push({ idx, item, match });
      else decisions.set(idx, 0);
    });
    const ask = (pos) => {
      if (pos >= dups.length) { finalizeExtracted(extracted, decisions, croppedByIndex); return; }
      const { idx, item, match } = dups[pos];
      openModal({
        icon: 'users',
        title: 'Phát hiện trùng họ tên',
        subtitle: `${pos + 1}/${dups.length}: ${item.name}`,
        closeOnBackdrop: false,
        bodyHtml: `<div style="font-size:13.5px">Đã có hồ sơ <strong>${esc(match.name)}</strong> (${esc(Family.memberYearsText(match))}). Đây có phải <strong>cùng 1 người</strong> không?</div>`,
        footerButtons: [
          { label: 'Người khác (Thêm mới)', onClick({ close }) { decisions.set(idx, 0); close(); ask(pos + 1); } },
          { label: 'Đúng, gộp hồ sơ', variant: 'primary', onClick({ close }) { decisions.set(idx, match.id); close(); ask(pos + 1); } }
        ]
      });
    };
    ask(0);
  }

  async function finalizeExtracted(extracted, decisions, croppedByIndex) {
    const resolved = new Map();
    let added = 0, merged = 0, avCount = 0;
    for (let i = 0; i < extracted.length; i++) {
      const it = extracted[i];
      const mid = decisions.get(i) || 0;
      let target = mid ? ctx.state.members.find(m => m.id === mid) : null;
      if (target) {
        if (!target.birth && it.birth) target.birth = it.birth;
        if (!target.hometown && it.hometown) target.hometown = Family.titleCase(it.hometown);
        if (!target.address && it.address) target.address = Family.titleCase(it.address);
        if (!target.grave && it.grave) target.grave = Family.titleCase(it.grave);
        if (!target.phapDanh && it.phapDanh) target.phapDanh = it.phapDanh;
        if (!target.gioDay && it.gioDay) target.gioDay = it.gioDay;
        if (!target.gioMonth && it.gioMonth) target.gioMonth = it.gioMonth;
        if (!it.alive) target.alive = false;
        merged++;
      } else {
        target = Family.titleCaseMemberFields(Family.normalizeMember({ id: Date.now() + i, ...it }));
        ctx.state.members.push(target);
        added++;
      }
      const crop = croppedByIndex.get(i);
      if (crop?.base64) {
        const old = target.avatar;
        const fname = `m_${target.id}_${(Date.now() + i) % 100000}.jpg`;
        await Storage.saveAvatarBase64(fname, crop.base64);
        if (old && old !== fname) await Storage.deleteAvatar(old);
        target.avatar = fname;
        avCount++;
      }
      resolved.set(i, target);
    }
    const byName = (nm) => nm ? ctx.state.members.find(m => m.name.trim().toLowerCase() === nm.trim().toLowerCase()) : null;
    for (let i = 0; i < extracted.length; i++) {
      const it = extracted[i];
      const target = resolved.get(i);
      if (!target) continue;
      const f = byName(it.fatherName);
      if (f && f.id !== target.id && !Family.wouldCreateCycle(ctx.state.members, target.id, f.id)) target.fatherId = f.id;
      const mo = byName(it.motherName);
      if (mo && mo.id !== target.id && !Family.wouldCreateCycle(ctx.state.members, target.id, mo.id)) target.motherId = mo.id;
      const sp = byName(it.spouseName);
      if (sp && sp.id !== target.id) Family.addSpouseLink(ctx.state.members, target.id, sp.id, Boolean(it.divorced));
    }
    await Storage.saveMembers(ctx.state.members);
    toast(`Hoàn tất: thêm ${added}, gộp ${merged}${avCount ? `, cập nhật ${avCount} ảnh đại diện` : ''}!`);
    ctx.render();
  }

  function openAiChatModal() {
    const history = [];
    const summary = ctx.state.members.slice(0, 120).map(m => `- ${m.name} (${m.gender}, ${m.alive ? 'sống' : 'mất'}${m.birth ? ', ' + m.birth : ''}${m.gioDay ? `, giỗ ${m.gioDay}/${m.gioMonth} ÂL` : ''})`).join('\n');
    const sys = `Bạn là Trợ lý AI Gia Phả & Lịch Vạn Niên Việt Nam. Trả lời ngắn gọn, lễ phép.\nDữ liệu gia phả (${ctx.state.clan.title}):\n${summary}`;
    const modal = openModal({
      icon: 'sparkle',
      title: 'Hỏi đáp AI Gia Phả',
      bodyHtml: `<div id="chat-log" style="max-height:46dvh;overflow-y:auto;margin-bottom:10px"><div class="almanac-block" style="font-size:13px;color:var(--text-secondary)">Xin chào! Bạn muốn hỏi gì về gia phả, xưng hô hay ngày giỗ?</div></div><div style="display:flex;gap:8px"><input type="text" class="input" id="chat-in" placeholder="Nhập câu hỏi..." /><button type="button" class="btn-pill primary" id="chat-send">Gửi</button></div>`
    });
    const send = async () => {
      const inp = modal.body.querySelector('#chat-in');
      const q = inp.value.trim();
      if (!q) return;
      inp.value = '';
      const log = modal.body.querySelector('#chat-log');
      log.innerHTML += `<div class="almanac-block" style="background:var(--soft-gold);font-size:13px"><strong>Bạn:</strong> ${esc(q)}</div>`;
      const p = document.createElement('div');
      p.className = 'almanac-block';
      p.innerHTML = '<div style="display:flex;align-items:center;gap:8px;font-size:13px"><span class="spinner"></span> Đang suy nghĩ…</div>';
      log.appendChild(p); log.scrollTop = log.scrollHeight;
      try {
        const ans = await Gemini.generate({ systemInstruction: sys, history, prompt: q });
        history.push({ role: 'user', text: q }, { role: 'model', text: ans });
        p.innerHTML = `<div style="font-size:13px;white-space:pre-wrap"><strong>AI:</strong> ${esc(ans)}</div>`;
      } catch (e) { p.innerHTML = `<div style="font-size:13px;color:var(--crimson)">Lỗi: ${esc(e?.message || e)}</div>`; }
      log.scrollTop = log.scrollHeight;
    };
    modal.body.querySelector('#chat-send').addEventListener('click', send);
    modal.body.querySelector('#chat-in').addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
  }

  return { renderGenealogyScreen, cleanupTree, openMemberProfile };
}
