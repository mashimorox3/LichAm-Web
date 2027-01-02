/**
 * Vietnamese Genealogy (Gia phả) domain engine & Notes/Gio projection.
 * 100% schema-compatible with Android vn.pham.licham.Family / Notes / GioNotes.
 * Contains ZERO hardcoded private family data.
 */
import * as Lunar from './lunar.js';

export const REPEAT_ONCE = 0;
export const REPEAT_MONTHLY = 1;
export const REPEAT_YEARLY = 2;

export function defaultClanInfo() {
  return {
    title: 'Gia phả dòng họ',
    desc: 'Lưu giữ cội nguồn & truyền thống gia đình',
    origin: '',
    ancestralHall: '',
    precepts: 'Uống nước nhớ nguồn · Kính tổ trọng tông · Anh em hòa thuận · Giữ gìn gia phong.',
    selfId: 0
  };
}

// Mẫu chung cho dữ liệu điền tự động (AI/import): Viết Hoa Chữ Cái Đầu.
// Người dùng sửa tay thì giữ nguyên ý người dùng, không ép mẫu này.
export function titleCase(str) {
  return String(str || '').trim().replace(/\s+/g, ' ')
    .toLowerCase().replace(/(^|\s|[-/])(\p{L})/gu, (m, p1, p2) => p1 + p2.toUpperCase());
}
export function titleCaseMemberFields(m) {
  for (const f of ['name', 'hometown', 'address', 'grave', 'job', 'branch', 'roleTitle', 'tenHuy']) {
    if (m[f]) m[f] = titleCase(m[f]);
  }
  return m;
}

export function normalizeMember(o = {}) {
  const m = {
    id: Number(o.id) || Date.now(),
    name: String(o.name || '').trim(),
    gender: o.gender === 'Nữ' ? 'Nữ' : 'Nam',
    fatherId: Number(o.fatherId) || 0,
    motherId: Number(o.motherId) || 0,
    spouseId: Number(o.spouseId) || 0,
    alive: o.alive !== undefined ? Boolean(o.alive) : true,
    birth: String(o.birth || ''),
    deathLunar: String(o.deathLunar || ''),
    gioDay: Number(o.gioDay) || 0,
    gioMonth: Number(o.gioMonth) || 0,
    phapDanh: String(o.phapDanh || ''),
    hometown: String(o.hometown || ''),
    grave: String(o.grave || ''),
    job: String(o.job || ''),
    bio: String(o.bio || ''),
    order: Number(o.order) || 0,
    side: normalizeSide(o.side),
    displayTitle: String(o.displayTitle || ''),
    gioAdvance: o.gioAdvance !== undefined ? Number(o.gioAdvance) : 1,
    gioHour: o.gioHour !== undefined ? Number(o.gioHour) : 19,
    gioMinute: o.gioMinute !== undefined ? Number(o.gioMinute) : 0,
    tenHuy: String(o.tenHuy || ''),
    branch: String(o.branch || ''),
    roleTitle: String(o.roleTitle || ''),
    birthLunar: String(o.birthLunar || ''),
    deathSolar: String(o.deathSolar || ''),
    phone: String(o.phone || ''),
    address: String(o.address || ''),
    avatar: String(o.avatar || ''),
    adoptiveFatherId: Number(o.adoptiveFatherId) || 0,
    adoptiveMotherId: Number(o.adoptiveMotherId) || 0,
    extraSpouseIds: [],
    divorcedSpouseIds: [],
    unlinkedIds: Array.isArray(o.unlinkedIds) ? [...new Set(o.unlinkedIds.map(Number).filter(Boolean))] : [],
    events: []
  };
  if (Array.isArray(o.extraSpouseIds)) {
    const seen = new Set([0, m.spouseId]);
    for (const x of o.extraSpouseIds) {
      const sid = Number(x) || 0;
      if (!seen.has(sid)) {
        seen.add(sid);
        m.extraSpouseIds.push(sid);
      }
    }
  }
  if (Array.isArray(o.divorcedSpouseIds)) {
    const seen = new Set([0]);
    for (const x of o.divorcedSpouseIds) {
      const sid = Number(x) || 0;
      if (!seen.has(sid)) {
        seen.add(sid);
        m.divorcedSpouseIds.push(sid);
      }
    }
  }
  if (Array.isArray(o.events)) {
    for (const ev of o.events) {
      if (ev && (ev.year || ev.title)) {
        m.events.push({ year: String(ev.year || '').trim(), title: String(ev.title || '').trim() });
      }
    }
  }
  return m;
}

export function serializeMember(m) {
  const o = {
    id: m.id,
    name: m.name,
    gender: m.gender,
    fatherId: m.fatherId || 0,
    motherId: m.motherId || 0,
    spouseId: m.spouseId || 0,
    alive: Boolean(m.alive),
    birth: m.birth || '',
    deathLunar: m.deathLunar || '',
    gioDay: m.gioDay || 0,
    gioMonth: m.gioMonth || 0,
    phapDanh: m.phapDanh || '',
    hometown: m.hometown || '',
    grave: m.grave || '',
    job: m.job || '',
    bio: m.bio || '',
    order: m.order || 0,
    side: normalizeSide(m.side),
    displayTitle: m.displayTitle || '',
    gioAdvance: m.gioAdvance ?? 1,
    gioHour: m.gioHour ?? 19,
    gioMinute: m.gioMinute ?? 0
  };
  if (m.unlinkedIds?.length) o.unlinkedIds = m.unlinkedIds;
  if (m.tenHuy) o.tenHuy = m.tenHuy;
  if (m.branch) o.branch = m.branch;
  if (m.roleTitle) o.roleTitle = m.roleTitle;
  if (m.birthLunar) o.birthLunar = m.birthLunar;
  if (m.deathSolar) o.deathSolar = m.deathSolar;
  if (m.phone) o.phone = m.phone;
  if (m.address) o.address = m.address;
  if (m.avatar) o.avatar = m.avatar;
  if (m.adoptiveFatherId) o.adoptiveFatherId = m.adoptiveFatherId;
  if (m.adoptiveMotherId) o.adoptiveMotherId = m.adoptiveMotherId;
  if (m.extraSpouseIds && m.extraSpouseIds.length) o.extraSpouseIds = [...m.extraSpouseIds];
  if (m.divorcedSpouseIds && m.divorcedSpouseIds.length) o.divorcedSpouseIds = [...m.divorcedSpouseIds];
  if (m.events && m.events.length) o.events = m.events.map(e => ({ year: e.year, title: e.title }));
  return o;
}

export function normalizeSide(side) {
  if (side === 'ngoai') return 'ngoai';
  if (side === 'both') return 'both';
  return 'noi';
}

export function memberYearsText(m) {
  const b = m.birth ? m.birth : (m.birthLunar ? `${m.birthLunar} ÂL` : '?');
  if (m.alive) return `Sinh: ${b}`;
  const d = m.deathLunar ? `${m.deathLunar} ÂL` : (m.deathSolar || '?');
  return `${b} – ${d}`;
}

export function byId(members) {
  const map = new Map();
  for (const m of members) map.set(m.id, m);
  return map;
}

export function extractBirthYear(s) {
  if (!s) return 0;
  const match = String(s).match(/(18|19|20)\d{2}/);
  return match ? parseInt(match[0], 10) : 0;
}

export function isDivorced(a, spouseId) {
  return Boolean(a && spouseId && a.divorcedSpouseIds && a.divorcedSpouseIds.includes(spouseId));
}

export function isDivorcedPair(a, b) {
  if (!a || !b) return false;
  return (a.divorcedSpouseIds && a.divorcedSpouseIds.includes(b.id)) ||
    (b.divorcedSpouseIds && b.divorcedSpouseIds.includes(a.id));
}

export function allSpousesOf(members, m) {
  const map = byId(members);
  const out = [];
  const seen = new Set();
  if (m.spouseId && map.has(m.spouseId) && !seen.has(m.spouseId)) {
    seen.add(m.spouseId);
    out.push(map.get(m.spouseId));
  }
  for (const sid of (m.extraSpouseIds || [])) {
    if (sid && map.has(sid) && !seen.has(sid)) {
      seen.add(sid);
      out.push(map.get(sid));
    }
  }
  for (const other of members) {
    if (other.id === m.id) continue;
    if ((other.spouseId === m.id || (other.extraSpouseIds || []).includes(m.id)) && !seen.has(other.id)) {
      seen.add(other.id);
      out.push(other);
    }
  }
  return out;
}

export function childrenOf(members, parentId) {
  const out = members.filter(m => m.fatherId === parentId || m.motherId === parentId);
  out.sort((a, b) => {
    const oa = a.order > 0 ? a.order : 9999;
    const ob = b.order > 0 ? b.order : 9999;
    if (oa !== ob) return oa - ob;
    const ya = extractBirthYear(a.birth);
    const yb = extractBirthYear(b.birth);
    if (ya > 0 && yb > 0 && ya !== yb) return ya - yb;
    return a.name.localeCompare(b.name, 'vi');
  });
  return out;
}

export function siblingsOf(members, m) {
  if (!m.fatherId && !m.motherId) return [];
  const out = members.filter(x => {
    if (x.id === m.id) return false;
    return (m.fatherId && x.fatherId === m.fatherId) || (m.motherId && x.motherId === m.motherId);
  });
  out.sort((a, b) => {
    const oa = a.order > 0 ? a.order : 9999;
    const ob = b.order > 0 ? b.order : 9999;
    if (oa !== ob) return oa - ob;
    const ya = extractBirthYear(a.birth);
    const yb = extractBirthYear(b.birth);
    if (ya > 0 && yb > 0 && ya !== yb) return ya - yb;
    return a.name.localeCompare(b.name, 'vi');
  });
  return out;
}

export function wouldCreateCycle(members, childId, candidateParentId) {
  if (!childId || !candidateParentId) return false;
  if (childId === candidateParentId) return true;
  const map = byId(members);
  const visited = new Set();
  const stack = [candidateParentId];
  while (stack.length) {
    const cur = stack.pop();
    if (cur === childId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const m = map.get(cur);
    if (m) {
      if (m.fatherId) stack.push(m.fatherId);
      if (m.motherId) stack.push(m.motherId);
    }
  }
  return false;
}

export function addSpouseLink(all, idA, idB, divorced = false) {
  if (!idA || !idB || idA === idB) return;
  const map = byId(all);
  const a = map.get(idA);
  const b = map.get(idB);
  if (!a || !b) return;
  if (!a.spouseId && !a.extraSpouseIds.includes(idB)) {
    a.spouseId = idB;
  } else if (a.spouseId !== idB && !a.extraSpouseIds.includes(idB)) {
    a.extraSpouseIds.push(idB);
  }
  if (!b.spouseId && !b.extraSpouseIds.includes(idA)) {
    b.spouseId = idA;
  } else if (b.spouseId !== idA && !b.extraSpouseIds.includes(idA)) {
    b.extraSpouseIds.push(idA);
  }
  setDivorced(all, idA, idB, divorced);
}

export function setDivorced(all, idA, idB, divorced) {
  const map = byId(all);
  const a = map.get(idA);
  const b = map.get(idB);
  if (a) {
    a.divorcedSpouseIds = a.divorcedSpouseIds.filter(x => x !== idB);
    if (divorced) a.divorcedSpouseIds.push(idB);
  }
  if (b) {
    b.divorcedSpouseIds = b.divorcedSpouseIds.filter(x => x !== idA);
    if (divorced) b.divorcedSpouseIds.push(idA);
  }
}

export function removeSpouseLink(all, idA, idB) {
  const map = byId(all);
  const a = map.get(idA);
  const b = map.get(idB);
  if (a) {
    if (a.spouseId === idB) {
      a.spouseId = a.extraSpouseIds.length ? a.extraSpouseIds.shift() : 0;
    } else {
      a.extraSpouseIds = a.extraSpouseIds.filter(x => x !== idB);
    }
    a.divorcedSpouseIds = a.divorcedSpouseIds.filter(x => x !== idB);
  }
  if (b) {
    if (b.spouseId === idA) {
      b.spouseId = b.extraSpouseIds.length ? b.extraSpouseIds.shift() : 0;
    } else {
      b.extraSpouseIds = b.extraSpouseIds.filter(x => x !== idA);
    }
    b.divorcedSpouseIds = b.divorcedSpouseIds.filter(x => x !== idA);
  }
}

/**
 * Resolve the effective "Tôi" (Self) member ID cleanly when restoring older backups
 * where family_self_id was exported as 0. Mirrors Android Family.loadClanInfo fallback
 * without hardcoding any private personal name.
 */
export function resolveSelfId(members, selfId, selfName = '') {
  if (!Array.isArray(members) || !members.length) return 0;
  const numId = Number(selfId) || 0;
  if (numId && members.some(m => m.id === numId)) return numId;

  const targetName = String(selfName || '').trim().toLowerCase();
  if (targetName) {
    const byName = members.find(m => m.name.trim().toLowerCase() === targetName);
    if (byName) return byName.id;
  }

  // Prefer an alive member marked "both" who already has parents linked (exact match for Self)
  const aliveBothWithParents = members.find(m => m.side === 'both' && m.alive && (m.fatherId || m.motherId));
  if (aliveBothWithParents) return aliveBothWithParents.id;

  const aliveBoth = members.find(m => m.side === 'both' && m.alive);
  if (aliveBoth) return aliveBoth.id;

  const anyBoth = members.find(m => m.side === 'both');
  if (anyBoth) return anyBoth.id;

  return 0;
}

/**
 * Automatically classifies every member into Bên nội ("noi"), Bên ngoại ("ngoai"),
 * or Cả hai ("both") relative to Self. Exact 1:1 port of Family.computeSides.
 */
export function computeSides(members, selfId) {
  const result = new Map();
  for (const m of members) result.set(m.id, normalizeSide(m.side));
  const resolvedId = resolveSelfId(members, selfId);
  const map = byId(members);
  const self = map.get(resolvedId);
  if (!self) return result;

  const selfBranch = new Set();
  const descQ = [self.id];
  if (self.fatherId && self.motherId) {
    for (const m of members) {
      if (m.id !== self.id && m.fatherId === self.fatherId && m.motherId === self.motherId) {
        descQ.push(m.id);
      }
    }
  }
  while (descQ.length) {
    const cur = descQ.pop();
    if (selfBranch.has(cur)) continue;
    selfBranch.add(cur);
    const cm = map.get(cur);
    if (!cm) continue;
    for (const sp of allSpousesOf(members, cm)) selfBranch.add(sp.id);
    for (const ch of childrenOf(members, cur)) descQ.push(ch.id);
  }

  let paternalRoot = self.fatherId;
  let maternalRoot = self.motherId;
  if (!maternalRoot && paternalRoot) {
    const father = map.get(paternalRoot);
    if (father) {
      if (father.spouseId && map.has(father.spouseId) && !isDivorced(father, father.spouseId)) {
        maternalRoot = father.spouseId;
      } else {
        for (const sp of allSpousesOf(members, father)) {
          if (sp.side === 'ngoai' || !isDivorcedPair(father, sp)) {
            maternalRoot = sp.id;
            break;
          }
        }
      }
    }
  } else if (!paternalRoot && maternalRoot) {
    const mother = map.get(maternalRoot);
    if (mother) {
      if (mother.spouseId && map.has(mother.spouseId) && !isDivorced(mother, mother.spouseId)) {
        paternalRoot = mother.spouseId;
      } else {
        for (const sp of allSpousesOf(members, mother)) {
          if (sp.side === 'noi' || !isDivorcedPair(mother, sp)) {
            paternalRoot = sp.id;
            break;
          }
        }
      }
    }
  }

  const collectAncestors = (rootId) => {
    const anc = new Set();
    if (!rootId || !map.has(rootId)) return anc;
    const stack = [rootId];
    while (stack.length) {
      const id = stack.pop();
      if (anc.has(id)) continue;
      anc.add(id);
      const m = map.get(id);
      if (m) {
        if (m.fatherId && map.has(m.fatherId)) stack.push(m.fatherId);
        if (m.motherId && map.has(m.motherId)) stack.push(m.motherId);
      }
    }
    return anc;
  };

  const collectSideClan = (sideRootId, ownAnc, otherAnc, otherSideTag) => {
    const out = new Set();
    if (!sideRootId || !ownAnc.size) return out;
    for (const id of ownAnc) out.add(id);
    const stack = [...ownAnc];
    const visited = new Set(ownAnc);
    while (stack.length) {
      const id = stack.pop();
      for (const ch of childrenOf(members, id)) {
        if (selfBranch.has(ch.id) || otherAnc.has(ch.id)) continue;
        if (!visited.has(ch.id)) {
          visited.add(ch.id);
          out.add(ch.id);
          stack.push(ch.id);
        }
      }
    }
    for (const id of [...out]) {
      const m = map.get(id);
      if (!m) continue;
      for (const sp of allSpousesOf(members, m)) {
        if (selfBranch.has(sp.id) || otherAnc.has(sp.id)) continue;
        if (id === sideRootId && sp.side === otherSideTag) continue;
        out.add(sp.id);
      }
    }
    return out;
  };

  const paternalAnc = collectAncestors(paternalRoot);
  const maternalAnc = collectAncestors(maternalRoot);
  const noiIds = collectSideClan(paternalRoot, paternalAnc, maternalAnc, 'ngoai');
  const ngoaiIds = collectSideClan(maternalRoot, maternalAnc, paternalAnc, 'noi');

  for (const m of members) {
    if (selfBranch.has(m.id)) result.set(m.id, 'both');
    else if (noiIds.has(m.id) && ngoaiIds.has(m.id)) result.set(m.id, 'both');
    else if (noiIds.has(m.id)) result.set(m.id, 'noi');
    else if (ngoaiIds.has(m.id)) result.set(m.id, 'ngoai');
  }
  return result;
}

/**
 * Filter visible members for side tab ("all" | "noi" | "ngoai"),
 * always keeping spouses together with members of that side.
 */
export function filterBySide(members, sidesMap, sideTab) {
  if (sideTab === 'all') return members;
  const keep = new Set();
  for (const m of members) {
    const s = sidesMap.get(m.id) || normalizeSide(m.side);
    if (s === 'both' || s === sideTab) keep.add(m.id);
  }
  // Keep spouses together on both sides
  for (const m of members) {
    if (!keep.has(m.id)) continue;
    for (const sp of allSpousesOf(members, m)) {
      keep.add(sp.id);
    }
  }
  return members.filter(m => keep.has(m.id));
}


/**
 * Chuẩn hoá toàn bộ quan hệ từ trên xuống dưới sau mỗi lần thêm/sửa:
 * - Bỏ liên kết treo/tự trỏ, sửa cha/mẹ đặt nhầm ô giới tính.
 * - Vợ/chồng luôn đối xứng hai chiều, vợ/chồng chính không bị trống khi còn vợ/chồng phụ.
 * - Con có đủ cha+mẹ thì cha mẹ tự thành vợ/chồng; con thiếu một bên thì
 *   tự điền từ vợ/chồng của bên còn lại và từ anh chị em ruột.
 */
export function blockLink(a, b) {
  a.unlinkedIds = [...new Set([...(a.unlinkedIds || []), b.id])];
  b.unlinkedIds = [...new Set([...(b.unlinkedIds || []), a.id])];
}

export function normalizeRelationships(members) {
  const map = byId(members);
  for (const m of members) {
    if (!map.has(m.fatherId) || m.fatherId === m.id) m.fatherId = 0;
    if (!map.has(m.motherId) || m.motherId === m.id) m.motherId = 0;
    if (!map.has(m.spouseId) || m.spouseId === m.id) m.spouseId = 0;
    m.extraSpouseIds = (m.extraSpouseIds || []).filter(id => map.has(id) && id !== m.id && id !== m.spouseId);
    m.divorcedSpouseIds = (m.divorcedSpouseIds || []).filter(id => map.has(id) && id !== m.id);
    const f = map.get(m.fatherId), mo = map.get(m.motherId);
    if (f && f.gender === 'Nữ' && !mo) { m.motherId = m.fatherId; m.fatherId = 0; }
    else if (mo && mo.gender === 'Nam' && !f) { m.fatherId = m.motherId; m.motherId = 0; }
    if (!m.spouseId && m.extraSpouseIds.length) m.spouseId = m.extraSpouseIds.shift();
  }
  const blocked = (a, b) => (a.unlinkedIds || []).includes(b.id) || (b.unlinkedIds || []).includes(a.id);
  for (const m of members) {
    // Liên kết khai rõ ràng thì bỏ chặn cũ
    const explicit = [m.fatherId, m.motherId, m.spouseId, ...(m.extraSpouseIds || [])];
    m.unlinkedIds = (m.unlinkedIds || []).filter(id => map.has(id) && !explicit.includes(id));
  }
  for (let pass = 0; pass < 3; pass++) {
    for (const m of members) {
      for (const sp of allSpousesOf(members, m)) {
        addSpouseLink(members, m.id, sp.id, isDivorcedPair(m, sp));
      }
      const f = map.get(m.fatherId), mo = map.get(m.motherId);
      if (f && mo) {
        if (!blocked(f, mo)) addSpouseLink(members, f.id, mo.id, isDivorcedPair(f, mo));
      } else if (f && !mo) {
        const sp = allSpousesOf(members, f).find(x => x.gender === 'Nữ' && !isDivorcedPair(f, x) && !blocked(m, x));
        if (sp) m.motherId = sp.id;
      } else if (mo && !f) {
        const sp = allSpousesOf(members, mo).find(x => x.gender === 'Nam' && !isDivorcedPair(mo, x) && !blocked(m, x));
        if (sp) m.fatherId = sp.id;
      }
    }
    // Anh chị em ruột chia sẻ cha/mẹ còn thiếu
    for (const m of members) {
      if (m.fatherId && m.motherId) continue;
      for (const sib of members) {
        if (sib.id === m.id) continue;
        const share = (m.fatherId && sib.fatherId === m.fatherId)
          || (m.motherId && sib.motherId === m.motherId);
        if (!share) continue;
        if (!m.fatherId && sib.fatherId && !blocked(m, map.get(sib.fatherId))) m.fatherId = sib.fatherId;
        if (!m.motherId && sib.motherId && !blocked(m, map.get(sib.motherId))) m.motherId = sib.motherId;
      }
    }
  }
  for (const m of members) {
    if (!m.spouseId && m.extraSpouseIds.length) m.spouseId = m.extraSpouseIds.shift();
    m.extraSpouseIds = [...new Set(m.extraSpouseIds)].filter(id => id !== m.spouseId);
  }
  // Mọi nhóm con đều có thứ tự rõ ràng 1..n để phân định Anh/Em,
  // giữ nguyên thứ tự đã sắp xếp, nhóm chưa có thì theo năm sinh/tên.
  const parentIds = new Set();
  for (const m of members) {
    if (m.fatherId) parentIds.add(m.fatherId);
    if (m.motherId) parentIds.add(m.motherId);
  }
  const assigned = new Set();
  for (const pid of parentIds) {
    const kids = childrenOf(members, pid).filter(k => !assigned.has(k.id));
    kids.forEach((k, i) => { k.order = i + 1; assigned.add(k.id); });
  }
  return members;
}

/**
 * Graph-based BFS generation calculation: child = parent + 1, spouse = same gen.
 */
export function generations(members) {
  const map = byId(members);
  // Giải ràng buộc lặp: con = cha/mẹ + 1, vợ = chồng. Chèn người vào giữa
  // cây hay nối nhánh mới thì toàn bộ đời trên/dưới tự giãn khớp lại,
  // không phụ thuộc thứ tự duyệt như BFS gặp trước thắng.
  const level = new Map(members.map(m => [m.id, 0]));
  for (let iter = 0; iter < members.length * 2 + 2; iter++) {
    let changed = false;
    for (const m of members) {
      for (const pid of [m.fatherId, m.motherId]) {
        if (pid && map.has(pid) && level.get(m.id) < level.get(pid) + 1) {
          level.set(m.id, level.get(pid) + 1);
          changed = true;
        }
      }
      for (const sp of allSpousesOf(members, m)) {
        const mx = Math.max(level.get(m.id), level.get(sp.id));
        if (level.get(m.id) !== mx) { level.set(m.id, mx); changed = true; }
        if (level.get(sp.id) !== mx) { level.set(sp.id, mx); changed = true; }
      }
    }
    if (!changed) break;
  }
  // Chuẩn hoá mỗi cụm liên thông về đời 1 ở trên cùng
  const adj = new Map(members.map(m => [m.id, []]));
  for (const m of members) {
    for (const pid of [m.fatherId, m.motherId]) {
      if (pid && map.has(pid)) { adj.get(m.id).push(pid); adj.get(pid).push(m.id); }
    }
    for (const sp of allSpousesOf(members, m)) adj.get(m.id).push(sp.id);
  }
  const gen = new Map();
  for (const start of members) {
    if (gen.has(start.id)) continue;
    const comp = [start.id];
    const seen = new Set([start.id]);
    for (let qi = 0; qi < comp.length; qi++) {
      for (const v of adj.get(comp[qi]) || []) {
        if (!seen.has(v)) { seen.add(v); comp.push(v); }
      }
    }
    const min = Math.min(...comp.map(id => level.get(id)));
    for (const id of comp) gen.set(id, level.get(id) - min + 1);
  }
  return gen;
}

export function allBranches(members) {
  const set = new Set();
  for (const m of members) {
    if (m.branch && m.branch.trim()) set.add(m.branch.trim());
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'vi'));
}

// ---- Notes & Virtual Gio Projection ----------------------------------------

export function normalizeNote(o = {}) {
  return {
    id: Number(o.id) || Date.now(),
    title: String(o.title || '').trim(),
    detail: String(o.detail || ''),
    lunar: o.lunar !== undefined ? Boolean(o.lunar) : true,
    day: Number(o.day) || 1,
    month: Number(o.month) || 1,
    year: Number(o.year) || new Date().getFullYear(),
    repeat: o.repeat !== undefined ? Number(o.repeat) : REPEAT_YEARLY,
    advanceDays: o.advance !== undefined ? Number(o.advance) : (o.advanceDays !== undefined ? Number(o.advanceDays) : 1),
    hour: o.hour !== undefined ? Number(o.hour) : 7,
    minute: o.minute !== undefined ? Number(o.minute) : 0,
    familyId: Number(o.familyId) || 0
  };
}

export function serializeNote(n) {
  return {
    id: n.id,
    title: n.title,
    detail: n.detail || '',
    lunar: Boolean(n.lunar),
    day: n.day,
    month: n.month,
    year: n.year,
    repeat: n.repeat,
    advance: n.advanceDays ?? 1,
    hour: n.hour ?? 7,
    minute: n.minute ?? 0,
    familyId: n.familyId || 0
  };
}

export function virtualGioNote(m) {
  const parts = [];
  if (m.phapDanh) parts.push(`Pháp danh: ${m.phapDanh}`);
  if (m.deathLunar) parts.push(`Ngày mất: ${m.deathLunar} ÂL`);
  if (m.grave) parts.push(m.grave);
  return {
    id: -m.id,
    familyId: m.id,
    isVirtualGio: true,
    title: m.displayTitle || `Giỗ ${m.name}`,
    detail: parts.join(' · '),
    lunar: true,
    day: m.gioDay,
    month: m.gioMonth,
    year: new Date().getFullYear(),
    repeat: REPEAT_YEARLY,
    advanceDays: m.gioAdvance ?? 1,
    hour: m.gioHour ?? 19,
    minute: m.gioMinute ?? 0
  };
}

export function allCalendarNotes(notes, members) {
  const out = notes.map(n => ({ ...n, isVirtualGio: false }));
  for (const m of members) {
    if (m.gioDay > 0 && m.gioMonth > 0) {
      out.push(virtualGioNote(m));
    }
  }
  return out;
}

export function noteOccursOn(note, solar) {
  if (note.lunar) {
    const l = Lunar.fromSolar(solar);
    if (l.leap) return false;
    let dayMatch = l.day === note.day;
    if (!dayMatch && note.day === 30 && l.day === 29) {
      dayMatch = Lunar.fromSolar(Lunar.addDays(solar, 1)).day === 1;
    }
    if (!dayMatch) return false;
    if (note.repeat === REPEAT_MONTHLY) return true;
    if (l.month !== note.month) return false;
    return note.repeat === REPEAT_YEARLY || l.year === note.year;
  } else {
    const lastDay = Lunar.daysInMonth(solar.y, solar.m);
    const dayMatch = solar.d === Math.min(note.day, lastDay);
    if (!dayMatch) return false;
    if (note.repeat === REPEAT_MONTHLY) return true;
    if (solar.m !== note.month) return false;
    return note.repeat === REPEAT_YEARLY || solar.y === note.year;
  }
}

export function nextNoteOccurrence(note, fromSolar) {
  let d = fromSolar;
  for (let i = 0; i < 400; i++) {
    if (noteOccursOn(note, d)) return d;
    d = Lunar.addDays(d, 1);
  }
  return null;
}

export function describeNote(n) {
  const base = `${n.lunar ? 'Âm lịch' : 'Dương lịch'} ${n.day}/${n.month}${n.repeat === REPEAT_ONCE ? '/' + n.year : ''}`;
  const rep = n.repeat === REPEAT_ONCE ? 'một lần' : (n.repeat === REPEAT_MONTHLY ? 'hằng tháng' : 'hằng năm');
  const hh = String(n.hour ?? 7).padStart(2, '0');
  const mm = String(n.minute ?? 0).padStart(2, '0');
  return `${base} · ${rep} · nhắc trước ${n.advanceDays ?? 1} ngày lúc ${hh}:${mm}`;
}
