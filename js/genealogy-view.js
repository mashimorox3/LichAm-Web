/**
 * Full Professional Genealogy (Gia Phả) UI Controller:
 * - List view (Tất cả / Bên nội / Bên ngoại + collapsible Đời sections + circular portraits)
 * - Interactive Family Tree (Bên nội / Bên ngoại + pinch/zoom/pan + Soi nhánh)
 * - Member Profile modal (exact sibling labels, per-parent child numbering, static Đã ly dị pill, Vợ cũ/Chồng cũ)
 * - Member Edit modal (avatar crop upload, multi-spouse & divorce switches, Xóa hồ sơ safely inside Edit)
 * - Kinship Lookup (Tra cứu xưng hô — full v1.5.1 in-law accuracy)
 * - Trợ lý AI Gia Phả (Live progress box + auto portraitBox face cropping + duplicate-name confirmation)
 * - Excel & Printable PDF Export
 */
import * as Family from './family.js';
import * as Kinship from './kinship.js';
import * as Storage from './storage.js';
import * as Gemini from './gemini.js';
import * as Export from './export.js';
import * as Tree from './tree.js';
import { ICONS, esc, openModal, toast, avatarHtml } from './ui.js';

export function createGenealogyController(ctx) {
  let subView = 'list'; // 'list' | 'tree'
  let listSideTab = 'all'; // 'all' | 'noi' | 'ngoai'
  let treeSideTab = 'noi'; // 'noi' | 'ngoai' (no 'all' on tree)
  let searchQuery = '';
  let selectedBranch = '';
  let focusMemberId = 0;
  const collapsedGens = new Set();
  let activeTreeController = null;

  function cleanupTree() {
    if (activeTreeController) {
      activeTreeController.destroy();
      activeTreeController = null;
    }
  }

  function renderGenealogyTab(container) {
    cleanupTree();
    const { members, clan } = ctx.state;
    const sides = Family.computeSides(members, clan.selfId);
    const gens = Family.generations(members);
    const maxGen = Math.max(0, ...[...gens.values()]);
    const gioCount = members.filter(m => m.gioDay > 0 && m.gioMonth > 0).length;
    const branches = Family.allBranches(members);

    container.innerHTML = `
      <section class="clan-banner">
        <div class="clan-banner-top">
          <div style="min-width:0;flex:1">
            <h1 class="clan-title">${esc(clan.title || 'Gia phả dòng họ')}</h1>
            ${clan.desc ? `<div class="clan-sub">${esc(clan.desc)}</div>` : ''}
            ${clan.origin ? `<div class="clan-sub">Nguyên quán: ${esc(clan.origin)}</div>` : ''}
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0">
            <button type="button" class="icon-btn-hero" id="btn-edit-clan" title="Thông tin dòng họ">${ICONS.edit}</button>
            <button type="button" class="icon-btn-hero" id="btn-gen-menu" title="Menu">${ICONS.menu}</button>
          </div>
        </div>
        <div class="clan-stats-bar">
          <div style="font-size:12px;color:var(--hero-sub);font-weight:700">
            ${members.length} thành viên · ${maxGen} đời · ${gioCount} ngày giỗ
          </div>
          <div class="clan-actions-row">
            <button type="button" class="chip-hero-btn" id="btn-kinship">${ICONS.users} Xưng hô</button>
            <button type="button" class="chip-hero-btn" id="btn-ai">${ICONS.sparkle} AI</button>
            <button type="button" class="chip-hero-btn" id="btn-excel">${ICONS.download} Excel</button>
            <button type="button" class="chip-hero-btn" id="btn-pdf">${ICONS.notes} PDF</button>
          </div>
        </div>
      </section>

      ${members.length === 0 ? `
        <div class="empty-state">
          <div style="font-size:34px">🌳</div>
          <h3>Chưa có dữ liệu gia phả trên máy này</h3>
          <p>Dữ liệu được lưu riêng tư hoàn toàn trên thiết bị của bạn. Bạn có thể nhập ngay file sao lưu <code>.json</code> từ điện thoại Android hoặc bắt đầu tạo thành viên mới.</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
            <button type="button" class="btn-pill primary" id="btn-empty-restore">${ICONS.upload} Nhập file sao lưu .json</button>
            <button type="button" class="btn-pill gold" id="btn-empty-add">+ Thêm thành viên đầu tiên</button>
          </div>
        </div>
      ` : `
        <div class="seg-tabs">
          <button type="button" class="seg-tab ${subView === 'list' ? 'active' : ''}" data-sub="list">${ICONS.list} Danh sách</button>
          <button type="button" class="seg-tab ${subView === 'tree' ? 'active' : ''}" data-sub="tree">${ICONS.tree} Sơ đồ cây</button>
        </div>

        <div id="gen-content"></div>
      `}

      <button type="button" class="fab" id="btn-fab-add" aria-label="Thêm thành viên">+</button>
    `;

    container.querySelector('#btn-edit-clan')?.addEventListener('click', openClanEditor);
    container.querySelector('#btn-gen-menu')?.addEventListener('click', () => ctx.calendar.openMainMenu());
    container.querySelector('#btn-kinship')?.addEventListener('click', openKinshipLookup);
    container.querySelector('#btn-ai')?.addEventListener('click', openAiMenu);
    container.querySelector('#btn-excel')?.addEventListener('click', () => {
      Export.exportExcel(ctx.state);
      toast('Đã xuất file Excel (.xls) 3 trang!');
    });
    container.querySelector('#btn-pdf')?.addEventListener('click', () => {
      const dark = false;
      const treeData = Tree.buildTreeSvg({
        members: ctx.state.members,
        clan: ctx.state.clan,
        sideTab: treeSideTab,
        dark,
        focusId: 0
      });
      Export.openPrintableReport(ctx.state, treeData.svg);
    });
    container.querySelector('#btn-fab-add')?.addEventListener('click', () => openMemberEditor(null));
    container.querySelector('#btn-empty-restore')?.addEventListener('click', () => ctx.triggerRestoreBackup());
    container.querySelector('#btn-empty-add')?.addEventListener('click', () => openMemberEditor(null));

    container.querySelectorAll('.seg-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        subView = btn.getAttribute('data-sub');
        renderGenealogyTab(container);
      });
    });

    const content = container.querySelector('#gen-content');
    if (content) {
      if (subView === 'list') renderListView(content, sides, gens, branches);
      else renderTreeView(content);
    }
  }

  function renderListView(host, sides, gens, branches) {
    const { members, clan } = ctx.state;
    let visible = Family.filterBySide(members, sides, listSideTab);

    if (selectedBranch) {
      visible = visible.filter(m => m.branch === selectedBranch);
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      visible = visible.filter(m =>
        m.name.toLowerCase().includes(q) ||
        m.tenHuy.toLowerCase().includes(q) ||
        m.phapDanh.toLowerCase().includes(q) ||
        m.hometown.toLowerCase().includes(q) ||
        m.bio.toLowerCase().includes(q)
      );
    }

    // Group by generation
    const byGen = new Map();
    for (const m of visible) {
      const g = gens.get(m.id) || 1;
      if (!byGen.has(g)) byGen.set(g, []);
      byGen.get(g).push(m);
    }
    const sortedGens = [...byGen.keys()].sort((a, b) => a - b);

    let groupsHtml = '';
    for (const g of sortedGens) {
      const list = byGen.get(g);
      list.sort((a, b) => {
        const oa = a.order > 0 ? a.order : 9999;
        const ob = b.order > 0 ? b.order : 9999;
        if (oa !== ob) return oa - ob;
        return a.name.localeCompare(b.name, 'vi');
      });
      const isCol = collapsedGens.has(g);
      groupsHtml += `
        <div class="gen-group ${isCol ? 'collapsed' : ''}" data-gen="${g}">
          <button type="button" class="gen-header" data-toggle-gen="${g}">
            <span class="gen-header-left">
              <span class="gen-chevron">${ICONS.chevronDown}</span>
              <span>ĐỜI ${g}</span>
            </span>
            <span class="badge-pill gold">${list.length} thành viên</span>
          </button>
          <div class="gen-body">
            ${list.map(m => renderMemberCard(m, sides.get(m.id) || m.side)).join('')}
          </div>
        </div>
      `;
    }

    host.innerHTML = `
      <div class="side-tabs">
        <button type="button" class="side-tab ${listSideTab === 'all' ? 'active' : ''}" data-side="all">Tất cả</button>
        <button type="button" class="side-tab ${listSideTab === 'noi' ? 'active' : ''}" data-side="noi">Bên nội</button>
        <button type="button" class="side-tab ${listSideTab === 'ngoai' ? 'active' : ''}" data-side="ngoai">Bên ngoại</button>
      </div>

      <div class="search-row">
        <input type="search" class="input" id="gen-search" value="${esc(searchQuery)}" placeholder="Tìm tên, pháp danh, quê quán..." />
        ${branches.length ? `
          <select class="select" id="gen-branch" style="max-width:130px">
            <option value="">Tất cả chi</option>
            ${branches.map(b => `<option value="${esc(b)}" ${b === selectedBranch ? 'selected' : ''}>${esc(b)}</option>`).join('')}
          </select>
        ` : ''}
      </div>

      ${groupsHtml || '<div class="card" style="text-align:center;color:var(--muted);padding:20px">Không tìm thấy thành viên phù hợp.</div>'}
      <div class="list-spacer-fab"></div>
    `;

    host.querySelectorAll('.side-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        listSideTab = btn.getAttribute('data-side');
        renderListView(host, sides, gens, branches);
      });
    });

    const searchInput = host.querySelector('#gen-search');
    searchInput?.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      const pos = searchInput.selectionStart;
      renderListView(host, sides, gens, branches);
      const next = host.querySelector('#gen-search');
      if (next) {
        next.focus();
        try { next.setSelectionRange(pos, pos); } catch { /* ignore */ }
      }
    });

    host.querySelector('#gen-branch')?.addEventListener('change', (e) => {
      selectedBranch = e.target.value;
      renderListView(host, sides, gens, branches);
    });

    host.querySelectorAll('[data-toggle-gen]').forEach(btn => {
      btn.addEventListener('click', () => {
        const g = Number(btn.getAttribute('data-toggle-gen'));
        if (collapsedGens.has(g)) collapsedGens.delete(g);
        else collapsedGens.add(g);
        btn.closest('.gen-group')?.classList.toggle('collapsed');
      });
    });

    host.querySelectorAll('[data-member-card]').forEach(card => {
      card.addEventListener('click', () => {
        const id = Number(card.getAttribute('data-member-card'));
        openMemberProfile(id);
      });
    });
  }

  function renderMemberCard(m, side) {
    const role = Kinship.shortRole(ctx.state.members, ctx.state.clan.selfId, m);
    const avUrl = Storage.getAvatarDataUrl(m.avatar);
    const sideLabel = side === 'ngoai' ? 'Ngoại' : (side === 'both' ? 'Cả hai' : 'Nội');
    const sideBadgeCls = side === 'ngoai' ? 'jade' : (side === 'both' ? 'purple' : 'red');

    return `
      <div class="member-card side-${side}" data-member-card="${m.id}">
        ${avatarHtml(m, side, '', avUrl)}
        <div class="member-info">
          <div class="member-name-row">
            <span class="member-name">${esc(m.name)}</span>
            ${role ? `<span class="badge-pill gold">${esc(role)}</span>` : ''}
          </div>
          <div class="member-meta">
            ${m.gender === 'Nam' ? '♂' : '♀'} ${esc(Family.memberYearsText(m))}${m.gioDay && m.gioMonth ? ` · Giỗ ${m.gioDay}/${m.gioMonth} ÂL` : ''}
          </div>
          <div class="member-tags">
            <span class="badge-pill ${sideBadgeCls}">${sideLabel}</span>
            ${!m.alive ? '<span class="badge-pill">Đã khuất</span>' : ''}
            ${m.branch ? `<span class="badge-pill">${esc(m.branch)}</span>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  function renderTreeView(host) {
    cleanupTree();
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    const treeData = Tree.buildTreeSvg({
      members: ctx.state.members,
      clan: ctx.state.clan,
      sideTab: treeSideTab,
      dark,
      focusId: focusMemberId
    });
    const focusMember = focusMemberId ? ctx.state.members.find(m => m.id === focusMemberId) : null;

    host.innerHTML = `
      <div class="side-tabs">
        <button type="button" class="side-tab ${treeSideTab === 'noi' ? 'active' : ''}" data-side="noi">Bên nội</button>
        <button type="button" class="side-tab ${treeSideTab === 'ngoai' ? 'active' : ''}" data-side="ngoai">Bên ngoại</button>
      </div>

      <div class="tree-shell">
        ${focusMember ? `
          <div class="focus-banner">
            <span>Đang soi nhánh: ${esc(focusMember.name)}</span>
            <button type="button" class="btn-pill btn-accent-sm" id="btn-clear-focus">Xem đủ</button>
          </div>
        ` : ''}
        <div class="tree-controls">
          <button type="button" class="tree-ctrl-btn" id="btn-zoom-in" aria-label="Phóng to">+</button>
          <button type="button" class="tree-ctrl-btn" id="btn-zoom-fit" aria-label="Vừa khung">⊡</button>
          <button type="button" class="tree-ctrl-btn" id="btn-zoom-out" aria-label="Thu nhỏ">−</button>
        </div>
        <div class="tree-viewport" id="tree-viewport">
          <div class="tree-stage" id="tree-stage">
            ${treeData.count ? treeData.svg : '<div style="padding:36px;text-align:center;color:var(--muted)">Chưa có thành viên ở nhánh này.</div>'}
          </div>
        </div>
      </div>
    `;

    host.querySelectorAll('.side-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        treeSideTab = btn.getAttribute('data-side');
        renderTreeView(host);
      });
    });

    host.querySelector('#btn-clear-focus')?.addEventListener('click', () => {
      focusMemberId = 0;
      renderTreeView(host);
    });

    if (treeData.count) {
      const vp = host.querySelector('#tree-viewport');
      const stage = host.querySelector('#tree-stage');
      activeTreeController = Tree.attachPanZoom(vp, stage, treeData.width, treeData.height, (memberId) => {
        openMemberProfile(memberId);
      });
      host.querySelector('#btn-zoom-in')?.addEventListener('click', () => activeTreeController?.zoomIn());
      host.querySelector('#btn-zoom-out')?.addEventListener('click', () => activeTreeController?.zoomOut());
      host.querySelector('#btn-zoom-fit')?.addEventListener('click', () => activeTreeController?.fit());
    }
  }

  // ---- Member Profile Modal ------------------------------------------------

  function openMemberProfile(memberId) {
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

    // Build family relationships rows
    const relRows = [];
    if (m.fatherId && map.has(m.fatherId)) {
      relRows.push({ role: 'Cha', target: map.get(m.fatherId) });
    }
    if (m.motherId && map.has(m.motherId)) {
      relRows.push({ role: 'Mẹ', target: map.get(m.motherId) });
    }

    const spouses = Family.allSpousesOf(members, m);
    for (const sp of spouses) {
      const div = Family.isDivorcedPair(m, sp);
      const roleLbl = (sp.gender === 'Nữ' ? 'Vợ' : 'Chồng') + (div ? ' cũ' : '');
      relRows.push({
        role: roleLbl,
        target: sp,
        staticPill: div ? 'Đã ly dị' : ''
      });
    }

    const siblings = Family.siblingsOf(members, m);
    for (const sib of siblings) {
      relRows.push({ role: Kinship.siblingLabel(m, sib), target: sib });
    }

    const children = Family.childrenOf(members, m.id);
    const hasMultiSpouses = spouses.length > 1;
    children.forEach((ch, idx) => {
      let sub = '';
      if (hasMultiSpouses) {
        const otherId = ch.fatherId === m.id ? ch.motherId : ch.fatherId;
        const otherParent = otherId ? map.get(otherId) : null;
        if (otherParent) {
          sub = (otherParent.gender === 'Nữ' ? 'Mẹ: ' : 'Cha: ') + otherParent.name;
        }
      }
      relRows.push({
        role: `Con thứ ${idx + 1}`,
        target: ch,
        sub
      });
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

        ${details.length ? `
          <div class="almanac-block">
            ${details.map(line => `<div style="font-size:13px;margin-bottom:4px">• ${esc(line)}</div>`).join('')}
          </div>
        ` : ''}

        <div class="almanac-block">
          <div class="almanac-block-title">${ICONS.users} Mối quan hệ gia đình (chạm để mở hồ sơ)</div>
          ${relRows.length ? relRows.map(r => `
            <div class="rel-row" data-jump-member="${r.target.id}">
              <div class="rel-role">${esc(r.role)}</div>
              <div class="rel-name">
                <div>${esc(r.target.name)}</div>
                ${r.sub ? `<div class="rel-sub">${esc(r.sub)}</div>` : ''}
              </div>
              ${r.staticPill ? `<span class="badge-pill red">${esc(r.staticPill)}</span>` : ''}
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
        {
          label: 'Chỉnh sửa',
          variant: 'primary',
          onClick({ close }) {
            close();
            openMemberEditor(m);
          }
        }
      ]
    });

    modal.body.querySelector('#prof-avatar-tap')?.addEventListener('click', () => {
      pickAvatarForMember(m, () => {
        modal.close();
        ctx.render();
        openMemberProfile(m.id);
      });
    });

    modal.body.querySelectorAll('[data-jump-member]').forEach(row => {
      row.addEventListener('click', () => {
        const id = Number(row.getAttribute('data-jump-member'));
        modal.close();
        openMemberProfile(id);
      });
    });

    modal.body.querySelectorAll('[data-quick]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const act = btn.getAttribute('data-quick');
        if (act === 'set-self') {
          ctx.state.clan.selfId = m.id;
          await Storage.saveClanInfo(ctx.state.clan);
          toast(`Đã đặt "${m.name}" làm góc nhìn "Tôi"`);
          modal.close();
          ctx.render();
          openMemberProfile(m.id);
        } else if (act === 'focus-tree') {
          focusMemberId = m.id;
          treeSideTab = side === 'ngoai' ? 'ngoai' : 'noi';
          subView = 'tree';
          modal.close();
          ctx.render();
        } else if (act === 'link-existing') {
          modal.close();
          openLinkExistingModal(m);
        } else {
          modal.close();
          openMemberEditor(null, { relation: act, anchor: m });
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
      } catch (err) {
        toast('Không đọc được ảnh: ' + (err?.message || err));
      }
    };
    input.click();
  }

  // ---- Member Add / Edit Modal (with Xóa hồ sơ safely inside!) -------------

  function openMemberEditor(existing = null, quickPreset = null) {
    const members = ctx.state.members;
    const m = existing ? Family.normalizeMember(existing) : Family.normalizeMember({
      id: Date.now(),
      side: quickPreset?.anchor ? quickPreset.anchor.side : 'noi'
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
      } else if (quickPreset.relation === 'father') {
        m.gender = 'Nam';
      } else if (quickPreset.relation === 'mother') {
        m.gender = 'Nữ';
      }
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
            bodyHtml: `<div style="font-size:13.5px">Bạn có chắc muốn xóa hồ sơ <strong>${esc(existing.name)}</strong> khỏi gia phả không? Các liên kết cha/mẹ/vợ/chồng tới người này cũng sẽ được gỡ sạch.</div>`,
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
                    if (o.spouseId === existing.id) {
                      o.spouseId = o.extraSpouseIds.length ? o.extraSpouseIds.shift() : 0;
                    }
                    o.extraSpouseIds = o.extraSpouseIds.filter(id => id !== existing.id);
                    o.divorcedSpouseIds = o.divorcedSpouseIds.filter(id => id !== existing.id);
                  }
                  if (ctx.state.clan.selfId === existing.id) {
                    ctx.state.clan.selfId = 0;
                    await Storage.saveClanInfo(ctx.state.clan);
                  }
                  await Storage.saveMembers(ctx.state.members);
                  toast(`Đã xóa hồ sơ ${existing.name}`);
                  closeConfirm();
                  close();
                  ctx.render();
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
        if (!name) {
          toast('Vui lòng nhập họ và tên');
          return;
        }
        const fatherId = Number(body.querySelector('#f-father').value) || 0;
        const motherId = Number(body.querySelector('#f-mother').value) || 0;
        if (Family.wouldCreateCycle(members, m.id, fatherId) || Family.wouldCreateCycle(members, m.id, motherId)) {
          toast('Quan hệ cha/mẹ tạo vòng lặp không hợp lệ!');
          return;
        }

        m.name = name;
        m.gender = body.querySelector('#f-gender').value;
        m.side = body.querySelector('#f-side').value;
        m.alive = body.querySelector('#f-alive').checked;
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

        // Apply quick-preset back-links
        if (!existing && quickPreset) {
          const anchor = ctx.state.members.find(x => x.id === quickPreset.anchor.id);
          if (anchor) {
            if (quickPreset.relation === 'spouse') {
              const divChecked = Boolean(body.querySelector('#f-new-spouse-div')?.checked);
              Family.addSpouseLink(ctx.state.members, anchor.id, m.id, divChecked);
            } else if (quickPreset.relation === 'father') {
              anchor.fatherId = m.id;
              if (anchor.motherId) Family.addSpouseLink(ctx.state.members, m.id, anchor.motherId, false);
            } else if (quickPreset.relation === 'mother') {
              anchor.motherId = m.id;
              if (anchor.fatherId) Family.addSpouseLink(ctx.state.members, anchor.fatherId, m.id, false);
            }
          }
        }

        // Apply spouse divorce toggles & optional new spouse addition
        body.querySelectorAll('[data-spouse-div-toggle]').forEach(chk => {
          const spId = Number(chk.getAttribute('data-spouse-div-toggle'));
          Family.setDivorced(ctx.state.members, m.id, spId, chk.checked);
        });
        const addSpSelect = body.querySelector('#f-add-spouse');
        if (addSpSelect && Number(addSpSelect.value)) {
          const spId = Number(addSpSelect.value);
          const divNew = Boolean(body.querySelector('#f-add-spouse-div')?.checked);
          Family.addSpouseLink(ctx.state.members, m.id, spId, divNew);
        }

        await Storage.saveMembers(ctx.state.members);
        toast(existing ? 'Đã lưu hồ sơ thành viên' : 'Đã thêm thành viên mới');
        close();
        ctx.render();
      }
    });

    const curAvUrl = Storage.getAvatarDataUrl(m.avatar);
    const presetTitle = !existing && quickPreset ? {
      child: `Thêm con cho ${quickPreset.anchor.name}`,
      spouse: `Thêm vợ/chồng cho ${quickPreset.anchor.name}`,
      sibling: `Thêm anh/chị/em của ${quickPreset.anchor.name}`,
      father: `Thêm Cha cho ${quickPreset.anchor.name}`,
      mother: `Thêm Mẹ cho ${quickPreset.anchor.name}`
    }[quickPreset.relation] : null;

    const modal = openModal({
      icon: 'edit',
      title: existing ? `Chỉnh sửa: ${existing.name}` : (presetTitle || 'Thêm thành viên mới'),
      subtitle: 'Hồ sơ chi tiết & liên kết gia phả',
      bodyHtml: `
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">
          <div id="edit-av-preview">${avatarHtml(m, m.side, 'lg', curAvUrl)}</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            <button type="button" class="btn-pill gold" id="btn-edit-pick-av">${ICONS.image} Chọn ảnh đại diện</button>
            ${curAvUrl ? '<button type="button" class="btn-pill danger" id="btn-edit-clear-av">Gỡ ảnh</button>' : ''}
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Họ và tên *</label>
          <input type="text" class="input" id="f-name" value="${esc(m.name)}" placeholder="Ví dụ: Phạm Văn A" />
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label">Giới tính</label>
            <select class="select" id="f-gender">
              <option value="Nam" ${m.gender === 'Nam' ? 'selected' : ''}>Nam</option>
              <option value="Nữ" ${m.gender === 'Nữ' ? 'selected' : ''}>Nữ</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Nhánh</label>
            <select class="select" id="f-side">
              <option value="noi" ${m.side === 'noi' ? 'selected' : ''}>Bên nội</option>
              <option value="ngoai" ${m.side === 'ngoai' ? 'selected' : ''}>Bên ngoại</option>
              <option value="both" ${m.side === 'both' ? 'selected' : ''}>Cả hai</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Thứ tự con</label>
            <input type="number" class="input" id="f-order" min="0" max="30" value="${m.order}" />
          </div>
        </div>

        <label class="switch-row">
          <span style="font-weight:700;font-size:13.5px">Còn sống</span>
          <input type="checkbox" id="f-alive" ${m.alive ? 'checked' : ''} />
        </label>

        ${!existing && quickPreset?.relation === 'spouse' ? `
          <label class="switch-row">
            <span style="font-weight:700;font-size:13.5px">Đã ly dị với ${esc(quickPreset.anchor.name)}</span>
            <input type="checkbox" id="f-new-spouse-div" />
          </label>
        ` : ''}

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Cha</label>
            <select class="select" id="f-father">${parentOpts(m.fatherId, 'Nam')}</select>
          </div>
          <div class="form-group">
            <label class="form-label">Mẹ</label>
            <select class="select" id="f-mother">${parentOpts(m.motherId, 'Nữ')}</select>
          </div>
        </div>

        ${existingSpouses.length ? `
          <div class="almanac-block">
            <div class="almanac-block-title">Quan hệ Vợ / Chồng hiện tại</div>
            ${existingSpouses.map(sp => `
              <label class="switch-row" style="margin-bottom:6px">
                <span style="font-size:13px;font-weight:700">${esc(sp.name)} · <span style="color:var(--muted)">Đã ly dị</span></span>
                <input type="checkbox" data-spouse-div-toggle="${sp.id}" ${Family.isDivorcedPair(existing, sp) ? 'checked' : ''} />
              </label>
            `).join('')}
          </div>
        ` : ''}

        ${others.length ? `
          <div class="form-group">
            <label class="form-label">Thêm liên kết Vợ/Chồng với người có sẵn (tùy chọn)</label>
            <select class="select" id="f-add-spouse">
              <option value="0">— Không thêm —</option>
              ${others.filter(o => !existingSpouses.some(s => s.id === o.id)).map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}
            </select>
            <label class="switch-row" style="margin-top:6px">
              <span style="font-size:12.5px">Đánh dấu quan hệ vợ/chồng mới này là Đã ly dị</span>
              <input type="checkbox" id="f-add-spouse-div" />
            </label>
          </div>
        ` : ''}

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Ngày sinh (DL)</label>
            <input type="text" class="input" id="f-birth" value="${esc(m.birth)}" placeholder="dd/mm/yyyy hoặc năm" />
          </div>
          <div class="form-group">
            <label class="form-label">Ngày sinh (ÂL)</label>
            <input type="text" class="input" id="f-birth-lunar" value="${esc(m.birthLunar)}" placeholder="dd/mm/yyyy" />
          </div>
        </div>

        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label">Ngày mất ÂL</label>
            <input type="text" class="input" id="f-death-lunar" value="${esc(m.deathLunar)}" placeholder="dd/mm/yyyy" />
          </div>
          <div class="form-group">
            <label class="form-label">Ngày giỗ (ÂL)</label>
            <input type="number" class="input" id="f-gio-day" min="0" max="30" value="${m.gioDay}" />
          </div>
          <div class="form-group">
            <label class="form-label">Tháng giỗ (ÂL)</label>
            <input type="number" class="input" id="f-gio-month" min="0" max="12" value="${m.gioMonth}" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Pháp danh</label>
            <input type="text" class="input" id="f-phapdanh" value="${esc(m.phapDanh)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Tên húy / tự</label>
            <input type="text" class="input" id="f-tenhuy" value="${esc(m.tenHuy)}" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Chức tước / danh hiệu</label>
            <input type="text" class="input" id="f-roletitle" value="${esc(m.roleTitle)}" placeholder="Trưởng tộc, Thủy tổ..." />
          </div>
          <div class="form-group">
            <label class="form-label">Chi / nhánh</label>
            <input type="text" class="input" id="f-branch" value="${esc(m.branch)}" />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Quê quán</label>
          <input type="text" class="input" id="f-hometown" value="${esc(m.hometown)}" />
        </div>
        <div class="form-group">
          <label class="form-label">Nơi ở hiện tại</label>
          <input type="text" class="input" id="f-address" value="${esc(m.address)}" />
        </div>
        <div class="form-group">
          <label class="form-label">Nơi an táng / mộ phần</label>
          <input type="text" class="input" id="f-grave" value="${esc(m.grave)}" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Điện thoại</label>
            <input type="tel" class="input" id="f-phone" value="${esc(m.phone)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Nghề nghiệp</label>
            <input type="text" class="input" id="f-job" value="${esc(m.job)}" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Tiểu sử / ghi chú</label>
          <textarea class="textarea" id="f-bio">${esc(m.bio)}</textarea>
        </div>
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
          modal.body.querySelector('#edit-av-preview').innerHTML =
            avatarHtml(m, m.side, 'lg', `data:image/jpeg;base64,${pendingAvatarBase64}`);
        } catch (err) {
          toast('Không đọc được ảnh: ' + (err?.message || err));
        }
      };
      input.click();
    });

    modal.body.querySelector('#btn-edit-clear-av')?.addEventListener('click', () => {
      pendingAvatarBase64 = null;
      removeAvatarFlag = true;
      modal.body.querySelector('#edit-av-preview').innerHTML = avatarHtml(m, m.side, 'lg', '');
    });
  }

  function openLinkExistingModal(anchor) {
    const others = ctx.state.members.filter(x => x.id !== anchor.id).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    if (!others.length) {
      toast('Chưa có thành viên khác để liên kết');
      return;
    }
    openModal({
      icon: 'link',
      title: `Nối quan hệ cho ${anchor.name}`,
      subtitle: 'Chọn một thành viên có sẵn trong gia phả',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label">Thành viên cần nối</label>
          <select class="select" id="lnk-target">
            ${others.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Người được chọn là gì của ${esc(anchor.name)}?</label>
          <select class="select" id="lnk-role">
            <option value="spouse">Vợ / Chồng</option>
            <option value="spouse_div">Vợ cũ / Chồng cũ (Đã ly dị)</option>
            <option value="father">Cha</option>
            <option value="mother">Mẹ</option>
            <option value="child">Con</option>
          </select>
        </div>
      `,
      footerButtons: [
        { label: 'Hủy' },
        {
          label: 'Liên kết',
          variant: 'primary',
          async onClick({ close, body }) {
            const targetId = Number(body.querySelector('#lnk-target').value);
            const role = body.querySelector('#lnk-role').value;
            const target = ctx.state.members.find(x => x.id === targetId);
            if (!target) return;

            if (role === 'spouse' || role === 'spouse_div') {
              Family.addSpouseLink(ctx.state.members, anchor.id, target.id, role === 'spouse_div');
            } else if (role === 'father') {
              if (Family.wouldCreateCycle(ctx.state.members, anchor.id, target.id)) {
                toast('Quan hệ tạo vòng lặp không hợp lệ!');
                return;
              }
              anchor.fatherId = target.id;
            } else if (role === 'mother') {
              if (Family.wouldCreateCycle(ctx.state.members, anchor.id, target.id)) {
                toast('Quan hệ tạo vòng lặp không hợp lệ!');
                return;
              }
              anchor.motherId = target.id;
            } else if (role === 'child') {
              if (Family.wouldCreateCycle(ctx.state.members, target.id, anchor.id)) {
                toast('Quan hệ tạo vòng lặp không hợp lệ!');
                return;
              }
              if (anchor.gender === 'Nam') target.fatherId = anchor.id;
              else target.motherId = anchor.id;
            }
            await Storage.saveMembers(ctx.state.members);
            toast('Đã nối quan hệ gia phả!');
            close();
            ctx.render();
            openMemberProfile(anchor.id);
          }
        }
      ]
    });
  }

  // ---- Clan Info Editor ----------------------------------------------------

  function openClanEditor() {
    const c = ctx.state.clan;
    const opts = `<option value="0">— Chưa chỉ định —</option>` +
      ctx.state.members.map(m => `<option value="${m.id}" ${m.id === c.selfId ? 'selected' : ''}>${esc(m.name)}</option>`).join('');
    openModal({
      icon: 'edit',
      title: 'Thông tin dòng họ',
      subtitle: 'Hiển thị ở tiêu đề gia phả và bản in PDF / Excel',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label">Tên dòng họ</label>
          <input type="text" class="input" id="c-title" value="${esc(c.title)}" />
        </div>
        <div class="form-group">
          <label class="form-label">Mô tả ngắn</label>
          <input type="text" class="input" id="c-desc" value="${esc(c.desc)}" />
        </div>
        <div class="form-group">
          <label class="form-label">Nguyên quán</label>
          <input type="text" class="input" id="c-origin" value="${esc(c.origin)}" />
        </div>
        <div class="form-group">
          <label class="form-label">Nhà thờ họ / Từ đường</label>
          <input type="text" class="input" id="c-hall" value="${esc(c.ancestralHall)}" />
        </div>
        <div class="form-group">
          <label class="form-label">Gia huấn / Lời răn</label>
          <textarea class="textarea" id="c-precepts">${esc(c.precepts)}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label">Thành viên gốc ("Tôi" — để tự chia Bên nội / Bên ngoại &amp; xưng hô)</label>
          <select class="select" id="c-self">${opts}</select>
        </div>
      `,
      footerButtons: [
        { label: 'Hủy' },
        {
          label: 'Lưu',
          variant: 'primary',
          async onClick({ close, body }) {
            ctx.state.clan = {
              title: body.querySelector('#c-title').value.trim() || 'Gia phả dòng họ',
              desc: body.querySelector('#c-desc').value.trim(),
              origin: body.querySelector('#c-origin').value.trim(),
              ancestralHall: body.querySelector('#c-hall').value.trim(),
              precepts: body.querySelector('#c-precepts').value.trim(),
              selfId: Number(body.querySelector('#c-self').value) || 0
            };
            await Storage.saveClanInfo(ctx.state.clan);
            toast('Đã cập nhật thông tin dòng họ');
            close();
            ctx.render();
          }
        }
      ]
    });
  }

  // ---- Kinship Lookup Modal ------------------------------------------------

  function openKinshipLookup() {
    const members = [...ctx.state.members].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    if (members.length < 2) {
      toast('Cần ít nhất 2 thành viên để tra cứu xưng hô');
      return;
    }
    const defaultA = ctx.state.clan.selfId || members[0].id;
    const defaultB = (members.find(m => m.id !== defaultA) || members[0]).id;
    const opts = (sel) => members.map(m => `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${esc(m.name)}</option>`).join('');

    const modal = openModal({
      icon: 'users',
      title: 'Tra cứu mối quan hệ xưng hô',
      subtitle: 'Tự động tính vai vế chuẩn cả bên nội, bên ngoại & dâu rể',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label">Người thứ nhất (A)</label>
          <select class="select" id="k-a">${opts(defaultA)}</select>
        </div>
        <div class="form-group">
          <label class="form-label">Người thứ hai (B)</label>
          <select class="select" id="k-b">${opts(defaultB)}</select>
        </div>
        <div id="k-result" class="almanac-block" style="background:var(--soft-gold);border-color:var(--gold-line)"></div>
      `
    });

    const update = () => {
      const idA = Number(modal.body.querySelector('#k-a').value);
      const idB = Number(modal.body.querySelector('#k-b').value);
      const a = members.find(m => m.id === idA);
      const b = members.find(m => m.id === idB);
      const r = Kinship.compute(members, idA, idB);
      const box = modal.body.querySelector('#k-result');
      if (!r) {
        box.innerHTML = '<div style="font-size:13px;color:var(--muted)">Chưa có đường liên kết quan hệ giữa 2 thành viên này.</div>';
        return;
      }
      box.innerHTML = `
        <div style="font-size:14.5px;margin-bottom:6px">
          <strong>${esc(a.name)}</strong> gọi <strong>${esc(b.name)}</strong> là:
          <span class="badge-pill gold" style="font-size:13px;margin-left:4px">${esc(r.aCallsB)}</span>
        </div>
        <div style="font-size:14.5px;margin-bottom:10px">
          <strong>${esc(b.name)}</strong> gọi <strong>${esc(a.name)}</strong> là:
          <span class="badge-pill jade" style="font-size:13px;margin-left:4px">${esc(r.bCallsA)}</span>
        </div>
        <div style="font-size:12px;color:var(--text-secondary);border-top:1px dashed var(--gold-line);padding-top:8px">
          <strong>Đường quan hệ:</strong><br/>
          ${r.pathSteps.map(s => esc(s)).join('<br/>')}
        </div>
      `;
    };

    modal.body.querySelector('#k-a').addEventListener('change', update);
    modal.body.querySelector('#k-b').addEventListener('change', update);
    update();
  }

  // ---- Trợ lý AI Gia Phả (with Live Progress + Auto Portrait Cropping!) ----

  function openAiMenu() {
    const hasKey = Boolean(Storage.getGeminiApiKey());
    const modal = openModal({
      icon: 'sparkle',
      title: 'Trợ lý AI gia phả',
      subtitle: hasKey ? 'Gemini đã sẵn sàng · Tự động cắt ảnh đại diện từ giấy tờ' : 'Chưa thiết lập Gemini API Key',
      bodyHtml: `
        <button type="button" class="menu-card-btn" id="ai-gallery">
          <div class="modal-hdr-icon">${ICONS.image}</div>
          <div>
            <div class="menu-card-title">Quét thông tin từ ảnh có sẵn</div>
            <div class="menu-card-sub">Đọc CCCD, hộ chiếu, giấy khai sinh, sổ gia phả... &amp; tự cắt ảnh đại diện</div>
          </div>
        </button>

        <button type="button" class="menu-card-btn" id="ai-camera">
          <div class="modal-hdr-icon">${ICONS.camera}</div>
          <div>
            <div class="menu-card-title">Chụp ảnh lấy thông tin trực tiếp</div>
            <div class="menu-card-sub">Mở máy ảnh chụp nhanh giấy tờ, căn cước, ghi chép để AI trích xuất</div>
          </div>
        </button>

        <button type="button" class="menu-card-btn" id="ai-text">
          <div class="modal-hdr-icon">${ICONS.notes}</div>
          <div>
            <div class="menu-card-title">Trích xuất từ đoạn văn bản</div>
            <div class="menu-card-sub">Dán ghi chép, tin nhắn Zalo hoặc danh sách thành viên để AI nhập hộ</div>
          </div>
        </button>

        <button type="button" class="menu-card-btn" id="ai-chat">
          <div class="modal-hdr-icon">${ICONS.sparkle}</div>
          <div>
            <div class="menu-card-title">Hỏi đáp AI về gia phả</div>
            <div class="menu-card-sub">Hỏi xưng hô, tổng hợp ngày giỗ, lịch sử dòng họ của bạn</div>
          </div>
        </button>

        <button type="button" class="menu-card-btn" id="ai-key">
          <div class="modal-hdr-icon">${ICONS.edit}</div>
          <div>
            <div class="menu-card-title">Cài đặt Gemini API Key</div>
            <div class="menu-card-sub">${hasKey ? 'Đã lưu khóa riêng trên thiết bị này (chạm để đổi)' : 'Nhập khóa miễn phí từ Google AI Studio'}</div>
          </div>
        </button>
      `
    });

    const requireKey = (cb) => {
      if (!Storage.getGeminiApiKey()) {
        modal.close();
        openGeminiKeyModal(() => openAiMenu());
      } else {
        modal.close();
        cb();
      }
    };

    modal.body.querySelector('#ai-gallery').addEventListener('click', () => requireKey(() => triggerAiImagePick('file-ai-gallery')));
    modal.body.querySelector('#ai-camera').addEventListener('click', () => requireKey(() => triggerAiImagePick('file-ai-camera')));
    modal.body.querySelector('#ai-text').addEventListener('click', () => requireKey(openAiTextExtract));
    modal.body.querySelector('#ai-chat').addEventListener('click', () => requireKey(openAiChatModal));
    modal.body.querySelector('#ai-key').addEventListener('click', () => {
      modal.close();
      openGeminiKeyModal();
    });
  }

  function openGeminiKeyModal(onSaved = null) {
    const cur = Storage.getGeminiApiKey();
    openModal({
      icon: 'sparkle',
      title: 'Cài đặt Gemini API Key',
      subtitle: 'Khóa chỉ lưu cục bộ trên máy này, không xuất vào file backup',
      bodyHtml: `
        <div class="form-group">
          <label class="form-label">Gemini API Key (aistudio.google.com)</label>
          <input type="password" class="input" id="g-key" value="${esc(cur)}" placeholder="AIzaSy..." autocomplete="off" />
        </div>
      `,
      footerButtons: [
        { label: 'Hủy' },
        {
          label: 'Lưu khóa',
          variant: 'primary',
          onClick({ close, body }) {
            Storage.setGeminiApiKey(body.querySelector('#g-key').value);
            toast('Đã lưu Gemini API Key!');
            close();
            if (onSaved) onSaved();
          }
        }
      ]
    });
  }

  function triggerAiImagePick(inputId) {
    const input = document.getElementById(inputId);
    input.value = '';
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) runAiImageScan(file);
    };
    input.click();
  }

  async function runAiImageScan(file) {
    const modal = openModal({
      icon: 'sparkle',
      title: 'AI đang phân tích hình ảnh',
      subtitle: 'Trích xuất thông tin & tự động nhận diện ảnh đại diện',
      closeOnBackdrop: false,
      bodyHtml: `
        <div id="ai-preview-wrap" style="margin-bottom:10px"></div>
        <div id="ai-status-row" style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:13.5px">
          <span class="spinner"></span>
          <span id="ai-status-text">Đang chuẩn bị hình ảnh…</span>
        </div>
        <div class="ai-log-box" id="ai-log"></div>
        <div id="ai-portraits-section" class="hidden" style="margin-top:12px">
          <div class="almanac-block-title">Ảnh đại diện cắt từ giấy tờ</div>
          <div class="ai-portraits-strip" id="ai-portraits-strip"></div>
          <label class="switch-row" style="margin-top:8px">
            <span style="font-size:13px;font-weight:700">Cập nhật ảnh đại diện này vào hồ sơ</span>
            <input type="checkbox" id="ai-apply-avatars" checked />
          </label>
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

      const raw = await Gemini.generate({
        prompt: Gemini.EXTRACT_IMAGE_PROMPT,
        imageBase64: prepared.base64,
        jsonMode: true,
        onStatus: addLog
      });

      addLog('Đang phân tích hồ sơ thành viên & vùng chân dung…');
      const extracted = Gemini.parseExtractedJson(raw);
      if (!extracted.length) {
        throw new Error('Không tìm thấy thông tin thành viên rõ ràng trong ảnh này');
      }

      // Automatically crop any detected portraitBox faces
      const croppedByIndex = new Map();
      extracted.forEach((item, idx) => {
        if (item.portraitBox) {
          const cropped = Storage.cropPortraitFromBox(prepared.canvas, item.portraitBox);
          if (cropped) croppedByIndex.set(idx, cropped);
        }
      });

      statusRow.innerHTML = `<span style="color:var(--green);font-weight:800">✓ Đã nhận diện ${extracted.length} hồ sơ${croppedByIndex.size ? ` & ${croppedByIndex.size} ảnh đại diện` : ''}</span>`;
      addLog('Hoàn tất! Kiểm tra bên dưới rồi bấm Lưu vào gia phả.');

      if (croppedByIndex.size > 0) {
        const sec = modal.body.querySelector('#ai-portraits-section');
        sec.classList.remove('hidden');
        const strip = modal.body.querySelector('#ai-portraits-strip');
        strip.innerHTML = [...croppedByIndex.entries()].map(([idx, crop]) => `
          <div class="ai-portrait-item">
            <img src="${crop.dataUrl}" alt="${esc(extracted[idx].name)}" />
            <span>${esc(extracted[idx].name)}</span>
          </div>
        `).join('');
      }

      modal.body.querySelector('#ai-summary-list').innerHTML = extracted.map(it => `
        <div class="almanac-block" style="margin-bottom:6px">
          <div style="font-weight:800;font-size:14px">${esc(it.name)} <span class="badge-pill">${esc(it.gender)}</span></div>
          <div style="font-size:12px;color:var(--text-secondary);margin-top:3px">
            ${[
              it.birth ? `Sinh: ${it.birth}` : '',
              it.deathLunar ? `Mất: ${it.deathLunar} ÂL` : '',
              it.hometown ? `Quê: ${it.hometown}` : '',
              it.address ? `Nơi ở: ${it.address}` : '',
              it.spouseName ? `Vợ/Chồng: ${it.spouseName}` : ''
            ].filter(Boolean).join(' · ') || 'Hồ sơ mới'}
          </div>
        </div>
      `).join('');

      // Add action footer dynamically
      const footer = document.createElement('div');
      footer.className = 'modal-footer';
      footer.innerHTML = `
        <button type="button" class="btn-pill" id="ai-btn-cancel">Hủy</button>
        <button type="button" class="btn-pill primary" id="ai-btn-import">Nhập vào gia phả (${extracted.length})</button>
      `;
      modal.dialog.appendChild(footer);
      footer.querySelector('#ai-btn-cancel').addEventListener('click', () => modal.close());
      footer.querySelector('#ai-btn-import').addEventListener('click', () => {
        const applyAvatars = Boolean(modal.body.querySelector('#ai-apply-avatars')?.checked);
        modal.close();
        processExtractedWithDuplicateCheck(extracted, applyAvatars ? croppedByIndex : new Map());
      });
    } catch (err) {
      statusRow.innerHTML = `<span style="color:var(--crimson);font-weight:800">✕ Lỗi: ${esc(err?.message || err)}</span>`;
      addLog('Thất bại: ' + (err?.message || err));
      const footer = document.createElement('div');
      footer.className = 'modal-footer';
      footer.innerHTML = `
        <button type="button" class="btn-pill primary" id="ai-btn-retry">Thử quét lại</button>
      `;
      modal.dialog.appendChild(footer);
      footer.querySelector('#ai-btn-retry').addEventListener('click', () => {
        modal.close();
        runAiImageScan(file);
      });
    }
  }

  function openAiTextExtract() {
    openModal({
      icon: 'notes',
      title: 'Trích xuất gia phả từ văn bản',
      subtitle: 'Dán nội dung ghi chép, tin nhắn hoặc danh sách thành viên',
      bodyHtml: `
        <div class="form-group">
          <textarea class="textarea" id="ai-paste-txt" style="min-height:140px" placeholder="Ví dụ: Ông Nguyễn Văn A sinh 1950 quê Hải Dương, vợ là Trần Thị B sinh 1952, có 2 con là Nguyễn Văn C (1978) và Nguyễn Thị D (1981)..."></textarea>
        </div>
      `,
      footerButtons: [
        { label: 'Hủy' },
        {
          label: 'Phân tích bằng AI',
          variant: 'primary',
          async onClick({ close, body }) {
            const text = body.querySelector('#ai-paste-txt').value.trim();
            if (!text) {
              toast('Vui lòng dán nội dung văn bản');
              return;
            }
            close();
            const prog = openModal({
              icon: 'sparkle',
              title: 'AI đang đọc văn bản',
              bodyHtml: `<div style="display:flex;align-items:center;gap:10px"><span class="spinner"></span><span id="txt-st">Đang phân tích…</span></div>`
            });
            try {
              const raw = await Gemini.generate({
                prompt: `${Gemini.EXTRACT_TEXT_PROMPT}\n\n${text}`,
                jsonMode: true,
                onStatus: (s) => {
                  const el = prog.body.querySelector('#txt-st');
                  if (el) el.textContent = s;
                }
              });
              const extracted = Gemini.parseExtractedJson(raw);
              prog.close();
              if (!extracted.length) {
                toast('Không trích xuất được thành viên nào từ văn bản');
                return;
              }
              processExtractedWithDuplicateCheck(extracted, new Map());
            } catch (err) {
              prog.close();
              toast('Lỗi AI: ' + (err?.message || err));
            }
          }
        }
      ]
    });
  }

  /** Interactive duplicate-name confirmation (merge into existing vs create new), then link relations & save avatars. */
  function processExtractedWithDuplicateCheck(extracted, croppedByIndex) {
    const decisions = new Map(); // idx -> existingMemberId (0 = create new)
    const duplicates = [];

    extracted.forEach((item, idx) => {
      const norm = item.name.trim().toLowerCase();
      const match = ctx.state.members.find(m => m.name.trim().toLowerCase() === norm);
      if (match) duplicates.push({ idx, item, match });
      else decisions.set(idx, 0);
    });

    const askNext = (pos) => {
      if (pos >= duplicates.length) {
        finalizeExtracted(extracted, decisions, croppedByIndex);
        return;
      }
      const { idx, item, match } = duplicates[pos];
      openModal({
        icon: 'users',
        title: 'Phát hiện trùng họ tên',
        subtitle: `${pos + 1}/${duplicates.length}: ${item.name}`,
        closeOnBackdrop: false,
        bodyHtml: `
          <div style="font-size:13.5px;margin-bottom:10px">
            Trong gia phả đã có hồ sơ <strong>${esc(match.name)}</strong> (${esc(Family.memberYearsText(match))}).<br/>
            Người mới quét được có phải là <strong>cùng một người</strong> không?
          </div>
          <div class="almanac-block" style="margin-bottom:0;font-size:12.5px">
            <strong>Thông tin mới quét:</strong><br/>
            ${esc([item.birth && `Sinh: ${item.birth}`, item.hometown && `Quê: ${item.hometown}`, item.address && `Nơi ở: ${item.address}`, item.spouseName && `Vợ/Chồng: ${item.spouseName}`].filter(Boolean).join(' · ') || item.name)}
          </div>
        `,
        footerButtons: [
          {
            label: 'Người khác (Thêm mới)',
            onClick({ close }) {
              decisions.set(idx, 0);
              close();
              askNext(pos + 1);
            }
          },
          {
            label: 'Đúng, gộp vào hồ sơ cũ',
            variant: 'primary',
            onClick({ close }) {
              decisions.set(idx, match.id);
              close();
              askNext(pos + 1);
            }
          }
        ]
      });
    };

    askNext(0);
  }

  async function finalizeExtracted(extracted, decisions, croppedByIndex) {
    const resolvedByIdx = new Map();
    let added = 0;
    let merged = 0;
    let avatarsSaved = 0;

    for (let i = 0; i < extracted.length; i++) {
      const it = extracted[i];
      const mergeId = decisions.get(i) || 0;
      let target = mergeId ? ctx.state.members.find(m => m.id === mergeId) : null;

      if (target) {
        if (!target.birth && it.birth) target.birth = it.birth;
        if (!target.birthLunar && it.birthLunar) target.birthLunar = it.birthLunar;
        if (!target.deathLunar && it.deathLunar) target.deathLunar = it.deathLunar;
        if (!target.gioDay && it.gioDay) target.gioDay = it.gioDay;
        if (!target.gioMonth && it.gioMonth) target.gioMonth = it.gioMonth;
        if (!target.phapDanh && it.phapDanh) target.phapDanh = it.phapDanh;
        if (!target.tenHuy && it.tenHuy) target.tenHuy = it.tenHuy;
        if (!target.hometown && it.hometown) target.hometown = it.hometown;
        if (!target.address && it.address) target.address = it.address;
        if (!target.grave && it.grave) target.grave = it.grave;
        if (!target.job && it.job) target.job = it.job;
        if (it.bio && !target.bio.includes(it.bio)) {
          target.bio = target.bio ? `${target.bio}\n${it.bio}` : it.bio;
        }
        if (!it.alive) target.alive = false;
        merged++;
      } else {
        target = Family.normalizeMember({
          id: Date.now() + i,
          name: it.name,
          gender: it.gender,
          alive: it.alive,
          birth: it.birth,
          birthLunar: it.birthLunar,
          deathLunar: it.deathLunar,
          gioDay: it.gioDay,
          gioMonth: it.gioMonth,
          phapDanh: it.phapDanh,
          tenHuy: it.tenHuy,
          hometown: it.hometown,
          address: it.address,
          grave: it.grave,
          job: it.job,
          bio: it.bio
        });
        ctx.state.members.push(target);
        added++;
      }

      const crop = croppedByIndex.get(i);
      if (crop?.base64) {
        const oldAv = target.avatar;
        const fname = `m_${target.id}_${(Date.now() + i) % 100000}.jpg`;
        await Storage.saveAvatarBase64(fname, crop.base64);
        if (oldAv && oldAv !== fname) await Storage.deleteAvatar(oldAv);
        target.avatar = fname;
        avatarsSaved++;
      }
      resolvedByIdx.set(i, target);
    }

    // Second pass: link father, mother, spouse by name
    const findByName = (nm) => {
      if (!nm) return null;
      const low = nm.trim().toLowerCase();
      return ctx.state.members.find(m => m.name.trim().toLowerCase() === low) || null;
    };
    for (let i = 0; i < extracted.length; i++) {
      const it = extracted[i];
      const target = resolvedByIdx.get(i);
      if (!target) continue;
      const f = findByName(it.fatherName);
      if (f && f.id !== target.id && !Family.wouldCreateCycle(ctx.state.members, target.id, f.id)) {
        target.fatherId = f.id;
      }
      const mo = findByName(it.motherName);
      if (mo && mo.id !== target.id && !Family.wouldCreateCycle(ctx.state.members, target.id, mo.id)) {
        target.motherId = mo.id;
      }
      const sp = findByName(it.spouseName);
      if (sp && sp.id !== target.id) {
        Family.addSpouseLink(ctx.state.members, target.id, sp.id, Boolean(it.divorced));
      }
    }

    await Storage.saveMembers(ctx.state.members);
    const parts = [];
    if (added) parts.push(`thêm mới ${added}`);
    if (merged) parts.push(`gộp ${merged}`);
    if (avatarsSaved) parts.push(`cập nhật ${avatarsSaved} ảnh đại diện`);
    toast(`Hoàn tất: ${parts.join(', ')}!`);
    ctx.render();
  }

  function openAiChatModal() {
    const history = [];
    const contextSummary = ctx.state.members.slice(0, 120).map(m => {
      const role = Kinship.shortRole(ctx.state.members, ctx.state.clan.selfId, m);
      return `- ${m.name} (${m.gender}, ${m.alive ? 'còn sống' : 'đã khuất'}${role ? ', vai vế: ' + role : ''}${m.birth ? ', sinh: ' + m.birth : ''}${m.gioDay ? `, giỗ ${m.gioDay}/${m.gioMonth} ÂL` : ''})`;
    }).join('\n');

    const sys = `Bạn là Trợ lý AI Gia Phả & Lịch Vạn Niên Việt Nam. Trả lời ngắn gọn, lễ phép, chuẩn xác bằng tiếng Việt.\nDữ liệu gia phả hiện tại (${ctx.state.clan.title}):\n${contextSummary || '(Chưa có thành viên)'}`;

    const modal = openModal({
      icon: 'sparkle',
      title: 'Hỏi đáp AI Gia Phả',
      subtitle: 'Hiểu toàn bộ danh sách thành viên & ngày giỗ của gia đình bạn',
      bodyHtml: `
        <div id="chat-log" style="max-height:46dvh;overflow-y:auto;margin-bottom:10px">
          <div class="almanac-block" style="font-size:13px;color:var(--text-secondary)">
            Xin chào! Bạn có thể hỏi về cách xưng hô, tổng hợp ngày giỗ sắp tới, hoặc gợi ý bài văn khấn gia tiên.
          </div>
        </div>
        <div style="display:flex;gap:8px">
          <input type="text" class="input" id="chat-in" placeholder="Nhập câu hỏi..." />
          <button type="button" class="btn-pill primary" id="chat-send">Gửi</button>
        </div>
      `
    });

    const send = async () => {
      const inp = modal.body.querySelector('#chat-in');
      const q = inp.value.trim();
      if (!q) return;
      inp.value = '';
      const log = modal.body.querySelector('#chat-log');
      log.innerHTML += `<div class="almanac-block" style="background:var(--soft-gold);border-color:var(--gold-line);font-size:13px"><strong>Bạn:</strong> ${esc(q)}</div>`;
      const pending = document.createElement('div');
      pending.className = 'almanac-block';
      pending.innerHTML = '<div style="display:flex;align-items:center;gap:8px;font-size:13px"><span class="spinner"></span> Đang suy nghĩ…</div>';
      log.appendChild(pending);
      log.scrollTop = log.scrollHeight;

      try {
        const ans = await Gemini.generate({
          systemInstruction: sys,
          history,
          prompt: q
        });
        history.push({ role: 'user', text: q }, { role: 'model', text: ans });
        pending.innerHTML = `<div style="font-size:13px;white-space:pre-wrap"><strong>AI:</strong> ${esc(ans)}</div>`;
      } catch (err) {
        pending.innerHTML = `<div style="font-size:13px;color:var(--crimson)">Lỗi: ${esc(err?.message || err)}</div>`;
      }
      log.scrollTop = log.scrollHeight;
    };

    modal.body.querySelector('#chat-send').addEventListener('click', send);
    modal.body.querySelector('#chat-in').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') send();
    });
  }

  return {
    renderGenealogyTab,
    cleanupTree,
    openMemberProfile
  };
}
