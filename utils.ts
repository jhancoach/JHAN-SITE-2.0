import html2canvas from 'html2canvas';

export const parseCSV = async (url: string): Promise<any[]> => {
  try {
    const response = await fetch(url);
    let text = await response.text();
    
    // Remove BOM (Byte Order Mark) if present (common cause of first header failure)
    text = text.replace(/^\uFEFF/, '');
    
    // Detect delimiter (comma or semicolon) based on first line
    const firstLine = text.split('\n')[0];
    if (!firstLine) return [];
    
    const separator = firstLine.includes(';') ? ';' : ',';
    
    // Regex to split by separator but ignore separator inside quotes
    const splitRegex = new RegExp(`${separator}(?=(?:(?:[^"]*"){2})*[^"]*$)`);

    const rows = text.split('\n').filter(r => r.trim() !== ''); // Remove empty lines
    if (rows.length < 2) return [];

    // Clean headers: remove quotes, extra spaces, and invisible chars
    const headers = rows[0].split(splitRegex).map(h => 
        h.trim().replace(/^"|"$/g, '').replace(/""/g, '"').trim()
    );
    
    return rows.slice(1).map(row => {
      const cells = row.split(splitRegex);
      const obj: any = {};
      
      headers.forEach((header, index) => {
        if (cells[index] !== undefined) {
           // Clean quotes and whitespace from values
           obj[header] = cells[index].trim().replace(/^"|"$/g, '').replace(/""/g, '"');
        }
      });
      return obj;
    });
  } catch (error) {
    console.error("Error parsing CSV:", error);
    return [];
  }
};

const fetchImageAsDataUrl = async (url: string, timeoutMs = 4000): Promise<string | null> => {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, {
      mode: 'cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

const preloadImagesAsDataUrls = async (rootEl: HTMLElement): Promise<Map<string, string>> => {
  const map = new Map<string, string>();
  const imgs = Array.from(rootEl.querySelectorAll('img'));
  const externalUrls = Array.from(
    new Set(
      imgs
        .map((img) => img.getAttribute('src') || img.src || '')
        .filter((src) => src && src.startsWith('http') && !src.startsWith(window.location.origin))
    )
  );

  await Promise.allSettled(
    externalUrls.map(async (url) => {
      const dataUrl = await fetchImageAsDataUrl(url);
      if (dataUrl) {
        map.set(url, dataUrl);
      }
    })
  );

  return map;
};

const prepareClonedExportDom = (
  clonedDoc: Document,
  elementId: string,
  imageDataMap: Map<string, string>
) => {
  const clonedEl = clonedDoc.getElementById(elementId);
  if (!clonedEl) return;

  // Force crisp 1440px desktop presentation regardless of mobile viewport
  clonedEl.style.width = '1440px';
  clonedEl.style.maxWidth = '1440px';
  clonedEl.style.minWidth = '1440px';
  clonedEl.style.margin = '0';
  clonedEl.style.boxSizing = 'border-box';
  clonedEl.style.padding = '32px';
  clonedEl.style.borderRadius = '28px';
  clonedEl.style.backgroundColor = '#0c0c0e';
  clonedEl.style.border = '2px solid rgba(58, 255, 0, 0.25)';

  // Strip backdrop-blur filters across cloned tree (html2canvas artifacts)
  clonedEl.querySelectorAll<HTMLElement>('*').forEach((node) => {
    node.style.backdropFilter = 'none';
    (node.style as any).webkitBackdropFilter = 'none';
  });

  // Hide editing buttons, file inputs, and mobile/edit-only controls
  clonedEl
    .querySelectorAll<HTMLElement>('button, input[type="file"], .export-hide')
    .forEach((el) => {
      el.style.display = 'none';
    });

  // Show export-only elements if present
  clonedEl.querySelectorAll<HTMLElement>('.export-only').forEach((el) => {
    el.style.display = 'flex';
  });

  // Replace <input type="text"> with crisp static text blocks so html2canvas never slices letters
  const inputs = Array.from(clonedEl.querySelectorAll<HTMLInputElement>('input[type="text"]'));
  inputs.forEach((input) => {
    const replacement = clonedDoc.createElement('div');
    const textVal = (input.value || input.placeholder || '').trim();
    replacement.textContent = textVal;
    const cs = clonedDoc.defaultView?.getComputedStyle(input);
    replacement.className = input.className;
    replacement.style.border = 'none';
    replacement.style.backgroundColor = 'transparent';
    replacement.style.outline = 'none';
    replacement.style.overflow = 'visible';
    replacement.style.whiteSpace = 'nowrap';
    replacement.style.fontStyle = 'normal';
    replacement.style.lineHeight = '1.3';
    replacement.style.padding = '2px 6px 4px 0';
    replacement.style.height = 'auto';
    replacement.style.minHeight = 'unset';
    if (cs) {
      replacement.style.color = cs.color || '#ffffff';
      replacement.style.fontSize = cs.fontSize;
      replacement.style.fontWeight = cs.fontWeight;
      replacement.style.fontFamily = cs.fontFamily;
      replacement.style.letterSpacing = cs.letterSpacing;
      replacement.style.textTransform = cs.textTransform;
    }
    input.parentNode?.replaceChild(replacement, input);
  });

  // Replace <select> with crisp static text so role/value never clips
  const selects = Array.from(clonedEl.querySelectorAll<HTMLSelectElement>('select'));
  selects.forEach((select) => {
    const replacement = clonedDoc.createElement('div');
    const selectedText =
      select.options[select.selectedIndex]?.text || select.value || '';
    replacement.textContent = selectedText;
    const cs = clonedDoc.defaultView?.getComputedStyle(select);
    replacement.className = select.className;
    replacement.style.border = 'none';
    replacement.style.backgroundColor = 'transparent';
    replacement.style.overflow = 'visible';
    replacement.style.fontStyle = 'normal';
    replacement.style.lineHeight = '1.35';
    replacement.style.padding = '2px 0';
    if (cs) {
      replacement.style.color = cs.color || '#3AFF00';
      replacement.style.fontSize = cs.fontSize;
      replacement.style.fontWeight = cs.fontWeight;
      replacement.style.fontFamily = cs.fontFamily;
      replacement.style.letterSpacing = cs.letterSpacing;
      replacement.style.textTransform = cs.textTransform;
    }
    select.parentNode?.replaceChild(replacement, select);
  });

  // Prevent name bars from slicing uppercase/italic glyphs
  clonedEl.querySelectorAll<HTMLElement>('.export-name-text').forEach((el) => {
    el.style.fontStyle = 'normal';
    el.style.lineHeight = '1.25';
    el.style.overflow = 'hidden';
    el.style.textOverflow = 'ellipsis';
    el.style.paddingTop = '1px';
    el.style.paddingBottom = '2px';
  });

  // Force desktop team header layout
  clonedEl.querySelectorAll<HTMLElement>('.team-header-row').forEach((el) => {
    el.style.display = 'flex';
    el.style.flexDirection = 'row';
    el.style.alignItems = 'center';
    el.style.justifyContent = 'space-between';
    el.style.gap = '20px';
  });

  // Force 4-column desktop player cards grid
  clonedEl.querySelectorAll<HTMLElement>('.players-cards-grid').forEach((grid) => {
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = 'repeat(4, minmax(0, 1fr))';
    grid.style.gap = '18px';
    grid.style.width = '100%';
  });

  // Force 4-column alternative skills grid
  clonedEl.querySelectorAll<HTMLElement>('.alt-skills-grid').forEach((grid) => {
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = 'repeat(4, minmax(0, 1fr))';
    grid.style.gap = '16px';
    grid.style.width = '100%';
  });

  // Force desktop list view row & 6-card horizontal strip
  clonedEl.querySelectorAll<HTMLElement>('.list-player-row').forEach((row) => {
    row.style.display = 'flex';
    row.style.flexDirection = 'row';
    row.style.alignItems = 'center';
    row.style.justifyContent = 'space-between';
    row.style.gap = '16px';
  });

  clonedEl.querySelectorAll<HTMLElement>('.list-cards-strip').forEach((strip) => {
    strip.style.maxWidth = '620px';
    strip.style.width = '100%';
  });

  clonedEl.querySelectorAll<HTMLElement>('.list-cards-grid').forEach((grid) => {
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = 'repeat(6, minmax(0, 1fr))';
    grid.style.gap = '8px';
    grid.style.width = '100%';
  });

  clonedEl.querySelectorAll<HTMLElement>('.list-pet-item-slot').forEach((slot) => {
    slot.style.gridColumn = 'span 1 / span 1';
    slot.style.aspectRatio = '3 / 4';
    slot.style.height = 'auto';
    slot.style.maxHeight = '96px';
    slot.style.flexDirection = 'column';
  });

  // Swap preloaded CORS-safe data URLs onto cloned images
  clonedEl.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    const rawSrc = img.getAttribute('src') || img.src || '';
    const dataUrl = imageDataMap.get(rawSrc);
    if (dataUrl) {
      img.src = dataUrl;
    } else if (rawSrc.startsWith('http') && !rawSrc.startsWith(window.location.origin)) {
      img.crossOrigin = 'anonymous';
    }
  });
};

export const downloadDivAsImage = async (elementId: string, fileName: string): Promise<boolean> => {
  const element = document.getElementById(elementId);
  if (!element) return false;

  const html2canvasLib = (window as any).html2canvas || html2canvas;
  if (!html2canvasLib) {
    alert("Biblioteca de captura não encontrada. Por favor, tire um Print (Captura de Tela).");
    return false;
  }

  const imageDataMap = await preloadImagesAsDataUrls(element);
  const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
  const preferredScale = isMobileViewport ? 1.5 : 2;

  const renderCanvas = async (scale: number) => {
    return await html2canvasLib(element, {
      backgroundColor: '#0c0c0e',
      useCORS: true,
      allowTaint: false,
      imageTimeout: 8000,
      scale,
      windowWidth: 1440,
      windowHeight: Math.max(element.scrollHeight + 200, 900),
      logging: false,
      scrollX: 0,
      scrollY: 0,
      onclone: (clonedDoc: Document) => prepareClonedExportDom(clonedDoc, elementId, imageDataMap),
    });
  };

  try {
    const canvas = await renderCanvas(preferredScale);
    await saveCanvas(canvas, fileName);
    return true;
  } catch (err) {
    console.warn("Primary PNG capture failed, retrying at scale 1...", err);
    try {
      const canvas = await renderCanvas(1);
      await saveCanvas(canvas, fileName);
      return true;
    } catch (err2) {
      console.error("Download failed:", err2);
      alert("Não foi possível gerar o PNG automaticamente neste navegador. Ative o 'Modo Print' no topo da equipe para tirar um print limpo da tela.");
      return false;
    }
  }
};

const saveCanvas = (canvas: HTMLCanvasElement, fileName: string): Promise<void> => {
  return new Promise((resolve, reject) => {
    const triggerDownload = (href: string, revokeAfter?: string) => {
      const link = document.createElement('a');
      link.download = `${fileName}.png`;
      link.href = href;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (revokeAfter) {
        setTimeout(() => URL.revokeObjectURL(revokeAfter), 4000);
      }
      resolve();
    };

    try {
      if (canvas.toBlob) {
        canvas.toBlob(
          (blob) => {
            if (blob) {
              const objUrl = URL.createObjectURL(blob);
              triggerDownload(objUrl, objUrl);
            } else {
              try {
                triggerDownload(canvas.toDataURL('image/png'));
              } catch (e) {
                reject(e);
              }
            }
          },
          'image/png'
        );
      } else {
        triggerDownload(canvas.toDataURL('image/png'));
      }
    } catch (err) {
      reject(err);
    }
  });
};

// Robust helper to find value in row
export const findValue = (row: any, searchKeys: string[], isUrl = false): string | undefined => {
    const keys = Object.keys(row);
    
    // 1. Try exact or fuzzy key match
    for (const sKey of searchKeys) {
        // Exact match
        if (row[sKey]) return row[sKey];
        // Case insensitive match on key
        const foundKey = keys.find(k => k.toLowerCase().trim() === sKey.toLowerCase());
        if (foundKey && row[foundKey]) return row[foundKey];
        // Partial match on key (e.g. 'Nome do Personagem' matches 'nome')
        const partialKey = keys.find(k => k.toLowerCase().includes(sKey.toLowerCase()));
        if (partialKey && row[partialKey]) return row[partialKey];
    }
    
    const values = Object.values(row) as string[];

    // 2. URL Fallback: Find first string starting with http
    if (isUrl) {
        const urlValue = values.find(v => typeof v === 'string' && v.trim().startsWith('http'));
        if (urlValue) return urlValue;
    }

    // 3. Name Fallback: Find first non-URL string that looks like a name
    if (!isUrl) {
         // Exclude common description/type keywords if possible, but mainly look for short text
         const nameValue = values.find(v => 
            typeof v === 'string' && 
            !v.trim().startsWith('http') && 
            v.trim().length > 1 && 
            v.trim().length < 40 && // Assume names aren't super long descriptions
            !['ativo', 'passivo', 'active', 'passive'].includes(v.toLowerCase().trim())
         );
         if (nameValue) return nameValue;
    }
    
    return undefined;
};
