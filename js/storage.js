/**
 * Offline-first local persistence (IndexedDB + localStorage fallback)
 * with 100% two-way JSON Backup/Restore compatibility with Android LichAm v1.6.0.
 * Secrets (Gemini API key) are stored separately and NEVER included in backups.
 */
import * as Family from './family.js';

const DB_NAME = 'licham_pwa_db';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const STORE_AVATARS = 'avatars';
const SECRET_GEMINI_KEY = 'licham_secret_gemini_api_key';

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) db.createObjectStore(STORE_KV);
      if (!db.objectStoreNames.contains(STORE_AVATARS)) db.createObjectStore(STORE_AVATARS);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function kvGet(key, fallback = null) {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve(req.result !== undefined ? req.result : fallback);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(`licham_kv_${key}`);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }
}

async function kvSet(key, val) {
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      localStorage.setItem(`licham_kv_${key}`, JSON.stringify(val));
    } catch { /* ignore quota */ }
  }
}

// ---- Avatar store (filename -> base64 JPEG string, matching Android Backup) ----

const avatarCache = new Map(); // filename -> dataURL

export async function loadAllAvatars() {
  try {
    const db = await openDb();
    const map = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_AVATARS, 'readonly');
      const store = tx.objectStore(STORE_AVATARS);
      const out = new Map();
      const req = store.openCursor();
      req.onsuccess = () => {
        const cur = req.result;
        if (cur) {
          out.set(String(cur.key), String(cur.value));
          cur.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => reject(req.error);
    });
    avatarCache.clear();
    for (const [k, b64] of map.entries()) {
      avatarCache.set(k, b64.startsWith('data:') ? b64 : `data:image/jpeg;base64,${b64}`);
    }
  } catch {
    // ignore
  }
  return avatarCache;
}

export function getAvatarDataUrl(filename) {
  if (!filename) return '';
  return avatarCache.get(filename) || '';
}

export async function saveAvatarBase64(filename, rawBase64) {
  const cleanB64 = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
  if (!filename || !cleanB64) return;
  avatarCache.set(filename, `data:image/jpeg;base64,${cleanB64}`);
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_AVATARS, 'readwrite');
      tx.objectStore(STORE_AVATARS).put(cleanB64, filename);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function deleteAvatar(filename) {
  if (!filename) return;
  avatarCache.delete(filename);
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_AVATARS, 'readwrite');
      tx.objectStore(STORE_AVATARS).delete(filename);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export function getRawBase64(filename) {
  const dataUrl = avatarCache.get(filename);
  if (!dataUrl) return '';
  return dataUrl.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
}

/** Crop any File/Image to 256x256 square JPEG base64 (upper-center portrait bias). */
export async function fileToAvatarBase64(file) {
  const img = await loadImageFromBlob(file);
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const sx = Math.floor((img.naturalWidth - side) / 2);
  let sy = Math.max(0, Math.floor((img.naturalHeight - side) / 3));
  if (sy + side > img.naturalHeight) sy = Math.floor((img.naturalHeight - side) / 2);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, sx, sy, side, side, 0, 0, 256, 256);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
  return dataUrl.replace(/^data:image\/jpeg;base64,/, '');
}

/**
 * Crop a 256x256 square portrait from an Image/Canvas using Gemini normalized
 * [ymin, xmin, ymax, xmax] in range 0..1000. Exact parity with Android AvatarStore.cropPortrait.
 */
export function cropPortraitFromBox(imgEl, box1000) {
  if (!imgEl || !Array.isArray(box1000) || box1000.length !== 4) return null;
  const [ymin, xmin, ymax, xmax] = box1000.map(Number);
  if ([ymin, xmin, ymax, xmax].some(v => Number.isNaN(v))) return null;
  if (ymin < 0 || xmin < 0 || ymax <= ymin || xmax <= xmin || ymax > 1000 || xmax > 1000) return null;
  if ((ymax - ymin) < 25 || (xmax - xmin) < 25) return null;

  const w = imgEl.naturalWidth || imgEl.width;
  const h = imgEl.naturalHeight || imgEl.height;
  let top = (ymin / 1000) * h;
  let left = (xmin / 1000) * w;
  let bw = ((xmax - xmin) / 1000) * w;
  let bh = ((ymax - ymin) / 1000) * h;

  const padX = bw * 0.06;
  const padY = bh * 0.06;
  left = Math.max(0, left - padX);
  top = Math.max(0, top - padY);
  const right = Math.min(w, left + bw + padX * 2);
  const bottom = Math.min(h, top + bh + padY * 2);
  bw = right - left;
  bh = bottom - top;

  const side = Math.min(bw, bh);
  if (side < 24) return null;
  let sx = left + (bw - side) / 2;
  let sy = top + Math.max(0, (bh - side) * 0.22); // upper-center bias for vertical 3x4 CCCD
  if (sx + side > w) sx = Math.max(0, w - side);
  if (sy + side > h) sy = Math.max(0, h - side);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(imgEl, sx, sy, side, side, 0, 0, 256, 256);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
  return {
    dataUrl,
    base64: dataUrl.replace(/^data:image\/jpeg;base64,/, '')
  };
}

export function loadImageFromBlob(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

// ---- App state load/save ----------------------------------------------------

export async function loadAppState() {
  const [membersRaw, notesRaw, clanRaw, themeMode, builtinReminders] = await Promise.all([
    kvGet('family_members', []),
    kvGet('notes', []),
    kvGet('clan_info', null),
    kvGet('theme_mode', 0),
    kvGet('builtin_reminders', true)
  ]);
  await loadAllAvatars();

  const members = Family.normalizeRelationships(
    Array.isArray(membersRaw) ? membersRaw.map(Family.normalizeMember) : []);
  const notes = Array.isArray(notesRaw) ? notesRaw.map(Family.normalizeNote) : [];
  const clan = clanRaw ? { ...Family.defaultClanInfo(), ...clanRaw } : Family.defaultClanInfo();

  // Auto-heal selfId if an older backup restored family_self_id = 0
  const healedSelfId = Family.resolveSelfId(members, clan.selfId, clan.selfName);
  if (healedSelfId && healedSelfId !== clan.selfId) {
    clan.selfId = healedSelfId;
    saveClanInfo(clan).catch(() => {});
  }

  return {
    members,
    notes,
    clan,
    themeMode: Number(themeMode) || 0, // 0=system, 1=light, 2=dark
    builtinReminders: Boolean(builtinReminders)
  };
}

export async function saveMembers(members) {
  Family.normalizeRelationships(members);
  await kvSet('family_members', members.map(Family.serializeMember));
}

export async function saveNotes(notes) {
  await kvSet('notes', notes.map(Family.serializeNote));
}

export async function saveClanInfo(clan) {
  await kvSet('clan_info', clan);
}

export async function saveThemeMode(mode) {
  await kvSet('theme_mode', mode);
}

export async function saveBuiltinReminders(on) {
  await kvSet('builtin_reminders', Boolean(on));
}

export function getGeminiApiKey() {
  try {
    return (localStorage.getItem(SECRET_GEMINI_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setGeminiApiKey(key) {
  try {
    const clean = String(key || '').trim();
    if (clean) localStorage.setItem(SECRET_GEMINI_KEY, clean);
    else localStorage.removeItem(SECRET_GEMINI_KEY);
  } catch { /* ignore */ }
}

// ---- 100% Compatible Android <-> PWA Backup JSON (backupVersion: 2) --------

export function exportBackupJson(state) {
  const avatarsObj = {};
  for (const m of state.members) {
    if (m.avatar) {
      const b64 = getRawBase64(m.avatar);
      if (b64) avatarsObj[m.avatar] = b64;
    }
  }
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const exportedAt = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  const data = {
    notes: state.notes.map(Family.serializeNote),
    family_members: state.members.map(Family.serializeMember),
    family_title: state.clan.title || 'Gia phả dòng họ',
    family_desc: state.clan.desc || '',
    family_origin: state.clan.origin || '',
    family_hall: state.clan.ancestralHall || '',
    family_precepts: state.clan.precepts || '',
    family_self_id: state.clan.selfId || 0,
    theme_mode: state.themeMode || 0,
    builtin_reminders: Boolean(state.builtinReminders)
  };
  if (Object.keys(avatarsObj).length > 0) {
    data.avatars = avatarsObj;
  }

  return JSON.stringify({
    app: 'LichAm',
    backupVersion: 2,
    exportedAt,
    data
  }, null, 2);
}

async function tryReadTextOnce(file, log) {
  // 1. arrayBuffer() with UTF-8 / UTF-16 BOM detection
  if (typeof file.arrayBuffer === 'function') {
    try {
      const buf = await file.arrayBuffer();
      if (buf && buf.byteLength > 0) {
        const bytes = new Uint8Array(buf);
        let encoding = 'utf-8';
        if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) encoding = 'utf-16le';
        else if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) encoding = 'utf-16be';
        const decoded = new TextDecoder(encoding).decode(bytes);
        if (decoded.replace(/\uFEFF|\u0000/g, '').trim()) return decoded;
      }
      log.push(`arrayBuffer:${buf ? buf.byteLength : 'null'}`);
    } catch (e) { log.push(`arrayBuffer:err`); }
  }

  // 2. file.slice(0).text() (forces fresh stream read on some Android SAF providers)
  if (typeof file.slice === 'function') {
    try {
      const sliced = file.slice(0, file.size > 0 ? file.size : 64 * 1024 * 1024);
      const t = await sliced.text();
      if (t && t.replace(/\uFEFF|\u0000/g, '').trim()) return t;
      log.push(`slice:${t ? t.length : 0}`);
    } catch (e) { log.push(`slice:err`); }
  }

  // 3. native file.text()
  if (typeof file.text === 'function') {
    try {
      const t = await file.text();
      if (t && t.replace(/\uFEFF|\u0000/g, '').trim()) return t;
      log.push(`text:${t ? t.length : 0}`);
    } catch (e) { log.push(`text:err`); }
  }

  // 4. new Response(file).arrayBuffer()
  if (typeof Response === 'function') {
    try {
      const buf = await new Response(file).arrayBuffer();
      if (buf && buf.byteLength > 0) {
        const decoded = new TextDecoder('utf-8').decode(new Uint8Array(buf));
        if (decoded.replace(/\uFEFF|\u0000/g, '').trim()) return decoded;
      }
      log.push(`response:${buf ? buf.byteLength : 'null'}`);
    } catch (e) { log.push(`response:err`); }
  }

  // 5. classic FileReader.readAsText()
  try {
    const t = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(typeof r.result === 'string' ? r.result : '');
      r.onerror = () => reject(r.error || new Error('FileReader lỗi'));
      r.readAsText(file, 'UTF-8');
    });
    if (t && t.replace(/\uFEFF|\u0000/g, '').trim()) return t;
    log.push(`reader:${t ? t.length : 0}`);
  } catch (e) { log.push(`reader:err`); }

  // 6. fetch(URL.createObjectURL(file))
  if (typeof URL?.createObjectURL === 'function') {
    let objUrl = '';
    try {
      objUrl = URL.createObjectURL(file);
      const res = await fetch(objUrl);
      const t = await res.text();
      if (t && t.replace(/\uFEFF|\u0000/g, '').trim()) return t;
      log.push(`blobUrl:${t ? t.length : 0}`);
    } catch (e) { log.push(`blobUrl:err`); }
    finally { if (objUrl) URL.revokeObjectURL(objUrl); }
  }
  return '';
}

export async function readBackupFileText(file) {
  if (!file) throw new Error('Không có file được chọn');
  const diag = [];
  let text = await tryReadTextOnce(file, diag);
  for (const wait of [300, 800, 1500]) {
    if (text) break;
    // Retry for lazy SAF providers (Mi File Manager/Drive/Zalo) that first hand
    // Chrome a 0-byte File, then materialise the real content moments later.
    await new Promise(r => setTimeout(r, wait));
    text = await tryReadTextOnce(file, diag);
  }

  if (!text || !text.replace(/\uFEFF|\u0000/g, '').trim()) {
    throw new Error(
      `Trình duyệt không đọc được dữ liệu từ file (${diag.join(', ')}).\n` +
      'Trường hợp hay gặp trên Android/Xiaomi: bộ chọn file của Mi File Manager đưa cho trình duyệt file 0 byte dù file thật có dung lượng (siêu dữ liệu kích thước trong MediaStore chưa cập nhật). Hãy xuất lại bằng nút "Lưu thẳng vào Tải xuống (Downloads)" trên app Android (bản mới nhất), hoặc chọn file qua ứng dụng "Tệp" (Files) của hệ thống.\n' +
      'Cách khắc phục nhanh nhất: mở ứng dụng "Tệp" (Files) của hệ thống để chọn file, hoặc dùng nút "Sao chép mã sao lưu" trên app Android rồi dán vào mục "Dán mã sao lưu (JSON)".'
    );
  }
  return text;
}

function parseBackupRoot(rawText) {
  if (typeof rawText !== 'string') throw new Error('Nội dung file không phải văn bản JSON');
  const s = rawText.replace(/\uFEFF/g, '').replace(/\u0000/g, '').trim();
  if (!s) throw new Error('File rỗng');
  if (s.startsWith('<?xml') || s.startsWith('<Workbook') || s.startsWith('<!doctype') || s.startsWith('<html')) {
    throw new Error('Đây là file Excel/HTML, không phải file sao lưu .json. Vui lòng chọn file .json xuất từ mục "Sao lưu / Khôi phục".');
  }
  try {
    return JSON.parse(s);
  } catch (firstErr) {
    // Auto-recover if Android's older "w" overwrite left trailing bytes after the closing '}'
    const start = s.indexOf('{');
    if (start >= 0) {
      let depth = 0;
      let inStr = false;
      let escChar = false;
      let end = -1;
      for (let i = start; i < s.length; i++) {
        const c = s[i];
        if (inStr) {
          if (escChar) escChar = false;
          else if (c === '\\') escChar = true;
          else if (c === '"') inStr = false;
        } else {
          if (c === '"') inStr = true;
          else if (c === '{') depth++;
          else if (c === '}') {
            depth--;
            if (depth === 0) { end = i; break; }
          }
        }
      }
      if (end > start) {
        try {
          return JSON.parse(s.slice(start, end + 1));
        } catch { /* fall through */ }
      }
    }
    throw new Error(`Lỗi cú pháp JSON: ${firstErr?.message || firstErr}`);
  }
}

function extractArrayField(data, key) {
  const val = data?.[key];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed;
    } catch { /* ignore */ }
  }
  return [];
}

function resolveBackupData(root) {
  if (!root || typeof root !== 'object') {
    throw new Error('Không phải file sao lưu hợp lệ của ứng dụng Lịch Âm & Gia Phả');
  }
  if (root.data && typeof root.data === 'object') {
    const appTag = String(root.app || '').trim().toLowerCase();
    if (!appTag || appTag === 'licham' || appTag.includes('lich')) {
      return root.data;
    }
  }
  if (root.family_members !== undefined || root.notes !== undefined) {
    return root;
  }
  throw new Error('Không phải file sao lưu hợp lệ của ứng dụng Lịch Âm & Gia Phả');
}

export function inspectBackupJson(jsonText) {
  const root = parseBackupRoot(jsonText);
  const data = resolveBackupData(root);
  const notesArr = extractArrayField(data, 'notes');
  const membersArr = extractArrayField(data, 'family_members');
  const avatarCount = data.avatars && typeof data.avatars === 'object'
    ? Object.keys(data.avatars).length
    : 0;
  return {
    notes: notesArr.length,
    members: membersArr.length,
    avatars: avatarCount,
    exportedAt: root.exportedAt || '',
    clanTitle: data.family_title || '',
    raw: root,
    data
  };
}

export async function restoreBackupJson(jsonText) {
  const summary = inspectBackupJson(jsonText);
  const data = summary.data;
  const members = extractArrayField(data, 'family_members').map(Family.normalizeMember);
  const notes = extractArrayField(data, 'notes').map(Family.normalizeNote);
  const resolvedSelfId = Family.resolveSelfId(
    members,
    data.family_self_id,
    data.family_self_name
  );
  const clan = {
    title: data.family_title || 'Gia phả dòng họ',
    desc: data.family_desc || '',
    origin: data.family_origin || '',
    ancestralHall: data.family_hall || '',
    precepts: data.family_precepts || Family.defaultClanInfo().precepts,
    selfId: resolvedSelfId,
    selfName: String(data.family_self_name || '').trim()
  };
  const themeMode = Number(data.theme_mode) || 0;
  const builtinReminders = data.builtin_reminders !== undefined ? Boolean(data.builtin_reminders) : true;

  await Promise.all([
    saveMembers(members),
    saveNotes(notes),
    saveClanInfo(clan),
    saveThemeMode(themeMode),
    saveBuiltinReminders(builtinReminders)
  ]);

  if (data.avatars && typeof data.avatars === 'object') {
    for (const [fname, b64] of Object.entries(data.avatars)) {
      if (fname && typeof b64 === 'string' && b64.trim()) {
        await saveAvatarBase64(fname, b64);
      }
    }
  }
  return {
    summary,
    state: { members, notes, clan, themeMode, builtinReminders }
  };
}
