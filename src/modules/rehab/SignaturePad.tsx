import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';

export interface SignaturePadHandle {
  clear: () => void;
  isEmpty: () => boolean;
  toDataUrl: () => string;
}

const SignaturePad = forwardRef<SignaturePadHandle, { height?: number; onStrokeEnd?: (dataUrl: string) => void }>(({ height = 160, onStrokeEnd }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const empty = useRef(true);

  const setup = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.clientWidth * ratio;
    c.height = height * ratio;
    const g = c.getContext('2d')!;
    g.scale(ratio, ratio);
    g.lineWidth = 2.2;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#0f172a';
    empty.current = true;
  };

  useEffect(setup, [height]);

  useImperativeHandle(ref, () => ({
    clear: setup,
    isEmpty: () => empty.current,
    toDataUrl: () => canvasRef.current!.toDataURL('image/png'),
  }));

  const pos = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  return (
    <canvas
      ref={canvasRef}
      style={{ height, touchAction: 'none' }}
      className="w-full rounded-lg border-2 border-dashed border-slate-300 bg-white"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drawing.current = true;
        const g = canvasRef.current!.getContext('2d')!;
        const { x, y } = pos(e);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 0.01, y);
        g.stroke();
        empty.current = false;
      }}
      onPointerMove={(e) => {
        if (!drawing.current) return;
        const g = canvasRef.current!.getContext('2d')!;
        const { x, y } = pos(e);
        g.lineTo(x, y);
        g.stroke();
      }}
      onPointerUp={() => { drawing.current = false; if (!empty.current) onStrokeEnd?.(canvasRef.current!.toDataURL('image/png')); }}
      onPointerCancel={() => { drawing.current = false; if (!empty.current) onStrokeEnd?.(canvasRef.current!.toDataURL('image/png')); }}
    />
  );
});

SignaturePad.displayName = 'SignaturePad';
export default SignaturePad;
