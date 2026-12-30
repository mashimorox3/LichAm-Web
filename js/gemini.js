/**
 * Direct browser Gemini REST API client with model fallback, thought-part
 * filtering (Gemini 3.x), JSON structured mode, live progress callbacks,
 * and automatic portrait extraction from CCCD / passport / document photos.
 */
import * as Storage from './storage.js';

const MODEL_PRIMARY = 'gemini-2.5-flash';
const FALLBACKS = [
  'gemini-3.8-flash',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash'
];

export async function generate({
  model = MODEL_PRIMARY,
  systemInstruction = '',
  history = [],
  prompt = '',
  imageBase64 = null,
  jsonMode = false,
  onStatus = null
}) {
  const key = Storage.getGeminiApiKey();
  if (!key) throw new Error('Chưa nhập API key Gemini. Vào cài đặt Trợ lý AI để nhập khóa.');

  const candidates = [...new Set([model, ...FALLBACKS])];
  let lastErr = null;

  for (const candidate of candidates) {
    try {
      if (onStatus) onStatus(`Đang gửi dữ liệu tới AI (${candidate})…`);
      return await generateOnce({ key, model: candidate, systemInstruction, history, prompt, imageBase64, jsonMode });
    } catch (err) {
      lastErr = err;
      const msg = String(err?.message || err);
      const retryable = /404|429|500|502|503|504|responseMimeType|not found|not supported/i.test(msg);
      if (retryable && onStatus) {
        onStatus(`Model ${candidate} chưa sẵn sàng, chuyển model dự phòng…`);
      }
      if (!retryable) throw err;
    }
  }

  if (jsonMode) {
    if (onStatus) onStatus('Thử lại ở chế độ văn bản linh hoạt…');
    return generate({ model: 'gemini-2.5-flash', systemInstruction, history, prompt, imageBase64, jsonMode: false, onStatus });
  }
  throw lastErr || new Error('Gemini không phản hồi');
}

async function generateOnce({ key, model, systemInstruction, history, prompt, imageBase64, jsonMode }) {
  const body = { contents: [] };
  if (systemInstruction) {
    body.systemInstruction = { parts: [{ text: systemInstruction }] };
  }
  for (const t of history) {
    body.contents.push({ role: t.role, parts: [{ text: t.text }] });
  }
  const userParts = [];
  if (imageBase64) {
    userParts.push({
      inlineData: {
        mimeType: 'image/jpeg',
        data: imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '')
      }
    });
  }
  userParts.push({ text: prompt });
  body.contents.push({ role: 'user', parts: userParts });

  if (jsonMode) {
    body.generationConfig = { responseMimeType: 'application/json', temperature: 0.1 };
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'x-goog-api-key': key
      },
      body: JSON.stringify(body)
    }
  );

  const text = await res.text();
  if (!res.ok) {
    let msg = text;
    try {
      msg = JSON.parse(text)?.error?.message || text;
    } catch { /* ignore */ }
    throw new Error(`HTTP ${res.status}: ${msg}`);
  }

  const json = JSON.parse(text);
  const cand = json?.candidates?.[0];
  if (!cand) {
    const reason = json?.promptFeedback?.blockReason || '';
    throw new Error(reason ? `AI từ chối xử lý ảnh (${reason})` : 'AI không trả kết quả cho dữ liệu này');
  }
  const parts = cand?.content?.parts || [];
  let answer = '';
  let fallback = '';
  for (const p of parts) {
    if (!p?.text) continue;
    fallback += p.text;
    if (!p.thought) answer += p.text;
  }
  const out = (answer || fallback).trim();
  if (!out) throw new Error('AI trả về nội dung trống');
  return out;
}

/** Downscale image file to max 1600px JPEG for fast, crisp OCR + accurate portraitBox. */
export async function prepareScanImage(file) {
  const img = await Storage.loadImageFromBlob(file);
  const maxDim = 1600;
  let w = img.naturalWidth;
  let h = img.naturalHeight;
  if (w > maxDim || h > maxDim) {
    const scale = maxDim / Math.max(w, h);
    w = Math.round(w * scale);
    h = Math.round(h * scale);
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
  return {
    canvas,
    img,
    dataUrl,
    base64: dataUrl.replace(/^data:image\/jpeg;base64,/, ''),
    width: w,
    height: h
  };
}

export const EXTRACT_IMAGE_PROMPT =
  'Bạn là trợ lý trích xuất hồ sơ cá nhân & gia phả Việt Nam từ ảnh bất kỳ (CCCD/CMND, hộ chiếu, giấy khai sinh, sổ hộ khẩu, sổ gia phả, bia mộ, ảnh chụp ghi chép...).\n' +
  'Hãy đọc kỹ ảnh và trả về CHỈ một JSON array (mỗi phần tử là 1 người thấy trong ảnh), theo đúng cấu trúc:\n' +
  '[{"name":"Họ và tên đầy đủ","gender":"Nam hoặc Nữ","alive":true,"birth":"dd/mm/yyyy hoặc năm sinh dương lịch","birthLunar":"","deathLunar":"dd/mm/yyyy (nếu có)","gioDay":0,"gioMonth":0,"phapDanh":"","tenHuy":"","hometown":"Quê quán","address":"Nơi thường trú / nơi ở hiện tại","grave":"","job":"","bio":"Thông tin bổ sung (số CCCD cuối/ghi chú nếu cần)","fatherName":"","motherName":"","spouseName":"","divorced":false,"portraitBox":[ymin,xmin,ymax,xmax]}]\n' +
  'Quy tắc quan trọng:\n' +
  '- Nếu ảnh có ảnh chân dung/ảnh thẻ khuôn mặt của người đó (ví dụ ảnh 3x4 trên CCCD, hộ chiếu, bằng lái, thẻ...), BẮT BUỘC trả về "portraitBox": [ymin, xmin, ymax, xmax] theo hệ tọa độ chuẩn hóa 0..1000 bao gọn đầu và vai người đó. Nếu ảnh không có khuôn mặt, đặt "portraitBox": null.\n' +
  '- Chỉ trả JSON array hợp lệ, không kèm giải thích ngoài JSON.';

export const EXTRACT_TEXT_PROMPT =
  'Trích xuất thông tin thành viên gia phả từ văn bản sau thành JSON array thuần:\n' +
  '[{"name":"Họ và tên","gender":"Nam hoặc Nữ","alive":true,"birth":"","birthLunar":"","deathLunar":"","gioDay":0,"gioMonth":0,"phapDanh":"","tenHuy":"","hometown":"","address":"","grave":"","job":"","bio":"","fatherName":"","motherName":"","spouseName":"","divorced":false}]\n' +
  'Chỉ trả JSON array hợp lệ.';

/** Resiliently parse JSON array / single object / wrapper object from Gemini text. */
export function parseExtractedJson(rawText) {
  let s = String(rawText || '').trim();
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();

  let parsed = null;
  try {
    parsed = JSON.parse(s);
  } catch {
    const firstArr = s.indexOf('[');
    const lastArr = s.lastIndexOf(']');
    if (firstArr >= 0 && lastArr > firstArr) {
      try { parsed = JSON.parse(s.slice(firstArr, lastArr + 1)); } catch { /* ignore */ }
    }
    if (!parsed) {
      const firstObj = s.indexOf('{');
      const lastObj = s.lastIndexOf('}');
      if (firstObj >= 0 && lastObj > firstObj) {
        parsed = JSON.parse(s.slice(firstObj, lastObj + 1));
      }
    }
  }
  if (!parsed) throw new Error('Không phân tích được JSON từ kết quả AI');

  let arr = [];
  if (Array.isArray(parsed)) arr = parsed;
  else if (typeof parsed === 'object') {
    const wrapped = parsed.members || parsed.people || parsed.data || parsed.items;
    arr = Array.isArray(wrapped) ? wrapped : [parsed];
  }

  return arr
    .filter(item => item && typeof item === 'object' && String(item.name || '').trim())
    .map(item => ({
      name: String(item.name || '').trim(),
      gender: /nữ|nu|female/i.test(String(item.gender || '')) ? 'Nữ' : 'Nam',
      alive: item.alive !== false,
      birth: String(item.birth || '').trim(),
      birthLunar: String(item.birthLunar || '').trim(),
      deathLunar: String(item.deathLunar || '').trim(),
      gioDay: Number(item.gioDay) || 0,
      gioMonth: Number(item.gioMonth) || 0,
      phapDanh: String(item.phapDanh || '').trim(),
      tenHuy: String(item.tenHuy || '').trim(),
      hometown: String(item.hometown || '').trim(),
      address: String(item.address || '').trim(),
      grave: String(item.grave || '').trim(),
      job: String(item.job || '').trim(),
      bio: String(item.bio || '').trim(),
      fatherName: String(item.fatherName || '').trim(),
      motherName: String(item.motherName || '').trim(),
      spouseName: String(item.spouseName || '').trim(),
      divorced: Boolean(item.divorced),
      portraitBox: Array.isArray(item.portraitBox) && item.portraitBox.length === 4
        ? item.portraitBox.map(Number)
        : null
    }));
}
