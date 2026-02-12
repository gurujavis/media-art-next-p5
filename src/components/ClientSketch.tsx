"use client";

import dynamic from "next/dynamic";

const FlowFieldSketch = dynamic(
  () => import("@/components/FlowFieldSketch"),
  { ssr: false }
);

export default function ClientSketch() {
  return <FlowFieldSketch />;
}
