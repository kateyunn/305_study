/* 관찰 노트 — 선생님용 앱 (F1 원아 등록 · F5 기록 모아 보기 · F6 메모 · F7 로그인 · F9 영역 · F10 날짜별) */
(async function () {
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let user = null;
  let children = [];
  let childMap = {};
  let records = [];
  let recordsLoaded = false;
  let freshIds = new Set();
  let unsubs = [];

  let view = 'today';
  let selectedId = null;
  let todayFilter = 'all';
  let childFilter = 'all';
  let selChildId = null;
  let addAnimal = null;
  let editState = null;

  /* ---------- 도구 ---------- */
  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }
  const onErr = err => {
    console.error(err);
    toast(err && err.code === 'permission-denied' ? '권한이 없어요. 보안 규칙과 로그인 계정을 확인해 주세요.' : '데이터를 불러오지 못했어요.');
  };
  const pad = n => String(n).padStart(2, '0');
  const dayKey = ms => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const fmtTime = ms => new Date(ms).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  const fmtDay = ms => new Date(ms).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
  const fmtFull = ms => new Date(ms).toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const parseDate = (v, end) => { if (!v) return null; const [y, m, d] = v.split('-').map(Number); return end ? new Date(y, m - 1, d, 23, 59, 59, 999).getTime() : new Date(y, m - 1, d).getTime(); };

  function childInfo(r) {
    const c = childMap[r.childId];
    const a = animalOf(c ? c.animal : '');
    return { name: c ? c.name : r.childName, emoji: a.emoji, color: (c && c.color) || a.color };
  }
  const miniAnimal = (emoji, color) => `<span class="mini-animal" style="background:${esc(color)}">${emoji}</span>`;

  /* ---------- 시작 · 로그인 (T1 · F7) ---------- */
  try {
    await Store.init();
  } catch (e) {
    console.error(e);
    $('#login').hidden = false;
    $('#modeNote').textContent = 'Firebase에 연결하지 못했어요. 인터넷과 firebase-config.js를 확인해 주세요.';
    return;
  }
  const chip = $('#modeChip');
  if (Store.mode === 'demo') {
    $('#loginLabel').textContent = '데모 선생님으로 시작하기';
    $('#modeNote').textContent = '지금은 데모 모드예요 (이 브라우저에만 저장). Firebase를 쓰려면 shared/firebase-config.js를 채워 주세요.';
    chip.textContent = '데모 모드 · 이 브라우저에 저장';
  } else {
    chip.textContent = 'Firebase 연결됨';
    chip.classList.add('fb');
  }

  $('#loginBtn').addEventListener('click', async () => {
    try { await Store.signIn(); }
    catch (e) {
      console.error(e);
      toast(e.code === 'auth/popup-blocked' ? '팝업이 막혔어요. 배포한 주소에서 다시 해 보세요.'
        : e.code === 'auth/unauthorized-domain' ? '승인된 도메인에 이 주소를 추가해 주세요 (Authentication → 설정).'
          : '로그인하지 못했어요.');
    }
  });
  $('#logoutBtn').addEventListener('click', () => Store.signOut());

  Store.onAuth(u => {
    unsubs.forEach(f => f && f());
    unsubs = [];
    user = u;
    closeDetail();
    children = []; childMap = {}; records = []; recordsLoaded = false;
    if (!u) {
      $('#login').hidden = false;
      $('#app').hidden = true;
      return;
    }
    $('#login').hidden = true;
    $('#app').hidden = false;
    $('#userName').textContent = u.displayName;
    $('#userEmail').textContent = u.email || '';
    const av = $('#avatar');
    if (u.photoURL) { av.style.backgroundImage = `url("${u.photoURL}")`; av.textContent = ''; }
    else { av.style.backgroundImage = ''; av.textContent = (u.displayName || '선').slice(0, 1); }

    unsubs.push(Store.watchChildren(list => {
      children = list.slice().sort((a, b) => (a.active === false) - (b.active === false) || a.name.localeCompare(b.name, 'ko'));
      childMap = Object.fromEntries(children.map(c => [c.id, c]));
      renderAll();
    }, onErr));

    unsubs.push(Store.watchRecords(list => {
      const prev = new Set(records.map(r => r.id));
      freshIds = recordsLoaded ? new Set(list.filter(r => !prev.has(r.id)).map(r => r.id)) : new Set();
      records = list;
      recordsLoaded = true;
      if (selectedId && !records.some(r => r.id === selectedId)) closeDetail();
      renderAll();
      if (freshIds.size) {
        toast(`새 기록이 ${freshIds.size}개 들어왔어요`);
        setTimeout(() => freshIds.clear(), 2000);
      }
    }, onErr));
  });

  /* ---------- 메뉴 ---------- */
  $$('.nav-item').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
  function setView(v) {
    view = v;
    $$('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === v));
    $$('.view').forEach(s => s.classList.toggle('active', s.id === 'view-' + v));
    if (v === 'manage') closeDetail();
    renderAll();
  }

  function renderAll() {
    renderToday();
    renderChildView();
    renderManage();
    const todo = records.filter(r => r.createdAt >= startOfToday() && !r.memoAt).length;
    const badge = $('#navTodo');
    badge.hidden = !todo;
    badge.textContent = todo;
  }

  /* ---------- 기록 카드 ---------- */
  function cardHTML(r) {
    const c = childInfo(r);
    const media = r.type === 'photo' && r.thumb
      ? `<img src="${esc(r.thumb)}" alt="${esc(c.name)}의 사진" loading="lazy">`
      : `<div class="audio-ph"><span class="play">▶</span><small>녹음 ${r.durationSec || 0}초</small></div>`;
    const areas = (r.areas || []).map(a => `<span class="tag">${esc(a)}</span>`).join('');
    const cls = ['rcard', r.id === selectedId ? 'sel' : '', freshIds.has(r.id) ? 'fresh' : ''].join(' ');
    return `<button class="${cls}" data-id="${esc(r.id)}">
      <div class="rcard-media">${media}</div>
      <div class="rcard-body">
        <div class="who-line">${miniAnimal(c.emoji, c.color)}<strong>${esc(c.name)}</strong></div>
        <div class="meta">${fmtTime(r.createdAt)} · ${r.type === 'photo' ? '📷 사진' : '🎤 녹음'}</div>
        <div class="tags">${r.memoAt ? '<span class="tag done">메모 완료</span>' : '<span class="tag todo">메모 전</span>'}${areas}</div>
      </div>
    </button>`;
  }
  document.addEventListener('click', e => {
    const card = e.target.closest('.rcard');
    if (card) openDetail(card.dataset.id);
  });

  function filterChips(container, current, onPick) {
    const base = [['all', '전체'], ['photo', '📷 사진'], ['audio', '🎤 녹음'], ['todo', '메모 전']];
    container.innerHTML =
      base.map(([k, l]) => `<button class="chip ${current === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('') +
      '<span class="chip-sep"></span>' +
      AREAS.map(a => `<button class="chip ${current === a ? 'on' : ''}" data-f="${esc(a)}">${esc(a)}</button>`).join('');
    container.onclick = e => { const b = e.target.closest('.chip'); if (b) onPick(b.dataset.f); };
  }
  function applyFilter(list, f) {
    if (f === 'all') return list;
    if (f === 'photo' || f === 'audio') return list.filter(r => r.type === f);
    if (f === 'todo') return list.filter(r => !r.memoAt);
    return list.filter(r => (r.areas || []).includes(f));
  }

  /* ---------- T2 오늘의 기록 (F5) ---------- */
  function renderToday() {
    const t0 = startOfToday();
    const today = records.filter(r => r.createdAt >= t0);
    $('#todayDate').textContent = new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
    $('#statTotal').textContent = today.length;
    $('#statTodo').textContent = today.filter(r => !r.memoAt).length;
    $('#statPhoto').textContent = today.filter(r => r.type === 'photo').length;
    $('#statAudio').textContent = today.filter(r => r.type === 'audio').length;
    filterChips($('#todayFilters'), todayFilter, f => { todayFilter = f; renderToday(); });

    const list = applyFilter(today, todayFilter);
    $('#todayList').innerHTML = list.length
      ? list.map(cardHTML).join('')
      : `<div class="empty" style="grid-column:1/-1">${today.length ? '이 조건에 맞는 기록이 없어요.' : '아직 오늘 기록이 없어요. 아이들이 태블릿에서 사진이나 녹음을 남기면 여기에 바로 나타나요.'}</div>`;
  }

  /* ---------- T3 아이별 기록 (F10) ---------- */
  $$('[data-range]').forEach(b => b.addEventListener('click', () => {
    const now = new Date();
    if (b.dataset.range === 'all') { $('#fromDate').value = ''; $('#toDate').value = ''; }
    else if (b.dataset.range === 'week') {
      const f = new Date(now); f.setDate(f.getDate() - 6);
      $('#fromDate').value = dayKey(f.getTime()); $('#toDate').value = dayKey(now.getTime());
    } else {
      $('#fromDate').value = dayKey(new Date(now.getFullYear(), now.getMonth(), 1).getTime());
      $('#toDate').value = dayKey(now.getTime());
    }
    renderChildView();
  }));
  ['#fromDate', '#toDate'].forEach(s => $(s).addEventListener('change', renderChildView));

  function renderChildView() {
    const counts = {};
    records.forEach(r => { counts[r.childId] = (counts[r.childId] || 0) + 1; });
    if (selChildId && !childMap[selChildId]) selChildId = null;
    if (!selChildId && children.length) selChildId = children[0].id;

    $('#childList').innerHTML = children.length
      ? children.map(c => {
        const a = animalOf(c.animal);
        return `<button class="child-item ${c.id === selChildId ? 'on' : ''} ${c.active === false ? 'off' : ''}" data-cid="${esc(c.id)}">
          ${miniAnimal(a.emoji, c.color || a.color)}<span>${esc(c.name)}</span><span class="cnt">${counts[c.id] || 0}</span></button>`;
      }).join('')
      : '<p class="muted small" style="padding:8px">원아 관리에서 아이를 먼저 등록해 주세요.</p>';
    $('#childList').onclick = e => {
      const b = e.target.closest('.child-item');
      if (b) { selChildId = b.dataset.cid; renderChildView(); }
    };

    filterChips($('#childFilters'), childFilter, f => { childFilter = f; renderChildView(); });

    const c = childMap[selChildId];
    const head = $('#selChildHead');
    if (!c) { head.textContent = '왼쪽에서 아이를 골라 주세요'; $('#childGroups').innerHTML = ''; return; }
    const a = animalOf(c.animal);
    head.innerHTML = `${miniAnimal(a.emoji, c.color || a.color)}${esc(c.name)}`;

    const from = parseDate($('#fromDate').value, false);
    const to = parseDate($('#toDate').value, true);
    let list = records.filter(r => r.childId === c.id && (from == null || r.createdAt >= from) && (to == null || r.createdAt <= to));
    list = applyFilter(list, childFilter);

    if (!list.length) { $('#childGroups').innerHTML = '<div class="empty">이 기간에 남긴 기록이 없어요.</div>'; return; }
    const groups = new Map();
    list.forEach(r => { const k = dayKey(r.createdAt); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
    $('#childGroups').innerHTML = Array.from(groups.values()).map(g => `
      <div class="day-group">
        <div class="day-head">${fmtDay(g[0].createdAt)}<span>${g.length}개 · 메모 ${g.filter(r => r.memoAt).length}개</span></div>
        <div class="card-grid">${g.map(cardHTML).join('')}</div>
      </div>`).join('');
  }

  /* ---------- T2-1 상세 패널 (F6 메모 · F9 영역) ---------- */
  $('#dAreas').innerHTML = AREAS.map(a => `<label><input type="checkbox" value="${esc(a)}">${esc(a)}</label>`).join('');

  async function openDetail(id) {
    const r = records.find(x => x.id === id);
    if (!r) return;
    selectedId = id;
    const c = childInfo(r);
    $('#dWho').innerHTML = `${miniAnimal(c.emoji, c.color)}<div><strong>${esc(c.name)}</strong><span>${fmtFull(r.createdAt)} · ${r.type === 'photo' ? '사진' : `녹음 ${r.durationSec || 0}초`}</span></div>`;
    $('#dMemo').value = r.memo || '';
    $$('#dAreas input').forEach(i => { i.checked = (r.areas || []).includes(i.value); });
    $('#dMedia').innerHTML = '<span class="loading">원본을 불러오는 중…</span>';
    $('#detail').classList.add('open');
    $('#detail').setAttribute('aria-hidden', 'false');
    $('#app').classList.add('detail-open');
    $$('.rcard').forEach(el => el.classList.toggle('sel', el.dataset.id === id));

    try {
      const f = await Store.getFile(id); // 원본은 카드를 눌렀을 때 하나만 불러와요
      if (selectedId !== id) return;
      const m = $('#dMedia');
      if (!f) { m.innerHTML = '<span class="loading">원본을 찾을 수 없어요.</span>'; return; }
      if ((f.mimeType || '').startsWith('image/')) {
        m.innerHTML = '';
        const img = new Image();
        img.alt = `${c.name}의 사진`;
        img.src = f.data;
        m.appendChild(img);
      } else {
        m.innerHTML = '';
        const au = document.createElement('audio');
        au.controls = true;
        au.preload = 'auto';
        au.src = f.data; // 저장된 mimeType 그대로 (data URL 안에 들어 있어요)
        m.appendChild(au);
      }
    } catch (e) {
      onErr(e);
      $('#dMedia').innerHTML = '<span class="loading">원본을 불러오지 못했어요.</span>';
    }
  }
  function closeDetail() {
    selectedId = null;
    const d = $('#detail');
    d.classList.remove('open');
    d.setAttribute('aria-hidden', 'true');
    $('#app').classList.remove('detail-open');
    const m = $('#dMedia'); if (m) m.innerHTML = '';
    $$('.rcard.sel').forEach(el => el.classList.remove('sel'));
  }
  $('#dClose').addEventListener('click', closeDetail);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && selectedId) closeDetail(); });

  $('#dSave').addEventListener('click', async () => {
    if (!selectedId) return;
    const memo = $('#dMemo').value;
    const areas = $$('#dAreas input:checked').map(i => i.value);
    const btn = $('#dSave');
    btn.disabled = true;
    try {
      await Store.updateRecord(selectedId, { memo, areas });
      toast(memo.trim() ? '메모를 저장했어요' : '메모를 비웠어요');
    } catch (e) { onErr(e); }
    finally { btn.disabled = false; }
  });
  $('#dDelete').addEventListener('click', async () => {
    if (!selectedId) return;
    if (!confirm('이 기록을 지울까요?\n사진·녹음 원본도 함께 지워지고 되돌릴 수 없어요.')) return;
    const id = selectedId;
    try {
      await Store.deleteRecord(id);
      closeDetail();
      toast('기록을 지웠어요');
    } catch (e) { onErr(e); }
  });

  /* ---------- T4 원아 관리 (F1) ---------- */
  function renderPicker(container, selected, exceptId, onPick) {
    const used = {};
    children.forEach(c => { if (c.id !== exceptId) used[c.animal] = c.name; });
    container.innerHTML = ANIMALS.map(a => {
      const by = used[a.id];
      return `<button type="button" class="animal-opt ${selected === a.id ? 'on' : ''}" data-a="${a.id}" style="background:${a.color}"
        ${by ? 'disabled' : ''} title="${esc(by ? `${a.name} · ${by}이(가) 쓰고 있어요` : a.name)}">${a.emoji}</button>`;
    }).join('');
    container.onclick = e => {
      const b = e.target.closest('.animal-opt');
      if (!b || b.disabled) return;
      onPick(b.dataset.a);
    };
  }

  function renderManage() {
    if (addAnimal && children.some(c => c.animal === addAnimal)) addAnimal = null;
    renderPicker($('#addPicker'), addAnimal, null, a => { addAnimal = a; renderManage(); });

    const counts = {};
    records.forEach(r => { counts[r.childId] = (counts[r.childId] || 0) + 1; });
    $('#manageEmpty').hidden = children.length > 0;
    $('#childTable').closest('table').hidden = children.length === 0;
    $('#childTable').innerHTML = children.map(c => {
      const a = animalOf(c.animal);
      const on = c.active !== false;
      return `<tr class="${on ? '' : 'off'}">
        <td><div class="big-animal" style="background:${esc(c.color || a.color)}">${a.emoji}</div></td>
        <td><strong>${esc(c.name)}</strong></td>
        <td>${counts[c.id] || 0}개</td>
        <td><label class="switch" title="${on ? '사용 중' : '사용 안 함'}"><input type="checkbox" data-toggle="${esc(c.id)}" ${on ? 'checked' : ''}><span></span></label></td>
        <td style="text-align:right"><button class="btn btn-sm" data-edit="${esc(c.id)}">고치기</button></td>
      </tr>`;
    }).join('');
  }

  $('#childTable').addEventListener('change', async e => {
    const id = e.target.dataset.toggle;
    if (!id) return;
    try {
      await Store.updateChild(id, { active: e.target.checked });
      toast(e.target.checked ? '다시 사용해요' : '사용 안 함으로 바꿨어요 (태블릿에서 숨겨져요)');
    } catch (err) { onErr(err); }
  });
  $('#childTable').addEventListener('click', e => {
    const id = e.target.dataset && e.target.dataset.edit;
    if (id) openEdit(id);
  });

  $('#addForm').addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('#newName').value.trim();
    if (!name) { toast('이름을 입력해 주세요'); $('#newName').focus(); return; }
    if (!addAnimal) { toast('동물 그림을 골라 주세요'); return; }
    if (children.some(c => c.animal === addAnimal)) { toast('이미 다른 아이가 쓰는 그림이에요'); return; }
    try {
      await Store.addChild({ name, animal: addAnimal, color: animalOf(addAnimal).color });
      toast(`${name} 원아를 등록했어요`);
      $('#newName').value = '';
      addAnimal = null;
      renderManage();
    } catch (err) { onErr(err); }
  });

  $('#seedBtn').addEventListener('click', async () => {
    const names = ['김하늘', '이바다', '박구름', '최나무'];
    const free = ANIMALS.filter(a => !children.some(c => c.animal === a.id));
    try {
      for (let i = 0; i < names.length && i < free.length; i++) {
        await Store.addChild({ name: names[i], animal: free[i].id, color: free[i].color });
      }
      toast('가상 원아 4명을 넣었어요');
    } catch (err) { onErr(err); }
  });

  // 원아 고치기
  function openEdit(id) {
    const c = childMap[id];
    if (!c) return;
    editState = { id, animal: c.animal };
    $('#editName').value = c.name;
    const draw = () => renderPicker($('#editPicker'), editState.animal, id, a => { editState.animal = a; draw(); });
    draw();
    $('#editDialog').showModal();
  }
  $('#editForm').addEventListener('submit', async e => {
    if (!e.submitter || e.submitter.value !== 'save') return; // 취소는 그냥 닫혀요
    e.preventDefault();
    const name = $('#editName').value.trim();
    if (!name) { toast('이름을 입력해 주세요'); return; }
    if (children.some(c => c.id !== editState.id && c.animal === editState.animal)) { toast('이미 다른 아이가 쓰는 그림이에요'); return; }
    try {
      await Store.updateChild(editState.id, { name, animal: editState.animal, color: animalOf(editState.animal).color });
      $('#editDialog').close();
      toast('고쳤어요');
    } catch (err) { onErr(err); }
  });

  // 자정이 지나면 '오늘'을 다시 계산해요
  setInterval(() => { if (user && view === 'today') renderToday(); }, 60 * 1000);
})();
