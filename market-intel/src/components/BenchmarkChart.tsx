"use client";

import { useEffect, useRef } from "react";
import { ColorType, LineSeries, createChart, type UTCTimestamp } from "lightweight-charts";

interface Point {
  timestamp: number;
  close: number;
}

function normalize(points: Point[]): Array<{ time: UTCTimestamp; value: number }> {
  const sorted = [...new Map(points.map((p) => [p.timestamp, p])).values()].sort((a, b) => a.timestamp - b.timestamp);
  const base = sorted[0]?.close;
  if (!base) return [];
  return sorted.map((p) => ({ time: p.timestamp as UTCTimestamp, value: (p.close / base - 1) * 100 }));
}

/** Relative performance (% from the start of the range) of the asset vs its benchmark. */
export function BenchmarkChart({ asset, benchmark, height = 180 }: { asset: Point[]; benchmark: Point[]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Align both series to the same start date so the comparison is fair.
    const start = Math.max(asset[0]?.timestamp ?? 0, benchmark[0]?.timestamp ?? 0);
    const a = normalize(asset.filter((p) => p.timestamp >= start));
    const b = normalize(benchmark.filter((p) => p.timestamp >= start));
    const chart = createChart(el, {
      autoSize: true,
      height,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#8a94ab", fontSize: 11, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: "rgba(35,44,66,0.5)" } },
      rightPriceScale: { borderColor: "#232c42" },
      timeScale: { borderColor: "#232c42" },
      localization: { locale: "he-IL", priceFormatter: (p: number) => `${p >= 0 ? "+" : ""}${p.toFixed(0)}%` },
      handleScroll: false,
      handleScale: false,
    });
    chart.addSeries(LineSeries, { color: "#5b8cff", lineWidth: 2, priceLineVisible: false }).setData(a);
    chart.addSeries(LineSeries, { color: "#f5b942", lineWidth: 2, lineStyle: 2, priceLineVisible: false }).setData(b);
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [asset, benchmark, height]);

  return <div ref={ref} dir="ltr" style={{ height }} className="w-full" />;
}
