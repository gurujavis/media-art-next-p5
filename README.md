# Flow Field — Generative Media Art

A full-screen interactive particle flow field built with **Next.js** (App Router), **React**, **TypeScript**, and **p5.js**.

1,200 particles trace paths through a 2D Perlin noise field, rendered with neon gradient coloring and smooth fade trails.

## Getting Started

```bash
cd media-art-next-p5
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Controls

| Input       | Action              |
|-------------|---------------------|
| **Hover**   | Repel particles     |
| **Click**   | Attract particles   |
| **Space**   | Pause / Resume      |
| **R**       | Randomize noise seed|
| **x / ?**   | Toggle UI overlay   |

The **Randomize** and **Pause** buttons in the overlay also work.

## How It Works

- A flow field is computed from `p5.noise()` at each particle's position, producing a smooth vector field that evolves over time.
- Particles follow the field vectors, leaving fading trails via a semi-transparent black rect drawn each frame.
- Colors are derived from particle position and speed, creating a shifting neon gradient effect.
- The sketch runs client-side only (`dynamic(() => import(...), { ssr: false })`) to avoid SSR issues with p5.

## Tech Stack

- Next.js 15 (App Router)
- React 19
- TypeScript
- p5.js
- Tailwind CSS

## Build

```bash
npm run build
npm start
```
