import type { CSSProperties } from "react";

type PieDatum = { label: string; value: number; color?: string };

function polarToCartesian(cx: number, cy: number, r: number, angle: number) {
  const rad = ((angle - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y} Z`;
}

export default function PieChart({
  data,
  size = 180,
  style,
}: {
  data: PieDatum[];
  size?: number;
  style?: CSSProperties;
}) {
  const total = data.reduce((s, d) => s + (Number.isFinite(d.value) ? d.value : 0), 0);
  const r = size / 2;
  const cx = r;
  const cy = r;

  if (!total) {
    return (
      <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", ...style }}>
        <span style={{ color: "#999", fontSize: 12 }}>暂无数据</span>
      </div>
    );
  }

  let angle = 0;
  const palette = ["#1677ff", "#52c41a", "#faad14", "#ff4d4f", "#722ed1", "#13c2c2"];

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={style}>
      {data.map((d, idx) => {
        const v = d.value;
        const slice = (v / total) * 360;
        const start = angle;
        const end = angle + slice;
        angle = end;
        const color = d.color || palette[idx % palette.length];
        return <path key={d.label} d={describeArc(cx, cy, r, start, end)} fill={color} stroke="#fff" strokeWidth={1} />;
      })}
    </svg>
  );
}

