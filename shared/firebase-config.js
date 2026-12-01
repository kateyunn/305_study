/*
 * Firebase 설정 (두 앱이 같은 파일을 함께 써요)
 * ------------------------------------------------------------
 * Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹) → firebaseConfig 값을 붙여 넣으세요.
 * apiKey가 비어 있으면 자동으로 "데모 모드"로 동작해요.
 *   - 데모 모드: 이 브라우저의 저장소(localStorage)에 저장 · 같은 브라우저의 다른 탭과 실시간 연결
 *   - Firebase 모드: Firestore + Google 로그인 · 태블릿과 PC가 실시간 연결
 * ⚠️ 캡처를 제출할 때 이 값이 보이지 않게 가려 주세요.
 */
window.FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};
