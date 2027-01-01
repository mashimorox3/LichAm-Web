/**
 * Interactive SVG Ceremonial Family Tree renderer — exact 1:1 port of Android Exporter.java:
 * - Strict BFS generation lane bands ("ĐỜI 1", "ĐỜI 2", ...) on the left rail
 * - Exact spouse-attachment rules (keeps Mẹ & Bố coupled accurately on BOTH Nội and Ngoại trees!)
 * - Multi-spouse couple grouping with divorced dashed connectors
 * - Per-spouse child connector stems (supports half-siblings accurately)
 * - Circular portrait avatars via SVG clipPath
 * - Smooth pinch-to-zoom, pan, wheel zoom, fit-to-view, and centerOn(selfId)
 */
import * as Family from './family.js';
import * as Kinship from './kinship.js';
import * as Storage from './storage.js';

const CARD_W = 186;
const CARD_H = 88;
const SPOUSE_GAP = 28;
const H_GAP = 26;
const V_GAP = 56;
const RAIL_W = 82;
const TOP_PAD = 24;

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

function hasParentIn(m, visMap) {
  return Boolean((m.fatherId && visMap.has(m.fatherId)) || (m.motherId && visMap.has(m.motherId)));
}

function findNodeContainingSpouse(nodeByMember, spouseId) {
  for (const n of nodeByMember.values()) {
    for (const sp of n.spouses) {
      if (sp.id === spouseId) return n;
    }
  }
  return null;
}

function spouseIndexOf(parent, child) {
  for (let i = 0; i < parent.spouses.length; i++) {
    const sid = parent.spouses[i].id;
    if (child.member.fatherId === sid || child.member.motherId === sid) return i;
  }
  return parent.spouses.length === 0 ? -1 : 0;
}

function unitWidth(n) {
  const count = 1 + n.spouses.length;
  return count * CARD_W + Math.max(0, count - 1) * SPOUSE_GAP;
}

function subtreeCount(n) {
  let c = 1 + n.spouses.length;
  for (const ch of n.children) c += subtreeCount(ch);
  return c;
}

function subtreeHeight(n) {
  let h = n.y + CARD_H;
  for (const c of n.children) h = Math.max(h, subtreeHeight(c));
  return h;
}

function subtreeDepth(n) {
  let d = n.depth;
  for (const c of n.children) d = Math.max(d, subtreeDepth(c));
  return d;
}

/** Exact 1:1 port of Android Exporter.buildForest(visible) */
function buildForest(visible) {
  const visMap = Family.byId(visible);
  const genMap = Family.generations(visible);
  const attachedAsSpouse = new Set();
  const nodeByMember = new Map();

  for (const m of visible) {
    if (attachedAsSpouse.has(m.id)) continue;
    const hasP = hasParentIn(m, visMap);
    if (!hasP) {
      let attachToOther = false;
      for (const sp of Family.allSpousesOf(visible, m)) {
        if (!visMap.has(sp.id)) continue;
        const spHasParentsInVis = hasParentIn(sp, visMap);
        const spIsMaleRoot = !spHasParentsInVis && sp.gender === 'Nam' && m.gender !== 'Nam';
        const tieBreaker = !spHasParentsInVis && sp.gender === m.gender && sp.id < m.id;
        if (spHasParentsInVis || spIsMaleRoot || tieBreaker) {
          attachToOther = true;
          break;
        }
      }
      if (attachToOther) {
        attachedAsSpouse.add(m.id);
        continue;
      }
    }
    const n = { member: m, spouses: [], children: [], depth: 0, x: 0, y: 0, width: 0 };
    for (const sp of Family.allSpousesOf(visible, m)) {
      if (!visMap.has(sp.id)) continue;
      if (!hasParentIn(sp, visMap) && !nodeByMember.has(sp.id)) {
        n.spouses.push(sp);
        attachedAsSpouse.add(sp.id);
      }
    }
    // Keep non-divorced spouses closer to primary
    n.spouses.sort((a, b) => (Family.isDivorcedPair(m, a) ? 1 : 0) - (Family.isDivorcedPair(m, b) ? 1 : 0));
    nodeByMember.set(m.id, n);
  }

  for (const sid of attachedAsSpouse) nodeByMember.delete(sid);

  for (const m of visible) {
    if (!nodeByMember.has(m.id) && !attachedAsSpouse.has(m.id)) {
      nodeByMember.set(m.id, { member: m, spouses: [], children: [], depth: 0, x: 0, y: 0, width: 0 });
    }
  }

  const roots = [];
  for (const n of nodeByMember.values()) {
    const m = n.member;
    let parent = nodeByMember.get(m.fatherId) || null;
    if (!parent) parent = nodeByMember.get(m.motherId) || null;
    if (!parent && m.fatherId) parent = findNodeContainingSpouse(nodeByMember, m.fatherId);
    if (!parent && m.motherId) parent = findNodeContainingSpouse(nodeByMember, m.motherId);
    if (!parent || parent === n) roots.push(n);
    else parent.children.push(n);
  }

  const measure = (n) => {
    n.children.sort((a, b) => {
      if (n.spouses.length > 1) {
        const sa = spouseIndexOf(n, a);
        const sb = spouseIndexOf(n, b);
        if (sa !== sb) return sa - sb;
      }
      const oa = a.member.order > 0 ? a.member.order : 9999;
      const ob = b.member.order > 0 ? b.member.order : 9999;
      if (oa !== ob) return oa - ob;
      return a.member.name.localeCompare(b.member.name, 'vi');
    });
    let childrenW = 0;
    for (const c of n.children) childrenW += measure(c) + H_GAP;
    if (n.children.length) childrenW -= H_GAP;
    n.width = Math.max(unitWidth(n), childrenW);
    return n.width;
  };

  const place = (n, left) => {
    const gen = Math.max(1, genMap.get(n.member.id) || 1);
    n.depth = gen - 1;
    n.x = left + (n.width - unitWidth(n)) / 2;
    n.y = TOP_PAD + n.depth * (CARD_H + V_GAP);
    let childrenW = 0;
    for (const c of n.children) childrenW += c.width + H_GAP;
    if (n.children.length) childrenW -= H_GAP;
    let childLeft = left + (n.width - childrenW) / 2;
    for (const c of n.children) {
      place(c, childLeft);
      childLeft += c.width + H_GAP;
    }
  };

  for (const r of roots) measure(r);
  roots.sort((a, b) => {
    const ca = subtreeCount(a);
    const cb = subtreeCount(b);
    if (ca !== cb) return cb - ca;
    return a.member.name.localeCompare(b.member.name, 'vi');
  });

  let x = RAIL_W + 22;
  for (const r of roots) {
    place(r, x);
    x += r.width + H_GAP * 1.6;
  }
  return { roots, genMap };
}

function findMemberCenter(roots, memberId) {
  const walk = (n) => {
    if (n.member.id === memberId) return [n.x + CARD_W / 2, n.y + CARD_H / 2];
    for (let i = 0; i < n.spouses.length; i++) {
      if (n.spouses[i].id === memberId) {
        const sx = n.x + (i + 1) * (CARD_W + SPOUSE_GAP);
        return [sx + CARD_W / 2, n.y + CARD_H / 2];
      }
    }
    for (const c of n.children) {
      const r = walk(c);
      if (r) return r;
    }
    return null;
  };
  for (const r of roots) {
    const res = walk(r);
    if (res) return res;
  }
  return null;
}

function sidePalette(side, dark) {
  if (side === 'ngoai') {
    return {
      band1: dark ? '#2EC4B6' : '#0B8A85',
      band2: dark ? '#1A8D84' : '#14B8A6',
      border: dark ? '#2EC4B6' : '#0B8A85',
      bg1: dark ? '#132125' : '#FFFFFF',
      bg2: dark ? '#141821' : '#ECF9F8',
      pillBg: dark ? '#12272A' : '#E5F6F5',
      pillTxt: dark ? '#5EEAD4' : '#0F766E'
    };
  }
  if (side === 'both') {
    return {
      band1: dark ? '#A78BFA' : '#6D4CBB',
      band2: dark ? '#7C5CBF' : '#8B5CF6',
      border: dark ? '#A78BFA' : '#6D4CBB',
      bg1: dark ? '#1D182A' : '#FFFFFF',
      bg2: dark ? '#141821' : '#F4EFFC',
      pillBg: dark ? '#221B33' : '#F1ECFC',
      pillTxt: dark ? '#C4B5FD' : '#6D4CBB'
    };
  }
  return {
    band1: dark ? '#F08A2E' : '#D62828',
    band2: dark ? '#C94A2A' : '#F47C20',
    border: dark ? '#F08A2E' : '#D62828',
    bg1: dark ? '#211815' : '#FFFFFF',
    bg2: dark ? '#141821' : '#FFF3EE',
    pillBg: dark ? '#2B1C14' : '#FFECEA',
    pillTxt: dark ? '#FDBA74' : '#B91C1C'
  };
}

function isNodeHighlighted(n, focusSet) {
  if (focusSet.has(n.member.id)) return true;
  return n.spouses.some(sp => focusSet.has(sp.id));
}

export function buildTreeSvg({ members, clan, sideTab, dark, focusId = 0 }) {
  const selfId = Family.resolveSelfId(members, clan.selfId, clan.selfName);
  const sides = Family.computeSides(members, selfId);
  const visible = Family.filterBySide(members, sides, sideTab);
  if (!visible.length) {
    return { svg: '', width: 360, height: 220, count: 0, roots: [] };
  }

  const { roots, genMap } = buildForest(visible);
  let totalW = RAIL_W + 220;
  let totalH = TOP_PAD + CARD_H + 36;
  let maxDepth = 0;
  for (const r of roots) {
    totalW = Math.max(totalW, r.x + r.width + 32);
    totalH = Math.max(totalH, subtreeHeight(r) + 36);
    maxDepth = Math.max(maxDepth, subtreeDepth(r));
  }
  const maxGen = maxDepth + 1;
  const focusSet = focusId ? Kinship.directLineageIds(members, focusId) : null;

  const lineNormal = dark ? '#7D6948' : '#C69C62';
  const lineActive = dark ? '#F2CE7E' : '#D62828';
  const lineDim = dark ? 'rgba(125,105,72,0.22)' : 'rgba(198,156,98,0.22)';
  const divorcedLine = dark ? '#EC5A56' : '#DC2626';
  const textMain = dark ? '#F5EFE4' : '#231914';
  const textSub = dark ? '#B8AE9D' : '#645447';
  const goldAccent = dark ? '#E5B552' : '#D4900A';

  const defs = [];
  const bandsSvg = [];
  const edgesSvg = [];
  const cardsSvg = [];

  // 1. Ceremonial Generation Lane Bands & Left-Rail "ĐỜI X" pills (exact Android parity)
  for (let g = 0; g < maxGen; g++) {
    const bandTop = TOP_PAD + g * (CARD_H + V_GAP) - 14;
    const bandBot = bandTop + CARD_H + 28;
    const pillCy = TOP_PAD + g * (CARD_H + V_GAP) + CARD_H / 2;
    if (g % 2 === 0) {
      bandsSvg.push(`<rect x="8" y="${bandTop}" width="${totalW - 16}" height="${bandBot - bandTop}" rx="12" fill="${dark ? 'rgba(229,181,82,0.045)' : 'rgba(212,138,40,0.055)'}"/>`);
    }
    if (g < maxGen - 1) {
      const divY = bandBot + (V_GAP - 28) / 2;
      bandsSvg.push(`<line x1="${RAIL_W + 4}" y1="${divY}" x2="${totalW - 12}" y2="${divY}" stroke="${dark ? 'rgba(229,181,82,0.14)' : 'rgba(201,154,91,0.18)'}" stroke-width="1"/>`);
    }
    bandsSvg.push(
      `<rect x="10" y="${pillCy - 16}" width="${RAIL_W - 18}" height="32" rx="16" fill="${dark ? '#231E15' : '#FFF3DD'}" stroke="${dark ? '#8C6E35' : '#D9A441'}" stroke-width="1.3"/>` +
      `<text x="${10 + (RAIL_W - 18) / 2}" y="${pillCy + 4.5}" text-anchor="middle" fill="${dark ? '#F2CE7E' : '#9C5412'}" font-size="11.5" font-weight="800" font-family="system-ui,-apple-system,sans-serif">ĐỜI ${g + 1}</text>`
    );
  }

  // 2. Draw Member Card
  const drawCard = (m, x, y) => {
    const side = sides.get(m.id) || Family.normalizeSide(m.side);
    const pal = sidePalette(side, dark);
    const role = Kinship.shortRole(members, selfId, m);
    const isSelf = selfId && selfId === m.id;
    const dimmed = focusSet && !focusSet.has(m.id);
    const opacity = dimmed ? '0.32' : '1';
    const avUrl = Storage.getAvatarDataUrl(m.avatar);
    const clipId = `av_clip_${m.id}`;
    const gradBandId = `band_${m.id}`;
    const gradBgId = `bg_${m.id}`;

    defs.push(
      `<linearGradient id="${gradBandId}" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="${pal.band1}"/><stop offset="100%" stop-color="${pal.band2}"/></linearGradient>` +
      `<linearGradient id="${gradBgId}" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${pal.bg1}"/><stop offset="100%" stop-color="${pal.bg2}"/></linearGradient>`
    );

    const cx = x + 26;
    const cy = y + 40;
    let avSvg = '';
    if (avUrl) {
      defs.push(`<clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="18"/></clipPath>`);
      avSvg =
        `<image href="${avUrl}" x="${cx - 18}" y="${cy - 18}" width="36" height="36" preserveAspectRatio="xMidYMid slice" clip-path="url(#${clipId})"/>` +
        `<circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="${pal.band1}" stroke-width="1.6"/>`;
    } else {
      avSvg =
        `<circle cx="${cx}" cy="${cy}" r="18" fill="${pal.band1}"/>` +
        `<text x="${cx}" y="${cy + 5}" text-anchor="middle" fill="#FFFFFF" font-size="14" font-weight="800" font-family="system-ui,-apple-system,sans-serif">${esc(initials(m.name))}</text>`;
    }

    const years = truncate(Family.memberYearsText(m), 21);
    const subLine = m.gioDay && m.gioMonth ? `★ Giỗ ${m.gioDay}/${m.gioMonth} ÂL` : years;
    const badgeText = role ? truncate(role, 20) : `Đời ${genMap.get(m.id) || 1}`;
    const pillW = Math.min(122, Math.max(46, badgeText.length * 6.1 + 16));

    cardsSvg.push(
      `<g class="tree-node" data-member-id="${m.id}" opacity="${opacity}" style="cursor:pointer">` +
      `<rect x="${x}" y="${y}" width="${CARD_W}" height="${CARD_H}" rx="14" fill="url(#${gradBgId})" stroke="${pal.border}" stroke-width="${isSelf ? 2.8 : 2}"/>` +
      `<path d="M${x + 14},${y + 0.8} H${x + CARD_W - 14} Q${x + CARD_W - 0.8},${y + 0.8} ${x + CARD_W - 0.8},${y + 8} H${x + 0.8} Q${x + 0.8},${y + 0.8} ${x + 14},${y + 0.8} Z" fill="url(#${gradBandId})"/>` +
      (!m.alive ? `<rect x="${x + 4}" y="${y + 11}" width="${CARD_W - 8}" height="${CARD_H - 15}" rx="9" fill="none" stroke="${goldAccent}" stroke-opacity="0.35" stroke-width="1"/>` : '') +
      avSvg +
      `<text x="${x + 52}" y="${y + 30}" fill="${textMain}" font-size="12.8" font-weight="800" font-family="system-ui,-apple-system,sans-serif">${esc(truncate(m.name, 17))}</text>` +
      `<text x="${x + 52}" y="${y + 47}" fill="${m.gioDay && m.gioMonth ? (dark ? '#F87171' : '#B91C1C') : textSub}" font-size="10.4" font-family="system-ui,-apple-system,sans-serif">${esc(subLine)}</text>` +
      `<rect x="${x + 51}" y="${y + 56}" width="${pillW}" height="19" rx="9.5" fill="${pal.pillBg}" stroke="${pal.band1}" stroke-opacity="0.45" stroke-width="0.9"/>` +
      `<text x="${x + 59}" y="${y + 69}" fill="${pal.pillTxt}" font-size="9.8" font-weight="700" font-family="system-ui,-apple-system,sans-serif">${esc(badgeText)}</text>` +
      `</g>`
    );
  };

  // 3. Draw Tree Nodes & Per-Spouse Child Connectors (exact Android parity)
  const walkDraw = (n) => {
    const nodeActive = !focusSet || isNodeHighlighted(n, focusSet);

    if (n.children.length > 0) {
      const bySpouse = new Map();
      for (const c of n.children) {
        const spIdx = spouseIndexOf(n, c);
        if (!bySpouse.has(spIdx)) bySpouse.set(spIdx, []);
        bySpouse.get(spIdx).push(c);
      }
      let groupOrd = 0;
      const totalGroups = bySpouse.size;
      for (const [spIdx, groupKids] of bySpouse.entries()) {
        let stemX, startY;
        if (spIdx < 0 || n.spouses.length === 0) {
          stemX = n.x + CARD_W / 2;
          startY = n.y + CARD_H;
        } else if (spIdx === 0) {
          stemX = n.x + CARD_W + SPOUSE_GAP / 2;
          startY = n.y + CARD_H / 2 + 10;
        } else {
          const spLeft = n.x + (spIdx + 1) * (CARD_W + SPOUSE_GAP);
          stemX = spLeft + CARD_W / 2;
          startY = n.y + CARD_H;
        }

        const midFrac = totalGroups > 1 ? (0.42 + groupOrd * 0.16) : 0.50;
        const midY = n.y + CARD_H + V_GAP * Math.min(0.76, midFrac);
        const anyKidHi = groupKids.some(c => !focusSet || isNodeHighlighted(c, focusSet));
        const stemColor = focusSet && nodeActive && anyKidHi ? lineActive : (nodeActive ? lineNormal : lineDim);

        edgesSvg.push(
          `<line x1="${stemX}" y1="${startY}" x2="${stemX}" y2="${midY}" stroke="${stemColor}" stroke-width="${focusSet && stemColor === lineActive ? 2.8 : 2.1}"/>` +
          `<circle cx="${stemX}" cy="${midY}" r="3.4" fill="${stemColor}"/>`
        );

        for (const c of groupKids) {
          const cx = c.x + CARD_W / 2;
          const bHi = focusSet && nodeActive && isNodeHighlighted(c, focusSet);
          const col = bHi ? lineActive : (!focusSet ? lineNormal : lineDim);
          edgesSvg.push(
            `<path d="M${stemX},${midY} H${cx} V${c.y}" fill="none" stroke="${col}" stroke-width="${bHi ? 2.8 : 2}" stroke-linejoin="round"/>` +
            `<circle cx="${cx}" cy="${c.y - 1}" r="2.8" fill="${col}"/>`
          );
        }
        groupOrd++;
      }
    }

    drawCard(n.member, n.x, n.y);

    for (let i = 0; i < n.spouses.length; i++) {
      const sp = n.spouses[i];
      const sx = n.x + (i + 1) * (CARD_W + SPOUSE_GAP);
      const prevRight = sx - SPOUSE_GAP;
      const div = Family.isDivorcedPair(n.member, sp);
      const midY = n.y + CARD_H / 2 + 4;
      edgesSvg.push(
        `<line x1="${prevRight}" y1="${midY}" x2="${sx}" y2="${midY}" stroke="${div ? divorcedLine : goldAccent}" stroke-width="2.2" ${div ? 'stroke-dasharray="4 3"' : ''}/>` +
        `<circle cx="${(prevRight + sx) / 2}" cy="${midY}" r="3.5" fill="${div ? divorcedLine : goldAccent}"/>`
      );
      drawCard(sp, sx, n.y);
    }

    for (const c of n.children) walkDraw(c);
  };

  for (const r of roots) walkDraw(r);

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}" class="family-tree-svg">` +
    `<defs>${defs.join('')}</defs>` +
    `<g class="tree-bands">${bandsSvg.join('')}</g>` +
    `<g class="tree-edges">${edgesSvg.join('')}</g>` +
    `<g class="tree-cards">${cardsSvg.join('')}</g>` +
    `</svg>`;

  return { svg, width: totalW, height: totalH, count: visible.length, roots };
}

/** Attach smooth pan & pinch-zoom controls to a viewport container holding an SVG. */
export function attachPanZoom(viewportEl, stageEl, contentW, contentH, roots, onTapMember, onDropMember) {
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
    const availH = Math.max(120, vh - 58);
    scale = Math.min(1.05, Math.max(0.28, Math.min((vw - 16) / contentW, availH / contentH)));
    tx = (vw - contentW * scale) / 2;
    ty = Math.max(10, (availH - contentH * scale) / 2);
    apply();
  };

  const zoomBy = (factor) => {
    const rect = viewportEl.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const nextScale = Math.min(2.4, Math.max(0.22, scale * factor));
    const ratio = nextScale / scale;
    tx = cx - (cx - tx) * ratio;
    ty = cy - (cy - ty) * ratio;
    scale = nextScale;
    apply();
  };

  const centerOn = (memberId) => {
    const pt = findMemberCenter(roots || [], memberId);
    if (!pt) return false;
    const rect = viewportEl.getBoundingClientRect();
    scale = Math.max(scale, 0.78);
    tx = rect.width / 2 - pt[0] * scale;
    ty = rect.height / 2 - pt[1] * scale;
    apply();
    return true;
  };

  let dragging = false, moved = false;
  let startX = 0, startY = 0, startTx = 0, startTy = 0;
  let pinchDist = 0, pinchScale = 1, pinchMidX = 0, pinchMidY = 0;

  const onTouchStart = (e) => {
    if (e.touches.length === 1) {
      dragging = true; moved = false;
      startX = e.touches[0].clientX; startY = e.touches[0].clientY;
      startTx = tx; startTy = ty;
    } else if (e.touches.length === 2) {
      dragging = false; moved = true;
      pinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY) || 1;
      pinchScale = scale;
      const rect = viewportEl.getBoundingClientRect();
      pinchMidX = (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left;
      pinchMidY = (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top;
      startTx = tx; startTy = ty;
    }
  };
  const onTouchMove = (e) => {
    if (e.touches.length === 1 && dragging && !dragNode) {
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      if (Math.hypot(dx, dy) > 6) moved = true;
      tx = startTx + dx; ty = startTy + dy; apply(); e.preventDefault();
    } else if (e.touches.length === 2) {
      const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY) || 1;
      const nextScale = Math.min(2.4, Math.max(0.22, pinchScale * (dist / pinchDist)));
      const ratio = nextScale / pinchScale;
      tx = pinchMidX - (pinchMidX - startTx) * ratio;
      ty = pinchMidY - (pinchMidY - startTy) * ratio;
      scale = nextScale; apply(); e.preventDefault();
    }
  };
  const onTouchEnd = () => { dragging = false; };
  const onMouseDown = (e) => {
    if (e.button !== 0) return;
    dragging = true; moved = false;
    startX = e.clientX; startY = e.clientY;
    startTx = tx; startTy = ty;
  };
  const onMouseMove = (e) => {
    if (!dragging || dragNode) return;
    const dx = e.clientX - startX; const dy = e.clientY - startY;
    if (Math.hypot(dx, dy) > 5) moved = true;
    tx = startTx + dx; ty = startTy + dy; apply();
  };
  const onMouseUp = () => { dragging = false; };
  const onWheel = (e) => { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.12 : 0.89); };
  const onClick = (e) => {
    if (moved || dragNode) return;
    const node = e.target.closest?.('.tree-node');
    if (node && onTapMember) {
      const id = Number(node.getAttribute('data-member-id'));
      if (id) onTapMember(id);
    }
  };

  // Kéo thả hồ sơ: nhấn giữ thẻ ~400ms rồi kéo thả lên người khác để liên kết.
  let dragNode = null, dragId = 0, pressTimer = null, pressX = 0, pressY = 0;
  const clearPress = () => { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };
  const startNodeDrag = (node, cx, cy) => {
    dragNode = node;
    dragId = Number(node.getAttribute('data-member-id'));
    dragging = false; moved = true;
    node.style.opacity = '0.75';
    node.style.filter = 'drop-shadow(0 6px 14px rgba(0,0,0,.45))';
    moveNodeDrag(cx, cy);
  };
  const moveNodeDrag = (cx, cy) => {
    if (!dragNode) return;
    const dx = (cx - pressX) / scale, dy = (cy - pressY) / scale;
    dragNode.setAttribute('transform', `translate(${dx} ${dy})`);
    dragNode.style.pointerEvents = 'none';
    const under = document.elementFromPoint(cx, cy)?.closest?.('.tree-node');
    stageEl.querySelectorAll('.tree-node').forEach(el => {
      el.style.outline = (under && el === under && el !== dragNode) ? '3px solid #E8A33D' : '';
    });
    dragNode.style.pointerEvents = '';
  };
  const endNodeDrag = (cx, cy) => {
    if (!dragNode) return;
    const node = dragNode, id = dragId;
    dragNode = null; dragId = 0;
    node.removeAttribute('transform');
    node.style.opacity = ''; node.style.filter = '';
    node.style.pointerEvents = 'none';
    const under = document.elementFromPoint(cx, cy)?.closest?.('.tree-node');
    node.style.pointerEvents = '';
    stageEl.querySelectorAll('.tree-node').forEach(el => { el.style.outline = ''; });
    const targetId = under ? Number(under.getAttribute('data-member-id')) : 0;
    if (targetId && targetId !== id && onDropMember) onDropMember(id, targetId);
  };
  const onPointerDown = (e) => {
    const node = e.target.closest?.('.tree-node');
    if (!node || !onDropMember) return;
    pressX = e.clientX; pressY = e.clientY;
    clearPress();
    pressTimer = setTimeout(() => startNodeDrag(node, pressX, pressY), 400);
  };
  const onPointerMove = (e) => {
    if (dragNode) { moveNodeDrag(e.clientX, e.clientY); e.preventDefault(); return; }
    if (pressTimer && Math.hypot(e.clientX - pressX, e.clientY - pressY) > 12) clearPress();
  };
  const onPointerUp = (e) => { clearPress(); endNodeDrag(e.clientX, e.clientY); };
  viewportEl.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', onPointerUp);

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
    centerOn,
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
      viewportEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    }
  };
}
