import { useRef, useEffect } from "react";
import { classToIndex, colorForIndex } from "../utils/defectColors";

interface RecordImagePreviewProps {
  imagePath: string;
  /** 带框结果图（点击时打开，保证能显示图片） */
  resultImagePath?: string | null;
  bbox: number[];
  defectType: string;
  confidence: number;
  width?: number;
  height?: number;
}

/**
 * 检测历史中每条记录只显示该条对应的边界框（按置信度对应），不显示其他框。
 */
export default function RecordImagePreview({
  imagePath,
  resultImagePath,
  bbox,
  defectType,
  confidence,
  width = 80,
  height = 56,
}: RecordImagePreviewProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const src = imagePath ? `/${imagePath}` : "";
  const linkHref = resultImagePath ? `/${resultImagePath}` : src;

  useEffect(() => {
    const img = imgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas || !src || !bbox?.length) return;
    const onLoad = () => {
      const nw = img.naturalWidth;
      const nh = img.naturalHeight;
      if (!nw || !nh) return;
      const scale = Math.min(width / nw, height / nh);
      const displayW = nw * scale;
      const displayH = nh * scale;
      const offsetX = (width - displayW) / 2;
      const offsetY = (height - displayH) / 2;

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const [x1, y1, x2, y2] = bbox;
      const sx1 = Math.max(0, Math.min(width, x1 * scale + offsetX));
      const sy1 = Math.max(0, Math.min(height, y1 * scale + offsetY));
      const sw = Math.max(1, (x2 - x1) * scale);
      const sh = Math.max(1, (y2 - y1) * scale);
      const sy2 = Math.min(height, sy1 + sh);

      const idx = classToIndex(defectType);
      const color = colorForIndex(idx);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx1, sy1, sw, sh);
      const label = `${idx} ${(confidence * 100).toFixed(1)}%`;
      ctx.font = "9px sans-serif";
      const tw = ctx.measureText(label).width;
      const th = 10;
      const pad = 2;
      const lw = tw + pad * 2;
      const lh = th + pad;
      const minTop = pad;
      const minLeft = pad;
      const maxRight = width - lw - pad;
      const maxBottom = height - lh - pad;
      let ly: number;
      let lx: number;
      if (sy1 >= minTop + lh) {
        ly = sy1 - lh - pad;
        lx = Math.max(minLeft, Math.min(maxRight, sx1));
      } else if (sy2 + lh <= height - pad) {
        ly = sy2 + pad;
        lx = Math.max(minLeft, Math.min(maxRight, sx1));
      } else {
        ly = Math.max(minTop, Math.min(maxBottom, sy1));
        lx = Math.max(minLeft, Math.min(maxRight, sx1));
      }
      ctx.fillStyle = color;
      ctx.fillRect(lx, ly, lw, lh);
      ctx.fillStyle = "#fff";
      ctx.fillText(label, lx + pad, ly + th);
    };
    if (img.complete && img.naturalWidth) onLoad();
    else img.addEventListener("load", onLoad);
    return () => img.removeEventListener("load", onLoad);
  }, [src, bbox, defectType, confidence, width, height]);

  if (!src) return <span>—</span>;

  return (
    <a
      href={linkHref}
      target="_blank"
      rel="noopener noreferrer"
      style={{ display: "inline-block", position: "relative", width, height }}
    >
      <img
        ref={imgRef}
        src={src}
        alt=""
        style={{
          width,
          height,
          objectFit: "contain",
          borderRadius: 4,
          display: "block",
        }}
      />
      <canvas
        ref={canvasRef}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width,
          height,
          pointerEvents: "none",
          borderRadius: 4,
        }}
      />
    </a>
  );
}
