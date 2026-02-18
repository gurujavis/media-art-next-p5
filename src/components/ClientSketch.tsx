"use client";

import dynamic from "next/dynamic";

const BloomingSketch = dynamic(() => import("@/components/BloomingSketch"), {
  ssr: false,
});

export default function ClientSketch() {
  return <BloomingSketch />;
}
