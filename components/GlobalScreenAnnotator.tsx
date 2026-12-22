import React, { useState, useRef, useEffect, useCallback } from 'react';
import html2canvas from 'html2canvas';
import {
  PenTool,
  Highlighter,
  ArrowUpRight,
  Circle,
  Square,
  Type,
  Eraser,
  Undo2,
  Redo2,
  Trash2,
  Download,
  X,
  MousePointer2,
  MonitorUp,
  Check,
  Loader2,
  EyeOff,
} from 'lucide-react';
import {
  AnnotationItem,
  AnnotationTool,
  ANNOTATION_COLORS,
  STROKE_SIZES,
  NormalizedPoint,
  renderAllAnnotations,
  isPointNearAnnotation,
  downloadCanvasBlob,
} from '../src/utils/annotationCanvas';

interface GlobalScreenAnnotatorProps {
  currentPage: string;
  onOpenStudio: () => void;
}

export const GlobalScreenAnnotator: React.FC<GlobalScreenAnnotatorProps> = ({
  currentPage,
  onOpenStudio,
}) => {
  const [isActive, setIsActive] = useState(false);
  const [isPassThrough, setIsPassThrough] = useState(false);
  const [tool, setTool] = useState<AnnotationTool>('pen');
  const [color, setColor] = useState<string>('#3AFF00');
  const [size, setSize] = useState<number>(6);
  const [items, setItems] = useState<AnnotationItem[]>([]);
  const [redoStack, setRedoStack] = useState<AnnotationItem[]>([]);
  const [draftItem, setDraftItem] = useState<AnnotationItem | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showOverlayItems, setShowOverlayItems] = useState(true);

  const [pendingText, setPendingText] = useState<{
    pt: NormalizedPoint;
    screenX: number;
    screenY: number;
    value: string;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  // Sync canvas dimensions to viewport DPI
  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!showOverlayItems) {
      ctx.clearRect(0, 0, w, h);
      return;
    }
    renderAllAnnotations(ctx, items, w, h, draftItem);
  }, [items, draftItem, showOverlayItems]);

  useEffect(() => {
    if (!isActive) return;
    redrawCanvas();
    const handleResize = () => redrawCanvas();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isActive, redrawCanvas]);

  const handleUndo = useCallback(() => {
    setItems((prev) => {
      if (!prev.length) return prev;
      const last = prev[prev.length - 1];
      setRedoStack((r) => [...r, last]);
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (!prev.length) return prev;
      const last = prev[prev.length - 1];
      setItems((it) => [...it, last]);
      return prev.slice(0, -1);
    });
  }, []);

  // Keyboard shortcuts while whiteboard is active
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (pendingText) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Escape') {
        setIsActive(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, pendingText, handleUndo, handleRedo]);

  // Don't show floating global whiteboard inside the dedicated Screen Annotation Studio
  if (currentPage === '/anotar-tela') {
    return null;
  }

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): NormalizedPoint => {
    return {
      x: Math.max(0, Math.min(1, e.clientX / window.innerWidth)),
      y: Math.max(0, Math.min(1, e.clientY / window.innerHeight)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPassThrough) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const pt = getNormalizedPoint(e);

    if (tool === 'text') {
      setPendingText({
        pt,
        screenX: Math.min(e.clientX, window.innerWidth - 230),
        screenY: Math.min(e.clientY, window.innerHeight - 110),
        value: '',
      });
      return;
    }

    if (tool === 'eraser') {
      isDrawingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      setItems((prev) => prev.filter((item) => !isPointNearAnnotation(item, pt, 0.03)));
      return;
    }

    isDrawingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    setRedoStack([]);

    setDraftItem({
      id: `stroke-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tool,
      color,
      size,
      points: [pt],
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || isPassThrough) return;
    const pt = getNormalizedPoint(e);

    if (tool === 'eraser') {
      setItems((prev) => prev.filter((item) => !isPointNearAnnotation(item, pt, 0.03)));
      return;
    }

    setDraftItem((prev) => {
      if (!prev) return null;
      if (prev.tool === 'pen' || prev.tool === 'highlighter') {
        return { ...prev, points: [...prev.points, pt] };
      }
      return { ...prev, points: [prev.points[0], pt] };
    });
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (draftItem) {
      setItems((prev) => [...prev, draftItem]);
      setDraftItem(null);
    }
  };

  const commitText = () => {
    if (!pendingText) return;
    const trimmed = pendingText.value.trim();
    if (trimmed) {
      setRedoStack([]);
      setItems((prev) => [
        ...prev,
        {
          id: `txt-${Date.now()}`,
          tool: 'text',
          color,
          size,
          points: [pendingText.pt],
          text: trimmed,
        },
      ]);
    }
    setPendingText(null);
  };

  const handleClear = () => {
    setItems([]);
    setRedoStack([]);
    setDraftItem(null);
    setPendingText(null);
  };

  const handleSaveAnnotatedViewport = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const scrollX = window.scrollX;
      const scrollY = window.scrollY;

      const bgCanvas = await html2canvas(document.body, {
        backgroundColor: '#000000',
        useCORS: true,
        allowTaint: false,
        scale: vw < 768 ? 1.5 : 2,
        x: scrollX,
        y: scrollY,
        width: vw,
        height: vh,
        windowWidth: vw,
        windowHeight: vh,
        logging: false,
        ignoreElements: (el) => el.getAttribute('data-annotator-ui') === 'true',
      });

      const ctx = bgCanvas.getContext('2d');
      if (ctx) {
        renderAllAnnotations(ctx, items, bgCanvas.width, bgCanvas.height);
      }

      await downloadCanvasBlob(bgCanvas, `anotacao-tela-${Date.now()}`);
    } catch (err) {
      console.warn('Viewport composite fallback to overlay-only PNG:', err);
      const fallbackCanvas = document.createElement('canvas');
      fallbackCanvas.width = window.innerWidth * 2;
      fallbackCanvas.height = window.innerHeight * 2;
      const fCtx = fallbackCanvas.getContext('2d');
      if (fCtx) {
        fCtx.fillStyle = '#0c0c0e';
        fCtx.fillRect(0, 0, fallbackCanvas.width, fallbackCanvas.height);
        renderAllAnnotations(fCtx, items, fallbackCanvas.width, fallbackCanvas.height);
        await downloadCanvasBlob(fallbackCanvas, `lousa-${Date.now()}`);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const tools: { id: AnnotationTool; label: string; icon: React.ReactNode }[] = [
    { id: 'pen', label: 'Caneta', icon: <PenTool size={15} /> },
    { id: 'highlighter', label: 'Marca-texto', icon: <Highlighter size={15} /> },
    { id: 'arrow', label: 'Seta', icon: <ArrowUpRight size={15} /> },
    { id: 'circle', label: 'Círculo', icon: <Circle size={15} /> },
    { id: 'rect', label: 'Caixa', icon: <Square size={15} /> },
    { id: 'text', label: 'Texto', icon: <Type size={15} /> },
    { id: 'eraser', label: 'Borracha', icon: <Eraser size={15} /> },
  ];

  if (!isActive) {
    return (
      <div
        data-annotator-ui="true"
        className="export-hide fixed bottom-4 right-4 z-[90] flex items-center gap-2"
      >
        <button
          onClick={() => setIsActive(true)}
          className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-graphite-900/95 hover:bg-loud-500 text-loud-500 hover:text-black border border-loud-500/50 shadow-[0_8px_28px_rgba(0,0,0,0.75)] transition-all font-black text-xs uppercase tracking-wider cursor-pointer group"
          title="Abrir Lousa Flutuante para rabiscar em cima desta página"
        >
          <PenTool size={16} className="group-hover:rotate-12 transition-transform" />
          <span className="hidden sm:inline">Lousa na Tela</span>
          {items.length > 0 && (
            <span className="bg-loud-500 text-black group-hover:bg-black group-hover:text-loud-500 text-[10px] font-black px-1.5 py-0.2 rounded-md">
              {items.length}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <>
      {/* Transparent Fullscreen Drawing Layer */}
      <canvas
        ref={canvasRef}
        data-annotator-ui="true"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          touchAction: isPassThrough ? 'auto' : 'none',
          pointerEvents: isPassThrough ? 'none' : 'auto',
        }}
        className={`fixed inset-0 z-[94] w-screen h-screen ${
          isPassThrough
            ? 'cursor-default'
            : tool === 'text'
            ? 'cursor-text'
            : tool === 'eraser'
            ? 'cursor-cell'
            : 'cursor-crosshair'
        }`}
      />

      {/* Inline Text Input Popover */}
      {pendingText && (
        <div
          data-annotator-ui="true"
          style={{ left: pendingText.screenX, top: pendingText.screenY }}
          className="fixed z-[98] bg-graphite-900 border-2 border-loud-500 rounded-2xl p-2.5 shadow-2xl flex items-center gap-2"
        >
          <input
            type="text"
            value={pendingText.value}
            onChange={(e) => setPendingText({ ...pendingText, value: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitText();
              if (e.key === 'Escape') setPendingText(null);
            }}
            placeholder="Digite a call..."
            autoFocus
            className="bg-graphite-950 border border-white/15 rounded-xl px-3 py-1.5 text-xs font-bold text-white outline-none focus:border-loud-500 w-44"
          />
          <button
            onClick={commitText}
            className="p-1.5 bg-loud-500 text-black rounded-xl hover:bg-loud-400 cursor-pointer"
            title="Confirmar texto"
          >
            <Check size={15} />
          </button>
          <button
            onClick={() => setPendingText(null)}
            className="p-1.5 bg-graphite-800 text-white/70 hover:text-white rounded-xl cursor-pointer"
            title="Cancelar"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Floating Annotation Toolbar */}
      <div
        data-annotator-ui="true"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-[97] w-[96vw] sm:w-auto max-w-5xl bg-graphite-900/95 backdrop-blur-xl border border-loud-500/40 rounded-2xl p-2 shadow-[0_12px_40px_rgba(0,0,0,0.9)] flex flex-col gap-2"
      >
        {/* Top Row: Mode Switch + Tools + Actions */}
        <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-0.5">
          {/* Draw vs Navigate Page Pass-Through */}
          <button
            onClick={() => setIsPassThrough((p) => !p)}
            className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
              isPassThrough
                ? 'bg-amber-500 text-black border-amber-400'
                : 'bg-loud-500 text-black border-loud-400'
            }`}
            title={
              isPassThrough
                ? 'Modo Navegar: clique para voltar a desenhar'
                : 'Modo Desenho ativo: clique para rolar ou clicar no site abaixo'
            }
          >
            {isPassThrough ? <MousePointer2 size={14} /> : <PenTool size={14} />}
            <span>{isPassThrough ? 'Navegar' : 'Desenhar'}</span>
          </button>

          <div className="w-px h-6 bg-white/10 shrink-0" />

          {/* Drawing Tools */}
          {tools.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTool(t.id);
                setIsPassThrough(false);
              }}
              title={t.label}
              className={`shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                !isPassThrough && tool === t.id
                  ? 'bg-white text-black font-black shadow'
                  : 'bg-graphite-800 text-premium-muted hover:text-white border border-white/5'
              }`}
            >
              {t.icon}
              <span className="hidden md:inline">{t.label}</span>
            </button>
          ))}

          <div className="w-px h-6 bg-white/10 shrink-0" />

          {/* Undo / Redo / Toggle Visibility / Clear */}
          <button
            onClick={handleUndo}
            disabled={!items.length}
            title="Desfazer (Ctrl+Z)"
            className="shrink-0 p-1.5 rounded-xl bg-graphite-800 text-white/80 hover:text-white disabled:opacity-30 border border-white/5 cursor-pointer"
          >
            <Undo2 size={15} />
          </button>
          <button
            onClick={handleRedo}
            disabled={!redoStack.length}
            title="Refazer (Ctrl+Y)"
            className="shrink-0 p-1.5 rounded-xl bg-graphite-800 text-white/80 hover:text-white disabled:opacity-30 border border-white/5 cursor-pointer"
          >
            <Redo2 size={15} />
          </button>
          <button
            onClick={() => setShowOverlayItems((s) => !s)}
            title={showOverlayItems ? 'Ocultar rabiscos temporariamente' : 'Mostrar rabiscos'}
            className={`shrink-0 p-1.5 rounded-xl border cursor-pointer ${
              showOverlayItems
                ? 'bg-graphite-800 text-white/80 hover:text-white border-white/5'
                : 'bg-amber-500/20 text-amber-400 border-amber-500/40'
            }`}
          >
            <EyeOff size={15} />
          </button>
          <button
            onClick={handleClear}
            disabled={!items.length}
            title="Limpar todos os rabiscos"
            className="shrink-0 p-1.5 rounded-xl bg-graphite-800 text-red-400 hover:bg-red-500/20 disabled:opacity-30 border border-white/5 cursor-pointer"
          >
            <Trash2 size={15} />
          </button>
        </div>

        {/* Bottom Row: Colors + Stroke Sizes + Save PNG + Open Window Studio + Close */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto custom-scrollbar">
          <div className="flex items-center gap-1.5 shrink-0">
            {ANNOTATION_COLORS.map((c) => (
              <button
                key={c.value}
                onClick={() => {
                  setColor(c.value);
                  setIsPassThrough(false);
                }}
                title={c.name}
                style={{ backgroundColor: c.value }}
                className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 transition-transform cursor-pointer ${
                  color === c.value ? 'border-white scale-115 shadow-[0_0_10px_rgba(255,255,255,0.6)]' : 'border-black/60 opacity-80 hover:opacity-100'
                }`}
              />
            ))}

            <div className="w-px h-5 bg-white/10 mx-1" />

            {STROKE_SIZES.map((s) => (
              <button
                key={s.value}
                onClick={() => setSize(s.value)}
                title={`Espessura: ${s.label}`}
                className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase border cursor-pointer ${
                  size === s.value
                    ? 'bg-loud-500/20 text-loud-400 border-loud-500/50'
                    : 'bg-graphite-800 text-premium-muted border-white/5 hover:text-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => {
                setIsActive(false);
                onOpenStudio();
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-graphite-800 hover:bg-graphite-700 text-white border border-white/15 text-[10.5px] font-black uppercase tracking-wider whitespace-nowrap cursor-pointer"
              title="Espelhar qualquer janela do PC ou abrir/colar print para rabiscar"
            >
              <MonitorUp size={13} className="text-loud-500" />
              <span>Janela / Print</span>
            </button>

            <button
              onClick={handleSaveAnnotatedViewport}
              disabled={isSaving}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-loud-500 hover:bg-loud-400 text-black font-black text-[10.5px] uppercase tracking-wider whitespace-nowrap cursor-pointer disabled:opacity-60"
              title="Salvar print da tela com os rabiscos em PNG"
            >
              {isSaving ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
              <span>{isSaving ? 'Salvando...' : 'Salvar PNG'}</span>
            </button>

            <button
              onClick={() => setIsActive(false)}
              className="p-1.5 rounded-xl bg-red-500/15 hover:bg-red-500 text-red-400 hover:text-white border border-red-500/30 cursor-pointer"
              title="Fechar Lousa (ESC)"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
