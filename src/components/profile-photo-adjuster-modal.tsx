"use client";

import React, { useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, Move, RotateCcw, Upload, X, ZoomIn, ZoomOut } from "lucide-react";

export function ProfilePhotoAdjusterModal({
  file,
  onCancel,
  onSave,
  uploading = false,
}: {
  file: File | null;
  onCancel: () => void;
  onSave: (adjustedFile: File) => void;
  uploading?: boolean;
}) {
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [fitMode, setFitMode] = useState<"contain" | "cover">("contain");
  const [bgTone, setBgTone] = useState<"#ffffff" | "#102840" | "transparent">("#ffffff");
  const draggingRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!file) {
      setImgSrc(null);
      setImgEl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setImgSrc(url);
    const img = new Image();
    img.onload = () => {
      setImgEl(img);
      setZoom(1);
      setOffsetX(0);
      setOffsetY(0);
      setFitMode("contain");
    };
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const drawToCanvas = (canvas: HTMLCanvasElement, size: number) => {
    const ctx = canvas.getContext("2d");
    if (!ctx || !imgEl) return;
    canvas.width = size;
    canvas.height = size;
    ctx.clearRect(0, 0, size, size);

    if (bgTone !== "transparent") {
      ctx.fillStyle = bgTone;
      ctx.fillRect(0, 0, size, size);
    }

    const baseScale =
      fitMode === "contain"
        ? Math.min(size / imgEl.naturalWidth, size / imgEl.naturalHeight)
        : Math.max(size / imgEl.naturalWidth, size / imgEl.naturalHeight);

    const drawW = imgEl.naturalWidth * baseScale * zoom;
    const drawH = imgEl.naturalHeight * baseScale * zoom;
    const cx = (size - drawW) / 2 + (offsetX / 100) * (size / 2);
    const cy = (size - drawH) / 2 + (offsetY / 100) * (size / 2);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(imgEl, cx, cy, drawW, drawH);
  };

  useEffect(() => {
    if (previewCanvasRef.current && imgEl) {
      drawToCanvas(previewCanvasRef.current, 224);
    }
  });

  if (!file || !imgSrc) return null;

  const handleSaveAdjusted = () => {
    if (!imgEl) return;
    const outCanvas = document.createElement("canvas");
    drawToCanvas(outCanvas, 320);
    outCanvas.toBlob(
      (blob) => {
        if (!blob) return;
        const adjusted = new File([blob], "profile-photo.png", { type: "image/png" });
        onSave(adjusted);
      },
      "image/png",
      0.95
    );
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-4"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-card border border-border overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 bg-[#102840] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Move className="w-4 h-4 text-[#FFCB05]" />
            <h3 className="text-sm font-bold">Adjust Profile Photo</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-300 hover:text-white cursor-pointer"
            aria-label="Close photo adjuster"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Live Interactive Preview (Drag to Pan) */}
          <div className="flex flex-col items-center gap-2">
            <div
              className="relative w-56 h-56 rounded-2xl overflow-hidden border-2 border-[#FFCB05] shadow-card cursor-grab active:cursor-grabbing select-none bg-slate-100"
              onPointerDown={(e) => {
                draggingRef.current = {
                  active: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: offsetX,
                  origY: offsetY,
                };
              }}
              onPointerMove={(e) => {
                if (!draggingRef.current.active) return;
                const dx = e.clientX - draggingRef.current.startX;
                const dy = e.clientY - draggingRef.current.startY;
                setOffsetX(Math.max(-100, Math.min(100, Math.round(draggingRef.current.origX + dx * 0.9))));
                setOffsetY(Math.max(-100, Math.min(100, Math.round(draggingRef.current.origY + dy * 0.9))));
              }}
              onPointerUp={() => {
                draggingRef.current.active = false;
              }}
              onPointerLeave={() => {
                draggingRef.current.active = false;
              }}
            >
              <canvas ref={previewCanvasRef} className="w-full h-full block" />
            </div>
            <span className="text-[11px] text-muted-foreground">
              Drag image to reposition · Use Fit Inside for logos or Zoom for portraits
            </span>
          </div>

          {/* Fit Mode & Background */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-border overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setFitMode("contain");
                  setZoom(1);
                  setOffsetX(0);
                  setOffsetY(0);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                  fitMode === "contain"
                    ? "bg-[#102840] text-white"
                    : "bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <Minimize2 className="w-3 h-3" />
                Fit Inside
              </button>
              <button
                type="button"
                onClick={() => {
                  setFitMode("cover");
                  setZoom(1);
                  setOffsetX(0);
                  setOffsetY(0);
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                  fitMode === "cover"
                    ? "bg-[#102840] text-white"
                    : "bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <Maximize2 className="w-3 h-3" />
                Fill Frame
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[10.5px] font-bold text-muted-foreground">BG:</span>
              {(
                [
                  { val: "#ffffff", label: "White" },
                  { val: "#102840", label: "Navy" },
                  { val: "transparent", label: "None" },
                ] as const
              ).map((b) => (
                <button
                  key={b.val}
                  type="button"
                  onClick={() => setBgTone(b.val)}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold border cursor-pointer ${
                    bgTone === b.val
                      ? "border-[#FFCB05] bg-[#FFCB05]/20 text-foreground"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders: Zoom, Horizontal, Vertical */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <ZoomOut className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <label className="w-14 text-[11px] font-bold text-muted-foreground">Zoom</label>
              <input
                type="range"
                min={0.4}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="flex-1 accent-[#102840] cursor-pointer"
              />
              <ZoomIn className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <span className="w-10 text-right font-mono font-bold tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
            </div>

            <div className="flex items-center gap-2">
              <label className="w-20 text-[11px] font-bold text-muted-foreground">Horizontal</label>
              <input
                type="range"
                min={-100}
                max={100}
                step={1}
                value={offsetX}
                onChange={(e) => setOffsetX(Number(e.target.value))}
                className="flex-1 accent-[#102840] cursor-pointer"
              />
              <span className="w-10 text-right font-mono text-muted-foreground tabular-nums">
                {offsetX}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <label className="w-20 text-[11px] font-bold text-muted-foreground">Vertical</label>
              <input
                type="range"
                min={-100}
                max={100}
                step={1}
                value={offsetY}
                onChange={(e) => setOffsetY(Number(e.target.value))}
                className="flex-1 accent-[#102840] cursor-pointer"
              />
              <span className="w-10 text-right font-mono text-muted-foreground tabular-nums">
                {offsetY}
              </span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between pt-2 border-t border-border">
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setOffsetX(0);
                setOffsetY(0);
                setFitMode("contain");
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border hover:bg-muted font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="px-3.5 py-1.5 rounded-xl border border-border hover:bg-muted font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={handleSaveAdjusted}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#FFCB05] text-[#102840] font-extrabold hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {uploading ? "Uploading..." : "Save Photo"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
