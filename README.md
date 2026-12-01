# 우리 반 관찰일지 — 아이용 「찰칵 톡톡」 + 선생님용 「관찰 노트」

PRD(6일차 오후 미니 PRD 심화 예시)를 HTML · CSS · JavaScript로 만든 웹앱이에요.
빌드 도구 없이 파일만으로 돌아가요.

## 폴더 구조

```text
observe-app/
├─ index.html              첫 화면 (두 앱으로 가는 입구 · 데모 데이터 지우기)
├─ firestore.rules         보안 규칙 (PRD 6번 그대로)
├─ shared/
│  ├─ firebase-config.js   ← firebaseConfig를 여기에 한 번만 붙여 넣어요 (두 앱이 함께 씀)
│  ├─ animals.js           동물 그림 16개 · 누리과정 5개 영역
│  └─ store.js             데이터 저장소 (Firebase 모드 / 데모 모드)
├─ kid/                    찰칵 톡톡 (태블릿 · 가로 화면)
│  ├─ index.html · style.css · app.js
└─ teacher/                관찰 노트 (PC)
   ├─ index.html · style.css · app.js
```

## 두 가지 모드

| | 데모 모드 | Firebase 모드 |
|---|---|---|
| 켜지는 조건 | `firebase-config.js`의 `apiKey`가 비어 있을 때 | `apiKey`, `projectId`를 채웠을 때 |
| 저장 위치 | 이 브라우저의 localStorage | Firestore (`children` · `records` · `record_files`) |
| 로그인 | 「데모 선생님」 버튼 | Google 로그인 |
| 실시간 연결 | 같은 브라우저의 탭끼리 | 태블릿 ↔ PC (onSnapshot) |

데모 모드는 설정 없이 바로 화면과 흐름을 확인하는 용도예요. 저장 공간이 약 5MB라 사진 10~20장 정도가 한계예요.

## 바로 실행하기

1. VS Code에서 `observe-app` 폴더를 열고 **Live Server**로 `index.html`을 열어요. (파일을 더블클릭해서 열어도 대부분 동작하지만, 카메라·마이크는 `http://localhost`나 `https` 주소에서 가장 안정적이에요.)
2. 탭 두 개를 열어요: `teacher/index.html`(선생님) · `kid/index.html`(아이).
3. 선생님 앱 → 원아 관리 → 「가상 원아 예시 4명 넣기」 또는 직접 추가.
4. 아이 앱에서 그림 카드 → 📷 또는 🎤 → ✅ 저장 → 선생님 탭에 카드가 바로 떠요.

## Firebase에 연결하기

1. Firebase 콘솔에서 프로젝트를 만들고 **웹 앱**을 추가 → `firebaseConfig` 값을 `shared/firebase-config.js`에 붙여 넣어요.
2. **Firestore Database** 만들기 (위치: `asia-northeast3` 서울 추천).
3. **Authentication → 로그인 방법 → Google** 사용 설정.
4. **Authentication → 설정 → 승인된 도메인**에 앱 주소(예: `xxx.vercel.app`)를 추가해요. `localhost`는 기본으로 들어 있어요.
5. **Firestore → 규칙**에 `firestore.rules` 내용을 붙여 넣고 게시해요. 오전 앱 규칙이 있으면 `match` 블록을 합쳐서 게시해요.
6. 배포: 폴더째 Vercel에 올리면 `/kid/` 와 `/teacher/` 주소로 각각 열려요.

> 색인(index)은 따로 만들 필요가 없어요. `teacherId`로만 읽고 정렬과 날짜 거르기는 화면에서 해요.

## PRD 기능 대응표

| 번호 | 기능 | 어디에 |
|---|---|---|
| F1 | 원아 등록 (동물 16개, 같은 그림 중복 금지) | `teacher/app.js` 원아 관리 |
| F2 | 아이 고르기 (`active`인 원아만) | `kid/app.js` renderPick |
| F3 | 사진 (긴 변 1024px · JPEG 0.7 · 작은 그림 240px) | `kid/app.js` processPhoto |
| F4 | 녹음 (최대 30초 · 32kbps · 진행 원) | `kid/app.js` startRec |
| F5 | 오늘 기록 실시간 · 목록은 작은 그림, 원본은 상세 패널에서 | `teacher/app.js` renderToday / openDetail |
| F6 | 관찰 메모 (`memo` · `memoAt`) | 상세 패널 「메모 저장」 |
| F7 | Google 로그인 | `shared/store.js` |
| F8 | 음성 안내 · 효과음 (자물쇠 3초 → 끄고 켜기) | `kid/app.js` say / sfx |
| F9 | 발달 영역 5개 · 영역별 골라 보기 | 상세 패널 · 필터 칩 |
| F10 | 날짜별 보기 (시작일 · 종료일) | 아이별 기록 |

## 실습할 때 주의할 점

- 실제 아이 사진은 쓰지 않아요. 인형·장난감·교실 사물로 테스트해요.
- 원아 이름은 가상의 이름으로 등록해요.
- 캡처를 제출할 때 `firebase-config.js`의 값이 보이지 않게 가려요.
- 아이패드(사파리)는 녹음이 `audio/mp4`로 저장될 수 있어요. 재생은 저장된 형식 그대로 해요.
