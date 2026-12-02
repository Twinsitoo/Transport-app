"use client";

import { Eraser } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/**
 * Zone de signature tactile (doigt, stylet ou souris).
 * Fond blanc fixe pour un rendu identique sur le PDF, quel que soit le thème.
 * onChange reçoit l'image PNG après chaque trait (null après effacement).
 */
export function SignaturePad({ onChange, disabled }: { onChange: (png: Blob | null) => void; disabled?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  // Dimensionne le canvas en pixels physiques (net sur écrans haute densité).
  useEffect(() => {
    const canvas = canvasRef.current!;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      const ctx = canvas.getContext("2d")!;
      ctx.scale(dpr, dpr);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2.4;
      setEmpty(true);
      onChange(null);
    };
    resize();
    // Une rotation d'écran efface la signature (le tracé serait déformé).
    window.addEventListener("orientationchange", resize);
    return () => window.removeEventListener("orientationchange", resize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const emit = () => canvasRef.current!.toBlob((b) => onChange(b), "image/png");

  return (
    <div className="relative">
      <canvas
        ref={canvasRef}
        aria-label="Zone de signature"
        className="h-44 w-full touch-none rounded-xl border border-border bg-white"
        onPointerDown={(e) => {
          if (disabled) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          last.current = point(e);
          const ctx = e.currentTarget.getContext("2d")!;
          ctx.beginPath();
          ctx.arc(last.current.x, last.current.y, 1.1, 0, Math.PI * 2);
          ctx.fillStyle = "#0f172a";
          ctx.fill();
        }}
        onPointerMove={(e) => {
          if (!drawing.current || !last.current) return;
          const p = point(e);
          const ctx = e.currentTarget.getContext("2d")!;
          ctx.beginPath();
          ctx.moveTo(last.current.x, last.current.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          last.current = p;
        }}
        onPointerUp={() => {
          if (!drawing.current) return;
          drawing.current = false;
          last.current = null;
          setEmpty(false);
          emit();
        }}
        onPointerCancel={() => {
          drawing.current = false;
          last.current = null;
        }}
      />
      {empty && (
        <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-slate-400">
          Signez ici avec le doigt
        </span>
      )}
      <span className="pointer-events-none absolute right-4 bottom-8 left-4 border-b border-dashed border-slate-300" />
      {!empty && !disabled && (
        <button
          type="button"
          onClick={() => {
            const c = canvasRef.current!;
            c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
            setEmpty(true);
            onChange(null);
          }}
          className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200"
        >
          <Eraser className="size-3.5" /> Effacer
        </button>
      )}
    </div>
  );
}
