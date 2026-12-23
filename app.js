'use strict';
/* 온기 (ON-GI) 목소리 앨범 - beta SPA. Backend: Supabase (Auth anonymous+email, RLS, RPC, Storage). */
const SB_URL = 'https://fxbnwpymacepjhtjrldw.supabase.co';
const SB_KEY = 'sb_publishable_Z9DxvtFsY2B8RW99oyL9OA_RfhJMoLo';
const sb = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
const BUCKET = 'ongi';
const LIMITS = { free: { pages: 10, voiceMs: 600000 }, owned: { pages: 50, voiceMs: 1200000 }, clipMax: 180000, clipMin: 2000 };
const TYPES = {
  family: { label: '가족', desc: '부모님과 가족의 목소리를 함께 모아요', badge: 'family' },
  memorial: { label: '그리운 사람', desc: '곁에 두고 싶은 목소리를 조용히 간직해요', badge: 'memorial' },
  gift: { label: '선물', desc: '한 사람에게 보내는 목소리 선물 (링크에 6자리 코드를 걸 수 있어요)', badge: 'gift' },
  friends: { label: '친구', desc: '친구들과 웃음과 추억을 남겨요', badge: 'friends' },
};
const BANK = {
  family: ['엄마(아빠), 젊었을 때 가장 행복했던 순간은 언제였어요?', '엄마가 해 주신 음식 중에 제일 기억나는 건 뭐예요?', '엄마가 유난히 좋아하시던 계절은 언제였나요?', '어릴 적 우리 집 부엌 냄새는 어떤 냄새였나요?', '올 한 해 고맙다고 말하지 못한 사람은 누구인가요?'],
  gift: ['우리 아이가 처음 웃던 날을 기억하나요?', '어릴 때 제일 좋아하던 장난감은 뭐였어?', '우리가 처음 만난 날, 첫인상은 어땠어요?', '열여덟 살의 너에게 한마디 해 준다면?', '이 페이지를 나중에 본다면, 어떤 말을 남기고 싶어요?'],
  memorial: ['그분의 목소리로 가장 먼저 떠오르는 한마디는?', '그분이 늘 하시던 버릇이나 말버릇이 있나요?', '함께 갔던 곳 중 다시 가 보고 싶은 곳은?', '그분이 남겨 주신 것 중 가장 큰 것은 무엇인가요?', '오늘 그분께 들려주고 싶은 소식은?'],
  friends: ['그날 제일 웃겼던 순간은?', '10년 뒤 우리에게 한마디', '절대 못 잊는 너의 버릇은?', '우리가 처음 친해진 계기가 뭐였지?', '그때 그 여행에서 꼭 다시 하고 싶은 한 가지는?'],
};
const ERR = {
  auth_required: '로그인이 필요해요.', type_not_available: '아직 열리지 않은 앨범 유형이에요.', bad_title: '제목은 1~60자로 적어 주세요.',
  too_many_albums: '앨범 수 한도에 도달했어요.', credit_required: '베타 기간에는 계정당 무료 앨범 1권만 만들 수 있어요. 추가 앨범은 결제 준비 중이에요.',
  not_found: '찾을 수 없거나 더 이상 열 수 없는 링크예요.', bad_question: '질문은 1~200자로 적어 주세요.', page_limit: '이 앨범의 장 수 한도에 도달했어요.',
  voice_limit: '이 앨범의 음성 총 길이 한도를 넘었어요.', clip_too_short: '목소리가 너무 짧아요(2초 이상).', clip_too_long: '목소리는 한 번에 3분까지 담을 수 있어요.',
  file_too_big: '파일이 너무 커요.', object_missing: '업로드가 완료되지 않았어요. 다시 시도해 주세요.', already_has_media: '이미 등록된 파일이에요.',
  used: '이미 사용된 질문 링크예요.', inbox_full: '받은 목소리함이 가득 찼어요.', bad_code: '코드는 숫자 6자리여야 해요.', too_many_links: '링크가 너무 많아요. 안 쓰는 링크를 폐기해 주세요.',
  rate_limit: '잠시 후 다시 시도해 주세요.', bad_text: '답장은 1~200자로 적어 주세요.', bad_max_uses: '사용 횟수가 올바르지 않아요.',
};
const $app = document.getElementById('app');
let cleanups = [];
let curAudio = null;

/* ---------- utils ---------- */
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else if (k in e && k !== 'list') { try { e[k] = v; } catch (_) { e.setAttribute(k, v); } }
    else e.setAttribute(k, v === true ? '' : v);
  }
  const add = (c) => { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(add); else e.append(c.nodeType ? c : document.createTextNode(String(c))); };
  kids.forEach(add);
  return e;
}
function toast(msg, ms = 2600) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), ms); }
function errMsg(e) { const m = (e && (e.message || e.error_description || e.msg)) || String(e); return ERR[m] || (m.length < 120 ? m : '문제가 생겼어요. 잠시 후 다시 시도해 주세요.'); }
function fmtMs(ms) { const s = Math.round((ms || 0) / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function fmtStamp(d) { if (!d) return ''; const x = new Date(d + 'T00:00:00'); if (isNaN(x)) return ''; return String(x.getFullYear()).slice(2) + '.' + String(x.getMonth() + 1).padStart(2, '0') + '.' + String(x.getDate()).padStart(2, '0'); }
function uuid() { return (crypto.randomUUID && crypto.randomUUID()) || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); }
function baseUrl() { return location.origin + location.pathname; }
function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
function onCleanup(fn) { cleanups.push(fn); }
async function rpc(name, args) { const { data, error } = await sb.rpc(name, args || {}); if (error) throw new Error(error.message); return data; }
function stopAudio() { if (curAudio) { try { curAudio.pause(); } catch (_) {} curAudio = null; } }
async function copyText(t) { try { await navigator.clipboard.writeText(t); toast('복사했어요'); } catch (_) { prompt('아래 링크를 복사해 주세요', t); } }
async function shareText(title, text, url) {
  if (navigator.share) { try { await navigator.share({ title, text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  copyText(url);
}
const isKakao = /KAKAOTALK/i.test(navigator.userAgent);

/* ---------- auth ---------- */
async function session() { const { data } = await sb.auth.getSession(); return data.session; }
async function ensureAnon() {
  let s = await session();
  if (!s) { const { data, error } = await sb.auth.signInAnonymously(); if (error) throw new Error('접속 준비에 실패했어요. 잠시 후 다시 시도해 주세요.'); s = data.session; }
  return s;
}
function isOwnerSession(s) { return !!(s && s.user && !s.user.is_anonymous); }
async function requireOwner() { const s = await session(); if (!isOwnerSession(s)) { go('#/login'); return null; } return s; }

/* ---------- storage helpers ---------- */
async function signMap(paths) {
  const out = {}; const list = [...new Set(paths.filter(Boolean))];
  if (!list.length) return out;
  const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(list, 3600);
  if (error) throw new Error('파일을 불러오지 못했어요.');
  data.forEach(d => { if (d.signedUrl) out[d.path] = d.signedUrl; });
  return out;
}
const MIME_BY_EXT = { m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', webm: 'audio/webm', '3gp': 'audio/3gpp', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const EXT_BY_MIME = { 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/m4a': 'm4a', 'audio/mp4a-latm': 'm4a', 'audio/aac': 'aac', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg', 'audio/webm': 'webm', 'audio/3gpp': '3gp', 'image/jpeg': 'jpg' };
function normMime(file) {
  let t = (file.type || '').split(';')[0].toLowerCase();
  if (!EXT_BY_MIME[t]) { const ext = (file.name || '').split('.').pop().toLowerCase(); t = MIME_BY_EXT[ext] || t; }
  return EXT_BY_MIME[t] ? t : null;
}
async function upload(path, blob, mime) {
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: mime, upsert: false, cacheControl: '3600' });
  if (error) throw new Error(/mime|type/i.test(error.message) ? '지원하지 않는 파일 형식이에요.' : /size|large/i.test(error.message) ? '파일이 너무 커요.' : '업로드에 실패했어요. 다시 시도해 주세요.');
}
async function removeObjects(paths) { if (paths && paths.length) { try { await sb.storage.from(BUCKET).remove(paths); } catch (_) {} } }
function audioDuration(blob) {
  return new Promise((res) => {
    const a = new Audio(); const u = URL.createObjectURL(blob); a.preload = 'metadata'; a.src = u;
    const done = (v) => { URL.revokeObjectURL(u); res(v); };
    a.onloadedmetadata = () => { if (isFinite(a.duration) && a.duration > 0) done(Math.round(a.duration * 1000)); else { a.currentTime = 1e6; a.ontimeupdate = () => { a.ontimeupdate = null; done(isFinite(a.duration) ? Math.round(a.duration * 1000) : 0); }; } };
    a.onerror = () => done(0); setTimeout(() => done(0), 8000);
  });
}
async function compressPhoto(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (_) {
    bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('사진을 읽지 못했어요. JPEG 또는 PNG 사진을 선택해 주세요.')); i.src = URL.createObjectURL(file); });
  }
  const w0 = bmp.width, h0 = bmp.height, k = Math.min(1, 1920 / Math.max(w0, h0));
  const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
  if (!blob) throw new Error('사진을 처리하지 못했어요.');
  return blob; // canvas re-encode drops EXIF incl. GPS
}

/* ---------- recorder ---------- */
function pickRecMime() {
  if (!window.MediaRecorder) return null;
  for (const t of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']) { try { if (MediaRecorder.isTypeSupported(t)) return t; } catch (_) {} }
  return '';
}
function recorderWidget(onReady) {
  // returns {el, get(): {blob,mime,ms}|null, reset()}
  let state = 'idle', mr, stream, chunks = [], t0 = 0, tick, result = null, mime = '';
  const timer = h('div', { class: 'timer' }, '0:00');
  const status = h('div', { class: 'muted center' }, '버튼을 누르고 말씀해 주세요. 최대 3분까지 담을 수 있어요.');
  const mic = h('button', { class: 'mic', type: 'button', 'aria-label': '녹음 시작' }, '녹음 시작');
  const preview = h('div', { class: 'hidden stack' });
  const fileIn = h('input', { type: 'file', accept: 'audio/*', class: 'hidden' });
  const fileBtn = h('button', { class: 'btn small', type: 'button', onclick: () => fileIn.click() }, '녹음 파일 올리기');
  const el = h('div', { class: 'stack' }, mic, timer, status, preview, h('div', { class: 'center' }, fileBtn, fileIn));
  function setResult(r) {
    result = r; preview.innerHTML = '';
    if (!r) { preview.classList.add('hidden'); mic.classList.remove('hidden'); timer.classList.remove('hidden'); status.classList.remove('hidden'); return; }
    const url = URL.createObjectURL(r.blob);
    preview.classList.remove('hidden'); mic.classList.add('hidden'); timer.classList.add('hidden'); status.classList.add('hidden');
    preview.append(h('audio', { controls: true, src: url, style: 'width:100%' }), h('div', { class: 'muted center' }, '길이 ' + fmtMs(r.ms)),
      h('div', { class: 'center' }, h('button', { class: 'btn small', type: 'button', onclick: () => { URL.revokeObjectURL(url); setResult(null); timer.textContent = '0:00'; mic.textContent = '녹음 시작'; if (onReady) onReady(null); } }, '다시 녹음')));
    if (onReady) onReady(r);
  }
  async function start() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      status.textContent = isKakao ? '이 화면에서는 녹음이 어려워요. 오른쪽 아래 메뉴에서 "다른 브라우저로 열기"를 누르거나, 아래에서 녹음 파일을 올려 주세요.' : '이 브라우저는 녹음을 지원하지 않아요. 아래에서 녹음 파일을 올려 주세요.'; return;
    }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { status.textContent = isKakao ? '마이크를 쓸 수 없어요. "다른 브라우저로 열기"를 누르거나 녹음 파일을 올려 주세요.' : '마이크 권한이 필요해요. 브라우저 주소창의 마이크 허용을 눌러 주세요. 어려우면 녹음 파일을 올려도 돼요.'; return; }
    mime = pickRecMime(); chunks = [];
    try { mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); } catch (_) { mr = new MediaRecorder(stream); }
    mr.ondataavailable = (ev) => { if (ev.data && ev.data.size) chunks.push(ev.data); };
    mr.onstop = () => {
      clearInterval(tick); stream.getTracks().forEach(t => t.stop());
      const ms = Date.now() - t0; const base = ((mr.mimeType || mime || 'audio/webm').split(';')[0]);
      const blob = new Blob(chunks, { type: base });
      if (ms < LIMITS.clipMin) { status.textContent = '너무 짧아요. 다시 한 번 말씀해 주세요.'; mic.classList.remove('rec'); mic.textContent = '녹음 시작'; state = 'idle'; return; }
      state = 'idle'; mic.classList.remove('rec'); setResult({ blob, mime: base, ms: Math.min(ms, LIMITS.clipMax) });
    };
    mr.start(1000); t0 = Date.now(); state = 'rec'; mic.classList.add('rec'); mic.textContent = '멈추기'; status.textContent = '녹음 중이에요…';
    tick = setInterval(() => { const ms = Date.now() - t0; timer.textContent = fmtMs(ms); if (ms >= LIMITS.clipMax) stop(); }, 250);
  }
  function stop() { if (mr && mr.state !== 'inactive') mr.stop(); }
  mic.onclick = () => { if (state === 'rec') stop(); else start(); };
  fileIn.onchange = async () => {
    const f = fileIn.files[0]; fileIn.value = ''; if (!f) return;
    const m = normMime(f); if (!m || m.startsWith('image/')) { toast('지원하는 음성 파일(m4a, mp3, wav, aac, ogg, webm)을 올려 주세요.'); return; }
    if (f.size > 15 * 1024 * 1024) { toast('파일이 너무 커요(15MB 이하).'); return; }
    status.textContent = '파일을 확인하는 중…';
    const ms = await audioDuration(f);
    if (!ms) { status.textContent = '이 파일은 재생할 수 없어요. 다른 파일을 올려 주세요.'; return; }
    if (ms < LIMITS.clipMin) { toast('너무 짧아요(2초 이상).'); return; }
    if (ms > LIMITS.clipMax) { toast('한 번에 3분까지만 담을 수 있어요.'); return; }
    setResult({ blob: f.slice(0, f.size, m), mime: m, ms });
  };
  onCleanup(() => { try { if (mr && mr.state !== 'inactive') { mr.onstop = null; mr.stop(); } if (stream) stream.getTracks().forEach(t => t.stop()); clearInterval(tick); } catch (_) {} });
  return { el, get: () => result, reset: () => setResult(null) };
}

/* ---------- shared layout ---------- */
function topbar(right) {
  return h('div', { class: 'top' }, h('a', { class: 'brand', href: '#/' }, '온기', h('small', {}, '목소리 앨범')), right || null);
}
function footer() {
  return h('div', { class: 'footer' }, h('a', { href: '#/terms' }, '이용약관'), ' · ', h('a', { href: '#/privacy' }, '개인정보처리방침'), h('div', {}, '온기 베타 · 워니메이커스'));
}
function render(...nodes) { stopAudio(); $app.innerHTML = ''; $app.append(...nodes.flat().filter(Boolean)); window.scrollTo(0, 0); }
function loading(msg) { render(h('div', { class: 'center muted', style: 'padding:80px 0' }, msg || '불러오는 중…')); }

/* ---------- views: auth ---------- */
async function viewLogin() {
  const s = await session(); if (isOwnerSession(s)) return go('#/');
  const email = h('input', { type: 'email', autocomplete: 'email', placeholder: 'name@example.com' });
  const pw = h('input', { type: 'password', autocomplete: 'current-password', placeholder: '6자 이상' });
  const name = h('input', { type: 'text', placeholder: '앨범에 보일 이름 (예: 원희)', maxLength: 30 });
  const nameField = h('label', { class: 'field hidden' }, h('span', {}, '이름'), name);
  let signup = false; const msg = h('div', { class: 'err' });
  const submit = h('button', { class: 'btn primary block', type: 'button' }, '로그인');
  const toggle = h('button', { class: 'btn small', type: 'button' }, '처음이에요 (가입)');
  toggle.onclick = () => { signup = !signup; nameField.classList.toggle('hidden', !signup); submit.textContent = signup ? '가입하고 시작' : '로그인'; toggle.textContent = signup ? '이미 계정이 있어요' : '처음이에요 (가입)'; pw.autocomplete = signup ? 'new-password' : 'current-password'; };
  submit.onclick = async () => {
    msg.textContent = ''; submit.disabled = true;
    try {
      const em = email.value.trim(), pass = pw.value;
      if (!/^\S+@\S+\.\S+$/.test(em)) throw new Error('이메일 주소를 확인해 주세요.');
      if (pass.length < 6) throw new Error('비밀번호는 6자 이상이어야 해요.');
      if (signup) {
        const { data, error } = await sb.auth.signUp({ email: em, password: pass });
        if (error) throw new Error(/registered|exists/i.test(error.message) ? '이미 가입된 이메일이에요. 로그인해 주세요.' : error.message);
        if (!data.session) throw new Error('가입은 되었지만 로그인 세션이 만들어지지 않았어요. 로그인 버튼으로 다시 시도해 주세요.');
        const nm = name.value.trim(); if (nm) await sb.from('profiles').update({ display_name: nm }).eq('id', data.user.id);
        rpc('track_event', { p_event: 'signup' }).catch(() => {});
      } else {
        const { error } = await sb.auth.signInWithPassword({ email: em, password: pass });
        if (error) throw new Error('이메일 또는 비밀번호가 맞지 않아요.');
      }
      go('#/');
    } catch (e) { msg.textContent = e.message; } finally { submit.disabled = false; }
  };
  render(topbar(), h('div', { class: 'stack' }, h('h1', {}, '목소리를 책장에 꽂아 두세요'), h('p', { class: 'muted' }, '만드는 분만 로그인해요. 가족은 링크만 열면 보고, 목소리를 남길 수 있어요.'),
    h('label', { class: 'field' }, h('span', {}, '이메일'), email), h('label', { class: 'field' }, h('span', {}, '비밀번호'), pw), nameField, msg, submit, h('div', { class: 'center' }, toggle),
    h('p', { class: 'muted' }, '베타 버전이에요. 비밀번호를 잊으면 복구가 어려우니 꼭 기억해 두세요.')), footer());
}

/* ---------- views: library ---------- */
async function viewHome() {
  const s = await requireOwner(); if (!s) return; loading();
  const [{ data: albums, error }, { data: prof }] = await Promise.all([
    sb.from('albums').select('id,title,subtitle,type,status,updated_at,pages(count)').order('updated_at', { ascending: false }),
    sb.from('profiles').select('display_name,credits,free_album_used').eq('id', s.user.id).maybeSingle()]);
  if (error) return render(topbar(), h('p', { class: 'err' }, '앨범을 불러오지 못했어요: ' + error.message));
  const name = (prof && prof.display_name) || '나';
  const shelf = albums.length ? h('div', { class: 'shelf' }, albums.map(a => h('a', { class: 'book ' + a.type, href: '#/album/' + a.id },
    h('span', { class: 'badge ' + a.type }, TYPES[a.type] ? TYPES[a.type].label : a.type), h('h3', {}, a.title), h('div', { class: 'meta' }, (a.pages && a.pages[0] ? a.pages[0].count : 0) + '장 · ' + (a.status === 'owned' ? '소장' : '무료'))))) :
    h('div', { class: 'card center stack' }, h('h2', {}, '첫 앨범은 무료예요'), h('p', { class: 'muted' }, '질문 하나를 가족에게 보내고, 돌아온 목소리를 앨범에 담아 보세요. 1분이면 시작할 수 있어요.'));
  render(topbar(h('a', { class: 'btn small', href: '#/me' }, name)), h('h1', {}, name + ' 님의 서재'), shelf,
    h('div', { style: 'margin-top:18px' }, h('a', { class: 'btn primary block', href: '#/new' }, '+ 새 앨범 만들기')), footer());
}
async function viewNew() {
  const s = await requireOwner(); if (!s) return;
  let type = 'family'; const title = h('input', { type: 'text', maxLength: 60, placeholder: '예: 2027 우리 가족 목소리' }); const sub = h('input', { type: 'text', maxLength: 120, placeholder: '한 줄 설명 (선택)' }); const msg = h('div', { class: 'err' });
  const cards = h('div', { class: 'typecards' });
  const draw = () => { cards.innerHTML = ''; Object.entries(TYPES).forEach(([k, v]) => cards.append(h('button', { class: 'typecard' + (k === type ? ' sel' : ''), type: 'button', onclick: () => { type = k; draw(); } }, h('b', {}, v.label), h('div', { class: 'muted' }, v.desc)))); };
  draw();
  const btn = h('button', { class: 'btn primary block', type: 'button' }, '앨범 만들기');
  btn.onclick = async () => {
    msg.textContent = ''; btn.disabled = true;
    try { const id = await rpc('create_album', { p_type: type, p_title: title.value, p_subtitle: sub.value || null }); rpc('track_event', { p_event: 'album_created', p_album: id }).catch(() => {}); go('#/album/' + id); }
    catch (e) { msg.textContent = errMsg(e); } finally { btn.disabled = false; }
  };
  render(topbar(), h('h1', {}, '누구의 목소리를 담을까요?'), h('div', { class: 'stack' }, cards, h('label', { class: 'field' }, h('span', {}, '앨범 제목'), title), h('label', { class: 'field' }, h('span', {}, '설명'), sub), msg, btn), footer());
}

/* ---------- owner data ---------- */
async function loadOwnerAlbum(id) {
  const [{ data: album, error }, { data: pages }, { data: media }] = await Promise.all([
    sb.from('albums').select('id,title,subtitle,type,status,created_at').eq('id', id).maybeSingle(),
    sb.from('pages').select('id,idx,question,answer_note,author_name,date_label').eq('album_id', id).order('idx'),
    sb.from('media').select('id,page_id,kind,path,mime,duration_ms,bytes').eq('album_id', id).not('page_id', 'is', null)]);
  if (error || !album) return null;
  const by = {}; (media || []).forEach(m => { (by[m.page_id] = by[m.page_id] || {})[m.kind] = m; });
  return { album, pages: (pages || []).map(p => ({ id: p.id, idx: p.idx, question: p.question, note: p.answer_note, date: p.date_label, author: p.author_name,
    photo: by[p.id] && by[p.id].photo ? by[p.id].photo.path : null, photoMeta: by[p.id] && by[p.id].photo, voice: by[p.id] && by[p.id].voice ? { path: by[p.id].voice.path, mime: by[p.id].voice.mime, ms: by[p.id].voice.duration_ms } : null })) };
}

/* ---------- views: album manage ---------- */
async function viewAlbum(id) {
  const s = await requireOwner(); if (!s) return; loading();
  const data = await loadOwnerAlbum(id); if (!data) return render(topbar(), h('p', { class: 'err' }, '앨범을 찾을 수 없어요.'), h('a', { class: 'btn', href: '#/' }, '서재로'));
  const a = data.album; const lim = a.status === 'owned' ? LIMITS.owned : LIMITS.free;
  const usedMs = data.pages.reduce((n, p) => n + (p.voice ? p.voice.ms || 0 : 0), 0);
  const urls = await signMap(data.pages.map(p => p.photo));
  const [{ data: links }, { data: subs }] = await Promise.all([
    sb.from('share_links').select('id,token,scope,question_text,recipient_name,has_code,view_count,last_viewed_at,revoked_at,max_uses,used_count,created_at').eq('album_id', id).order('created_at', { ascending: false }),
    sb.from('submissions').select('id,question_text,responder_name,note,status,media_id,created_at').eq('album_id', id).eq('status', 'pending').order('created_at')]);
  const pend = subs || [];
  let subMedia = {};
  if (pend.length) { const { data: sm } = await sb.from('media').select('id,path').in('id', pend.map(x => x.media_id).filter(Boolean)); const su = await signMap((sm || []).map(x => x.path)); (sm || []).forEach(x => subMedia[x.id] = su[x.path]); }

  const head = h('div', { class: 'stack' }, h('div', {}, h('span', { class: 'badge ' + a.type }, TYPES[a.type] ? TYPES[a.type].label : a.type), ' ', h('span', { class: 'badge' }, a.status === 'owned' ? '소장 앨범' : '무료 앨범')),
    h('h1', {}, a.title), a.subtitle ? h('p', { class: 'muted' }, a.subtitle) : null,
    h('div', {}, h('div', { class: 'muted' }, `장 ${data.pages.length}/${lim.pages} · 목소리 ${fmtMs(usedMs)}/${fmtMs(lim.voiceMs)}`), h('div', { class: 'bar' }, h('i', { style: `width:${Math.min(100, Math.round(usedMs / lim.voiceMs * 100))}%` }))),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', disabled: !data.pages.length, onclick: () => playOwnerFilm(data) }, '▶ 필름으로 보기'), h('a', { class: 'btn', href: '#/album/' + id + '/add' }, '+ 장 추가'),
      h('button', { class: 'btn', disabled: !data.pages.length, onclick: (ev) => doExport(a, data, ev.currentTarget) }, '원본 ZIP 받기')));

  const inbox = h('div', { class: 'card stack' }, h('h2', {}, '받은 목소리 ' + (pend.length ? '(' + pend.length + ')' : '')));
  if (!pend.length) inbox.append(h('p', { class: 'muted' }, '가족이 질문에 답하면 여기에 도착해요. 듣고 앨범에 담을지 정할 수 있어요.'));
  pend.forEach(x => {
    const u = subMedia[x.media_id];
    const ok = h('button', { class: 'btn small primary', onclick: async (ev) => { ev.currentTarget.disabled = true; try { await rpc('decide_submission', { p_id: x.id, p_approve: true }); rpc('track_event', { p_event: 'question_answered', p_album: id }).catch(() => {}); toast('앨범에 담았어요'); viewAlbum(id); } catch (e) { toast(errMsg(e)); ev.currentTarget.disabled = false; } } }, '앨범에 담기');
    const no = h('button', { class: 'btn small danger', onclick: async (ev) => { if (!confirm('이 목소리를 삭제할까요? 되돌릴 수 없어요.')) return; ev.currentTarget.disabled = true; try { const { data: mm } = await sb.from('media').select('path').eq('id', x.media_id).maybeSingle(); if (mm) await removeObjects([mm.path]); await rpc('decide_submission', { p_id: x.id, p_approve: false }); viewAlbum(id); } catch (e) { toast(errMsg(e)); ev.currentTarget.disabled = false; } } }, '삭제');
    inbox.append(h('div', { class: 'stack', style: 'border-top:1px solid var(--line);padding-top:10px' }, h('div', { class: 'q', style: 'font-family:var(--serif)' }, x.question_text), h('div', { class: 'muted' }, x.responder_name + ' 님' + (x.note ? ' · ' + x.note : '')), u ? h('audio', { controls: true, src: u, preload: 'none', style: 'width:100%' }) : h('div', { class: 'muted' }, '(재생할 수 없어요)'), h('div', { class: 'row' }, ok, no)));
  });

  const list = h('div', { class: 'card' }, h('h2', {}, '장 목록'));
  if (!data.pages.length) list.append(h('p', { class: 'muted' }, '아직 장이 없어요. "장 추가"로 직접 녹음하거나, 아래에서 가족에게 질문을 보내 보세요.'));
  data.pages.forEach(p => list.append(h('div', { class: 'pageitem' },
    p.photo && urls[p.photo] ? h('img', { class: 'thumb', src: urls[p.photo], alt: '' }) : h('div', { class: 'thumb' }, p.idx),
    h('div', { class: 'grow' }, h('div', { class: 'q' }, p.question), h('div', { class: 'muted' }, (p.author ? p.author + ' · ' : '') + (p.voice ? '목소리 ' + fmtMs(p.voice.ms) : '목소리 없음'))),
    h('button', { class: 'btn small danger', onclick: async () => { if (!confirm('이 장을 삭제할까요? 사진과 목소리도 함께 지워져요.')) return; const paths = [p.photo, p.voice && p.voice.path].filter(Boolean); await removeObjects(paths); const { error } = await sb.from('pages').delete().eq('id', p.id); if (error) toast('삭제하지 못했어요'); else viewAlbum(id); } }, '삭제'))));

  const share = shareSection(a, links || [], () => viewAlbum(id));
  const danger = h('div', { class: 'card stack' }, h('h2', {}, '앨범 관리'),
    a.status !== 'owned' ? h('div', { class: 'notice' }, '무료 앨범은 장 ' + LIMITS.free.pages + '개 · 목소리 ' + fmtMs(LIMITS.free.voiceMs) + '까지예요. 소장(장 ' + LIMITS.owned.pages + '개 · ' + fmtMs(LIMITS.owned.voiceMs) + ')은 결제 준비 중이에요.') : null,
    h('button', { class: 'btn danger', onclick: async () => { if (prompt('앨범을 삭제하려면 "삭제"라고 입력해 주세요. 되돌릴 수 없어요.') !== '삭제') return; const paths = await rpc('album_storage_paths', { p_album: id }); const { data: qs } = await sb.from('submissions').select('media_id').eq('album_id', id); await removeObjects(paths); const { error } = await sb.from('albums').delete().eq('id', id); if (error) toast('삭제하지 못했어요'); else { toast('삭제했어요'); go('#/'); } } }, '앨범 삭제'));
  render(topbar(h('a', { class: 'btn small', href: '#/' }, '서재')), head, h('div', { class: 'stack', style: 'margin-top:18px' }, inbox, list, share, danger), footer());
}

function shareSection(a, links, refresh) {
  const wrap = h('div', { class: 'card stack' }, h('h2', {}, '공유하기'));
  // question link
  const qSel = h('select', {}, h('option', { value: '' }, '질문을 고르세요'), (BANK[a.type] || BANK.family).map(q => h('option', { value: q }, q)), h('option', { value: '__custom' }, '직접 쓰기'));
  const qTxt = h('textarea', { maxLength: 200, placeholder: '가족에게 보낼 질문', class: 'hidden' });
  qSel.onchange = () => { qTxt.classList.toggle('hidden', qSel.value !== '__custom'); };
  const who = h('input', { type: 'text', maxLength: 30, placeholder: '받는 분 이름 (예: 엄마)' });
  const uses = h('select', {}, h('option', { value: '1' }, '한 사람용 (1회)'), h('option', { value: '10' }, '여러 명이 쓰는 링크 (최대 10회)'));
  const qOut = h('div', { class: 'stack' });
  const qBtn = h('button', { class: 'btn primary block', type: 'button' }, '질문 링크 만들기');
  qBtn.onclick = async () => {
    const q = (qSel.value === '__custom' ? qTxt.value : qSel.value).trim(); if (!q) return toast('질문을 골라 주세요');
    qBtn.disabled = true;
    try { const tk = await rpc('create_share_link', { p_album: a.id, p_scope: 'question', p_question: q, p_recipient: who.value || null, p_code: null, p_max_uses: +uses.value }); rpc('track_event', { p_event: 'share_link_created', p_album: a.id }).catch(() => {}); showLink(qOut, baseUrl() + '#/q/' + tk, (who.value ? who.value + ' 님, ' : '') + '질문 하나만 목소리로 답해 주세요.', '온기 - 질문이 도착했어요'); }
    catch (e) { toast(errMsg(e)); } finally { qBtn.disabled = false; }
  };
  wrap.append(h('h3', {}, '가족에게 질문 보내기'), h('p', { class: 'muted' }, '링크만 열면 로그인 없이 목소리로 답할 수 있어요. 답은 "받은 목소리"로 먼저 도착하고, 내가 승인해야 앨범에 담겨요.'), qSel, qTxt, who, uses, qBtn, qOut);
  // view link
  const code = h('input', { type: 'text', inputMode: 'numeric', maxLength: 6, placeholder: '6자리 코드 (선택)', pattern: '[0-9]*' });
  const vOut = h('div', { class: 'stack' });
  const vBtn = h('button', { class: 'btn block', type: 'button' }, a.type === 'gift' ? '선물 링크 만들기' : '감상 링크 만들기');
  vBtn.onclick = async () => {
    vBtn.disabled = true;
    try { const tk = await rpc('create_share_link', { p_album: a.id, p_scope: a.type === 'gift' ? 'gift' : 'view', p_question: null, p_recipient: null, p_code: code.value || null, p_max_uses: 1 }); rpc('track_event', { p_event: 'share_link_created', p_album: a.id }).catch(() => {});
      showLink(vOut, baseUrl() + '#/a/' + tk, a.title + ' - 목소리 앨범을 보내요.', '온기 - 목소리 앨범'); if (code.value) vOut.append(h('div', { class: 'notice' }, '코드 ' + code.value + ' 는 링크와 다른 방법(전화, 다른 메신저)으로 알려 주세요.')); }
    catch (e) { toast(errMsg(e)); } finally { vBtn.disabled = false; }
  };
  wrap.append(h('h3', { style: 'margin-top:14px' }, a.type === 'gift' ? '선물 링크' : '감상 링크'),
    h('p', { class: 'muted' }, a.type === 'gift' ? '"선물 전용 링크"예요. 링크를 아는 사람은 열 수 있어서, 코드를 걸면 더 안전해요. 열람 기록은 횟수만 보여 드려요.' : '링크를 받은 사람은 로그인 없이 앨범을 보고 하트와 한 줄 답장을 남길 수 있어요.'), ...(a.type === 'gift' ? [code] : []), vBtn, vOut);
  // existing links
  const active = links.filter(l => !l.revoked_at);
  if (active.length) {
    const box = h('div', { class: 'stack', style: 'margin-top:14px' }, h('h3', {}, '만든 링크'));
    active.forEach(l => {
      const url = baseUrl() + (l.scope === 'question' ? '#/q/' : '#/a/') + l.token;
      box.append(h('div', { class: 'stack', style: 'border-top:1px solid var(--line);padding-top:8px' },
        h('div', { class: 'muted' }, (l.scope === 'question' ? '질문' : l.scope === 'gift' ? '선물' : '감상') + (l.recipient_name ? ' · ' + l.recipient_name : '') + (l.has_code ? ' · 코드' : '') + (l.scope === 'question' ? ' · 응답 ' + l.used_count + '/' + l.max_uses : ' · 열람 ' + l.view_count + '회')),
        l.question_text ? h('div', { style: 'font-family:var(--serif)' }, l.question_text) : null,
        h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => copyText(url) }, '링크 복사'), h('button', { class: 'btn small', onclick: () => shareText('온기', l.question_text || a.title, url) }, '공유'),
          h('button', { class: 'btn small danger', onclick: async () => { if (!confirm('이 링크를 폐기할까요? 바로 열 수 없게 돼요.')) return; try { await rpc('revoke_share_link', { p_link: l.id }); refresh(); } catch (e) { toast(errMsg(e)); } } }, '폐기'))));
    });
    wrap.append(box);
  }
  return wrap;
}
function showLink(box, url, text, title) {
  box.innerHTML = '';
  box.append(h('div', { class: 'linkbox' }, url), h('div', { class: 'row' }, h('button', { class: 'btn small primary', onclick: () => shareText(title, text, url) }, '카카오톡 등으로 보내기'), h('button', { class: 'btn small', onclick: () => copyText(url) }, '링크 복사')));
}

/* ---------- views: add page ---------- */
async function viewAddPage(id) {
  const s = await requireOwner(); if (!s) return; loading();
  const data = await loadOwnerAlbum(id); if (!data) return render(topbar(), h('p', { class: 'err' }, '앨범을 찾을 수 없어요.'));
  const a = data.album; const lim = a.status === 'owned' ? LIMITS.owned : LIMITS.free;
  const usedMs = data.pages.reduce((n, p) => n + (p.voice ? p.voice.ms || 0 : 0), 0);
  let q = ''; let photoBlob = null; let rec = null;
  const qTxt = h('textarea', { maxLength: 200, placeholder: '질문을 고르거나 직접 써 주세요' });
  const chips = h('div', { class: 'chips' }, (BANK[a.type] || BANK.family).map(t => h('button', { class: 'chip', type: 'button', onclick: (ev) => { qTxt.value = t; [...chips.children].forEach(c => c.classList.remove('sel')); ev.currentTarget.classList.add('sel'); } }, t)));
  const note = h('input', { type: 'text', maxLength: 120, placeholder: '한 줄 메모 (선택, 손글씨로 보여요)' });
  const author = h('input', { type: 'text', maxLength: 30, placeholder: '누구의 목소리인가요? (선택, 예: 엄마)' });
  const date = h('input', { type: 'date', value: new Date().toISOString().slice(0, 10) });
  const prev = h('img', { class: 'hidden', style: 'width:100%;max-height:280px;object-fit:contain;border-radius:12px;margin-top:8px;background:#f3ece0', alt: '' });
  const pf = h('input', { type: 'file', accept: 'image/*', class: 'hidden' });
  pf.onchange = async () => { const f = pf.files[0]; pf.value = ''; if (!f) return; try { photoBlob = await compressPhoto(f); prev.src = URL.createObjectURL(photoBlob); prev.classList.remove('hidden'); pbtn.textContent = '사진 바꾸기'; } catch (e) { toast(e.message); } };
  const pbtn = h('button', { class: 'btn small', type: 'button', onclick: () => pf.click() }, '사진 고르기 (선택)');
  const save = h('button', { class: 'btn primary block', type: 'button', disabled: true }, '이 장 저장하기');
  rec = recorderWidget((r) => { save.disabled = !r; });
  const msg = h('div', { class: 'err' });
  save.onclick = async () => {
    msg.textContent = ''; const r = rec.get(); const qq = qTxt.value.trim();
    if (!qq) return toast('질문을 골라 주세요'); if (!r) return toast('목소리를 녹음해 주세요');
    if (data.pages.length >= lim.pages) return toast(ERR.page_limit); if (usedMs + r.ms > lim.voiceMs) return toast(ERR.voice_limit);
    save.disabled = true; save.textContent = '저장 중…'; const uploaded = []; let pageId = null;
    try {
      const vpath = id + '/' + uuid() + '.' + EXT_BY_MIME[r.mime]; await upload(vpath, r.blob, r.mime); uploaded.push(vpath);
      let ppath = null; if (photoBlob) { ppath = id + '/' + uuid() + '.jpg'; await upload(ppath, photoBlob, 'image/jpeg'); uploaded.push(ppath); }
      pageId = await rpc('add_page', { p_album: id, p_question: qq, p_note: note.value || null, p_date: date.value || null, p_author: author.value || null });
      await rpc('register_media', { p_album: id, p_page: pageId, p_kind: 'voice', p_path: vpath, p_mime: r.mime, p_duration_ms: r.ms });
      if (ppath) await rpc('register_media', { p_album: id, p_page: pageId, p_kind: 'photo', p_path: ppath, p_mime: 'image/jpeg', p_duration_ms: null });
      rpc('track_event', { p_event: 'page_completed', p_album: id }).catch(() => {});
      toast('저장했어요'); go('#/album/' + id);
    } catch (e) {
      if (pageId) await sb.from('pages').delete().eq('id', pageId); await removeObjects(uploaded);
      msg.textContent = errMsg(e); save.disabled = false; save.textContent = '이 장 저장하기';
    }
  };
  render(topbar(h('a', { class: 'btn small', href: '#/album/' + id }, '취소')), h('h1', {}, '장 추가'), h('div', { class: 'stack' },
    h('div', { class: 'card stack' }, h('h3', {}, '1. 질문'), chips, qTxt),
    h('div', { class: 'card stack' }, h('h3', {}, '2. 목소리 (필수)'), rec.el),
    h('div', { class: 'card stack' }, h('h3', {}, '3. 사진 (선택)'), pbtn, pf, prev, h('p', { class: 'muted' }, '사진은 위치 정보가 지워지고 1920px로 줄여서 저장돼요.')),
    h('div', { class: 'card stack' }, h('h3', {}, '4. 메모와 날짜'), author, note, date), msg, save), footer());
}

/* ---------- viewer & film ---------- */
function voiceButton(url, ms) {
  const bar = h('i', { style: 'width:0%' }); const lbl = h('div', {}, '목소리 듣기 ' + (ms ? fmtMs(ms) : ''));
  const pl = h('div', { class: 'pl' }, '▶'); const a = new Audio(url); a.preload = 'none';
  const btn = h('button', { class: 'vbtn', type: 'button' }, pl, h('div', { class: 'vt' }, lbl, h('div', { class: 'bar' }, bar)));
  a.addEventListener('timeupdate', () => { if (a.duration) bar.style.width = Math.min(100, a.currentTime / a.duration * 100) + '%'; });
  a.addEventListener('ended', () => { pl.textContent = '▶'; });
  a.addEventListener('pause', () => { pl.textContent = '▶'; }); a.addEventListener('play', () => { pl.textContent = '❚❚'; });
  btn.onclick = () => { if (a.paused) { if (curAudio && curAudio !== a) curAudio.pause(); curAudio = a; a.play().catch(() => toast('재생하지 못했어요. 소리가 켜져 있는지 확인해 주세요.')); } else a.pause(); };
  return btn;
}
function playFilm(data, urls) {
  const pages = data.pages; if (!pages.length) return;
  const ov = h('div', { class: 'film' }); const segs = h('div', { class: 'segs' }, pages.map(() => h('i', {}, h('b', {}))));
  const stage = h('div', { class: 'stage' }); const closeB = h('button', { class: 'close', 'aria-label': '닫기' }, '✕');
  const tapL = h('div', {}); const tapR = h('div', {}); const tap = h('div', { class: 'tap' }, tapL, tapR);
  ov.append(segs, closeB, stage, tap); document.body.append(ov);
  const aud = new Audio(); let idx = 0, timer = null, paused = false, gone = false;
  const memorial = data.album.type === 'memorial';
  function end() { clearTimeout(timer); aud.pause(); }
  function close() { gone = true; end(); ov.remove(); }
  closeB.onclick = (e) => { e.stopPropagation(); close(); };
  onCleanup(close);
  function show(i) {
    clearTimeout(timer); aud.onended = null; aud.pause();
    if (i >= pages.length) {
      segs.querySelectorAll('i').forEach(x => x.classList.add('done')); stage.innerHTML = '';
      stage.append(h('div', { class: 'end' }, h('div', { class: 'q-big', style: 'color:#f6efe2' }, '목소리를 끝까지 들었습니다'), h('div', { class: 'muted' }, data.album.title), h('button', { class: 'btn', style: 'color:#f6efe2;border-color:#f6efe2', onclick: () => show(0) }, '처음부터 다시'), h('button', { class: 'btn', style: 'color:#f6efe2;border-color:#f6efe2', onclick: close }, '닫기'))); return;
    }
    idx = i; const p = pages[i];
    [...segs.children].forEach((s2, k) => { s2.classList.toggle('done', k < i); s2.firstChild.style.width = k < i ? '100%' : '0'; s2.firstChild.style.transition = 'none'; });
    stage.innerHTML = '';
    const sec = Math.max(8, Math.min(40, ((p.voice && p.voice.ms) || 6000) / 1000 + 2));
    if (p.photo && urls[p.photo]) stage.append(h('div', { class: 'kb', style: `background-image:url("${urls[p.photo]}");animation-duration:${sec}s` }), h('div', { class: 'shade' }));
    else stage.append(h('div', { class: 'typo' }, h('div', { class: 'q-big', style: 'color:#f6efe2;margin:0' }, p.question)));
    stage.append(h('div', { class: 'cap' }, p.photo ? h('div', { class: 'fq' }, p.question) : null, p.note ? h('div', { class: 'fn' }, p.note) : null, p.author ? h('div', { class: 'fa' }, p.author + (p.date ? ' · ' + fmtStamp(p.date) : '')) : null));
    const b = segs.children[i].firstChild; const total = (p.voice && p.voice.ms) ? p.voice.ms / 1000 : 6; requestAnimationFrame(() => { b.style.transition = `width ${total}s linear`; b.style.width = '100%'; });
    const next = () => { if (!gone && !paused) timer = setTimeout(() => show(idx + 1), 1200); };
    if (p.voice && urls[p.voice.path]) { aud.src = urls[p.voice.path]; aud.onended = next; aud.play().catch(() => { toast('소리를 재생하지 못했어요'); }); }
    else timer = setTimeout(() => { if (!gone && !paused) show(idx + 1); }, 6000);
  }
  tapL.onclick = () => show(Math.max(0, idx - 1)); tapR.onclick = () => show(idx + 1);
  ov.addEventListener('dblclick', () => { paused = !paused; if (paused) { aud.pause(); clearTimeout(timer); } else aud.play().catch(() => {}); });
  show(memorial ? 0 : 0); rpc('track_event', { p_event: 'film_played', p_album: data.album.id }).catch(() => {});
}
async function playOwnerFilm(data) {
  const paths = []; data.pages.forEach(p => { if (p.photo) paths.push(p.photo); if (p.voice) paths.push(p.voice.path); });
  try { const urls = await signMap(paths); playFilm(data, urls); } catch (e) { toast(errMsg(e)); }
}
async function viewShared(token) {
  loading('앨범을 여는 중…');
  try { await ensureAnon(); } catch (e) { return render(topbar(), h('p', { class: 'err' }, e.message)); }
  let code = null;
  const open = async () => {
    let res; try { res = await rpc('open_share', { p_token: token, p_code: code }); } catch (e) { return render(topbar(), h('p', { class: 'err' }, errMsg(e))); }
    if (res.error) {
      if (res.error === 'code_required' || res.error === 'code_wrong' || res.error === 'locked') {
        const inp = h('input', { type: 'text', inputMode: 'numeric', maxLength: 6, placeholder: '6자리 코드', style: 'text-align:center;font-size:1.4rem;letter-spacing:.3em' });
        const msg = h('div', { class: 'err center' }, res.error === 'code_wrong' ? '코드가 맞지 않아요. 남은 시도 ' + res.left + '회' : res.error === 'locked' ? '시도가 너무 많아요. 10분 뒤에 다시 해 주세요.' : '');
        const b = h('button', { class: 'btn primary block', disabled: res.error === 'locked', onclick: () => { code = inp.value.trim(); open(); } }, '열기');
        return render(topbar(), h('div', { class: 'stack center' }, h('h1', {}, '코드를 입력해 주세요'), h('p', { class: 'muted' }, '보낸 분이 따로 알려 드린 숫자 6자리예요.'), inp, msg, b), footer());
      }
      return render(topbar(), h('div', { class: 'card center stack' }, h('h2', {}, '열 수 없는 링크예요'), h('p', { class: 'muted' }, '링크가 폐기되었거나 주소가 잘못되었어요. 보낸 분께 새 링크를 부탁해 보세요.')), footer());
    }
    rpc('track_event', { p_event: 'share_viewed', p_album: res.album.id }).catch(() => {});
    const paths = []; res.pages.forEach(p => { if (p.photo) paths.push(p.photo); if (p.voice) paths.push(p.voice.path); });
    let urls = {}; try { urls = await signMap(paths); } catch (e) { toast(errMsg(e)); }
    drawShared(res, urls, token);
  };
  open();
}
function drawShared(res, urls, token) {
  const A = res.album; const pages = res.pages; const t = TYPES[A.type] || { label: '' };
  const track = h('div', { class: 'track' }); const dots = h('div', { class: 'dots' });
  pages.forEach((p, i) => {
    const heartN = h('span', {}, p.hearts || 0); const replies = h('div', {}, (p.replies || []).map(r => h('div', { class: 'reply' }, h('b', {}, r.name + ': '), r.text)));
    const heart = h('button', { class: 'btn small', type: 'button', onclick: async () => { try { await rpc('post_reply', { p_token: token, p_page: p.id, p_kind: 'heart', p_text: null, p_author: null }); heartN.textContent = (+heartN.textContent) + 1; toast('하트를 보냈어요'); rpc('track_event', { p_event: 'reply_created', p_album: A.id }).catch(() => {}); } catch (e) { toast(errMsg(e)); } } }, '♥ ', heartN);
    const rin = h('input', { type: 'text', maxLength: 200, placeholder: '한 줄 답장' }); const rnm = h('input', { type: 'text', maxLength: 30, placeholder: '이름', style: 'max-width:110px' });
    const rb = h('button', { class: 'btn small', type: 'button', onclick: async () => { if (!rin.value.trim()) return; try { await rpc('post_reply', { p_token: token, p_page: p.id, p_kind: 'text', p_text: rin.value, p_author: rnm.value || null }); replies.append(h('div', { class: 'reply' }, h('b', {}, (rnm.value || '가족') + ': '), rin.value)); rin.value = ''; toast('보냈어요'); } catch (e) { toast(errMsg(e)); } } }, '보내기');
    track.append(h('section', { class: 'pg' },
      p.photo && urls[p.photo] ? h('div', { class: 'frame' }, h('img', { src: urls[p.photo], alt: '', loading: 'lazy' }), p.date ? h('span', { class: 'stamp' }, fmtStamp(p.date)) : null) : null,
      h('div', { class: 'q' }, p.question), p.note ? h('div', { class: 'note' }, p.note) : null, p.author ? h('div', { class: 'by' }, p.author + (!p.photo && p.date ? ' · ' + fmtStamp(p.date) : '')) : null,
      p.voice && urls[p.voice.path] ? voiceButton(urls[p.voice.path], p.voice.ms) : h('div', { class: 'muted' }, '(목소리가 없는 장이에요)'),
      h('div', { class: 'row' }, heart), replies, h('div', { class: 'row', style: 'margin-top:8px' }, rnm, h('div', { class: 'grow' }, rin), rb)));
    dots.append(h('i', { class: i === 0 ? 'on' : '' }));
  });
  track.addEventListener('scroll', () => { const i = Math.round(track.scrollLeft / track.clientWidth); [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i)); }, { passive: true });
  const filmBtn = h('button', { class: 'btn primary block', disabled: !pages.length, onclick: () => playFilm({ album: A, pages }, urls) }, '▶ 필름으로 보기');
  render(topbar(), h('div', { class: 'cover' }, h('span', { class: 'badge ' + A.type }, t.label), h('h1', { style: 'margin-top:12px' }, A.title), A.subtitle ? h('p', { class: 'muted' }, A.subtitle) : null, h('p', { class: 'muted' }, (A.owner_name || '') + ' 님이 담은 목소리 ' + pages.length + '장')),
    pages.length ? h('div', { class: 'stack' }, filmBtn, track, dots) : h('div', { class: 'card center muted' }, '아직 담긴 목소리가 없어요.'),
    h('div', { class: 'footer' }, h('a', { href: '#', onclick: async (ev) => { ev.preventDefault(); const r = prompt('신고 사유를 간단히 적어 주세요.'); if (r) { try { await rpc('report_album', { p_token: token, p_reason: r }); toast('신고가 접수되었어요'); } catch (e) { toast(errMsg(e)); } } } }, '이 앨범 신고하기')), footer());
}

/* ---------- views: question responder ---------- */
async function viewQuestion(token) {
  loading('질문을 여는 중…');
  try { await ensureAnon(); } catch (e) { return render(topbar(), h('p', { class: 'err' }, e.message)); }
  let info; try { info = await rpc('open_question', { p_token: token }); } catch (e) { return render(topbar(), h('p', { class: 'err' }, errMsg(e))); }
  if (info.error) return render(topbar(), h('div', { class: 'card center stack' }, h('h2', {}, info.error === 'used' ? '이미 답해 주셨어요' : '열 수 없는 링크예요'), h('p', { class: 'muted' }, info.error === 'used' ? '이 질문 링크는 이미 사용되었어요. 고마워요!' : '링크가 폐기되었거나 주소가 잘못되었어요.')), footer());
  const nonceKey = 'ongi_nonce_' + token; let nonce = localStorage.getItem(nonceKey); if (!nonce) { nonce = uuid(); localStorage.setItem(nonceKey, nonce); }
  const name = h('input', { type: 'text', maxLength: 30, value: info.recipient || '', placeholder: '이름 (예: 엄마)' }); const note = h('input', { type: 'text', maxLength: 120, placeholder: '한 줄 메모 (선택)' });
  const send = h('button', { class: 'btn primary block', disabled: true, type: 'button' }, '보내기'); const msg = h('div', { class: 'err center' });
  const rec = recorderWidget((r) => { send.disabled = !r; });
  send.onclick = async () => {
    const r = rec.get(); if (!r) return; send.disabled = true; send.textContent = '보내는 중…'; msg.textContent = '';
    const path = 'q/' + info.link_id + '/' + uuid() + '.' + EXT_BY_MIME[r.mime];
    try {
      await upload(path, r.blob, r.mime);
      const sid = await rpc('submit_response', { p_token: token, p_path: path, p_mime: r.mime, p_duration_ms: r.ms, p_name: name.value || null, p_note: note.value || null, p_nonce: nonce });
      localStorage.removeItem(nonceKey);
      render(topbar(), h('div', { class: 'card center stack' }, h('h1', {}, '고마워요'), h('p', {}, (info.owner_name || '보낸 분') + ' 님께 목소리를 전했어요.'), h('p', { class: 'muted' }, '받은 분이 확인하고 앨범에 담을 거예요.'),
        h('button', { class: 'btn danger small', onclick: async () => { if (!confirm('보낸 목소리를 취소할까요?')) return; try { await removeObjects([path]); await rpc('withdraw_submission', { p_id: sid }); toast('취소했어요'); viewQuestion(token); } catch (e) { toast(errMsg(e)); } } }, '보낸 목소리 취소하기')), footer());
    } catch (e) { msg.textContent = errMsg(e) + ' (같은 녹음으로 다시 보낼 수 있어요)'; send.disabled = false; send.textContent = '다시 보내기'; }
  };
  render(topbar(), h('div', { class: 'stack' }, h('p', { class: 'center muted' }, (info.owner_name || '') + ' 님이 질문을 보냈어요'), h('div', { class: 'q-big' }, info.question),
    isKakao ? h('div', { class: 'notice' }, '카카오톡 안에서 녹음이 안 되면 오른쪽 아래 메뉴의 "다른 브라우저로 열기"를 눌러 주세요. 그래도 어렵다면 아래에서 녹음 파일을 올려도 돼요.') : null,
    h('p', { class: 'center muted' }, '30초면 충분해요. 가입은 필요 없어요.'), rec.el, h('label', { class: 'field' }, h('span', {}, '이름'), name), h('label', { class: 'field' }, h('span', {}, '메모'), note), msg, send,
    h('p', { class: 'muted center' }, '보낸 목소리는 앨범 주인만 들을 수 있고, 주인이 승인해야 앨범에 담겨요. 보낸 뒤에도 취소할 수 있어요.')), footer());
}

/* ---------- export ZIP ---------- */
async function doExport(a, data, btn) {
  const old = btn.textContent; btn.disabled = true;
  try {
    const paths = []; data.pages.forEach(p => { if (p.photo) paths.push(p.photo); if (p.voice) paths.push(p.voice.path); });
    const urls = await signMap(paths); const zip = new JSZip(); const album = { title: a.title, subtitle: a.subtitle || '', type: a.type, exported_at: new Date().toISOString(), pages: [] };
    let n = 0; const total = paths.length;
    for (const p of data.pages) {
      const dir = 'pages/' + String(p.idx).padStart(3, '0') + '/'; const rec = { idx: p.idx, question: p.question, note: p.note || '', author: p.author || '', date: p.date || '', photo: null, voice: null };
      for (const kind of ['photo', 'voice']) {
        const src = kind === 'photo' ? p.photo : p.voice && p.voice.path; if (!src) continue;
        btn.textContent = '담는 중 ' + (++n) + '/' + total; const r = await fetch(urls[src]); if (!r.ok) throw new Error('파일을 가져오지 못했어요.');
        const buf = await r.arrayBuffer(); const ext = src.split('.').pop(); const fname = (kind === 'photo' ? 'photo.' : 'voice.') + ext; zip.file(dir + fname, buf); rec[kind] = dir + fname;
      }
      if (p.note) zip.file(dir + 'note.txt', p.note);
      album.pages.push(rec);
    }
    zip.file('album.json', JSON.stringify(album, null, 2));
    zip.file('index.html', window.buildOfflineViewer(album));
    zip.file('README.txt', ['온기 목소리 앨범 - ' + a.title, '', '1. 압축을 풀고 index.html 을 더블클릭하면 인터넷 없이 사진과 목소리를 볼 수 있습니다.', '2. album.json 에 제목, 질문, 메모, 날짜가 들어 있습니다.', '3. pages 폴더의 photo.jpg(사진, 1920px로 압축본), voice.* (업로드한 목소리 원본 파일)는 표준 형식이라 다른 프로그램에서도 열립니다.', '', '이 ZIP 파일이 진짜 보관본입니다. PDF의 QR 코드는 온기 서버가 운영 중일 때만 동작합니다.'].join('\r\n'));
    btn.textContent = '압축하는 중…'; const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
    const u = URL.createObjectURL(blob); const link = h('a', { href: u, download: 'ongi-' + a.title.replace(/[\\/:*?"<>|\s]+/g, '_') + '-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '.zip' }); document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    rpc('track_event', { p_event: 'export_zip', p_album: a.id }).catch(() => {}); toast('ZIP을 저장했어요');
  } catch (e) { toast(errMsg(e)); } finally { btn.disabled = false; btn.textContent = old; }
}

/* ---------- account & policy ---------- */
async function viewMe() {
  const s = await requireOwner(); if (!s) return; loading();
  const { data: p } = await sb.from('profiles').select('display_name,credits').eq('id', s.user.id).maybeSingle();
  const nm = h('input', { type: 'text', maxLength: 30, value: (p && p.display_name) || '' });
  render(topbar(h('a', { class: 'btn small', href: '#/' }, '서재')), h('h1', {}, '내 정보'), h('div', { class: 'stack' },
    h('div', { class: 'card stack' }, h('div', { class: 'muted' }, s.user.email), h('label', { class: 'field' }, h('span', {}, '앨범에 보일 이름'), nm),
      h('button', { class: 'btn small', onclick: async () => { const { error } = await sb.from('profiles').update({ display_name: nm.value.trim() }).eq('id', s.user.id); toast(error ? '저장하지 못했어요' : '저장했어요'); } }, '이름 저장'), h('div', { class: 'muted' }, '소장 크레딧 ' + ((p && p.credits) || 0) + '개 (결제는 준비 중이에요)')),
    h('button', { class: 'btn', onclick: async () => { await sb.auth.signOut(); go('#/login'); } }, '로그아웃'),
    h('div', { class: 'card stack' }, h('h3', {}, '계정 삭제'), h('p', { class: 'muted' }, '모든 앨범, 사진, 목소리가 즉시 삭제되고 되돌릴 수 없어요. 먼저 앨범마다 "원본 ZIP 받기"로 백업해 두세요.'),
      h('button', { class: 'btn danger', onclick: async () => { if (prompt('계정을 삭제하려면 "계정삭제"라고 입력해 주세요.') !== '계정삭제') return; try { const paths = await rpc('my_storage_paths'); for (let i = 0; i < paths.length; i += 100) await removeObjects(paths.slice(i, i + 100)); await rpc('delete_my_account'); await sb.auth.signOut(); toast('계정을 삭제했어요'); go('#/login'); } catch (e) { toast(errMsg(e)); } } }, '계정 삭제'))), footer());
}
function viewPolicy(kind) {
  const terms = kind === 'terms';
  const body = terms ? [
    ['안내', '이 문서는 베타 운영을 위한 초안이며 정식 출시 전 법률 검토를 거쳐 바뀔 수 있어요.'],
    ['서비스', '온기는 사진과 목소리를 앨범으로 모아 공유하고, 원본 ZIP으로 내려받을 수 있는 서비스예요. AI로 목소리를 만들거나 바꾸지 않아요.'],
    ['콘텐츠 책임', '앨범에 올리는 사진과 목소리의 권리와 타인(가족, 고인 포함)의 동의는 올리는 사람이 확인해야 해요. 권리를 침해하는 콘텐츠는 신고되면 삭제될 수 있어요.'],
    ['보관', '온기 서버가 운영되는 동안 보관해요. 서비스를 끝낼 때는 최소 90일 전에 공지하고 ZIP을 받을 수 있게 해요. ZIP 파일이 진짜 보관본이며, 사진은 1920px로 압축된 파일이에요.'],
    ['무료와 유료', '베타 기간에는 계정당 무료 앨범 1권(장 10개, 목소리 10분)이에요. 소장(결제) 기능은 준비 중이며 결제와 환불 조건은 출시 전에 따로 알려요.'],
    ['14세 미만', '만 14세 미만은 보호자의 동의 없이 가입할 수 없어요.'],
  ] : [
    ['수집 항목', '가입 이메일, 앨범 제목과 설명, 사진, 목소리 파일, 질문 답변 메모, 응답자가 적은 이름. 광고 SDK나 추적 도구는 쓰지 않아요.'],
    ['이용 목적', '앨범 제공, 공유 링크 운영, 원본 내려받기, 오남용 방지.'],
    ['보관과 삭제', '앨범이나 계정을 삭제하면 사진과 목소리 파일도 함께 삭제돼요. 사진의 위치 정보(EXIF)는 업로드 전에 제거돼요.'],
    ['위탁', '데이터 저장과 로그인은 Supabase(서울 리전)를 사용해요.'],
    ['공유 링크', '링크를 아는 사람은 해당 앨범을 볼 수 있어요. 링크는 언제든 폐기할 수 있어요. 공유 미리보기에는 이름과 사진이 나타나지 않아요.'],
    ['안내', '이 문서는 베타용 초안이며 정식 출시 전 법률 검토를 거쳐 바뀔 수 있어요.'],
  ];
  render(topbar(h('a', { class: 'btn small', href: '#/' }, '처음으로')), h('h1', {}, terms ? '이용약관 (베타 초안)' : '개인정보처리방침 (베타 초안)'), h('div', { class: 'stack' }, body.map(([t, d]) => h('div', { class: 'card' }, h('h3', {}, t), h('p', {}, d)))), footer());
}

/* ---------- router ---------- */
async function route() {
  cleanups.forEach(f => { try { f(); } catch (_) {} }); cleanups = [];
  const hash = location.hash || '#/'; const parts = hash.replace(/^#\//, '').split('/').filter(Boolean);
  try {
    if (!parts.length) return await viewHome();
    switch (parts[0]) {
      case 'login': return await viewLogin();
      case 'new': return await viewNew();
      case 'album': return parts[2] === 'add' ? await viewAddPage(parts[1]) : await viewAlbum(parts[1]);
      case 'a': return await viewShared(parts[1]);
      case 'q': return await viewQuestion(parts[1]);
      case 'me': return await viewMe();
      case 'terms': return viewPolicy('terms');
      case 'privacy': return viewPolicy('privacy');
      default: return go('#/');
    }
  } catch (e) { console.error(e); render(topbar(), h('div', { class: 'card stack' }, h('h2', {}, '문제가 생겼어요'), h('p', { class: 'muted' }, errMsg(e)), h('a', { class: 'btn', href: '#/' }, '처음으로'))); }
}
window.addEventListener('hashchange', route);
window.addEventListener('pageshow', (e) => { if (e.persisted) route(); });
route();
