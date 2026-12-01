/*
 * 데이터 저장소 (두 앱 공통)
 * ------------------------------------------------------------
 * firebase-config.js에 apiKey가 있으면 Firebase(Firestore + Google 로그인),
 * 없으면 데모 모드(localStorage)를 써요. 두 모드는 똑같은 함수 이름을 가져요.
 *
 * 컬렉션 (PRD 5번)
 *   children      : teacherId, name, animal, color, active, createdAt
 *   records       : teacherId, childId, childName, type, thumb, durationSec, memo, areas, memoAt, createdAt
 *   record_files  : teacherId, mimeType, data   (문서 id = records 문서 id)
 */
(function () {
  const cfg = window.FIREBASE_CONFIG || {};
  const useFirebase = !!(cfg.apiKey && cfg.projectId);
  const SDK_VERSION = '10.12.2';

  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const byNewest = (a, b) => (b.createdAt || 0) - (a.createdAt || 0);

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error('Firebase SDK를 불러오지 못했어요: ' + src));
      document.head.appendChild(s);
    });
  }

  /* =========================================================
   * 1) 데모 모드 — localStorage
   * ========================================================= */
  const K = {
    auth: 'obs_demo_auth',
    children: 'obs_demo_children',
    records: 'obs_demo_records',
    file: id => 'obs_demo_file_' + id
  };
  const rd = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const wr = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const quotaError = () => new Error('데모 저장 공간이 가득 찼어요. 기록을 몇 개 지우거나 첫 화면에서 데모 데이터를 초기화해 주세요.');

  const demo = {
    mode: 'demo',
    user: null,
    _authSubs: new Set(),
    _dataSubs: new Set(),

    async init() {
      this.user = rd(K.auth, null);
      // 다른 탭(아이용 ↔ 선생님용)에서 바뀐 내용을 실시간으로 받아요.
      window.addEventListener('storage', e => {
        if (e.key === null || e.key === K.auth) {
          this.user = rd(K.auth, null);
          this._authSubs.forEach(f => f(this.user));
        }
        if (e.key === null || e.key === K.children || e.key === K.records) this._changed();
      });
    },
    _changed() { this._dataSubs.forEach(f => f()); },
    _mine(list) { return list.filter(x => this.user && x.teacherId === this.user.uid); },
    _watch(run) { this._dataSubs.add(run); run(); return () => this._dataSubs.delete(run); },

    onAuth(cb) { this._authSubs.add(cb); cb(this.user); return () => this._authSubs.delete(cb); },
    async signIn() {
      this.user = { uid: 'demo-teacher', displayName: '데모 선생님', email: 'demo@example.com', photoURL: '' };
      wr(K.auth, this.user);
      this._authSubs.forEach(f => f(this.user));
    },
    async signOut() {
      this.user = null;
      localStorage.removeItem(K.auth);
      this._authSubs.forEach(f => f(null));
    },

    watchChildren(cb) { return this._watch(() => cb(this._mine(rd(K.children, [])))); },
    watchRecords(cb) { return this._watch(() => cb(this._mine(rd(K.records, [])).sort(byNewest))); },

    async addChild(c) {
      const list = rd(K.children, []);
      list.push({ id: newId(), teacherId: this.user.uid, active: true, createdAt: Date.now(), ...c });
      wr(K.children, list);
      this._changed();
    },
    async updateChild(id, patch) {
      wr(K.children, rd(K.children, []).map(c => (c.id === id ? { ...c, ...patch } : c)));
      this._changed();
    },

    async addRecord(rec, file) {
      const id = newId();
      const uid = this.user.uid;
      try { wr(K.file(id), { teacherId: uid, mimeType: file.mimeType, data: file.data }); }
      catch (e) { throw quotaError(); }
      const list = rd(K.records, []);
      list.push({ id, teacherId: uid, memo: '', areas: [], memoAt: null, createdAt: Date.now(), ...rec });
      try { wr(K.records, list); }
      catch (e) { localStorage.removeItem(K.file(id)); throw quotaError(); }
      this._changed();
      return id;
    },
    async getFile(id) { return rd(K.file(id), null); },
    async updateRecord(id, patch) {
      const p = { ...patch };
      if ('memo' in p) p.memoAt = p.memo.trim() ? Date.now() : null;
      wr(K.records, rd(K.records, []).map(r => (r.id === id ? { ...r, ...p } : r)));
      this._changed();
    },
    async deleteRecord(id) {
      wr(K.records, rd(K.records, []).filter(r => r.id !== id));
      localStorage.removeItem(K.file(id));
      this._changed();
    },

    resetAll() {
      Object.keys(localStorage).filter(k => k.startsWith('obs_demo_')).forEach(k => localStorage.removeItem(k));
    }
  };

  /* =========================================================
   * 2) Firebase 모드 — Firestore + Google 로그인 (compat SDK)
   * ========================================================= */
  const fb = {
    mode: 'firebase',
    user: null,
    _authSubs: new Set(),
    _authReady: false,

    async init() {
      const base = `https://www.gstatic.com/firebasejs/${SDK_VERSION}/`;
      await loadScript(base + 'firebase-app-compat.js');
      await Promise.all([
        loadScript(base + 'firebase-auth-compat.js'),
        loadScript(base + 'firebase-firestore-compat.js')
      ]);
      firebase.initializeApp(cfg);
      this.auth = firebase.auth();
      this.db = firebase.firestore();
      this.FV = firebase.firestore.FieldValue;
      this.auth.onAuthStateChanged(u => {
        this.user = u ? { uid: u.uid, displayName: u.displayName || '선생님', email: u.email, photoURL: u.photoURL || '' } : null;
        this._authReady = true;
        this._authSubs.forEach(f => f(this.user));
      });
    },
    onAuth(cb) { this._authSubs.add(cb); if (this._authReady) cb(this.user); return () => this._authSubs.delete(cb); },
    signIn() { return this.auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()); },
    signOut() { return this.auth.signOut(); },

    _norm(d) {
      const x = d.data({ serverTimestamps: 'estimate' });
      ['createdAt', 'memoAt'].forEach(k => { if (x[k] && x[k].toMillis) x[k] = x[k].toMillis(); });
      return { id: d.id, ...x };
    },
    // 복합 색인이 필요 없도록 teacherId 조건 하나로만 읽고, 정렬·날짜 거르기는 화면에서 해요.
    watchChildren(cb, onErr) {
      return this.db.collection('children').where('teacherId', '==', this.user.uid)
        .onSnapshot(s => cb(s.docs.map(d => this._norm(d))), onErr);
    },
    watchRecords(cb, onErr) {
      return this.db.collection('records').where('teacherId', '==', this.user.uid)
        .onSnapshot(s => cb(s.docs.map(d => this._norm(d)).sort(byNewest)), onErr);
    },

    addChild(c) {
      return this.db.collection('children').add({
        ...c, teacherId: this.user.uid, active: true, createdAt: this.FV.serverTimestamp()
      });
    },
    updateChild(id, patch) { return this.db.collection('children').doc(id).update(patch); },

    async addRecord(rec, file) {
      const uid = this.user.uid;
      const ref = this.db.collection('records').doc();
      const batch = this.db.batch();
      batch.set(ref, {
        ...rec, teacherId: uid, memo: '', areas: [], memoAt: null, createdAt: this.FV.serverTimestamp()
      });
      batch.set(this.db.collection('record_files').doc(ref.id), {
        teacherId: uid, mimeType: file.mimeType, data: file.data
      });
      await batch.commit();
      return ref.id;
    },
    async getFile(id) {
      const s = await this.db.collection('record_files').doc(id).get();
      return s.exists ? s.data() : null;
    },
    updateRecord(id, patch) {
      const p = { ...patch };
      if ('memo' in p) p.memoAt = p.memo.trim() ? this.FV.serverTimestamp() : null;
      return this.db.collection('records').doc(id).update(p);
    },
    deleteRecord(id) {
      const batch = this.db.batch();
      batch.delete(this.db.collection('records').doc(id));
      batch.delete(this.db.collection('record_files').doc(id));
      return batch.commit();
    },
    resetAll() {}
  };

  window.Store = useFirebase ? fb : demo;
})();
