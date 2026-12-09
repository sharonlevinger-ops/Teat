"use client";

import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import type { Candle } from "@/types/assetIntel";

export type ChartMode = "line" | "candle";

interface Props {
  candles: Candle[];
  mode: ChartMode;
  support: number[];
  resistance: number[];
  livePrice?: number | null;
  height?: number;
  valueSuffix?: string;
}

function dedupe(candles: Candle[]): Candle[] {
  const map = new Map<number, Candle>();
  for (const c of candles) map.set(c.timestamp, c);
  return [...map.values()].sort((a, b) => a.timestamp - b.timestamp);
}

/** Interactive price chart: line or candlesticks, with support ("רצפה") and resistance ("תקרה") lines. */
export function PriceChart({ candles, mode, support, resistance, livePrice, height = 280, valueSuffix = "" }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | ISeriesApi<"Line"> | null>(null);
  const lastRef = useRef<Candle | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const data = dedupe(candles);
    const chart = createChart(el, {
      autoSize: true,
      height,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#8a94ab", fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: "rgba(35,44,66,0.5)" }, horzLines: { color: "rgba(35,44,66,0.5)" } },
      rightPriceScale: { borderColor: "#232c42" },
      timeScale: { borderColor: "#232c42", timeVisible: false },
      crosshair: { mode: CrosshairMode.Magnet },
      localization: { locale: "he-IL", priceFormatter: (p: number) => `${p.toLocaleString("en-US", { maximumFractionDigits: p < 1 ? 5 : 2 })}${valueSuffix}` },
      handleScale: { axisPressedMouseMove: false },
    });
    chartRef.current = chart;

    const up = data.length > 1 && data[data.length - 1].close >= data[0].close;
    let series: ISeriesApi<"Candlestick"> | ISeriesApi<"Line">;
    if (mode === "candle") {
      const s = chart.addSeries(CandlestickSeries, {
        upColor: "#10b981",
        downColor: "#f43f5e",
        borderVisible: false,
        wickUpColor: "#10b981",
        wickDownColor: "#f43f5e",
      });
      s.setData(data.map((c) => ({ time: c.timestamp as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close })));
      series = s;
    } else {
      const s = chart.addSeries(LineSeries, { color: up ? "#34d399" : "#fb7185", lineWidth: 2, priceLineVisible: false });
      s.setData(data.map((c) => ({ time: c.timestamp as UTCTimestamp, value: c.close })));
      series = s;
    }
    seriesRef.current = series;
    lastRef.current = data[data.length - 1] ?? null;

    support.slice(0, 2).forEach((p, i) =>
      series.createPriceLine({ price: p, color: "#10b981", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: i === 0 ? "רצפה" : "רצפה 2" }),
    );
    resistance.slice(0, 2).forEach((p, i) =>
      series.createPriceLine({ price: p, color: "#f43f5e", lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: i === 0 ? "תקרה" : "תקרה 2" }),
    );
    chart.timeScale().fitContent();

    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, [candles, mode, support, resistance, height, valueSuffix]);

  // Live overlay: move the last bar with the streaming price, without rebuilding the chart.
  useEffect(() => {
    const s = seriesRef.current;
    const last = lastRef.current;
    if (!s || !last || livePrice === null || livePrice === undefined || !Number.isFinite(livePrice)) return;
    const time = last.timestamp as UTCTimestamp;
    try {
      if (mode === "candle") {
        (s as ISeriesApi<"Candlestick">).update({ time, open: last.open, high: Math.max(last.high, livePrice), low: Math.min(last.low, livePrice), close: livePrice });
      } else {
        (s as ISeriesApi<"Line">).update({ time, value: livePrice });
      }
    } catch {
      /* ignore out-of-order updates */
    }
  }, [livePrice, mode]);

  return <div ref={containerRef} dir="ltr" style={{ height }} className="w-full" />;
}
