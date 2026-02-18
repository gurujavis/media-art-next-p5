# Spec: Mobile-First UX Controls

**Feature:** `002-mobile-ux-controls`
**Branch:** `feat/blooming-visual-enhancement`
**Date:** 2026-02-19

---

## Goal

Blooming 스케치를 모바일/터치 환경에서 완전히 제어 가능하게 만든다.
키보드 단축키 **의존** 제거 (데스크탑에서는 유지), 온스크린 컨트롤 제공,
터치 제스처 지원, 스크롤/오버스크롤 방지, 접근성 포함.

---

## Architecture

변경 파일:
- `src/components/BloomingSketch.tsx` — 주요 변경
- `src/app/layout.tsx` — viewport meta 추가
- `src/app/globals.css` — `overscroll-behavior: none` 추가

---

## Components & Changes

### 1. 스크롤/오버스크롤 방지

**`globals.css`:**
```css
html, body {
  overscroll-behavior: none;  /* 추가 */
  touch-action: none;          /* 추가 */
}
```

**`layout.tsx`:** viewport meta에 `user-scalable=no, maximum-scale=1` 추가
(Next.js에서는 `metadata.viewport` 객체로 설정)

**Container div:** `style={{ touchAction: "none" }}` 추가

> **Auto-decision:** `touch-action: none`을 globals.css와 container div 양쪽에 적용. CSS가 더 빠르게 브라우저에 적용되고, React 속성은 fallback.

### 2. 상태 관리 재설계

**기존:**
```typescript
const [paused, setPaused] = useState(false);
const [showUI, setShowUI] = useState(false);
```

**변경:**
```typescript
const [paused, setPaused] = useState(false);
const [showInfo, setShowInfo] = useState(false);       // 정보 패널
const [controlsVisible, setControlsVisible] = useState(false); // 컨트롤 바
```

**Refs 추가:**
```typescript
const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
```

### 3. `useEffect` 의존성 배열 버그 수정

**현재 문제:** `useEffect`의 dep array가 `[showUI]`라서, UI 토글 시 p5 sketch 전체가
재초기화됨. (꽃이 처음부터 다시 피어남)

**수정:** p5 sketch 내 `drawTitle`에서 `showUI` 참조 제거,
정보 패널을 React JSX로 이동 → `useEffect` dep array를 `[]`로 변경.

> **Auto-decision:** drawTitle을 p5 캔버스에서 제거하고 React overlay로 대체. p5 sketch가 외부 React state를 클로저로 캡처하는 안티패턴 해소.

### 4. 컨트롤 자동 숨김 + 탭 시 표시

```typescript
const CONTROLS_HIDE_DELAY = 2000; // 2초

const showControls = useCallback(() => {
  setControlsVisible(true);
  if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
  hideTimerRef.current = setTimeout(() => {
    setControlsVisible(false);
  }, CONTROLS_HIDE_DELAY);
}, []);
```

**초기 표시:** 컴포넌트 마운트 시 `showControls()` 1회 호출 → 처음에 잠깐 보임.

### 5. 터치 제스처

**Container div에 이벤트 핸들러 연결:**

```typescript
// 롱프레스 = 재생성 (500ms)
const handlePointerDown = useCallback((e: React.PointerEvent) => {
  showControls();
  longPressTimerRef.current = setTimeout(() => {
    callRegenerate(); // __blooming.regenerate()
    longPressTimerRef.current = null;
  }, 500);
}, [showControls]);

const handlePointerUp = useCallback(() => {
  if (longPressTimerRef.current) {
    clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = null;
  }
}, []);

const handlePointerMove = useCallback(() => {
  // 이동 시 롱프레스 취소
  if (longPressTimerRef.current) {
    clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = null;
  }
}, []);

// 두 손가락 탭 = 일시정지
const handleTouchStart = useCallback((e: React.TouchEvent) => {
  if (e.touches.length === 2) {
    callTogglePause();
  }
}, []);
```

> **Auto-decision:** 롱프레스 threshold 500ms. 300ms는 너무 짧아 실수가 많고, 700ms는 너무 느림.
> **Auto-decision:** pointerdown/up을 사용. touch 이벤트보다 더 통일된 API(마우스+터치 모두 커버).
> **Auto-decision:** 두 손가락 탭은 `touchstart` 사용 (pointer events는 멀티터치 감지가 복잡).

### 6. 온스크린 컨트롤 UI

**자동 숨김 컨트롤 바 (하단 중앙):**

```
[ 재생성 ♻ ] [ 일시정지/재생 ⏸/▶ ] [ 저장 💾 ] [ 정보 ℹ ]
```

- `controlsVisible ? opacity-100 : opacity-0 pointer-events-none`
- 전환: `transition-opacity duration-500`
- 터치 타겟 최소 44×44px (iOS HIG 기준)
- 각 버튼 `aria-label` 필수

**정보 패널 (상단 좌측, showInfo일 때):**

- 기존 `drawTitle` 내용을 React JSX로 옮김
- 키보드 힌트 텍스트는 데스크탑에서만 표시 (`hidden md:block`)
- "The Blooming (개화)" 제목 + 간단 설명

> **Auto-decision:** 저장 버튼은 `p.saveCanvas()` 호출. 모바일 브라우저에서 PNG 다운로드 트리거. iOS에서 공유 시트가 뜨는 경우가 있지만 이는 브라우저 기본 동작.
> **Auto-decision:** 컨트롤 바 위치는 하단 중앙. 엄지 접근성 최적 위치.

### 7. `drawTitle` 제거

p5 sketch 내 `drawTitle()` 함수 제거 및 `p.draw()` 내 호출 제거.
React JSX overlay로 완전 대체.

### 8. `p.mousePressed` 충돌 방지

현재 `p.mousePressed`가 `spawnDust(12, 2.2)` 호출.
PC에서는 정상, 모바일에서는 컨트롤 버튼 탭 시에도 발화 가능.

> **Auto-decision:** `p.mousePressed`를 유지하되, 컨트롤 버튼 클릭 시 `e.stopPropagation()` 불필요 (p5 canvas와 React 버튼은 다른 DOM 요소). p5 canvas 영역 탭만 dust 발생 — 의도된 동작.

### 9. Vercel 배포

마지막 단계에서 `vercel --prod` CLI 명령으로 배포.
`.vercel/project.json`에 project ID 이미 설정됨.

---

## Data Flow

```
User Touch/Click
  → pointerdown on container  → showControls() + longPressTimer 시작
  → pointerup                 → longPressTimer 취소 (단순 탭)
  → pointermove               → longPressTimer 취소 (제스처)
  → touchstart (2 fingers)    → togglePause()
  → 2초 inactivity            → hideTimer fires → controlsVisible=false

Button clicks:
  → Regenerate  → __blooming.regenerate()
  → Pause       → pausedRef + setPaused()
  → Save        → __blooming.save()
  → Info        → setShowInfo(!showInfo)
```

---

## Error Handling

- `p5Ref.current`가 null이면 버튼 핸들러는 no-op (optional chaining)
- longPressTimerRef cleanup: useEffect cleanup에서 clearTimeout

---

## Testing Strategy

- `npm run build` 통과 (TypeScript)
- `npm run lint` — 기존 pre-existing 오류 외 신규 없음
- 시각적 확인: 빌드 통과로 대체
- 배포 후 모바일 브라우저에서 직접 확인 (자동화 불가)

---

## Out of Scope

- `FlowFieldSketch.tsx` 미수정
- PWA / 설치 기능 없음
- 키보드 단축키 완전 제거 없음 (데스크탑 UX 유지)
