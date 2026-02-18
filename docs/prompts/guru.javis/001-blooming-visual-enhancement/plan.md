# Plan: Blooming Visual Enhancement

**Spec:** `docs/prompts/guru.javis/001-blooming-visual-enhancement/spec.md`
**File to modify:** `src/components/BloomingSketch.tsx`

---

## Task List

### Task 1: 토양 질감 파라미터 강화

**File:** `src/components/BloomingSketch.tsx`

변경할 파라미터 (모두 `regenerate()` 함수 내):

1. `baseSat` range: `p.random(25, 40)` → `p.random(30, 48)`
2. `baseBri` range: `p.random(40, 55)` → `p.random(35, 50)`
3. blotch alpha `a`: `p.random(2, 8)` → `p.random(4, 14)`
4. grain 진폭 `n`: `(p.random() - 0.5) * 14` → `(p.random() - 0.5) * 28`

`bakeCracksIntoGround()` 내:

5. Shadow strokeWeight: `path.width * 1.8` → `path.width * 2.4`
6. Shadow alpha: `70 * path.darkness` → `88 * path.darkness`
7. Core alpha: `90 * path.darkness` → `100 * path.darkness`
8. Highlight alpha: `10` → `22`
9. Highlight strokeWeight multiplier: `0.35` → `0.45`

**Verification:** `npm run build` 통과 확인

---

### Task 2: easeOutBack 이징 함수 추가

**File:** `src/components/BloomingSketch.tsx`

기존 `easeOutCubic`, `easeInOutSine` 함수 아래에 추가:

```typescript
const easeOutBack = (t: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
```

**Verification:** TypeScript 컴파일 오류 없음

---

### Task 3: drawBud() 함수 추가

**File:** `src/components/BloomingSketch.tsx`

`drawFlower()` 함수 바로 앞에 `drawBud(budT: number)` 함수 삽입:

```typescript
const drawBud = (budT: number) => {
  const g = easeOutCubic(budT);

  // 줄기 (짧고 가는)
  const stemLen = p.map(g, 0, 1, 0, Math.min(p.height, p.width) * 0.10);
  const stemW = p.map(g, 0, 1, 0.3, 1.8);

  p.push();
  p.strokeCap(p.ROUND);
  p.noFill();
  p.stroke(110, 40, 38, 75);
  p.strokeWeight(stemW);

  const x0 = bloomOrigin.x;
  const y0 = bloomOrigin.y;
  const x3 = bloomOrigin.x;
  const y3 = bloomOrigin.y - stemLen;
  p.line(x0, y0, x3, y3);
  p.pop();

  // 봉오리 헤드 (녹색 calyx)
  const bx = x3;
  const by = y3;
  const budSize = p.map(g, 0, 1, 2, 18);

  p.push();
  p.noStroke();
  // Calyx (green)
  p.fill(105, 55, 42, 80 * g);
  p.ellipse(bx, by, budSize * 0.9, budSize * 1.6);

  // Bud tip (warm tint showing through)
  p.fill(30, 45, 80, 60 * g);
  p.ellipse(bx, by - budSize * 0.3, budSize * 0.55, budSize * 0.8);
  p.pop();
};
```

**Verification:** TypeScript 컴파일 오류 없음

---

### Task 4: p.draw() 루프 타이밍 재구성

**File:** `src/components/BloomingSketch.tsx`

`p.draw()` 내 기존 phase/t 계산 블록을 교체:

**기존 코드:**
```typescript
// Growth window: 0.10..0.65 then hold
let t = 0;
if (phase < 0.10) t = 0;
else if (phase < 0.65) t = p.map(phase, 0.10, 0.65, 0, 1);
else t = 1;

// Add subtle flicker so it doesn't feel static at full bloom
const g = p.constrain(t + (Math.sin(seconds * 0.8) * 0.01), 0, 1);
```

**새 코드:**
```typescript
// Phase breakdown (18s loop):
// 0.00~0.08  dormant
// 0.08~0.35  bud growing (budT 0→1)
// 0.35~0.60  burst opening (burstT 0→1, easeOutBack)
// 0.60~1.00  full bloom hold

let budT = 0;
let burstT = 0;
let bloomStage: "dormant" | "bud" | "burst" | "full" = "dormant";

if (phase < 0.08) {
  bloomStage = "dormant";
} else if (phase < 0.35) {
  bloomStage = "bud";
  budT = p.map(phase, 0.08, 0.35, 0, 1);
} else if (phase < 0.60) {
  bloomStage = "burst";
  budT = 1;
  burstT = p.map(phase, 0.35, 0.60, 0, 1);
} else {
  bloomStage = "full";
  budT = 1;
  burstT = 1;
}

// g: actual bloom growth value fed to drawFlower
let g = 0;
if (bloomStage === "burst") {
  g = p.constrain(easeOutBack(burstT), 0, 1.12);
} else if (bloomStage === "full") {
  g = 1 + Math.sin(seconds * 0.8) * 0.01; // subtle flicker at full bloom
  g = p.constrain(g, 0, 1.05);
}
```

그리고 `drawFlower(g)` / `drawDust(g)` 호출 앞부분에서:

```typescript
// Render based on stage
if (bloomStage === "bud") {
  drawBud(budT);
} else if (bloomStage === "burst" || bloomStage === "full") {
  drawFlower(g);
}
drawDust(g);
```

> **Auto-decision:** dormant 단계(0~0.08)에서는 지면만 그리고 꽃 없음. 이미 ground 이미지는 항상 먼저 그려지므로 추가 처리 불필요.

**Verification:** TypeScript 컴파일 오류 없음

---

### Task 5: sway 강도 축소 + 클릭 먼지 강화

**File:** `src/components/BloomingSketch.tsx`

**1. sway 강도 변경:**

`drawFlower()` 내:
```typescript
// 기존
const sway = (p.mouseX / p.width - 0.5) * 18 * easeInOutSine(g);
// 변경
const sway = (p.mouseX / p.width - 0.5) * 8 * easeInOutSine(g);
```

**2. `p.mousePressed` 콜백 추가:**

`p.keyPressed` 콜백 바로 뒤에 추가:
```typescript
p.mousePressed = () => {
  if (g > 0.15) {
    spawnDust(12, 2.2);
  }
};
```

**3. 기존 mouseIsPressed 로직 변경 (drawDust 내):**
```typescript
// 기존
if (p.mouseIsPressed && g > 0.2) {
  spawnDust(3, 1.7);
}
// 변경
if (p.mouseIsPressed && g > 0.15) {
  spawnDust(2, 1.2); // sustained drizzle
}
```

> **Auto-decision:** `p.mousePressed` 콜백은 `(p as any).mousePressed`가 아닌 `p.mousePressed = () => {...}` 형태로 직접 할당. 기존 keyPressed와 동일한 패턴.
> **Auto-decision:** `g` 값이 mousePressed 콜백 스코프에서 접근 불가 — 콜백 외부에서 ref를 통해 전달할 방법이 없으므로, mousePressed 내에서는 `bloomStage`나 `g`를 직접 참조할 수 없음. 대신 `bloomOrigin`이 설정된 이후라면 항상 먼지를 뿌리는 방식으로 단순화.
> **Auto-decision (재고):** `p.mousePressed` 콜백은 `sketch` 함수 클로저 안에 있으므로 `dust` 배열에는 접근 가능하나, `g`는 `draw()` 루프 내 지역변수. 따라서 `p.mousePressed`에서 `g` 없이 `spawnDust(12, 2.2)` 무조건 호출 (봉오리 단계라도 먼지가 나오는 것이 자연스럽게 허용됨).

---

### Task 6: halo 및 soil warmth 반경 `g` 범위 조정

**File:** `src/components/BloomingSketch.tsx`

`drawFlower()` 내 halo는 이미 `g` 기반이므로 수정 불필요.

`p.draw()` 내 soil warmth gradient는 `g` 값을 그대로 사용 — burst/full 단계에서만 표시되도록 이미 연결됨. 단, bud 단계에서도 약하게 표시되도록:

```typescript
// 기존
grad.addColorStop(0, `rgba(255, 224, 120, ${0.18 * g})`);
// 변경 (bud 단계에도 아주 약하게)
const warmthAlpha = bloomStage === "bud" ? budT * 0.05 : 0.18 * g;
grad.addColorStop(0, `rgba(255, 224, 120, ${warmthAlpha})`);
```

**Verification:** TypeScript 컴파일 오류 없음

---

### Task 7: npm run build 최종 확인

```bash
cd /Users/guru/.openclaw/workspace/media-art-next-p5 && npm run build
```

빌드 성공 확인. 실패 시 TypeScript 오류 수정.

---

### Task 8: Pre-commit Checklist & Commit

1. `npm run lint` 확인
2. `npm run build` 재확인
3. `guru.commit` 으로 커밋

---

## Notes

- `bloomStage` 변수가 `drawDust()`, `drawFlower()`, `drawBud()` 등 여러 곳에서 필요하므로 `p.draw()` 스코프 내 지역변수로 선언 후 각 함수 호출 시 인자나 클로저로 전달
- `p.mousePressed` 콜백에서 `g`에 직접 접근 불가 → `spawnDust` 무조건 호출로 단순화
- 기존 `drawDust(g)` 인터페이스는 유지 (g 파라미터로 emit rate 제어)
