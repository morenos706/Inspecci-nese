"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Eraser } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Recuadro de firma manuscrita dentro de un formulario: entrega el trazo como PNG (data URL) o null. */
export function StrokeField({ label, error, onChange }: { label: string; error?: string; onChange: (dataUrl: string | null) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasStroke, setHasStroke] = useState(false);

  function setup() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.round(rect.width * ratio);
    canvas.height = Math.round(rect.height * ratio);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0f172a";
  }
  useEffect(setup, []);

  function clear() {
    setup();
    setHasStroke(false);
    onChange(null);
  }
  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top] as const;
  };
  function down(e: PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    const ctx = e.currentTarget.getContext("2d")!;
    const [x, y] = point(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.1, y + 0.1);
    ctx.stroke();
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    const ctx = e.currentTarget.getContext("2d")!;
    const [x, y] = point(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  function up() {
    if (!drawing.current) return;
    drawing.current = false;
    setHasStroke(true);
    onChange(canvasRef.current!.toDataURL("image/png"));
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">
          {label}
          <span className="text-danger" aria-hidden>
            {" "}
            *
          </span>
        </span>
        <Button variant="ghost" size="sm" onClick={clear} disabled={!hasStroke}>
          <Eraser className="h-4 w-4" aria-hidden /> Borrar
        </Button>
      </div>
      <div className={`rounded-lg border-2 border-dashed bg-white ${error ? "border-danger" : "border-border"}`}>
        <canvas
          ref={canvasRef}
          aria-label={`${label}: dibuja la firma con el dedo o el mouse`}
          className="block h-40 w-full cursor-crosshair touch-none"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerLeave={up}
        />
      </div>
      {error && (
        <p className="text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
