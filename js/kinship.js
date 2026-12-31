/**
 * Vietnamese Kinship (Xưng hô họ hàng) & Lineage Explorer.
 * Exact 1:1 port of vn.pham.licham.Kinship (v1.5.1 in-law & multi-spouse accurate).
 */
import * as Family from './family.js';

function isParent(e) {
  return e.stepType === 'FATHER' || e.stepType === 'MOTHER';
}

function compareSeniority(x, y) {
  if (x.order > 0 && y.order > 0 && x.order !== y.order) {
    return x.order < y.order ? 1 : -1;
  }
  const yx = Family.extractBirthYear(x.birth);
  const yy = Family.extractBirthYear(y.birth);
  if (yx > 0 && yy > 0 && yx !== yy) {
    return yx < yy ? 1 : -1;
  }
  return 0;
}

function isOlder(x, y) {
  return compareSeniority(x, y) > 0;
}

function isHalfSameFather(a, b) {
  return a.fatherId && a.fatherId === b.fatherId && a.motherId && b.motherId && a.motherId !== b.motherId;
}

function isHalfSameMother(a, b) {
  return a.motherId && a.motherId === b.motherId && a.fatherId && b.fatherId && a.fatherId !== b.fatherId;
}

export function siblingLabel(self, sib) {
  const sibMale = sib.gender === 'Nam';
  const half = isHalfSameFather(self, sib)
    ? ' cùng cha khác mẹ'
    : isHalfSameMother(self, sib)
      ? ' cùng mẹ khác cha'
      : '';
  const cmp = compareSeniority(sib, self);
  if (cmp > 0) return (sibMale ? 'Anh' : 'Chị') + (half || (sibMale ? ' trai' : ' gái'));
  if (cmp < 0) return (sibMale ? 'Em trai' : 'Em gái') + half;
  return (sibMale ? 'Anh/Em trai' : 'Chị/Em gái') + half;
}

function siblingTitle(a, b, cousin) {
  const bMale = b.gender === 'Nam';
  if (!cousin) {
    const half = isHalfSameFather(a, b)
      ? ' cùng cha khác mẹ'
      : isHalfSameMother(a, b)
        ? ' cùng mẹ khác cha'
        : '';
    if (half) {
      const cmp = compareSeniority(b, a);
      if (cmp > 0) return (bMale ? 'Anh' : 'Chị') + half;
      if (cmp < 0) return (bMale ? 'Em trai' : 'Em gái') + half;
      return (bMale ? 'Anh/Em' : 'Chị/Em') + half;
    }
  }
  const suf = cousin ? ' họ' : ' ruột';
  const cmp = compareSeniority(b, a);
  if (cmp > 0) return (bMale ? 'Anh' : 'Chị') + suf;
  if (cmp < 0) return (bMale ? 'Em trai' : 'Em gái') + (cousin ? ' họ' : '');
  return (bMale ? 'Anh/Em trai' : 'Chị/Em gái') + suf;
}

// Danh xưng theo số đời, tự khớp khi thêm nhiều đời.
// Lên: Bố/Mẹ -> Ông/Bà -> Cụ -> Kỵ -> Cụ kỵ -> (hết danh xưng) Tiên tổ đời -N
// Xuống: Con -> Cháu -> Chắt -> Chút -> Chít -> (hết) Hậu duệ đời +N
function ancestorWord(up, male) {
  if (up === 1) return male ? 'Bố' : 'Mẹ';
  if (up === 2) return male ? 'Ông' : 'Bà';
  if (up === 3) return male ? 'Cụ ông' : 'Cụ bà';
  if (up === 4) return male ? 'Kỵ ông' : 'Kỵ bà';
  if (up === 5) return male ? 'Cụ kỵ ông' : 'Cụ kỵ bà';
  return null;
}
function descendantWord(down) {
  return ['Con', 'Cháu', 'Chắt', 'Chút', 'Chít'][down - 1] || null;
}
// Anh/chị/em của tổ tiên đời `up` (up>=2): Bác/Chú/Cô/Cậu/Dì -> Ông bác... -> Cụ bác... -> Kỵ bác...
function elderSiblingWord(up, paternal, male, older) {
  let base;
  if (paternal) base = male ? (older ? 'Bác' : 'Chú') : 'Cô';
  else base = male ? 'Cậu' : 'Dì';
  if (up === 2) return base;
  const prefix = up === 3 ? (male ? 'Ông ' : 'Bà ')
    : up === 4 ? 'Cụ ' : up === 5 ? 'Kỵ ' : up === 6 ? 'Cụ kỵ ' : null;
  if (!prefix) return null;
  return prefix + base.charAt(0).toLowerCase() + base.slice(1);
}

function inferTitle(nodes, edges) {
  const a = nodes[0];
  const b = nodes[nodes.length - 1];
  const bMale = b.gender === 'Nam';
  const n = edges.length;

  if (n === 1) {
    const t = edges[0].stepType;
    if (t === 'FATHER') return 'Bố';
    if (t === 'MOTHER') return 'Mẹ';
    if (t === 'SPOUSE') {
      const div = Family.isDivorcedPair(a, b);
      return (bMale ? 'Chồng' : 'Vợ') + (div ? ' cũ' : '');
    }
    if (t === 'CHILD') return bMale ? 'Con trai' : 'Con gái';
  }

  // Ancestor chain with optional spouse of ancestor
  let upCount = 0;
  let pureUpOrSpouse = true;
  let firstStepPaternal = true;
  let sawFirstUp = false;
  for (let i = 0; i < n; i++) {
    const st = edges[i].stepType;
    if (st === 'FATHER' || st === 'MOTHER') {
      if (!sawFirstUp) {
        firstStepPaternal = st === 'FATHER';
        if (i + 1 < n && edges[i + 1].stepType === 'SPOUSE') {
          firstStepPaternal = st !== 'FATHER';
        }
        sawFirstUp = true;
      }
      upCount++;
    } else if (st === 'SPOUSE' && i > 0 && isParent(edges[i - 1])) {
      // same generation
    } else {
      pureUpOrSpouse = false;
      break;
    }
  }
  if (pureUpOrSpouse && upCount >= 1) {
    const side = firstStepPaternal ? 'nội' : 'ngoại';
    if (upCount === 1) {
      if (n === 2 && edges[1].stepType === 'SPOUSE') {
        const div = Family.isDivorcedPair(nodes[1], b);
        if (edges[0].stepType === 'FATHER') {
          if (div) return 'Vợ cũ của Bố';
          if (a.motherId && a.motherId !== b.id) return 'Mẹ kế';
        } else {
          if (div) return 'Chồng cũ của Mẹ';
          if (a.fatherId && a.fatherId !== b.id) return 'Bố dượng';
        }
      }
      return bMale ? 'Bố' : 'Mẹ';
    }
    const aw = ancestorWord(upCount, bMale);
    if (aw) return `${aw} ${side}`;
    return `Tiên tổ bên ${side} (đời -${upCount})`;
  }

  // Pure downward chain
  if (edges.every(e => e.stepType === 'CHILD')) {
    const paternal = nodes[1].gender === 'Nam';
    if (n === 2) return `Cháu ${paternal ? 'nội' : 'ngoại'}`;
    const dw = descendantWord(n);
    if (dw) return dw;
    return `Hậu duệ (đời +${n})`;
  }

  // Siblings
  if (n === 2 && isParent(edges[0]) && edges[1].stepType === 'CHILD') {
    return siblingTitle(a, b, false);
  }

  // Step-child / Ex-spouse's child
  if (n === 2 && edges[0].stepType === 'SPOUSE' && edges[1].stepType === 'CHILD') {
    if (b.fatherId === a.id || b.motherId === a.id) return bMale ? 'Con trai' : 'Con gái';
    const sp = nodes[1];
    const div = Family.isDivorcedPair(a, sp);
    const spWord = (sp.gender === 'Nam' ? 'chồng' : 'vợ') + (div ? ' cũ' : '');
    return `Con riêng của ${spWord}`;
  }

  // Sibling's spouse: UP(1) -> CHILD -> SPOUSE
  if (n === 3 && isParent(edges[0]) && edges[1].stepType === 'CHILD' && edges[2].stepType === 'SPOUSE') {
    const sib = nodes[2];
    const cmp = compareSeniority(sib, a);
    const divTag = Family.isDivorcedPair(sib, b) ? ' cũ' : '';
    if (cmp > 0) return (bMale ? 'Anh rể' : 'Chị dâu') + divTag;
    if (cmp < 0) return (bMale ? 'Em rể' : 'Em dâu') + divTag;
    return (bMale ? 'Anh/Em rể' : 'Chị/Em dâu') + divTag;
  }

  // Spouse's sibling: SPOUSE -> UP(1) -> CHILD
  if (n === 3 && edges[0].stepType === 'SPOUSE' && isParent(edges[1]) && edges[2].stepType === 'CHILD') {
    const mySpouse = nodes[1];
    const spSide = mySpouse.gender === 'Nữ' ? 'vợ' : 'chồng';
    const cmp = compareSeniority(b, mySpouse);
    if (cmp > 0) return `${bMale ? 'Anh ' : 'Chị '}${spSide}`;
    if (cmp < 0) return `${bMale ? 'Em trai ' : 'Em gái '}${spSide}`;
    return `${bMale ? 'Anh/Em trai ' : 'Chị/Em gái '}${spSide}`;
  }

  // Co-sibling-in-law: SPOUSE -> UP(1) -> CHILD -> SPOUSE
  if (n === 4 && edges[0].stepType === 'SPOUSE' && isParent(edges[1]) && edges[2].stepType === 'CHILD' && edges[3].stepType === 'SPOUSE') {
    const mySpouse = nodes[1];
    const theirSpouse = nodes[3];
    const cmp = compareSeniority(theirSpouse, mySpouse);
    const bothHusbandsOfSisters = mySpouse.gender === 'Nữ' && theirSpouse.gender === 'Nữ' && a.gender === 'Nam' && bMale;
    const cotCheo = bothHusbandsOfSisters ? ' (cột chèo)' : '';
    if (cmp > 0) return (bMale ? 'Anh rể' : 'Chị dâu') + cotCheo;
    if (cmp < 0) return (bMale ? 'Em rể' : 'Em dâu') + cotCheo;
    return (bMale ? 'Anh/Em rể' : 'Chị/Em dâu') + cotCheo;
  }

  // Spouse's parents
  if (n === 2 && edges[0].stepType === 'SPOUSE' && isParent(edges[1])) {
    const viaWife = nodes[1].gender === 'Nữ';
    return `${bMale ? 'Bố ' : 'Mẹ '}${viaWife ? 'vợ' : 'chồng'}`;
  }

  // Spouse's grandparents/ancestors
  if (n >= 3 && edges[0].stepType === 'SPOUSE' && isParent(edges[1])) {
    let spUp = 0;
    let okAnc = true;
    const firstSpPaternal = edges[1].stepType === 'FATHER';
    for (let i = 1; i < n; i++) {
      const st = edges[i].stepType;
      if (st === 'FATHER' || st === 'MOTHER') spUp++;
      else if (st === 'SPOUSE' && i > 1 && isParent(edges[i - 1])) {
        // ok
      } else {
        okAnc = false;
        break;
      }
    }
    if (okAnc && spUp >= 2) {
      const spWord = nodes[1].gender === 'Nữ' ? 'vợ' : 'chồng';
      const pSide = firstSpPaternal ? 'nội' : 'ngoại';
      const aw = ancestorWord(spUp, bMale);
      if (aw) return `${aw} ${pSide} ${spWord}`;
      return `Tiên tổ bên ${spWord} (đời -${spUp})`;
    }
  }

  // Co-parents-in-law (Thông gia)
  if (n === 3 && edges[0].stepType === 'CHILD' && edges[1].stepType === 'SPOUSE' && isParent(edges[2])) {
    return bMale ? 'Ông thông gia' : 'Bà thông gia';
  }

  // Descendant-in-law: CHILD^k -> SPOUSE (Con/Cháu/Chắt/Chút/Chít dâu/rể)
  if (n >= 2 && edges[n - 1].stepType === 'SPOUSE'
      && edges.slice(0, n - 1).every(e => e.stepType === 'CHILD')) {
    const dw = descendantWord(n - 1);
    if (dw) return `${dw} ${bMale ? 'rể' : 'dâu'}`;
    return `Hậu duệ ${bMale ? 'rể' : 'dâu'} (đời +${n - 1})`;
  }

  // Nephew/Niece-in-law, any depth: UP -> CHILD^(k) -> SPOUSE
  if (n >= 4 && isParent(edges[0]) && edges[n - 1].stepType === 'SPOUSE'
      && edges.slice(1, n - 1).every(e => e.stepType === 'CHILD')) {
    const dw = descendantWord(n - 2);
    if (dw) return `${dw} ${bMale ? 'rể' : 'dâu'}`;
    return `Hậu duệ ${bMale ? 'rể' : 'dâu'} (đời +${n - 2})`;
  }

  // Spouse's nephew/niece, any depth: SPOUSE -> UP -> CHILD^(k)
  if (n >= 4 && edges[0].stepType === 'SPOUSE' && isParent(edges[1])
      && edges.slice(2).every(e => e.stepType === 'CHILD')) {
    const spWord = nodes[1].gender === 'Nữ' ? 'vợ' : 'chồng';
    const dw = descendantWord(n - 2);
    if (dw) return `${dw} bên ${spWord}`;
    return `Hậu duệ bên ${spWord} (đời +${n - 2})`;
  }

  // Cousin's spouse
  if (n === 5 && isParent(edges[0]) && isParent(edges[1]) && edges[2].stepType === 'CHILD' && edges[3].stepType === 'CHILD' && edges[4].stepType === 'SPOUSE') {
    const cmp = compareSeniority(nodes[3], nodes[1]);
    if (cmp > 0) return bMale ? 'Anh rể họ' : 'Chị dâu họ';
    if (cmp < 0) return bMale ? 'Em rể họ' : 'Em dâu họ';
    return bMale ? 'Anh/Em rể họ' : 'Chị/Em dâu họ';
  }

  // Spouse's uncle/aunt
  if (n === 4 && edges[0].stepType === 'SPOUSE' && isParent(edges[1]) && isParent(edges[2]) && edges[3].stepType === 'CHILD') {
    const spWord = nodes[1].gender === 'Nữ' ? 'vợ' : 'chồng';
    const paternal = edges[1].stepType === 'FATHER';
    const cmp = compareSeniority(b, nodes[2]);
    if (paternal) {
      if (bMale) return `${cmp > 0 ? 'Bác ' : 'Chú '}${spWord}`;
      return `Cô ${spWord}`;
    }
    return `${bMale ? 'Cậu ' : 'Dì '}${spWord}`;
  }

  // Spouse's elder relatives, any depth: SPOUSE -> UP^k -> CHILD (k>=2)
  if (n >= 4 && edges[0].stepType === 'SPOUSE' && edges[n - 1].stepType === 'CHILD'
      && edges.slice(1, n - 1).every(e => isParent(e))) {
    const spWord = nodes[1].gender === 'Nữ' ? 'vợ' : 'chồng';
    const paternal = edges[1].stepType === 'FATHER';
    const cmp = compareSeniority(b, nodes[n - 2]);
    const w = elderSiblingWord(n - 1, paternal, bMale, cmp > 0);
    if (w) return `${w} ${spWord}`;
    return `Bậc trưởng bối bên ${spWord} (đời +${n - 2})`;
  }

  // Own elder relatives, any depth: UP^k -> CHILD (k>=3; k=2 handled below)
  if (n >= 4 && edges[n - 1].stepType === 'CHILD'
      && edges.slice(0, n - 1).every(e => isParent(e))) {
    const paternal = edges[0].stepType === 'FATHER';
    const cmp = compareSeniority(b, nodes[n - 2]);
    const w = elderSiblingWord(n - 1, paternal, bMale, cmp > 0);
    if (w) return w;
    return `Bậc trưởng bối (đời +${n - 2})`;
  }

  // Elder relative's spouse, any depth: UP^k -> CHILD -> SPOUSE (k>=3)
  if (n >= 5 && edges[n - 1].stepType === 'SPOUSE' && edges[n - 2].stepType === 'CHILD'
      && edges.slice(0, n - 2).every(e => isParent(e))) {
    const paternal = edges[0].stepType === 'FATHER';
    const ua = nodes[n - 2];
    const cmp = compareSeniority(ua, nodes[n - 3]);
    const w = elderSiblingWord(n - 2, paternal, ua.gender === 'Nam', cmp > 0);
    if (w) return `${bMale ? 'Chồng' : 'Vợ'} của ${w}`;
    return `Bậc trưởng bối (đời +${n - 3})`;
  }

  // Uncles / Aunts
  if (n === 3 && isParent(edges[0]) && isParent(edges[1]) && edges[2].stepType === 'CHILD') {
    const paternal = edges[0].stepType === 'FATHER';
    const parent = nodes[1];
    const older = isOlder(b, parent);
    if (paternal) {
      if (bMale) return older ? 'Bác ruột' : 'Chú ruột';
      return older ? 'Bác gái (Cô)' : 'Cô ruột';
    }
    return bMale ? 'Cậu ruột' : 'Dì ruột';
  }

  // Uncle/Aunt's spouse
  if (n === 4 && isParent(edges[0]) && isParent(edges[1]) && edges[2].stepType === 'CHILD' && edges[3].stepType === 'SPOUSE') {
    const paternal = edges[0].stepType === 'FATHER';
    const parent = nodes[1];
    const ua = nodes[3];
    const older = isOlder(ua, parent);
    if (paternal) {
      if (ua.gender === 'Nam') return older ? 'Bác dâu' : 'Thím';
      return 'Chú rể (Dượng)';
    }
    return ua.gender === 'Nam' ? 'Mợ' : 'Dượng';
  }

  // Nephew / Niece
  if (n === 3 && isParent(edges[0]) && edges[1].stepType === 'CHILD' && edges[2].stepType === 'CHILD') {
    return 'Cháu (con anh/chị/em)';
  }

  // First cousins
  if (n === 4 && isParent(edges[0]) && isParent(edges[1]) && edges[2].stepType === 'CHILD' && edges[3].stepType === 'CHILD') {
    const parentA = nodes[1];
    const parentB = nodes[3];
    if (parentA.order > 0 && parentB.order > 0 && parentA.order !== parentB.order) {
      if (parentB.order < parentA.order) return bMale ? 'Anh họ' : 'Chị họ';
      return 'Em họ';
    }
    return 'Anh/Chị/Em họ';
  }

  // Great-uncle / Great-aunt
  if (n === 4 && isParent(edges[0]) && isParent(edges[1]) && isParent(edges[2]) && edges[3].stepType === 'CHILD') {
    const paternal = edges[0].stepType === 'FATHER';
    if (paternal) return bMale ? 'Ông bác / Ông chú' : 'Bà cô';
    return bMale ? 'Ông cậu' : 'Bà dì';
  }

  // General fallback
  let genDiff = 0;
  for (const e of edges) {
    if (isParent(e)) genDiff++;
    else if (e.stepType === 'CHILD') genDiff--;
  }
  const sideTag = isParent(edges[0]) ? (edges[0].stepType === 'FATHER' ? ' nội' : ' ngoại') : '';
  if (genDiff >= 2) {
    const aw = ancestorWord(genDiff, bMale);
    if (aw) return `${aw}${sideTag} (họ)`;
    return `Tiên tổ${sideTag} (đời -${genDiff})`;
  }
  if (genDiff === 1) {
    if (sideTag === ' ngoại') return bMale ? 'Cậu / Dượng' : 'Dì / Mợ';
    return bMale ? 'Bác / Chú' : 'Cô / Bác gái';
  }
  if (genDiff === 0) return 'Anh / Chị / Em (họ hàng)';
  const dw = descendantWord(-genDiff);
  if (dw) return `${dw} (họ)`;
  return `Hậu duệ (đời +${-genDiff})`;
}

export function compute(members, idA, idB) {
  const map = Family.byId(members);
  const a = map.get(idA);
  const b = map.get(idB);
  if (!a || !b) return null;
  if (idA === idB) {
    return { aCallsB: 'Bản thân', bCallsA: 'Bản thân', summary: 'Cùng một thành viên', pathSteps: [a.name] };
  }

  const adj = new Map();
  for (const m of members) adj.set(m.id, []);
  const addEdge = (from, to, stepType, label) => {
    const list = adj.get(from);
    if (!list.some(e => e.to === to)) list.push({ to, stepType, label });
  };

  for (const m of members) {
    let fid = m.fatherId;
    let mid = m.motherId;
    if (fid && !mid && map.has(fid)) {
      const father = map.get(fid);
      if (father.spouseId && map.has(father.spouseId) && !Family.isDivorcedPair(father, map.get(father.spouseId))) {
        mid = father.spouseId;
      }
    } else if (mid && !fid && map.has(mid)) {
      const mother = map.get(mid);
      if (mother.spouseId && map.has(mother.spouseId) && !Family.isDivorcedPair(mother, map.get(mother.spouseId))) {
        fid = mother.spouseId;
      }
    }
    if (fid && map.has(fid)) {
      addEdge(m.id, fid, 'FATHER', 'Cha');
      addEdge(fid, m.id, 'CHILD', 'Con');
    }
    if (mid && map.has(mid)) {
      addEdge(m.id, mid, 'MOTHER', 'Mẹ');
      addEdge(mid, m.id, 'CHILD', 'Con');
    }
    for (const sp of Family.allSpousesOf(members, m)) {
      const div = Family.isDivorcedPair(m, sp);
      const lbl = (sp.gender === 'Nữ' ? 'Vợ' : 'Chồng') + (div ? ' cũ' : '');
      addEdge(m.id, sp.id, 'SPOUSE', lbl);
    }
  }

  const q = [idA];
  const prevNode = new Map([[idA, -1]]);
  const prevEdge = new Map();
  let found = false;
  let qi = 0;
  while (qi < q.length) {
    const u = q[qi++];
    if (u === idB) {
      found = true;
      break;
    }
    for (const e of (adj.get(u) || [])) {
      if (!prevNode.has(e.to)) {
        prevNode.set(e.to, u);
        prevEdge.set(e.to, e);
        q.push(e.to);
      }
    }
  }
  if (!found) return null;

  const nodes = [];
  const edges = [];
  let cur = idB;
  while (cur !== -1) {
    nodes.push(map.get(cur));
    if (prevEdge.has(cur)) edges.push(prevEdge.get(cur));
    cur = prevNode.get(cur);
  }
  nodes.reverse();
  edges.reverse();

  const pathSteps = [nodes[0].name];
  for (let i = 0; i < edges.length; i++) {
    pathSteps.push(`→ (${edges[i].label}) ${nodes[i + 1].name}`);
  }

  const aCallsB = inferTitle(nodes, edges);
  const revNodes = [...nodes].reverse();
  const revEdges = [];
  for (let i = edges.length - 1; i >= 0; i--) {
    const e = edges[i];
    const to = nodes[i];
    if (e.stepType === 'FATHER' || e.stepType === 'MOTHER') {
      revEdges.push({ to: to.id, stepType: 'CHILD', label: 'Con' });
    } else if (e.stepType === 'CHILD') {
      const st = to.gender === 'Nữ' ? 'MOTHER' : 'FATHER';
      revEdges.push({ to: to.id, stepType: st, label: to.gender === 'Nữ' ? 'Mẹ' : 'Cha' });
    } else {
      const div = Family.isDivorcedPair(nodes[i + 1], to);
      revEdges.push({ to: to.id, stepType: 'SPOUSE', label: (to.gender === 'Nữ' ? 'Vợ' : 'Chồng') + (div ? ' cũ' : '') });
    }
  }
  const bCallsA = inferTitle(revNodes, revEdges);
  return {
    aCallsB,
    bCallsA,
    summary: `${a.name} gọi ${b.name} là ${aCallsB} · ${b.name} gọi ${a.name} là ${bCallsA}`,
    pathSteps
  };
}

export function shortRole(members, selfId, target) {
  if (!selfId || !target) return '';
  if (selfId === target.id) return 'Tôi';
  const r = compute(members, selfId, target.id);
  return r ? r.aCallsB : '';
}

export function directLineageIds(members, focusId) {
  const out = new Set();
  if (!focusId) return out;
  const map = Family.byId(members);
  if (!map.has(focusId)) return out;
  const up = [focusId];
  while (up.length) {
    const id = up.shift();
    if (out.has(id)) continue;
    out.add(id);
    const m = map.get(id);
    if (m) {
      if (m.fatherId) up.push(m.fatherId);
      if (m.motherId) up.push(m.motherId);
    }
  }
  const down = [focusId];
  const seen = new Set();
  while (down.length) {
    const id = down.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    out.add(id);
    const m = map.get(id);
    if (m) {
      for (const sp of Family.allSpousesOf(members, m)) out.add(sp.id);
      for (const c of Family.childrenOf(members, id)) down.push(c.id);
    }
  }
  return out;
}
