import React, { useRef, useState, useEffect } from 'react';
import { Eraser, Check, PenTool, Sparkles, Upload } from 'lucide-react';

interface SignaturePadProps {
  label: string;
  signerName: string;
  existingDataUrl?: string;
  signedAt?: string;
  savedUserSignature?: string;
  onSave: (dataUrl: string, saveAsDefault?: boolean) => void;
  disabled?: boolean;
}

function processUploadedSignature(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 420;
        const maxH = 140;
        const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = maxW;
        canvas.height = maxH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('No canvas context'));

        const offsetX = Math.round((maxW - w) / 2);
        const offsetY = Math.round((maxH - h) / 2);
        ctx.drawImage(img, offsetX, offsetY, w, h);

        // Remove near-white paper background so scanned signatures look clean on PDF/Excel
        try {
          const imgData = ctx.getImageData(0, 0, maxW, maxH);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i];
            const g = d[i + 1];
            const b = d[i + 2];
            if (r > 228 && g > 228 && b > 228) {
              d[i + 3] = 0;
            }
          }
          ctx.putImageData(imgData, 0, 0);
        } catch {
          // ignore if cross-origin
        }

        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Imagen no válida'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Error leyendo archivo'));
    reader.readAsDataURL(file);
  });
}

export const SignaturePad: React.FC<SignaturePadProps> = ({
  label,
  signerName,
  existingDataUrl,
  signedAt,
  savedUserSignature,
  onSave,
  disabled = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [editing, setEditing] = useState(!existingDataUrl);
  const [saveAsDefault, setSaveAsDefault] = useState(!savedUserSignature);
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    setEditing(!existingDataUrl);
  }, [existingDataUrl]);

  const getPos = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    if ('touches' in e && e.touches.length > 0) {
      return {
        x: (e.touches[0].clientX - rect.left) * scaleX,
        y: (e.touches[0].clientY - rect.top) * scaleY,
      };
    }
    const me = e as React.MouseEvent;
    return {
      x: (me.clientX - rect.left) * scaleX,
      y: (me.clientY - rect.top) * scaleY,
    };
  };

  const startDraw = (e: React.MouseEvent | React.TouchEvent) => {
    if (disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setDrawing(true);
    setHasStroke(true);
  };

  const moveDraw = (e: React.MouseEvent | React.TouchEvent) => {
    if (!drawing || disabled) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { x, y } = getPos(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    if (!drawing) return;
    setDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
    setUploadError('');
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    const dataUrl = canvas.toDataURL('image/png');
    onSave(dataUrl, saveAsDefault);
    setEditing(false);
  };

  const handleUseSaved = () => {
    if (!savedUserSignature || disabled) return;
    onSave(savedUserSignature, false);
    setEditing(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || disabled) return;
    setUploadError('');
    try {
      const pngDataUrl = await processUploadedSignature(file);
      onSave(pngDataUrl, saveAsDefault);
      setEditing(false);
    } catch {
      setUploadError('No se pudo cargar la imagen. Usa PNG o JPG.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-bold uppercase tracking-wide text-slate-700">{label}</p>
          <p className="truncate text-xs text-slate-500">{signerName}</p>
        </div>
        {existingDataUrl && !editing && !disabled && (
          <button
            type="button"
            onClick={() => {
              setEditing(true);
              setHasStroke(false);
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
          >
            <PenTool className="h-3.5 w-3.5" /> Cambiar
          </button>
        )}
      </div>

      {existingDataUrl && !editing ? (
        <div className="flex flex-col items-center rounded-lg border border-emerald-200 bg-emerald-50/40 p-2">
          <img src={existingDataUrl} alt="Firma digital" className="h-20 max-w-full object-contain" />
          <p className="mt-1 text-[11px] font-medium text-emerald-700">Firmado ✓</p>
        </div>
      ) : (
        <div className="space-y-2">
          {!disabled && (
            <div className="flex flex-wrap gap-1.5">
              {savedUserSignature && (
                <button
                  type="button"
                  onClick={handleUseSaved}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-agromar-300 bg-agromar-50 px-2.5 py-1.5 text-xs font-bold text-agromar-800 transition hover:bg-agromar-100"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Usar guardada
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-800 transition hover:bg-blue-100"
              >
                <Upload className="h-3.5 w-3.5" /> Subir imagen firma
              </button>
            </div>
          )}

          {uploadError && <p className="text-[11px] font-semibold text-rose-600">{uploadError}</p>}

          <div className="relative overflow-hidden rounded-lg border-2 border-dashed border-slate-300 bg-slate-50">
            <canvas
              ref={canvasRef}
              width={420}
              height={140}
              onMouseDown={startDraw}
              onMouseMove={moveDraw}
              onMouseUp={endDraw}
              onMouseLeave={endDraw}
              onTouchStart={(e) => {
                e.preventDefault();
                startDraw(e);
              }}
              onTouchMove={(e) => {
                e.preventDefault();
                moveDraw(e);
              }}
              onTouchEnd={endDraw}
              className="h-32 w-full cursor-crosshair touch-none"
            />
            {!hasStroke && (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
                {disabled ? 'Solo rol autorizado' : 'Firme aquí con el dedo/mouse o suba su firma escaneada'}
              </span>
            )}
          </div>
          {!disabled && (
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                <input
                  type="checkbox"
                  checked={saveAsDefault}
                  onChange={(e) => setSaveAsDefault(e.target.checked)}
                  className="h-3.5 w-3.5 accent-agromar-700"
                />
                Guardar esta firma en mi perfil para futuros formatos
              </label>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  <Eraser className="h-3.5 w-3.5" /> Limpiar
                </button>
                <button
                  type="button"
                  disabled={!hasStroke}
                  onClick={handleSave}
                  className="inline-flex items-center gap-1 rounded-lg bg-agromar-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-agromar-800 disabled:opacity-40"
                >
                  <Check className="h-3.5 w-3.5" /> Confirmar Firma
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
