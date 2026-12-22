import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  MonitorUp,
  ImagePlus,
  ClipboardPaste,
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
  Copy,
  Pause,
  Play,
  StopCircle,
  Maximize2,
  Minimize2,
  Grid3X3,
  Check,
  X,
  Info,
  Layers,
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

type SourceMode = 'board' | 'image' | 'live';

const ScreenAnnotationStudio: React.FC = () => {
  const [sourceMode, setSourceMode] = useState<SourceMode>('board');
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [sourceSize, setSourceSize] = useState<{ w: number; h: number }>({ w: 1600, h: 900 });
  const [isLiveFrozen, setIsLiveFrozen] = useState(false);
  const [frozenFrameUrl, setFrozenFrameUrl] = useState<string | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Drawing states
  const [tool, setTool] = useState<AnnotationTool>('pen');
  const [color, setColor] = useState<string>('#3AFF00');
  const [size, setSize] = useState<number>(6);
  const [items, setItems] = useState<AnnotationItem[]>([]);
  const [redoStack, setRedoStack] = useState<AnnotationItem[]>([]);
  const [draftItem, setDraftItem] = useState<AnnotationItem | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [pendingText, setPendingText] = useState<{
    pt: NormalizedPoint;
    xPx: number;
    yPx: number;
    value: string;
  } | null>(null);

  // Fitted stage pixel dimensions inside viewport container
  const [stageBox, setStageBox] = useState<{ w: number; h: number }>({ w: 800, h: 450 });

  const containerRef = useRef<HTMLDivElement | null>(null);
  const studioRootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const imageObjRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isDrawingRef = useRef(false);

  const canDisplayCapture =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function');

  const showToast = useCallback((msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage((curr) => (curr === msg ? null : curr)), 3200);
  }, []);

  const stopLiveStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsLiveFrozen(false);
    setFrozenFrameUrl(null);
  }, []);

  // Cleanup media stream on unmount
  useEffect(() => {
    return () => {
      stopLiveStream();
    };
  }, [stopLiveStream]);

  // Fit stage dimensions cleanly to available container preserving source aspect ratio
  const updateStageSize = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const availW = Math.max(240, rect.width - 16);
    const availH = Math.max(220, rect.height - 16);
    const ratio = sourceSize.w / Math.max(1, sourceSize.h);

    let fitW = availW;
    let fitH = fitW / ratio;
    if (fitH > availH) {
      fitH = availH;
      fitW = fitH * ratio;
    }
    setStageBox({
      w: Math.max(200, Math.floor(fitW)),
      h: Math.max(160, Math.floor(fitH)),
    });
  }, [sourceSize]);

  useEffect(() => {
    updateStageSize();
    const obs = new ResizeObserver(() => updateStageSize());
    if (containerRef.current) obs.observe(containerRef.current);
    window.addEventListener('resize', updateStageSize);
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', updateStageSize);
    };
  }, [updateStageSize]);

  // Redraw canvas whenever annotations or stageBox change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(stageBox.w * dpr);
    canvas.height = Math.floor(stageBox.h * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderAllAnnotations(ctx, items, stageBox.w, stageBox.h, draftItem);
  }, [items, draftItem, stageBox]);

  // Load uploaded or pasted image file
  const loadImageFromFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) {
        setErrorMessage('Selecione ou cole um arquivo de imagem válido (PNG, JPG, WebP).');
        return;
      }
      setErrorMessage(null);
      stopLiveStream();
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : null;
        if (!result) return;
        const img = new Image();
        img.onload = () => {
          imageObjRef.current = img;
          setSourceSize({ w: img.naturalWidth || 1600, h: img.naturalHeight || 900 });
          setImageSrc(result);
          setSourceMode('image');
          showToast('Captura carregada! Já pode rabiscar por cima.');
        };
        img.src = result;
      };
      reader.readAsDataURL(file);
    },
    [stopLiveStream, showToast]
  );

  // Global Ctrl+V paste screenshot listener
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const clipboardItems = e.clipboardData?.items;
      if (!clipboardItems) return;
      for (const item of Array.from(clipboardItems)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            loadImageFromFile(file);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [loadImageFromFile]);

  // Undo / Redo keyboard shortcuts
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pendingText) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingText, handleUndo, handleRedo]);

  // Start Live Window / Screen Capture
  const handleStartLiveCapture = async () => {
    if (!canDisplayCapture) {
      setErrorMessage(
        'Seu navegador atual (comum em celulares) bloqueia espelhar janelas externas. Use "Enviar Print" para desenhar em capturas de tela!'
      );
      return;
    }
    setErrorMessage(null);
    stopLiveStream();

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 60 },
        },
        audio: false,
      });

      streamRef.current = stream;
      setSourceMode('live');
      setImageSrc(null);
      setIsLiveFrozen(false);
      setFrozenFrameUrl(null);

      // Attach stream once video element is mounted
      requestAnimationFrame(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        video.onloadedmetadata = () => {
          const vw = video.videoWidth || 1920;
          const vh = video.videoHeight || 1080;
          setSourceSize({ w: vw, h: vh });
          video.play().catch(() => {});
        };
      });

      // Handle user stopping screen share from browser native bar
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.addEventListener('ended', () => {
          stopLiveStream();
          setSourceMode('board');
          showToast('Espelhamento encerrado.');
        });
      }

      showToast('Janela espelhada ao vivo! Rabisque em tempo real por cima.');
    } catch (err: any) {
      if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
        setErrorMessage('Não foi possível iniciar o espelhamento da janela.');
      }
    }
  };

  // Freeze / Unfreeze live video frame for precise drawing
  const handleToggleFreezeLive = () => {
    if (sourceMode !== 'live') return;
    if (isLiveFrozen) {
      setIsLiveFrozen(false);
      setFrozenFrameUrl(null);
      videoRef.current?.play().catch(() => {});
      showToast('Espelhamento ao vivo retomado.');
      return;
    }

    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const temp = document.createElement('canvas');
    temp.width = video.videoWidth;
    temp.height = video.videoHeight;
    const ctx = temp.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, temp.width, temp.height);
      const dataUrl = temp.toDataURL('image/png');
      const img = new Image();
      img.onload = () => {
        imageObjRef.current = img;
      };
      img.src = dataUrl;
      setFrozenFrameUrl(dataUrl);
      setIsLiveFrozen(true);
      showToast('Frame congelado para anotação precisa!');
    }
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement && studioRootRef.current?.requestFullscreen) {
      studioRootRef.current.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {
        setIsFullscreen((f) => !f);
      });
    } else if (document.fullscreenElement) {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {
        setIsFullscreen(false);
      });
    } else {
      setIsFullscreen((f) => !f);
    }
  };

  // Pointer drawing handlers
  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): NormalizedPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = getNormalizedPoint(e);

    if (tool === 'text') {
      setPendingText({
        pt,
        xPx: Math.min(Math.max(8, e.clientX - rect.left), rect.width - 210),
        yPx: Math.min(Math.max(8, e.clientY - rect.top), rect.height - 56),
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
      id: `studio-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tool,
      color,
      size,
      points: [pt],
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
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

  // Build full-resolution composite canvas for download or clipboard copy
  const buildCompositeCanvas = (): HTMLCanvasElement => {
    const out = document.createElement('canvas');
    let outW = sourceSize.w;
    let outH = sourceSize.h;

    if (sourceMode === 'live' && !isLiveFrozen && videoRef.current?.videoWidth) {
      outW = videoRef.current.videoWidth;
      outH = videoRef.current.videoHeight;
    } else if (
      (sourceMode === 'image' || (sourceMode === 'live' && isLiveFrozen)) &&
      imageObjRef.current?.naturalWidth
    ) {
      outW = imageObjRef.current.naturalWidth;
      outH = imageObjRef.current.naturalHeight;
    }

    out.width = outW;
    out.height = outH;
    const ctx = out.getContext('2d');
    if (!ctx) return out;

    if (sourceMode === 'live' && !isLiveFrozen && videoRef.current) {
      ctx.drawImage(videoRef.current, 0, 0, outW, outH);
    } else if (
      (sourceMode === 'image' || (sourceMode === 'live' && isLiveFrozen)) &&
      imageObjRef.current
    ) {
      ctx.drawImage(imageObjRef.current, 0, 0, outW, outH);
    } else {
      ctx.fillStyle = '#0c0c0e';
      ctx.fillRect(0, 0, outW, outH);
      if (showGrid) {
        ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx.lineWidth = 1;
        const step = 48;
        for (let x = step; x < outW; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, outH);
          ctx.stroke();
        }
        for (let y = step; y < outH; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(outW, y);
          ctx.stroke();
        }
      }
    }

    renderAllAnnotations(ctx, items, outW, outH);
    return out;
  };

  const handleExportPng = async () => {
    const composite = buildCompositeCanvas();
    await downloadCanvasBlob(composite, `anotacao-tatica-${Date.now()}`);
    showToast('Imagem PNG salva com sucesso!');
  };

  const handleCopyPngToClipboard = async () => {
    try {
      const composite = buildCompositeCanvas();
      const blob = await new Promise<Blob | null>((resolve) =>
        composite.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob || !navigator.clipboard?.write) {
        showToast('Seu navegador não suporta copiar imagem. Use "Salvar PNG".');
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      showToast('Print anotado copiado! Cole com Ctrl+V no Discord ou WhatsApp.');
    } catch {
      showToast('Não foi possível copiar automaticamente. Use "Salvar PNG".');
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

  return (
    <div
      ref={studioRootRef}
      className={`flex flex-col bg-graphite-900 text-white ${
        isFullscreen ? 'fixed inset-0 z-[110] h-screen w-screen' : 'flex-1 h-full min-h-[calc(100vh-64px)]'
      }`}
    >
      {/* Hidden File Picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) loadImageFromFile(file);
          e.target.value = '';
        }}
      />

      {/* TOP STUDIO TOOLBAR */}
      <div className="bg-graphite-800 border-b border-white/10 px-3 sm:px-5 py-2.5 flex flex-col gap-2.5 shrink-0">
        {/* Row 1: Title + Source Inputs + Save/Share */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-loud-500/15 border border-loud-500/40 flex items-center justify-center text-loud-500 shrink-0">
              <Layers size={18} />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-display font-black uppercase tracking-tight text-white truncate">
                Anotar Tela, Janela &amp; Print
              </h1>
              <p className="text-[10.5px] text-premium-muted hidden sm:block">
                Espelhe uma janela ao vivo ou cole um print (<kbd className="bg-white/10 px-1 rounded text-white">Ctrl+V</kbd>) para rabiscar em tempo real
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {/* Mirror Window / Screen (Desktop Live) */}
            <button
              onClick={handleStartLiveCapture}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider border transition-all cursor-pointer whitespace-nowrap ${
                sourceMode === 'live'
                  ? 'bg-red-600 text-white border-red-400 shadow-[0_0_15px_rgba(220,38,38,0.4)]'
                  : 'bg-graphite-900 hover:bg-graphite-700 text-loud-400 border-loud-500/40'
              }`}
              title="Escolher uma janela ou tela do PC para espelhar e rabiscar em tempo real"
            >
              <MonitorUp size={14} />
              <span>{sourceMode === 'live' ? 'Trocar Janela' : 'Espelhar Janela'}</span>
            </button>

            {sourceMode === 'live' && (
              <>
                <button
                  onClick={handleToggleFreezeLive}
                  className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-black uppercase border cursor-pointer whitespace-nowrap ${
                    isLiveFrozen
                      ? 'bg-amber-500 text-black border-amber-400'
                      : 'bg-graphite-900 text-amber-400 border-amber-500/40 hover:bg-amber-500/15'
                  }`}
                  title={isLiveFrozen ? 'Retomar vídeo ao vivo' : 'Congelar frame atual para desenhar com calma'}
                >
                  {isLiveFrozen ? <Play size={13} /> : <Pause size={13} />}
                  <span>{isLiveFrozen ? 'Ao Vivo' : 'Congelar'}</span>
                </button>
                <button
                  onClick={() => {
                    stopLiveStream();
                    setSourceMode('board');
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-black uppercase bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25 cursor-pointer whitespace-nowrap"
                  title="Encerrar espelhamento"
                >
                  <StopCircle size={13} />
                  <span>Parar</span>
                </button>
              </>
            )}

            {/* Upload / Paste Print */}
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider bg-graphite-900 hover:bg-graphite-700 text-white border border-white/15 cursor-pointer whitespace-nowrap"
              title="Enviar captura de tela / imagem"
            >
              <ImagePlus size={14} className="text-loud-500" />
              <span>Enviar Print</span>
            </button>

            <button
              onClick={() => {
                stopLiveStream();
                setImageSrc(null);
                setSourceSize({ w: 1600, h: 900 });
                setSourceMode('board');
              }}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-black uppercase border cursor-pointer whitespace-nowrap ${
                sourceMode === 'board'
                  ? 'bg-graphite-700 text-white border-white/25'
                  : 'bg-graphite-900 text-premium-muted border-white/10 hover:text-white'
              }`}
              title="Usar lousa limpa"
            >
              <Grid3X3 size={13} />
              <span className="hidden sm:inline">Lousa</span>
            </button>

            <button
              onClick={handleCopyPngToClipboard}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-black uppercase bg-graphite-900 hover:bg-graphite-700 text-white border border-white/15 cursor-pointer whitespace-nowrap"
              title="Copiar imagem anotada para a área de transferência"
            >
              <Copy size={13} />
              <span>Copiar</span>
            </button>

            <button
              onClick={handleExportPng}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider bg-loud-500 hover:bg-loud-400 text-black shadow-[0_0_15px_rgba(58,255,0,0.25)] cursor-pointer whitespace-nowrap"
              title="Baixar imagem final com todas as anotações"
            >
              <Download size={14} />
              <span>Salvar PNG</span>
            </button>

            <button
              onClick={handleToggleFullscreen}
              className="p-1.5 rounded-xl bg-graphite-900 hover:bg-graphite-700 text-premium-muted hover:text-white border border-white/10 cursor-pointer"
              title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            >
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
          </div>
        </div>

        {/* Row 2: Drawing Tools + Colors + Sizes + Undo/Clear */}
        <div className="flex items-center justify-between gap-2 overflow-x-auto custom-scrollbar pb-0.5">
          <div className="flex items-center gap-1.5 shrink-0">
            {tools.map((t) => (
              <button
                key={t.id}
                onClick={() => setTool(t.id)}
                title={t.label}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                  tool === t.id
                    ? 'bg-loud-500 text-black font-black shadow'
                    : 'bg-graphite-900 text-premium-muted hover:text-white border border-white/5'
                }`}
              >
                {t.icon}
                <span className="hidden md:inline">{t.label}</span>
              </button>
            ))}

            <div className="w-px h-5 bg-white/10 mx-1" />

            {ANNOTATION_COLORS.map((c) => (
              <button
                key={c.value}
                onClick={() => setColor(c.value)}
                title={c.name}
                style={{ backgroundColor: c.value }}
                className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 transition-transform cursor-pointer shrink-0 ${
                  color === c.value ? 'border-white scale-115 shadow-[0_0_8px_rgba(255,255,255,0.6)]' : 'border-black/60 opacity-80 hover:opacity-100'
                }`}
              />
            ))}

            <div className="w-px h-5 bg-white/10 mx-1" />

            {STROKE_SIZES.map((s) => (
              <button
                key={s.value}
                onClick={() => setSize(s.value)}
                className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase border cursor-pointer shrink-0 ${
                  size === s.value
                    ? 'bg-loud-500/20 text-loud-400 border-loud-500/50'
                    : 'bg-graphite-900 text-premium-muted border-white/5 hover:text-white'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {sourceMode === 'board' && (
              <button
                onClick={() => setShowGrid((g) => !g)}
                className={`px-2 py-1.5 rounded-xl text-[10px] font-bold uppercase border cursor-pointer ${
                  showGrid
                    ? 'bg-white/10 text-white border-white/20'
                    : 'bg-graphite-900 text-premium-muted border-white/5'
                }`}
                title="Mostrar/ocultar grade"
              >
                Grade
              </button>
            )}
            <button
              onClick={handleUndo}
              disabled={!items.length}
              title="Desfazer (Ctrl+Z)"
              className="p-1.5 rounded-xl bg-graphite-900 text-white/80 hover:text-white disabled:opacity-30 border border-white/10 cursor-pointer"
            >
              <Undo2 size={15} />
            </button>
            <button
              onClick={handleRedo}
              disabled={!redoStack.length}
              title="Refazer (Ctrl+Y)"
              className="p-1.5 rounded-xl bg-graphite-900 text-white/80 hover:text-white disabled:opacity-30 border border-white/10 cursor-pointer"
            >
              <Redo2 size={15} />
            </button>
            <button
              onClick={() => {
                setItems([]);
                setRedoStack([]);
                setDraftItem(null);
              }}
              disabled={!items.length}
              title="Limpar todos os desenhos"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-graphite-900 text-red-400 hover:bg-red-500/20 disabled:opacity-30 border border-white/10 text-[10.5px] font-black uppercase cursor-pointer"
            >
              <Trash2 size={14} />
              <span className="hidden sm:inline">Limpar</span>
            </button>
          </div>
        </div>
      </div>

      {/* Notifications */}
      {(statusMessage || errorMessage) && (
        <div className="px-4 py-2 bg-graphite-950 border-b border-white/10 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Info size={14} className={errorMessage ? 'text-red-400' : 'text-loud-500'} />
            <span className={errorMessage ? 'text-red-300 font-bold' : 'text-loud-400 font-bold'}>
              {errorMessage || statusMessage}
            </span>
          </div>
          <button
            onClick={() => {
              setStatusMessage(null);
              setErrorMessage(null);
            }}
            className="text-white/50 hover:text-white cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* MAIN INTERACTIVE CANVAS STAGE */}
      <div
        ref={containerRef}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFile(true);
        }}
        onDragLeave={() => setIsDraggingFile(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingFile(false);
          const file = e.dataTransfer.files?.[0];
          if (file) loadImageFromFile(file);
        }}
        className={`flex-1 relative flex items-center justify-center overflow-hidden bg-[#070709] p-2 transition-colors ${
          isDraggingFile ? 'ring-2 ring-inset ring-loud-500 bg-loud-500/5' : ''
        }`}
      >
        {/* Fitted Stage Box matching exact source aspect ratio */}
        <div
          style={{ width: stageBox.w, height: stageBox.h }}
          className="relative rounded-xl overflow-hidden border border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.85)] bg-[#0c0c0e]"
        >
          {/* Background Layer: Grid (Board Mode) */}
          {sourceMode === 'board' && showGrid && (
            <div
              className="absolute inset-0 pointer-events-none opacity-25"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)',
                backgroundSize: '36px 36px',
              }}
            />
          )}

          {/* Background Layer: Empty Board Hint (only before drawing anything) */}
          {sourceMode === 'board' && items.length === 0 && !draftItem && (
            <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center p-6 text-center select-none opacity-75">
              <div className="flex flex-wrap items-center justify-center gap-3 mb-3">
                {canDisplayCapture && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-loud-500/10 border border-loud-500/30 text-loud-400 text-xs font-bold">
                    <MonitorUp size={14} /> Espelhar Janela ao Vivo
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-bold">
                  <ClipboardPaste size={14} className="text-loud-500" /> Ctrl+V para Colar Print
                </span>
              </div>
              <p className="text-xs text-premium-muted max-w-md">
                Rabisque livremente aqui, arraste uma imagem, cole uma captura de tela ou clique em <strong>Espelhar Janela</strong> para desenhar ao vivo por cima de outra janela.
              </p>
            </div>
          )}

          {/* Background Layer: Live Stream Video */}
          {sourceMode === 'live' && (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-contain pointer-events-none ${
                isLiveFrozen ? 'opacity-0' : 'opacity-100'
              }`}
            />
          )}

          {/* Background Layer: Frozen Live Frame or Uploaded/Pasted Image */}
          {((sourceMode === 'image' && imageSrc) || (sourceMode === 'live' && isLiveFrozen && frozenFrameUrl)) && (
            <img
              src={sourceMode === 'live' ? frozenFrameUrl! : imageSrc!}
              alt="Captura para anotação"
              className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
            />
          )}

          {/* Live Badge Indicator */}
          {sourceMode === 'live' && (
            <div className="absolute top-3 left-3 z-10 pointer-events-none flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 border border-white/15 text-[10px] font-black uppercase tracking-wider">
              <span className={`w-2 h-2 rounded-full ${isLiveFrozen ? 'bg-amber-400' : 'bg-red-500 animate-pulse'}`} />
              <span className="text-white">{isLiveFrozen ? 'Frame Congelado' : 'Ao Vivo'}</span>
            </div>
          )}

          {/* Foreground Drawing Canvas */}
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ touchAction: 'none' }}
            className={`absolute inset-0 w-full h-full z-20 ${
              tool === 'text'
                ? 'cursor-text'
                : tool === 'eraser'
                ? 'cursor-cell'
                : 'cursor-crosshair'
            }`}
          />

          {/* Inline Text Input Box */}
          {pendingText && (
            <div
              style={{ left: pendingText.xPx, top: pendingText.yPx }}
              className="absolute z-30 bg-graphite-900 border-2 border-loud-500 rounded-2xl p-2 shadow-2xl flex items-center gap-1.5"
            >
              <input
                type="text"
                value={pendingText.value}
                onChange={(e) => setPendingText({ ...pendingText, value: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitText();
                  if (e.key === 'Escape') setPendingText(null);
                }}
                placeholder="Digite a anotação..."
                autoFocus
                className="bg-graphite-950 border border-white/15 rounded-xl px-2.5 py-1 text-xs font-bold text-white outline-none focus:border-loud-500 w-40"
              />
              <button
                onClick={commitText}
                className="p-1.5 bg-loud-500 text-black rounded-lg hover:bg-loud-400 cursor-pointer"
                title="Confirmar"
              >
                <Check size={14} />
              </button>
              <button
                onClick={() => setPendingText(null)}
                className="p-1.5 bg-graphite-800 text-white/70 hover:text-white rounded-lg cursor-pointer"
                title="Cancelar"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ScreenAnnotationStudio;
