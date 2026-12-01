/* 찰칵 톡톡 — 아이용 앱 (F2 아이 고르기 · F3 사진 · F4 녹음 · F7 로그인 · F8 음성 안내) */
(async function () {
  const $ = s => document.querySelector(s);
  const MAX_SEC = 30;
  const RING_LEN = 339.29;

  let children = [];
  let me = null;
  let unsubKids = null;
  let soundOn = localStorage.getItem('kid_sound') !== 'off';

  /* ---------- 화면 전환 ---------- */
  function show(name) {
    document.querySelectorAll('.screen').forEach(el => el.classList.toggle('active', el.id === 's-' + name));
  }
  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
  }
  const busy = on => { $('#busy').hidden = !on; };

  /* ---------- 효과음 · 음성 안내 (F8) ---------- */
  let actx = null;
  function audioCtx() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }
  function tone(freq, start, dur, type = 'sine', vol = 0.2) {
    try {
      const c = audioCtx(), t0 = c.currentTime + start;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(c.destination);
      o.start(t0); o.stop(t0 + dur + 0.05);
    } catch (e) { /* 소리를 못 내는 기기 */ }
  }
  const sfx = {
    pop() { if (soundOn) { tone(620, 0, 0.09, 'sine', 0.15); tone(930, 0.05, 0.09, 'sine', 0.1); } },
    ding() { if (soundOn) { tone(1046.5, 0, 0.6, 'triangle', 0.25); tone(784, 0.28, 0.8, 'triangle', 0.25); } },
    start() { if (soundOn) tone(880, 0, 0.15, 'square', 0.06); }
  };
  function say(text) {
    if (!soundOn || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ko-KR'; u.rate = 0.95; u.pitch = 1.25;
    speechSynthesis.speak(u);
  }

  // 모든 아이용 버튼: 통통 튀는 효과 + 짧은 효과음
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.kbtn');
    if (!b) return;
    b.classList.remove('boing'); void b.offsetWidth; b.classList.add('boing');
    sfx.pop();
  });

  /* ---------- 시작 ---------- */
  try {
    await Store.init();
  } catch (e) {
    console.error(e);
    show('login');
    toast('연결하지 못했어요. 인터넷과 Firebase 설정을 확인해 주세요.');
    return;
  }
  if (Store.mode === 'demo') {
    $('#loginLabel').textContent = '데모로 시작하기';
    $('#modeNote').textContent = '지금은 데모 모드예요. 같은 브라우저에서 선생님용 앱을 열면 실시간으로 연결돼요.';
  }

  $('#loginBtn').addEventListener('click', async () => {
    try { await Store.signIn(); }
    catch (e) {
      console.error(e);
      toast(e.code === 'auth/popup-blocked' ? '팝업이 막혔어요. 배포한 주소에서 다시 해 주세요.' : '로그인하지 못했어요.');
    }
  });

  Store.onAuth(user => {
    if (unsubKids) { unsubKids(); unsubKids = null; }
    me = null;
    if (!user) { show('login'); return; }
    $('#tUser').textContent = `${user.displayName} (${user.email || ''})`;
    show('pick');
    unsubKids = Store.watchChildren(list => {
      children = list
        .filter(c => c.active !== false)
        .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      renderPick();
      if (me) {
        const updated = children.find(c => c.id === me.id);
        if (updated) { me = updated; renderMe(); }
        else { me = null; show('pick'); }
      }
    }, err => { console.error(err); toast('원아 목록을 불러오지 못했어요. 보안 규칙을 확인해 주세요.'); });
  });

  /* ---------- A2 아이 고르기 ---------- */
  function renderPick() {
    const grid = $('#pickGrid');
    if (!children.length) {
      grid.innerHTML = '<div class="empty-kids"><span class="big">🧸</span>선생님 앱에서 우리 반 친구를 등록해 주세요</div>';
      return;
    }
    grid.innerHTML = '';
    children.forEach(c => {
      const a = animalOf(c.animal);
      const b = document.createElement('button');
      b.className = 'kbtn kid-card';
      b.style.background = c.color || a.color;
      b.setAttribute('aria-label', c.name);
      b.innerHTML = `<span class="emoji">${a.emoji}</span><span class="name"></span>`;
      b.querySelector('.name').textContent = c.name;
      b.addEventListener('click', () => {
        me = c;
        renderMe();
        show('me');
        say(`${c.name}, 안녕! 사진을 찍거나 말해 보세요.`);
      });
      grid.appendChild(b);
    });
  }

  // 자물쇠 3초 길게 누르기 → 선생님 메뉴
  const lock = $('#lockBtn');
  let lockTimer = 0;
  lock.addEventListener('contextmenu', e => e.preventDefault());
  lock.addEventListener('pointerdown', () => {
    lock.classList.add('holding');
    lockTimer = setTimeout(() => {
      lock.classList.remove('holding');
      $('#soundToggle').checked = soundOn;
      $('#teacherMenu').showModal();
    }, 3000);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev =>
    lock.addEventListener(ev, () => { clearTimeout(lockTimer); lock.classList.remove('holding'); }));

  $('#soundToggle').addEventListener('change', e => {
    soundOn = e.target.checked;
    localStorage.setItem('kid_sound', soundOn ? 'on' : 'off');
  });
  $('#closeMenu').addEventListener('click', () => $('#teacherMenu').close());
  $('#logoutBtn').addEventListener('click', async () => {
    $('#teacherMenu').close();
    await Store.signOut();
  });

  /* ---------- A3 내 화면 ---------- */
  function renderMe() {
    if (!me) return;
    const a = animalOf(me.animal);
    const el = $('#meAnimal');
    el.textContent = a.emoji;
    el.style.background = me.color || a.color;
    $('#meName').textContent = me.name;
  }
  $('#homeBtn').addEventListener('click', () => { me = null; show('pick'); });

  /* ---------- F3 사진 찍기 ---------- */
  let pendingPhoto = null;
  const camInput = $('#camInput');

  function openCamera() {
    say('사진을 찍어요');
    camInput.value = '';
    camInput.click();
  }
  $('#camBtn').addEventListener('click', openCamera);

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('사진을 열지 못했어요')); };
      img.src = url;
    });
  }
  function toJpeg(img, maxSide, quality) {
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    g.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/jpeg', quality);
  }
  // 긴 변 1024px · JPEG 품질 0.7 (문서 1MB 제한을 넘으면 품질을 낮춰요) + 작은 그림 240px
  async function processPhoto(file) {
    const img = await loadImage(file);
    let q = 0.7;
    let data = toJpeg(img, 1024, q);
    while (data.length > 900000 && q > 0.3) { q -= 0.1; data = toJpeg(img, 1024, q); }
    const thumb = toJpeg(img, 240, 0.6);
    return { data, thumb };
  }

  camInput.addEventListener('change', async () => {
    const file = camInput.files && camInput.files[0];
    if (!file) return;
    busy(true);
    try {
      pendingPhoto = await processPhoto(file);
      $('#photoPreview').src = pendingPhoto.data;
      show('photo');
      say('이 사진을 저장할까요?');
    } catch (e) {
      console.error(e);
      toast('사진을 열지 못했어요. 다시 찍어 볼까요?');
    } finally { busy(false); }
  });

  $('#photoNo').addEventListener('click', () => { pendingPhoto = null; openCamera(); });
  $('#photoYes').addEventListener('click', async () => {
    if (!pendingPhoto) return;
    const p = pendingPhoto;
    const ok = await save(
      { type: 'photo', thumb: p.thumb, durationSec: 0 },
      { mimeType: 'image/jpeg', data: p.data }
    );
    if (ok) pendingPhoto = null;
  });

  /* ---------- F4 녹음하기 (최대 30초 · 32kbps) ---------- */
  let recorder = null, stream = null, chunks = [], recStart = 0, raf = 0, pendingAudio = null;

  function setRing(p) { $('#ringFg').style.strokeDashoffset = String(RING_LEN * (1 - Math.min(1, p))); }

  function pickMime() {
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    return types.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
  }

  async function startRec() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      toast('이 기기에서는 녹음할 수 없어요.');
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      console.error(e);
      toast('마이크를 쓸 수 없어요. 선생님께 「허용」을 부탁해요.');
      return;
    }
    const mime = pickMime();
    const opts = { audioBitsPerSecond: 32000 };
    if (mime) opts.mimeType = mime;
    try { recorder = new MediaRecorder(stream, opts); }
    catch (e) { recorder = new MediaRecorder(stream); }
    chunks = [];
    recorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onstop = onRecStop;

    $('#recWrap').hidden = false;
    $('#recReview').hidden = true;
    $('#recSec').textContent = '0';
    setRing(0);
    show('rec');
    sfx.start();
    recorder.start();
    recStart = performance.now();
    tick();
  }
  function tick() {
    const t = (performance.now() - recStart) / 1000;
    setRing(t / MAX_SEC);
    $('#recSec').textContent = String(Math.min(MAX_SEC, Math.floor(t)));
    if (t >= MAX_SEC) { stopRec(); return; }
    raf = requestAnimationFrame(tick);
  }
  function stopRec() {
    cancelAnimationFrame(raf);
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  }
  function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }
  async function onRecStop() {
    const dur = Math.max(1, Math.min(MAX_SEC, Math.round((performance.now() - recStart) / 1000)));
    const type = (recorder && recorder.mimeType) || (chunks[0] && chunks[0].type) || 'audio/webm';
    const blob = new Blob(chunks, { type });
    if (!blob.size) { toast('소리가 녹음되지 않았어요. 다시 해 볼까요?'); show('me'); return; }
    const data = await blobToDataURL(blob);
    pendingAudio = { data, mimeType: type.split(';')[0], durationSec: dur };
    $('#recAudio').src = data;
    $('#recSec').textContent = String(dur);
    $('#recWrap').hidden = true;
    $('#recReview').hidden = false;
    say('들어 볼까요? 저장하려면 초록 동그라미를 눌러요.');
  }

  $('#micBtn').addEventListener('click', () => {
    say('말해 보세요');
    // 음성 안내가 녹음에 섞이지 않게 잠깐 기다려요
    setTimeout(startRec, soundOn ? 900 : 0);
  });
  $('#recBtn').addEventListener('click', stopRec);

  const recAudio = $('#recAudio');
  $('#recPlay').addEventListener('click', () => {
    if (recAudio.paused) { recAudio.currentTime = 0; recAudio.play(); } else recAudio.pause();
  });
  recAudio.addEventListener('play', () => $('#recPlay').classList.add('playing'));
  ['pause', 'ended'].forEach(ev => recAudio.addEventListener(ev, () => $('#recPlay').classList.remove('playing')));

  $('#recNo').addEventListener('click', () => {
    recAudio.pause(); pendingAudio = null; show('me');
  });
  $('#recYes').addEventListener('click', async () => {
    if (!pendingAudio) return;
    recAudio.pause();
    if (pendingAudio.data.length > 990000) { toast('녹음이 너무 커요. 조금 짧게 다시 해 볼까요?'); return; }
    const a = pendingAudio;
    const ok = await save(
      { type: 'audio', thumb: '', durationSec: a.durationSec },
      { mimeType: a.mimeType, data: a.data }
    );
    if (ok) pendingAudio = null;
  });

  /* ---------- 저장 → A4 ---------- */
  async function save(rec, file) {
    if (!me) return false;
    busy(true);
    try {
      await Store.addRecord({ childId: me.id, childName: me.name, ...rec }, file);
      busy(false);
      show('done');
      sfx.ding();
      say('잘했어요!');
      setTimeout(() => { if (me) show('me'); }, 2000);
      return true;
    } catch (e) {
      console.error(e);
      busy(false);
      toast(e.message && e.message.includes('데모') ? e.message : '저장하지 못했어요. 선생님께 알려 주세요.');
      return false;
    }
  }
})();
