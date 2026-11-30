"use client";

import { useEffect, useRef, useState } from "react";

// One series per chart (small multiples), so the title names the series and no legend is needed.
const MARK = "#1f8a63";
const HEIGHT = 150;
const PAD = { top: 10, right: 8, bottom: 22, left: 40 };

function niceMax(value: number) {
  if (value <= 4) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find(multiple => multiple * magnitude >= value / 2)! * magnitude;
  return Math.ceil(value / step) * step;
}

const compactNumber = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const fullNumber = new Intl.NumberFormat("en-IN");
const shortDay = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const longDay = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const day = (iso: string) => new Date(iso + "T00:00:00Z");

/** Column with a 4px rounded data-end and a square base, drawn up from the baseline. */
function column(x: number, top: number, width: number, base: number) {
  const radius = Math.min(4, width / 2, base - top);
  return `M${x},${base}V${top + radius}Q${x},${top} ${x + radius},${top}H${x + width - radius}Q${x + width},${top} ${x + width},${top + radius}V${base}Z`;
}

export function ColumnChart({ title, days, values, format = value => fullNumber.format(value) }: {
  title: string; days: string[]; values: number[]; format?: (value: number) => string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const total = values.reduce((sum, value) => sum + value, 0);
  const max = niceMax(Math.max(...values, 0));
  const plotWidth = Math.max(0, width - PAD.left - PAD.right);
  const base = HEIGHT - PAD.bottom;
  const band = values.length ? plotWidth / values.length : 0;
  const barWidth = Math.max(2, Math.min(24, band - 2));
  const y = (value: number) => base - (value / max) * (base - PAD.top);
  const ticks = [0, max / 2, max];
  const labelled = new Set([0, Math.floor((values.length - 1) / 2), values.length - 1]);
  return <figure className="chart-card">
    <figcaption><span>{title}</span><strong>{format(total)}</strong></figcaption>
    <div className="chart-frame" ref={frame} onMouseLeave={() => setHover(null)}>
      {width > 0 && <svg width={width} height={HEIGHT} role="img" aria-label={`${title}: ${format(total)} over ${values.length} days`}>
        {ticks.map(tick => <g key={tick}>
          <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} className="chart-gridline" />
          <text x={PAD.left - 6} y={y(tick)} dy="0.32em" textAnchor="end" className="chart-axis">
            {max >= 10_000 ? compactNumber.format(tick) : fullNumber.format(tick)}</text>
        </g>)}
        {values.map((value, index) => {
          const x = PAD.left + index * band + (band - barWidth) / 2;
          return <g key={days[index]}>
            {value > 0 && <path d={column(x, y(value), barWidth, base)} fill={MARK} opacity={hover === null || hover === index ? 1 : 0.45} />}
            {labelled.has(index) && <text x={x + barWidth / 2} y={HEIGHT - 6} textAnchor={index === 0 ? "start" : index === values.length - 1 ? "end" : "middle"}
              className="chart-axis">{shortDay.format(day(days[index]))}</text>}
            <rect x={PAD.left + index * band} y={PAD.top} width={band} height={base - PAD.top} fill="transparent"
              onMouseEnter={() => setHover(index)} />
          </g>;
        })}
      </svg>}
      {hover !== null && width > 0 && <div className="chart-tip" style={{
        left: Math.min(Math.max(PAD.left + hover * band + band / 2, 70), width - 70), top: Math.max(y(values[hover]) - 8, 0),
      }}><span>{longDay.format(day(days[hover]))}</span><strong>{format(values[hover])}</strong></div>}
    </div>
    <details className="chart-table"><summary>Show data</summary>
      <div className="table-scroll"><table><thead><tr><th scope="col">Day</th><th scope="col">{title}</th></tr></thead>
        <tbody>{days.map((label, index) => <tr key={label}><td>{longDay.format(day(label))}</td><td className="num">{format(values[index])}</td></tr>)}</tbody>
      </table></div>
    </details>
  </figure>;
}
