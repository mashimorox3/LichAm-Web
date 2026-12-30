/**
 * Interactive SVG Ceremonial Family Tree renderer with:
 * - Bên nội / Bên ngoại top color band & border
 * - Multi-spouse couple grouping & divorced dashed connectors
 * - Per-spouse child connector routing (supports half-siblings accurately)
 * - Circular portrait avatars via SVG clipPath
 * - Smooth pinch-to-zoom, pan, wheel zoom, fit-to-view, and focus-lineage highlighting
 */
import * as Family from './family.js';
import * as Kinship from './kinship.js';
import * as Storage from './storage.js';

const CARD_W = 162;
const CARD_H = 82;
const SPOUSE_GAP = 22;
const SIB_GAP = 26;
const GEN_GAP = 64;
const PAD = 36;

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  return (parts[parts.length - 1]?.[0] || '?').toUpperCase();
}

function truncate(s, max) {
  const str = String(s || '');
  return str.length > max ? str.slice(0, max - 1) + '…' : str;
}

function buildForest(visible, allMembers, sideTab) {
  const visMap = Family.byId(visible);
  const placed = new Set();

  const hasParentInVis = (m) =>
    (m.fatherId && visMap.has(m.fatherId)) || (m.motherId && visMap.has(m.motherId));

  // Prefer roots whose own blood side matches sideTab and have no parent in visible
  const roots = visible.filter(m => !hasParentInVis(m));
  roots.sort((a, b) => {
    const aHasKids = Family.childrenOf(visible, a.id).length > 0 ? 0 : 1;
    const bHasKids = Family.childrenOf(visible, b.id).length > 0 ? 0 : 1;
    if (aHasKids !== bHasKids) return aHasKids - bHasKids;
    const aMale = a.gender === 'Nam' ? 0 : 1;
    const bMale = b.gender === 'Nam' ? 0 : 1;
    if (aMale !== bMale) return aMale - bMale;
    return a.name.localeCompare(b.name, 'vi');
  });

  const buildNode = (primary) => {
    if (placed.has(primary.id)) return null;
    placed.add(primary.id);

    // Collect spouses visible in this view who aren't already placed
    const spouses = [];
    for (const sp of Family.allSpousesOf(allMembers, primary)) {
      if (visMap.has(sp.id) && !placed.has(sp.id)) {
        // Don't pull spouse as a leaf if they have their own parents in this view and primary doesn't
        if (hasParentInVis(sp) && !hasParentInVis(primary)) continue;
        placed.add(sp.id);
        spouses.push(sp);
      }
    }
    // Sort spouses: non-divorced first, then divorced
    spouses.sort((a, b) => {
      const da = Family.isDivorcedPair(primary, a) ? 1 : 0;
      const db = Family.isDivorcedPair(primary, b) ? 1 : 0;
      return da - db;
    });

    // Gather all children of primary or any attached spouse
    const coupleIds = new Set([primary.id, ...spouses.map(s => s.id)]);
    const rawChildren = visible.filter(c =>
      !placed.has(c.id) && (coupleIds.has(c.fatherId) || coupleIds.has(c.motherId))
    );
    rawChildren.sort((a, b) => {
      const oa = a.order > 0 ? a.order : 9999;
      const ob = b.order > 0 ? b.order : 9999;
      if (oa !== ob) return oa - ob;
      const ya = Family.extractBirthYear(a.birth);
      const yb = Family.extractBirthYear(b.birth);
      if (ya && yb && ya !== yb) return ya - yb;
      return a.name.localeCompare(b.name, 'vi');
    });

    const children = [];
    for (const ch of rawChildren) {
      const cn = buildNode(ch);
      if (cn) children.push(cn);
    }

    return {
      primary,
      spouses,
      children,
      selfW: CARD_W + spouses.length * (SPOUSE_GAP + CARD_W),
      subW: 0,
      x: 0,
      y: 0
    };
  };

  const forest = [];
  for (const r of roots) {
    // Skip if r's spouse is also a root with parents/children and better suited as primary
    if (placed.has(r.id)) continue;
    const node = buildNode(r);
    if (node) forest.push(node);
  }
  // Catch any remaining members (e.g. cycles or disconnected spouses)
  for (const m of visible) {
    if (!placed.has(m.id)) {
      const node = buildNode(m);
      if (node) forest.push(node);
    }
  }
  return forest;
}

function measure(node) {
  let childrenTotal = 0;
  for (let i = 0; i < node.children.length; i++) {
    measure(node.children[i]);
    childrenTotal += node.children[i].subW;
    if (i > 0) childrenTotal += SIB_GAP;
  }
  node.subW = Math.max(node.selfW, childrenTotal);
}

function layout(node, leftX, topY) {
  node.x = leftX + (node.subW - node.selfW) / 2;
  node.y = topY;
  let childrenTotal = 0;
  for (let i = 0; i < node.children.length; i++) {
    childrenTotal += node.children[i].subW + (i > 0 ? SIB_GAP : 0);
  }
  let cx = leftX + Math.max(0, (node.subW - childrenTotal) / 2);
  const cy = topY + CARD_H + GEN_GAP;
  for (const ch of node.children) {
    layout(ch, cx, cy);
    cx += ch.subW + SIB_GAP;
  }
}

function getBounds(forest) {
  let maxX = 0;
  let maxY = 0;
  const walk = (n) => {
    maxX = Math.max(maxX, n.x + n.selfW);
    maxY = Math.max(maxY, n.y + CARD_H);
    for (const c of n.children) walk(c);
  };
  for (const r of forest) walk(r);
  return { w: Math.max(360, maxX + PAD * 2), h: Math.max(240, maxY + PAD * 2) };
}

function sidePalette(side, dark) {
  if (side === 'ngoai') {
    return {
      band1: dark ? '#3CC4BC' : '#0C8C88',
      band2: dark ? '#1F8A85' : '#14B8A6',
      border: dark ? '#3CC4BC' : '#0C8C88',
      pillBg: dark ? '#12272A' : '#E5F6F5',
      pillTxt: dark ? '#5EEAD4' : '#0F766E'
    };
  }
  if (side === 'both') {
    return {
      band1: dark ? '#A78BFA' : '#6D4CBB',
      band2: dark ? '#7C5CBF' : '#8B5CF6',
      border: dark ? '#A78BFA' : '#6D4CBB',
      pillBg: dark ? '#221B33' : '#F1ECFC',
      pillTxt: dark ? '#C4B5FD' : '#6D4CBB'
    };
  }
  return {
    band1: dark ? '#F08A2E' : '#D62828',
    band2: dark ? '#C94A2A' : '#F47C20',
    border: dark ? '#F08A2E' : '#D62828',
    pillBg: dark ? '#2B1C14' : '#FFECEA',
    pillTxt: dark ? '#FDBA74' : '#B91C1C'
  };
}

export function buildTreeSvg({ members, clan, sideTab, dark, focusId = 0 }) {
  const sides = Family.computeSides(members, clan.selfId);
  const visible = Family.filterBySide(members, sides, sideTab);
  if (!visible.length) {
    return { svg: '', width: 360, height: 220, count: 0 };
  }

  const gens = Family.generations(members);
  const forest = buildForest(visible, members, sideTab);
  let curX = PAD;
  for (const r of forest) {
    measure(r);
    layout(r, curX, PAD);
    curX += r.subW + SIB_GAP * 1.6;
  }
  const { w, h } = getBounds(forest);
  const focusSet = focusId ? Kinship.directLineageIds(members, focusId) : null;

  const lineColor = dark ? '#5B4E34' : '#D8B47A';
  const divorcedLine = dark ? '#EC5A56' : '#DC2626';
  const cardBg = dark ? '#171C28' : '#FFFFFF';
  const textMain = dark ? '#F5EFE4' : '#231914';
  const textSub = dark ? '#B8AE9D' : '#645447';
  const goldAccent = dark ? '#E5B552' : '#D4900A';

  const defs = [];
  const edgesSvg = [];
  const cardsSvg = [];

  const drawCard = (m, x, y) => {
    const side = sides.get(m.id) || Family.normalizeSide(m.side);
    const pal = sidePalette(side, dark);
    const role = Kinship.shortRole(members, clan.selfId, m);
    const gen = gens.get(m.id) || 1;
    const isSelf = m.id === clan.selfId;
    const dimmed = focusSet && !focusSet.has(m.id);
    const opacity = dimmed ? '0.26' : '1';
    const avUrl = Storage.getAvatarDataUrl(m.avatar);
    const clipId = `av_clip_${m.id}`;
    const gradId = `band_${m.id}`;

    defs.push(
      `<linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="0%">` +
      `<stop offset="0%" stop-color="${pal.band1}"/>` +
      `<stop offset="100%" stop-color="${pal.band2}"/>` +
      `</linearGradient>`
    );

    let avSvg = '';
    const cx = x + 26;
    const cy = y + 44;
    if (avUrl) {
      defs.push(`<clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="18"/></clipPath>`);
      avSvg =
        `<circle cx="${cx}" cy="${cy}" r="19.5" fill="${pal.band1}" opacity="0.28"/>` +
        `<image href="${avUrl}" x="${cx - 18}" y="${cy - 18}" width="36" height="36" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>` +
        `<circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="${pal.band1}" stroke-width="1.5"/>`;
    } else {
      avSvg =
        `<circle cx="${cx}" cy="${cy}" r="18" fill="${pal.band1}"/>` +
        `<text x="${cx}" y="${cy + 5}" text-anchor="middle" fill="#FFFFFF" font-size="14" font-weight="700" font-family="system-ui,-apple-system,sans-serif">${esc(initials(m.name))}</text>`;
    }

    const years = truncate(Family.memberYearsText(m), 20);
    const subLine = m.gioDay && m.gioMonth ? `Giỗ ${m.gioDay}/${m.gioMonth} ÂL` : years;
    const badgeText = role ? truncate(role, 18) : `Đời ${gen}`;

    cardsSvg.push(
      `<g class="tree-node" data-member-id="${m.id}" opacity="${opacity}" style="cursor:pointer">` +
      `<rect x="${x}" y="${y}" width="${CARD_W}" height="${CARD_H}" rx="14" fill="${cardBg}" stroke="${isSelf ? goldAccent : pal.border}" stroke-width="${isSelf ? 2.4 : 1.5}"/>` +
      // Top color band clipped to rounded top corners
      `<path d="M${x + 14},${y + 0.75} H${x + CARD_W - 14} Q${x + CARD_W - 0.75},${y + 0.75} ${x + CARD_W - 0.75},${y + 7.5} H${x + 0.75} Q${x + 0.75},${y + 0.75} ${x + 14},${y + 0.75} Z" fill="url(#${gradId})"/>` +
      avSvg +
      `<text x="${x + 52}" y="${y + 28}" fill="${textMain}" font-size="12.5" font-weight="700" font-family="system-ui,-apple-system,sans-serif">${esc(truncate(m.name, 16))}</text>` +
      `<text x="${x + 52}" y="${y + 44}" fill="${textSub}" font-size="10.2" font-family="system-ui,-apple-system,sans-serif">${esc(subLine)}</text>` +
      `<rect x="${x + 51}" y="${y + 53}" width="${Math.min(102, Math.max(44, badgeText.length * 6.2 + 14))}" height="18" rx="9" fill="${pal.pillBg}"/>` +
      `<text x="${x + 58}" y="${y + 65}" fill="${pal.pillTxt}" font-size="9.8" font-weight="600" font-family="system-ui,-apple-system,sans-serif">${esc(badgeText)}</text>` +
      (!m.alive ? `<circle cx="${x + CARD_W - 11}" cy="${y + 18}" r="3.5" fill="${goldAccent}" opacity="0.85"/>` : '') +
      `</g>`
    );
  };

  const walkDraw = (node) => {
    const px = node.x;
    const py = node.y;
    drawCard(node.primary, px, py);

    // Draw spouses horizontally beside primary
    const spousePositions = new Map();
    for (let i = 0; i < node.spouses.length; i++) {
      const sp = node.spouses[i];
      const sx = px + (i + 1) * (CARD_W + SPOUSE_GAP);
      const prevRight = sx - SPOUSE_GAP;
      const div = Family.isDivorcedPair(node.primary, sp);
      spousePositions.set(sp.id, sx);

      // Spouse connector line
      const midY = py + CARD_H / 2 + 4;
      edgesSvg.push(
        `<line x1="${prevRight}" y1="${midY}" x2="${sx}" y2="${midY}" stroke="${div ? divorcedLine : goldAccent}" stroke-width="2" ${div ? 'stroke-dasharray="4 3"' : ''}/>` +
        `<circle cx="${(prevRight + sx) / 2}" cy="${midY}" r="3.2" fill="${div ? divorcedLine : goldAccent}"/>`
      );
      drawCard(sp, sx, py);
    }

    // Draw child connectors grouped by exact parent pair!
    if (node.children.length > 0) {
      const groups = new Map(); // anchorKey -> { anchorX, kids[] }
      for (const ch of node.children) {
        const cm = ch.primary;
        let anchorX = px + CARD_W / 2;
        let key = 'primary';

        // Match exact spouse if child explicitly links to one of node.spouses
        let matchedSp = null;
        for (const sp of node.spouses) {
          if (cm.fatherId === sp.id || cm.motherId === sp.id) {
            matchedSp = sp;
            break;
          }
        }
        if (!matchedSp && node.spouses.length === 1) {
          matchedSp = node.spouses[0];
        }
        if (matchedSp && spousePositions.has(matchedSp.id)) {
          const spX = spousePositions.get(matchedSp.id);
          // Connect midway between primary and that spouse if adjacent, else from spouse-gap junction
          anchorX = (spX - SPOUSE_GAP + spX) / 2;
          key = `sp_${matchedSp.id}`;
        }
        if (!groups.has(key)) groups.set(key, { anchorX, kids: [] });
        groups.get(key).kids.push(ch);
      }

      let gIdx = 0;
      for (const { anchorX, kids } of groups.values()) {
        const midY = py + CARD_H + GEN_GAP * 0.48 + gIdx * 6;
        gIdx++;
        const startY = py + CARD_H;
        const kidXs = kids.map(k => k.x + CARD_W / 2);
        const minX = Math.min(anchorX, ...kidXs);
        const maxX = Math.max(anchorX, ...kidXs);

        edgesSvg.push(
          `<line x1="${anchorX}" y1="${startY}" x2="${anchorX}" y2="${midY}" stroke="${lineColor}" stroke-width="1.8"/>` +
          `<line x1="${minX}" y1="${midY}" x2="${maxX}" y2="${midY}" stroke="${lineColor}" stroke-width="1.8"/>`
        );
        for (const k of kids) {
          const kx = k.x + CARD_W / 2;
          edgesSvg.push(
            `<line x1="${kx}" y1="${midY}" x2="${kx}" y2="${k.y}" stroke="${lineColor}" stroke-width="1.8"/>`
          );
        }
      }

      for (const ch of node.children) walkDraw(ch);
    }
  };

  for (const r of forest) walkDraw(r);

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" class="family-tree-svg">` +
    `<defs>${defs.join('')}</defs>` +
    `<g class="tree-edges">${edgesSvg.join('')}</g>` +
    `<g class="tree-cards">${cardsSvg.join('')}</g>` +
    `</svg>`;

  return { svg, width: w, height: h, count: visible.length };
}

/** Attach smooth pan & pinch-zoom controls to a viewport container holding an SVG. */
export function attachPanZoom(viewportEl, stageEl, contentW, contentH, onTapMember) {
  let scale = 1;
  let tx = 0;
  let ty = 0;

  const apply = () => {
    stageEl.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
  };

  const fit = () => {
    const rect = viewportEl.getBoundingClientRect();
    const vw = rect.width || window.innerWidth;
    const vh = rect.height || 460;
    scale = Math.min(1.05, Math.max(0.32, Math.min((vw - 16) / contentW, (vh - 16) / contentH)));
    tx = Math.max(8, (vw - contentW * scale) / 2);
    ty = 12;
    apply();
  };

  const zoomBy = (factor) => {
    const rect = viewportEl.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const nextScale = Math.min(2.4, Math.max(0.25, scale * factor));
    const ratio = nextScale / scale;
    tx = cx - (cx - tx) * ratio;
    ty = cy - (cy - ty) * ratio;
    scale = nextScale;
    apply();
  };

  // Pointer & touch handling (supports both iOS Safari pinch-zoom and desktop mouse drag/wheel)
  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let startTx = 0;
  let startTy = 0;
  let pinchDist = 0;
  let pinchScale = 1;
  let pinchMidX = 0;
  let pinchMidY = 0;

  const onTouchStart = (e) => {
    if (e.touches.length === 1) {
      dragging = true;
      moved = false;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      startTx = tx;
      startTy = ty;
    } else if (e.touches.length === 2) {
      dragging = false;
      moved = true;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchDist = Math.hypot(dx, dy) || 1;
      pinchScale = scale;
      const rect = viewportEl.getBoundingClientRect();
      pinchMidX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
      pinchMidY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
      startTx = tx;
      startTy = ty;
    }
  };

  const onTouchMove = (e) => {
    if (e.touches.length === 1 && dragging) {
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      if (Math.hypot(dx, dy) > 6) moved = true;
      tx = startTx + dx;
      ty = startTy + dy;
      apply();
      e.preventDefault();
    } else if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy) || 1;
      const nextScale = Math.min(2.4, Math.max(0.25, pinchScale * (dist / pinchDist)));
      const ratio = nextScale / pinchScale;
      tx = pinchMidX - (pinchMidX - startTx) * ratio;
      ty = pinchMidY - (pinchMidY - startTy) * ratio;
      scale = nextScale;
      apply();
      e.preventDefault();
    }
  };

  const onTouchEnd = () => {
    dragging = false;
  };

  const onMouseDown = (e) => {
    if (e.button !== 0) return;
    dragging = true;
    moved = false;
    startX = e.clientX;
    startY = e.clientY;
    startTx = tx;
    startTy = ty;
  };

  const onMouseMove = (e) => {
    if (!dragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.hypot(dx, dy) > 5) moved = true;
    tx = startTx + dx;
    ty = startTy + dy;
    apply();
  };

  const onMouseUp = () => {
    dragging = false;
  };

  const onWheel = (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    zoomBy(factor);
  };

  const onClick = (e) => {
    if (moved) return;
    const node = e.target.closest?.('.tree-node');
    if (node && onTapMember) {
      const id = Number(node.getAttribute('data-member-id'));
      if (id) onTapMember(id);
    }
  };

  viewportEl.addEventListener('touchstart', onTouchStart, { passive: false });
  viewportEl.addEventListener('touchmove', onTouchMove, { passive: false });
  viewportEl.addEventListener('touchend', onTouchEnd);
  viewportEl.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  viewportEl.addEventListener('wheel', onWheel, { passive: false });
  stageEl.addEventListener('click', onClick);

  fit();

  return {
    fit,
    zoomIn: () => zoomBy(1.22),
    zoomOut: () => zoomBy(0.82),
    destroy() {
      viewportEl.removeEventListener('touchstart', onTouchStart);
      viewportEl.removeEventListener('touchmove', onTouchMove);
      viewportEl.removeEventListener('touchend', onTouchEnd);
      viewportEl.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      viewportEl.removeEventListener('wheel', onWheel);
      stageEl.removeEventListener('click', onClick);
    }
  };
}
