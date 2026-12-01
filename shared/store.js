/*
 * 데이터 저장소 (두 앱 공통 — Firebase Firestore + Google 로그인)
 * ------------------------------------------------------------
 * 컬렉션 (PRD 5번)
 *   children      : teacherId, name, animal, color, active, createdAt
 *   records       : teacherId, childId, childName, type, thumb, durationSec, memo, areas, memoAt, createdAt
 *   record_files  : teacherId, mimeType, data   (문서 id = records 문서 id)
 */
(function () {
  const cfg = window.FIREBASE_CONFIG || {};
  const SDK_VERSION = '10.12.2';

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
   * Firebase 모드 — Firestore + Google 로그인 (compat SDK)
   * ========================================================= */
  const fb = {
    mode: 'firebase',
    user: null,
    _authSubs: new Set(),
    _authReady: false,

    async init() {
      if (!cfg.apiKey || !cfg.projectId) {
        throw new Error('shared/firebase-config.js에 Firebase 설정을 입력해 주세요.');
      }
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
    }
  };

  window.Store = fb;
})();
