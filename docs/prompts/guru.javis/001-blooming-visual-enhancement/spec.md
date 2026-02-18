# Spec: Blooming Visual Enhancement

**Feature:** `001-blooming-visual-enhancement`
**Branch:** `feat/blooming-visual-enhancement`
**Date:** 2026-02-19

---

## Goal

`BloomingSketch.tsx`의 시각 품질을 세 축으로 강화한다:

1. **토양 질감/균열 대비 강화** — 땅의 그레인 강도와 균열의 명암 대비를 높여 더 거칠고 건조한 질감 표현
2. **버드→개화 드라마틱 애니메이션** — 꽃 등장 순서를 "닫힌 꽃봉오리 → 폭발적 개화"로 재구성 (18초 루프 유지)
3. **최소 인터랙션** — 마우스 위치에 따른 은은한 sway + 클릭 시 먼지 폭발 증가

---

## Architecture

단일 파일 변경: `src/components/BloomingSketch.tsx`

외부 의존성 추가 없음. p5.js 기존 API만 사용.

---

## Components & Changes

### 1. 토양 질감 강화

**현재 문제:** 그레인 진폭 `14`, 균열 shadow alpha `70`, 하이라이트 alpha `10` — 너무 은은함

**변경사항:**
- `grain` 진폭: `14` → `28` (2배 강화)
- 균열 shadow pass: alpha `70 * path.darkness` → `88 * path.darkness`, strokeWeight multiplier `1.8` → `2.4`
- 균열 core: alpha `90 * path.darkness` → `100 * path.darkness`
- 균열 highlight: alpha `10` → `22`, width multiplier `0.35` → `0.45`
- 토양 베이스 밝기(baseBri) 범위: `40-55` → `35-50` (어둡게)
- 토양 채도(baseSat) 범위: `25-40` → `30-48` (더 진한 흙색)
- blotch alpha 범위: `2-8` → `4-14` (더 뚜렷한 얼룩)

> **Auto-decision:** 그레인 진폭을 28로 고정. 너무 높으면 화면이 조잡해지므로 28이 상한선으로 적절하다.

### 2. 버드→개화 드라마틱 애니메이션

**현재 구조:** `t=0..1`이 단순히 꽃 크기를 선형 확장

**새 구조 (18초 루프 유지):**

```
phase (0..1, 18초 사이클):
  0.00 ~ 0.08  → dormant (t=0, 아무것도 없음)
  0.08 ~ 0.35  → BUD 등장 (꽃봉오리가 천천히 자람)
  0.35 ~ 0.60  → BURST (꽃봉오리가 폭발적으로 개화)
  0.60 ~ 1.00  → FULL BLOOM (완전 개화, 미세 숨쉬기)
```

**내부 t 값 분리:**
- `budT = 0..1` (phase 0.08→0.35 구간) — 봉오리 성장 진행도
- `burstT = 0..1` (phase 0.35→0.60 구간) — 개화 폭발 진행도
- `bloomT = burstT` — 기존 꽃 렌더링에 사용

**버드 렌더링 (`drawBud`):**
- 줄기: 가늘고 짧음 (stemLen * budT * 0.5)
- 봉오리 헤드: 녹색빛 계열 긴 타원 (calyx)
- 꽃잎은 아주 작고 닫혀있는 tip만 표시 (petalLen 최대 12, petalWid 최대 4)
- 색: 초록빛(hue 80-100) → 노란-주황빛으로 조금 전환

**개화 폭발 (BURST phase):**
- easeOutBack 이징 사용 → 살짝 오버슈트 효과로 드라마틱함 강조
- 꽃잎이 빠르게 펼쳐지며 크기 최종값에서 약 10% 오버슈트 후 복귀

> **Auto-decision:** easeOutBack 계수 c1=1.70158 사용 (표준값). 오버슈트가 지나치면 1.5로 줄임.
> **Auto-decision:** BURST phase 구간을 0.35~0.60으로 설정. 25% 구간(4.5초)은 개화를 빠르게 느끼게 하기에 적절.
> **Auto-decision:** BUD 단계에서 calyx(꽃받침)를 초록색 작은 ellipse로 단순 표현. 별도 복잡한 형상 없이도 충분히 봉오리 느낌 전달 가능.

### 3. 인터랙션 조정

**sway 강도:** `* 18` → `* 8` (더 은은하게)

**클릭 먼지:**
- 현재: `spawnDust(3, 1.7)` on mouseIsPressed
- 변경: `mouseIsPressed` 클릭 시 첫 프레임에만 `spawnDust(12, 2.2)` burst — 마우스 누름 유지 시는 `spawnDust(4, 1.5)` 지속 emission

> **Auto-decision:** mouseIsPressed를 단순 지속으로 쓰면 버터처럼 계속 나오므로, 첫 클릭 감지에는 `p.mousePressed` 콜백을 별도 활용. `mouseIsPressed`는 유지 시 소량으로만.

---

## Data Flow

```
p.draw() → phase 계산
  → phase < 0.08: 지면만 그림
  → phase 0.08~0.35: drawBud(budT)
  → phase 0.35~0.60: drawFlower(easeOutBack(burstT)) with bud-to-bloom crossfade
  → phase > 0.60: drawFlower(1.0) with breathe flicker
```

---

## Error Handling

- `easeOutBack` 반환값이 1 초과 가능 → `p.constrain(g, 0, 1.15)` 허용 (오버슈트 의도)
- 최종 petalLen/petalWid는 0 이하로 내려가지 않도록 `Math.max(0, ...)` 처리

---

## Testing Strategy

- `npm run build` 통과 (TypeScript, Next.js 빌드)
- `npm run lint` 통과
- 시각적 확인: 브라우저에서 18초 루프 확인 (자동화 불가, 빌드 통과로 대체)

---

## Out of Scope

- 새 파일 추가 없음
- 기존 UI 버튼/단축키 변경 없음
- FlowFieldSketch.tsx 미수정
