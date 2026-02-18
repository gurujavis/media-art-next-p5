# Plan: Mobile-First UX Controls

**Spec:** `docs/prompts/guru.javis/002-mobile-ux-controls/spec.md`
**Files to modify:**
- `src/components/BloomingSketch.tsx`
- `src/app/layout.tsx`
- `src/app/globals.css`

---

## Task List

### Task 1: globals.css — 스크롤/오버스크롤 방지

**File:** `src/app/globals.css`

`html, body` 블록에 추가:
```css
overscroll-behavior: none;
touch-action: none;
```

**Verification:** 파일 저장 확인

---

### Task 2: layout.tsx — viewport meta 업데이트

**File:** `src/app/layout.tsx`

Next.js 13+ `viewport` export 추가 (`metadata` 옆에):

```typescript
import type { Metadata, Viewport } from "next";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};
```

`metadata` 타이틀도 "The Blooming — Generative Media Art"로 업데이트.

> **Auto-decision:** `metadata.viewport` deprecated in Next.js 14+. `export const viewport` 방식 사용.

**Verification:** TypeScript 오류 없음

---

### Task 3: BloomingSketch.tsx — 상태/ref 재설계

**File:** `src/components/BloomingSketch.tsx`

**3a. import 업데이트:**
```typescript
import { useEffect, useRef, useCallback, useState } from "react";
```
(기존과 동일, 변경 없음)

**3b. 상수 추가 (UI_FADE_MS 아래):**
```typescript
const CONTROLS_HIDE_DELAY = 2000;
const LONG_PRESS_DELAY = 500;
```

**3c. 상태 변경:**

기존:
```typescript
const [paused, setPaused] = useState(false);
const [showUI, setShowUI] = useState(false);
```

변경:
```typescript
const [paused, setPaused] = useState(false);
const [showInfo, setShowInfo] = useState(false);
const [controlsVisible, setControlsVisible] = useState(false);
```

**3d. ref 추가:**
```typescript
const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
```

**Verification:** TypeScript 오류 없음

---

### Task 4: BloomingSketch.tsx — showControls + helper callbacks

**File:** `src/components/BloomingSketch.tsx`

기존 `randomizeSeed`, `togglePause` useCallback 블록을 제거하고 새 콜백들로 교체:

```typescript
const showControls = useCallback(() => {
  setControlsVisible(true);
  if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
  hideTimerRef.current = setTimeout(() => {
    setControlsVisible(false);
  }, CONTROLS_HIDE_DELAY);
}, []);

const callRegenerate = useCallback(() => {
  const p = p5Ref.current as any;
  p?.__blooming?.regenerate?.();
}, []);

const callTogglePause = useCallback(() => {
  pausedRef.current = !pausedRef.current;
  setPaused(pausedRef.current);
}, []);

const callSave = useCallback(() => {
  const p = p5Ref.current as any;
  p?.__blooming?.save?.();
}, []);
```

> **Auto-decision:** `randomizeSeed`, `togglePause` 기존 callbacks 제거. `callRegenerate`/`callTogglePause`/`callSave`로 통합. p5 `__blooming` API에 `save` 메서드 추가 예정(Task 6).

**Verification:** TypeScript 오류 없음

---

### Task 5: BloomingSketch.tsx — 터치 제스처 핸들러

**File:** `src/components/BloomingSketch.tsx`

Task 4 callbacks 아래에 추가:

```typescript
const handlePointerDown = useCallback((e: React.PointerEvent) => {
  // 버튼 클릭은 제외 (버튼에서 포인터이벤트가 컨테이너로 bubble되지 않도록 버튼에 stopPropagation 적용)
  showControls();
  longPressTimerRef.current = setTimeout(() => {
    callRegenerate();
    longPressTimerRef.current = null;
  }, LONG_PRESS_DELAY);
}, [showControls, callRegenerate]);

const handlePointerUp = useCallback(() => {
  if (longPressTimerRef.current) {
    clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = null;
  }
}, []);

const handlePointerMove = useCallback(() => {
  if (longPressTimerRef.current) {
    clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = null;
  }
}, []);

const handleTouchStart = useCallback((e: React.TouchEvent) => {
  if (e.touches.length === 2) {
    callTogglePause();
  }
}, [callTogglePause]);
```

**Verification:** TypeScript 오류 없음

---

### Task 6: BloomingSketch.tsx — useEffect 수정 (dep array, drawTitle 제거, save API 추가)

**File:** `src/components/BloomingSketch.tsx`

**6a. useEffect dep array 변경:**

기존: `}, [showUI]);`
변경: `}, []);`

**6b. `drawTitle` 함수 전체 제거:**

p5 sketch 내 `const drawTitle = () => { ... };` 블록 삭제.

**6c. `p.draw()` 내 `drawTitle()` 호출 제거:**

`drawTitle();` 라인 삭제.

**6d. `__blooming` API에 `save` 추가:**

```typescript
(p as any).__blooming = {
  regenerate: () => {
    seedRef.current = Math.floor(p.random(1_000_000));
    regenerate();
  },
  togglePause: () => {
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
  },
  save: () => {
    p.saveCanvas(`the-blooming-${seedRef.current}`, "png");
  },
};
```

**6e. `p.keyPressed` 내 `setShowUI` 참조 수정:**

```typescript
// 기존
if (p.key === "h" || p.key === "H") {
  setShowUI((v) => !v);
}
// 변경
if (p.key === "h" || p.key === "H") {
  setShowInfo((v) => !v);
}
```

**Verification:** TypeScript 오류 없음

---

### Task 7: BloomingSketch.tsx — JSX 재설계

**File:** `src/components/BloomingSketch.tsx`

return 블록 전체 교체:

```tsx
return (
  <>
    {/* p5 Canvas container */}
    <div
      ref={containerRef}
      className="fixed inset-0 z-0"
      style={{ touchAction: "none" }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerMove={handlePointerMove}
      onTouchStart={handleTouchStart}
    />

    {/* Info panel (상단 좌측, showInfo일 때만) */}
    <div
      className={`fixed top-4 left-4 z-10 transition-opacity duration-500 ${
        showInfo ? "opacity-100" : "opacity-0 pointer-events-none"
      }`}
    >
      <div className="bg-black/50 backdrop-blur-sm rounded-xl p-4 border border-white/10 max-w-xs">
        <p className="text-white font-semibold text-base mb-1">
          The Blooming (개화)
        </p>
        <p className="text-white/60 text-xs leading-relaxed">
          A flower pushing through cracked earth.
        </p>
        <p className="text-white/40 text-xs mt-2 hidden md:block">
          R: regenerate · Space: pause · S: save · H: toggle info
        </p>
      </div>
    </div>

    {/* Controls bar (하단 중앙, auto-hide) */}
    <div
      className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-20 transition-opacity duration-500 ${
        controlsVisible ? "opacity-100" : "opacity-0 pointer-events-none"
      }`}
    >
      <div className="flex gap-2 bg-black/50 backdrop-blur-sm rounded-2xl px-3 py-2 border border-white/10">
        <button
          onClick={(e) => { e.stopPropagation(); callRegenerate(); showControls(); }}
          onPointerDown={(e) => e.stopPropagation()}
          className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/25 active:bg-white/30 transition-colors text-white text-lg cursor-pointer"
          aria-label="Regenerate"
          title="Regenerate (R)"
        >
          ↺
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); callTogglePause(); showControls(); }}
          onPointerDown={(e) => e.stopPropagation()}
          className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/25 active:bg-white/30 transition-colors text-white text-lg cursor-pointer"
          aria-label={paused ? "Resume" : "Pause"}
          title={paused ? "Resume (Space)" : "Pause (Space)"}
        >
          {paused ? "▶" : "⏸"}
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); callSave(); showControls(); }}
          onPointerDown={(e) => e.stopPropagation()}
          className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/25 active:bg-white/30 transition-colors text-white text-lg cursor-pointer"
          aria-label="Save snapshot"
          title="Save snapshot (S)"
        >
          ↓
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); setShowInfo((v) => !v); showControls(); }}
          onPointerDown={(e) => e.stopPropagation()}
          className={`w-11 h-11 flex items-center justify-center rounded-xl transition-colors text-white text-lg cursor-pointer ${
            showInfo ? "bg-white/25" : "bg-white/10 hover:bg-white/25"
          } active:bg-white/30`}
          aria-label={showInfo ? "Hide info" : "Show info"}
          title="Toggle info (H)"
        >
          ℹ
        </button>
      </div>
    </div>
  </>
);
```

> **Auto-decision:** 버튼 내부 `onPointerDown={(e) => e.stopPropagation()}` 추가로 컨테이너의 롱프레스 타이머가 버튼 클릭 시 시작되지 않도록 방지.
> **Auto-decision:** 컨트롤 바 위치 `bottom-6 left-1/2 -translate-x-1/2` — 하단 중앙 고정.
> **Auto-decision:** 아이콘은 유니코드 기호(↺ ⏸ ▶ ↓ ℹ) 사용. 외부 아이콘 라이브러리 추가 없음.

**Verification:** TypeScript/JSX 오류 없음

---

### Task 8: BloomingSketch.tsx — useEffect cleanup 추가

**File:** `src/components/BloomingSketch.tsx`

컴포넌트 unmount 시 hideTimer, longPressTimer cleanup:

기존 p5 useEffect cleanup(마지막):
```typescript
return () => {
  if (instance) {
    instance.remove();
    p5Ref.current = null;
  }
};
```

별도 useEffect 추가 (p5 useEffect 바깥, JSX 전):
```typescript
useEffect(() => {
  showControls(); // 첫 로드 시 컨트롤 표시
  return () => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
  };
}, [showControls]);
```

**Verification:** TypeScript 오류 없음

---

### Task 9: npm run build 확인

```bash
cd /Users/guru/.openclaw/workspace/media-art-next-p5 && npm run build
```

빌드 실패 시 TypeScript 오류 수정 (최대 2회 시도).

---

### Task 10: npm run lint 확인

```bash
npm run lint
```

신규 lint 오류만 수정. pre-existing 4 errors(no-explicit-any)는 무시.

---

### Task 11: git commit

`guru.commit` 스킬로 변경된 파일 커밋:
- `src/components/BloomingSketch.tsx`
- `src/app/layout.tsx`
- `src/app/globals.css`

---

### Task 12: git push + Vercel 배포

```bash
git push origin feat/blooming-visual-enhancement
vercel --prod
```

배포 URL 출력 확인.

---

## Notes

- `showUI` → `showInfo` 전역 rename (BloomingSketch.tsx 내)
- `randomizeSeed`, `togglePause` useCallback 제거 (새 callRegenerate, callTogglePause로 대체)
- 버튼의 `onClick`에서 `e.stopPropagation()` AND `onPointerDown`에서도 stopPropagation — 두 곳 모두 필요:
  - `onPointerDown` stopPropagation: 롱프레스 타이머 방지
  - `onClick` stopPropagation: 컨테이너 클릭 이벤트 방지 (불필요하지만 방어적)
