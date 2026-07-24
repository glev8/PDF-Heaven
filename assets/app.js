/* ==========================================================================
   PDF Heaven — mobile PDF editor
   100% client-side. PDF.js renders, pdf-lib saves.
   Positions/sizes are stored as FRACTIONS of the page so they survive
   re-renders and map cleanly onto the PDF's real point dimensions.
   ========================================================================== */
'use strict';

const { PDFDocument, rgb, StandardFonts } = PDFLib;
pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/vendor/pdf.worker.min.js';

/* ---------- App state ---------- */
const state = {
  fileName: 'document.pdf',
  srcBytes: null,          // original PDF bytes (Uint8Array)
  pdfDoc: null,            // pdf.js document
  pages: [],               // [{ pageEl, overlayEl, viewport, elements:[], deleted:false }]
  tool: 'select',          // select | text | sign | pages
  selected: null,          // currently selected element object
};

let uid = 0;
const nextId = () => 'e' + (++uid);

/* ---------- DOM refs ---------- */
const $ = (s) => document.querySelector(s);
const landing   = $('#landing');
const topbar    = $('#topbar');
const viewer    = $('#viewer');
const dock      = $('#dock');
const fileInput = $('#fileInput');
const busy      = $('#busy');
const busyMsg   = $('#busyMsg');

/* ---------- Helpers ---------- */
function showBusy(msg){ busyMsg.textContent = msg || 'Working…'; busy.classList.remove('hidden'); }
function hideBusy(){ busy.classList.add('hidden'); }

function hexToRgb(hex){
  const h = hex.replace('#','');
  const n = parseInt(h.length === 3 ? h.split('').map(c=>c+c).join('') : h, 16);
  return rgb(((n>>16)&255)/255, ((n>>8)&255)/255, (n&255)/255);
}

/* ==========================================================================
   Loading a PDF
   ========================================================================== */
$('#pickBtn').addEventListener('click', () => fileInput.click());
$('#newBtn').addEventListener('click', () => fileInput.click());

fileInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  fileInput.value = '';
  try {
    showBusy('Opening PDF…');
    const buf = await file.arrayBuffer();
    state.srcBytes = new Uint8Array(buf);
    state.fileName = file.name || 'document.pdf';
    $('#docTitle').textContent = state.fileName;
    // Reveal the editor BEFORE rendering so the viewer has a real width —
    // rendering a display:none element gives clientWidth 0 and a blank canvas.
    landing.classList.add('hidden');
    topbar.classList.remove('hidden');
    viewer.classList.remove('hidden');
    dock.classList.remove('hidden');
    await renderDocument();
    setTool('select');
  } catch (err) {
    console.error(err);
    alert('Sorry, that PDF could not be opened.\n\n' + err.message);
  } finally {
    hideBusy();
  }
});

async function renderDocument(){
  // Reset
  viewer.innerHTML = '';
  state.pages = [];
  state.selected = null;
  hideTextPanel();

  // pdf.js works on a copy (it can detach the buffer)
  const loadingTask = pdfjsLib.getDocument({ data: state.srcBytes.slice() });
  state.pdfDoc = await loadingTask.promise;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  // Guard against a zero/negative width (e.g. viewer not yet laid out): fall
  // back to the window width, and never let the target drop below 200px.
  const avail = (viewer.clientWidth || window.innerWidth || 390) - 20;
  const targetWidth = Math.max(200, Math.min(avail, 900));

  for (let i = 1; i <= state.pdfDoc.numPages; i++){
    const page = await state.pdfDoc.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const scale = targetWidth / baseVp.width;
    const viewport = page.getViewport({ scale });

    const pageEl = document.createElement('div');
    pageEl.className = 'page';
    pageEl.style.width = viewport.width + 'px';
    pageEl.style.height = viewport.height + 'px';

    const canvas = document.createElement('canvas');
    canvas.className = 'pdfcanvas';
    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const overlay = document.createElement('div');
    overlay.className = 'overlay';

    const num = document.createElement('div');
    num.className = 'page-num';
    num.textContent = i + ' / ' + state.pdfDoc.numPages;

    pageEl.appendChild(canvas);
    pageEl.appendChild(overlay);
    pageEl.appendChild(num);
    viewer.appendChild(pageEl);

    await page.render({ canvasContext: ctx, viewport }).promise;

    const pageState = { pageEl, overlay, viewport, elements: [], deleted: false, srcIndex: i - 1 };
    state.pages.push(pageState);

    // Tap-to-add wiring (text / signature placement)
    overlay.addEventListener('pointerdown', (ev) => onOverlayTap(ev, pageState), { passive: false });
  }
}

/* ==========================================================================
   Tool switching
   ========================================================================== */
document.querySelectorAll('.tool').forEach(btn => {
  btn.addEventListener('click', () => {
    const t = btn.dataset.tool;
    if (t === 'sign')  { openSignModal();  return; }
    if (t === 'pages') { openPagesModal(); return; }
    setTool(t);
  });
});

function setTool(t){
  state.tool = t;
  document.querySelectorAll('.tool').forEach(b =>
    b.classList.toggle('active', b.dataset.tool === t));
  if (t !== 'text' && (!state.selected || state.selected.type !== 'text')) hideTextPanel();
  if (t === 'text') { /* next tap on a page adds text */ }
}

/* Tapping a page overlay while a placement tool is active */
function onOverlayTap(ev, pageState){
  // If we tapped an existing element, its own handler manages selection/drag.
  if (ev.target.closest('.el')) return;

  if (state.tool === 'text'){
    ev.preventDefault();
    const rect = pageState.overlay.getBoundingClientRect();
    const fx = (ev.clientX - rect.left) / rect.width;
    const fy = (ev.clientY - rect.top) / rect.height;
    addTextElement(pageState, fx, fy);
  } else {
    // deselect
    selectElement(null);
  }
}

/* ==========================================================================
   Draggable / resizable elements
   Each element object:
   { id, type:'text'|'sig', page, node,
     fx, fy,                 // top-left as fraction of page
     // text: text, font, bold, color, sizeFrac (font size / page height)
     // sig : dataUrl, wFrac, hFrac }
   ========================================================================== */
function makeDraggable(el){
  const node = el.node;
  let startX, startY, startFx, startFy, startWFrac, startHFrac, startSizeFrac, mode;

  const onMove = (ev) => {
    const rect = el.page.overlay.getBoundingClientRect();
    const dx = (ev.clientX - startX) / rect.width;
    const dy = (ev.clientY - startY) / rect.height;

    if (mode === 'drag'){
      el.fx = clamp(startFx + dx, 0, 0.999);
      el.fy = clamp(startFy + dy, 0, 0.999);
    } else if (mode === 'resize'){
      if (el.type === 'sig'){
        const ratio = startHFrac / startWFrac;
        el.wFrac = clamp(startWFrac + dx, 0.03, 1);
        el.hFrac = el.wFrac * ratio;
      } else { // text: resize == font size
        el.sizeFrac = clamp(startSizeFrac + dy, 0.01, 0.4);
        syncTextPanel();
      }
    }
    layoutElement(el);
  };
  const onUp = (ev) => {
    node.releasePointerCapture?.(ev.pointerId);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
  };

  const begin = (ev, m) => {
    ev.preventDefault();
    ev.stopPropagation();
    selectElement(el);
    mode = m;
    startX = ev.clientX; startY = ev.clientY;
    startFx = el.fx; startFy = el.fy;
    startWFrac = el.wFrac; startHFrac = el.hFrac; startSizeFrac = el.sizeFrac;
    node.setPointerCapture?.(ev.pointerId);
    window.addEventListener('pointermove', onMove, { passive:false });
    window.addEventListener('pointerup', onUp);
  };

  node.addEventListener('pointerdown', (ev) => begin(ev, 'drag'), { passive:false });
  const handle = node.querySelector('.handle');
  if (handle) handle.addEventListener('pointerdown', (ev) => begin(ev, 'resize'), { passive:false });
}

function clamp(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }

/* Position/size an element's DOM node from its fractional model */
function layoutElement(el){
  const rect = el.page.overlay.getBoundingClientRect();
  const node = el.node;
  node.style.left = (el.fx * rect.width) + 'px';
  node.style.top  = (el.fy * rect.height) + 'px';
  if (el.type === 'text'){
    node.style.fontSize = (el.sizeFrac * rect.height) + 'px';
    node.style.fontFamily = fontCss(el.font, el.bold);
    node.style.fontWeight = el.bold ? '700' : '400';
    node.style.color = el.color;
    node.firstChild.textContent = el.text || ' ';
  } else if (el.type === 'sig'){
    node.style.width  = (el.wFrac * rect.width) + 'px';
    node.style.height = (el.hFrac * rect.height) + 'px';
  }
}

function fontCss(font, bold){
  if (font === 'TimesRoman') return 'Georgia, "Times New Roman", serif';
  if (font === 'Courier')    return '"Courier New", monospace';
  return '-apple-system, Helvetica, Arial, sans-serif';
}

function selectElement(el){
  if (state.selected && state.selected.node)
    state.selected.node.classList.remove('selected');
  state.selected = el;
  if (el){
    el.node.classList.add('selected');
    if (el.type === 'text'){ showTextPanel(); syncTextPanel(); }
    else hideTextPanel();
  } else {
    hideTextPanel();
  }
}

/* ==========================================================================
   Text elements
   ========================================================================== */
function addTextElement(pageState, fx, fy){
  const node = document.createElement('div');
  node.className = 'el text';
  const span = document.createElement('span');
  span.textContent = 'Tap to edit';
  node.appendChild(span);
  const handle = document.createElement('div');
  handle.className = 'handle';
  node.appendChild(handle);
  pageState.overlay.appendChild(node);

  const el = {
    id: nextId(), type:'text', page: pageState, node,
    fx, fy, text:'Tap to edit',
    font: $('#txtFont').value || 'Helvetica',
    bold: $('#txtBold').checked,
    color: $('#txtColor').value || '#111111',
    sizeFrac: 0, // set below from slider
  };
  // slider value is in screen px; convert to fraction of page height
  const rect = pageState.overlay.getBoundingClientRect();
  el.sizeFrac = clamp((parseInt($('#txtSize').value,10) || 18) / rect.height, 0.01, 0.4);

  pageState.elements.push(el);
  makeDraggable(el);
  layoutElement(el);
  selectElement(el);
  setTool('text');
  // focus the input so the keyboard pops right up
  const input = $('#txtInput');
  input.value = '';
  setTimeout(() => input.focus(), 50);
}

/* text panel */
const textPanel = $('#textPanel');
function showTextPanel(){ textPanel.classList.remove('hidden'); }
function hideTextPanel(){ textPanel.classList.add('hidden'); }

function syncTextPanel(){
  const el = state.selected;
  if (!el || el.type !== 'text') return;
  $('#txtInput').value = el.text === 'Tap to edit' ? '' : el.text;
  $('#txtFont').value  = el.font;
  $('#txtBold').checked = el.bold;
  $('#txtColor').value = el.color;
  const rect = el.page.overlay.getBoundingClientRect();
  const px = Math.round(el.sizeFrac * rect.height);
  $('#txtSize').value = clamp(px, 8, 72);
  $('#txtSizeVal').textContent = clamp(px, 8, 72);
}

$('#txtInput').addEventListener('input', (e) => {
  if (!state.selected) return;
  state.selected.text = e.target.value || ' ';
  layoutElement(state.selected);
});
$('#txtFont').addEventListener('change', (e) => {
  if (!state.selected) return;
  state.selected.font = e.target.value;
  layoutElement(state.selected);
});
$('#txtBold').addEventListener('change', (e) => {
  if (!state.selected) return;
  state.selected.bold = e.target.checked;
  layoutElement(state.selected);
});
$('#txtColor').addEventListener('input', (e) => {
  if (!state.selected) return;
  state.selected.color = e.target.value;
  layoutElement(state.selected);
});
$('#txtSize').addEventListener('input', (e) => {
  $('#txtSizeVal').textContent = e.target.value;
  if (!state.selected) return;
  const rect = state.selected.page.overlay.getBoundingClientRect();
  state.selected.sizeFrac = clamp(parseInt(e.target.value,10) / rect.height, 0.01, 0.4);
  layoutElement(state.selected);
});
$('#txtDelete').addEventListener('click', () => deleteSelected());

function deleteSelected(){
  const el = state.selected;
  if (!el) return;
  el.node.remove();
  const arr = el.page.elements;
  const idx = arr.indexOf(el);
  if (idx >= 0) arr.splice(idx, 1);
  selectElement(null);
}

/* ==========================================================================
   Signature (brush drawing)
   ========================================================================== */
const signModal = $('#signModal');
const signCanvas = $('#signCanvas');
let signCtx, signDrawing = false, signHasInk = false, signLast = null;

function openSignModal(){
  signModal.classList.remove('hidden');
  // size the canvas to its displayed box, sharp on retina
  requestAnimationFrame(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = signCanvas.clientWidth, h = signCanvas.clientHeight;
    signCanvas.width = Math.floor(w * dpr);
    signCanvas.height = Math.floor(h * dpr);
    signCtx = signCanvas.getContext('2d');
    signCtx.scale(dpr, dpr);
    signCtx.lineCap = 'round';
    signCtx.lineJoin = 'round';
    clearSign();
  });
}
function closeSignModal(){ signModal.classList.add('hidden'); }
function clearSign(){
  if (!signCtx) return;
  signCtx.clearRect(0,0,signCanvas.width,signCanvas.height);
  signHasInk = false;
}

function signPos(ev){
  const r = signCanvas.getBoundingClientRect();
  return { x: ev.clientX - r.left, y: ev.clientY - r.top };
}
signCanvas.addEventListener('pointerdown', (ev) => {
  ev.preventDefault();
  signDrawing = true; signHasInk = true;
  signLast = signPos(ev);
  signCanvas.setPointerCapture?.(ev.pointerId);
});
signCanvas.addEventListener('pointermove', (ev) => {
  if (!signDrawing) return;
  ev.preventDefault();
  const p = signPos(ev);
  signCtx.strokeStyle = $('#signColor').value;
  signCtx.lineWidth = parseInt($('#signSize').value, 10);
  signCtx.beginPath();
  signCtx.moveTo(signLast.x, signLast.y);
  signCtx.lineTo(p.x, p.y);
  signCtx.stroke();
  signLast = p;
});
const endSign = () => { signDrawing = false; };
signCanvas.addEventListener('pointerup', endSign);
signCanvas.addEventListener('pointercancel', endSign);

$('#signSize').addEventListener('input', (e) => $('#signSizeVal').textContent = e.target.value);
$('#signClear').addEventListener('click', clearSign);
$('#signCancel').addEventListener('click', closeSignModal);

$('#signAdd').addEventListener('click', () => {
  if (!signHasInk){ alert('Draw your signature first ✍️'); return; }
  const dataUrl = trimCanvas(signCanvas);
  closeSignModal();
  placeSignature(dataUrl);
});

/* trim transparent margins so the placed signature hugs the ink */
function trimCanvas(canvas){
  const ctx = canvas.getContext('2d');
  const { width:w, height:h } = canvas;
  const data = ctx.getImageData(0,0,w,h).data;
  let top=h, left=w, right=0, bottom=0, found=false;
  for (let y=0;y<h;y++){
    for (let x=0;x<w;x++){
      if (data[(y*w+x)*4+3] > 8){
        found=true;
        if (x<left) left=x; if (x>right) right=x;
        if (y<top) top=y; if (y>bottom) bottom=y;
      }
    }
  }
  if (!found) return canvas.toDataURL('image/png');
  const pad = 6;
  left=Math.max(0,left-pad); top=Math.max(0,top-pad);
  right=Math.min(w-1,right+pad); bottom=Math.min(h-1,bottom+pad);
  const tw=right-left+1, th=bottom-top+1;
  const out=document.createElement('canvas');
  out.width=tw; out.height=th;
  out.getContext('2d').drawImage(canvas,left,top,tw,th,0,0,tw,th);
  return out.toDataURL('image/png');
}

function currentVisiblePage(){
  // choose the page whose center is nearest the viewport center
  const vpMid = viewer.scrollTop + viewer.clientHeight/2;
  let best = state.pages[0], bestD = Infinity;
  for (const p of state.pages){
    const mid = p.pageEl.offsetTop + p.pageEl.offsetHeight/2;
    const d = Math.abs(mid - vpMid);
    if (d < bestD){ bestD = d; best = p; }
  }
  return best;
}

function placeSignature(dataUrl){
  const pageState = currentVisiblePage();
  const img = new Image();
  img.onload = () => {
    const node = document.createElement('div');
    node.className = 'el sig';
    const im = document.createElement('img');
    im.src = dataUrl;
    node.appendChild(im);
    const handle = document.createElement('div');
    handle.className = 'handle';
    node.appendChild(handle);
    pageState.overlay.appendChild(node);

    const rect = pageState.overlay.getBoundingClientRect();
    const wFrac = 0.4;                     // start at 40% of page width
    const hFrac = wFrac * (img.height/img.width) * (rect.width/rect.height);

    const el = {
      id: nextId(), type:'sig', page: pageState, node,
      fx: 0.3, fy: 0.4, dataUrl, wFrac, hFrac,
    };
    pageState.elements.push(el);
    makeDraggable(el);
    layoutElement(el);
    selectElement(el);
    setTool('select');
  };
  img.src = dataUrl;
}

/* ==========================================================================
   Pages manager (delete pages)
   ========================================================================== */
const pagesModal = $('#pagesModal');
let pageMarks = []; // parallel to state.pages: true = removed

async function openPagesModal(){
  const grid = $('#pageGrid');
  grid.innerHTML = '';
  pageMarks = state.pages.map(p => p.deleted);

  state.pages.forEach((p, idx) => {
    const thumb = document.createElement('div');
    thumb.className = 'thumb' + (pageMarks[idx] ? ' removed' : '');
    const img = document.createElement('img');
    // reuse the already-rendered canvas as thumbnail
    img.src = p.pageEl.querySelector('canvas').toDataURL('image/jpeg', 0.5);
    const tnum = document.createElement('div');
    tnum.className = 'tnum'; tnum.textContent = idx + 1;
    const del = document.createElement('button');
    del.className = 'tdel'; del.textContent = pageMarks[idx] ? '↩︎' : '🗑️';
    del.addEventListener('click', () => {
      pageMarks[idx] = !pageMarks[idx];
      thumb.classList.toggle('removed', pageMarks[idx]);
      del.textContent = pageMarks[idx] ? '↩︎' : '🗑️';
    });
    thumb.appendChild(img); thumb.appendChild(tnum); thumb.appendChild(del);
    grid.appendChild(thumb);
  });

  pagesModal.classList.remove('hidden');
}
$('#pagesCancel').addEventListener('click', () => pagesModal.classList.add('hidden'));
$('#pagesApply').addEventListener('click', () => {
  const keep = pageMarks.filter(m => !m).length;
  if (keep === 0){ alert('You must keep at least one page.'); return; }
  state.pages.forEach((p, idx) => {
    p.deleted = pageMarks[idx];
    p.pageEl.style.display = p.deleted ? 'none' : '';
  });
  pagesModal.classList.add('hidden');
  setTool('select');
});

/* ==========================================================================
   Save — bake edits into a real PDF with pdf-lib
   ========================================================================== */
$('#saveBtn').addEventListener('click', savePdf);

async function savePdf(){
  try {
    showBusy('Building your PDF…');
    await new Promise(r => setTimeout(r, 30)); // let spinner paint

    const srcDoc = await PDFDocument.load(state.srcBytes);

    // font cache
    const fontCache = {};
    async function getFont(name, bold){
      const key = name + (bold ? 'B' : '');
      if (fontCache[key]) return fontCache[key];
      let std;
      if (name === 'TimesRoman') std = bold ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman;
      else if (name === 'Courier') std = bold ? StandardFonts.CourierBold : StandardFonts.Courier;
      else std = bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica;
      return (fontCache[key] = await srcDoc.embedFont(std));
    }

    // image cache (dataUrl -> embedded image)
    const imgCache = new Map();
    async function getImage(dataUrl){
      if (imgCache.has(dataUrl)) return imgCache.get(dataUrl);
      const bytes = dataUrlToBytes(dataUrl);
      const img = await srcDoc.embedPng(bytes);
      imgCache.set(dataUrl, img);
      return img;
    }

    // Draw every element onto its source page
    const srcPages = srcDoc.getPages();
    for (const pageState of state.pages){
      const page = srcPages[pageState.srcIndex];
      const { width:pw, height:ph } = page.getSize();

      for (const el of pageState.elements){
        if (el.type === 'text'){
          const txt = (el.text && el.text !== 'Tap to edit') ? el.text : '';
          if (!txt.trim()) continue;
          const font = await getFont(el.font, el.bold);
          const size = el.sizeFrac * ph;
          const x = el.fx * pw;
          // el.fy is the TOP of the text box; baseline sits ~ one ascent below.
          const ascent = size * 0.80;
          const yTop = el.fy * ph;
          const y = ph - yTop - ascent;
          const opts = { x, y, size, font, color: hexToRgb(el.color) };
          try {
            page.drawText(txt, opts);
          } catch (e) {
            // Standard PDF fonts only encode WinAnsi/Latin-1. If the text has
            // characters the font can't render (emoji, non-Latin scripts…),
            // fall back to a sanitised version so one bad char never aborts
            // the whole save.
            page.drawText(sanitizeWinAnsi(txt), opts);
          }
        } else if (el.type === 'sig'){
          const img = await getImage(el.dataUrl);
          const w = el.wFrac * pw;
          const h = el.hFrac * ph;
          const x = el.fx * pw;
          const y = ph - (el.fy * ph) - h;
          page.drawImage(img, { x, y, width:w, height:h });
        }
      }
    }

    // Build the output doc, keeping only non-deleted pages in order
    const keptIndices = state.pages.filter(p => !p.deleted).map(p => p.srcIndex);
    let outBytes;
    if (keptIndices.length === srcPages.length){
      outBytes = await srcDoc.save();
    } else {
      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(srcDoc, keptIndices);
      copied.forEach(pg => outDoc.addPage(pg));
      outBytes = await outDoc.save();
    }

    downloadBytes(outBytes, outName(state.fileName));
  } catch (err){
    console.error(err);
    alert('Could not save the PDF.\n\n' + err.message);
  } finally {
    hideBusy();
  }
}

function outName(name){
  return name.replace(/\.pdf$/i, '') + '-edited.pdf';
}
// Replace characters the standard PDF fonts can't encode (keep basic Latin-1,
// swap smart quotes/dashes for ASCII, drop anything else) so save never fails.
function sanitizeWinAnsi(s){
  return s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x00-\xFF]/g, '?');
}
function dataUrlToBytes(dataUrl){
  const b64 = dataUrl.split(',')[1];
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}
function downloadBytes(bytes, filename){
  const blob = new Blob([bytes], { type:'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ==========================================================================
   Keep element layout correct on rotation / resize
   ========================================================================== */
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    // fractions are resolution-independent, so re-render pages then re-lay elements
    if (!state.srcBytes) return;
    reflow();
  }, 250);
});

async function reflow(){
  // Preserve elements, re-render canvases at new width, re-attach elements.
  const saved = state.pages.map(p => ({ elements:p.elements, deleted:p.deleted }));
  await renderDocument();
  state.pages.forEach((p, i) => {
    const prev = saved[i];
    if (!prev) return;
    p.deleted = prev.deleted;
    p.pageEl.style.display = p.deleted ? 'none' : '';
    prev.elements.forEach(el => {
      el.page = p;             // point element at the freshly-rendered page
      p.overlay.appendChild(el.node);
      p.elements.push(el);
      // Node keeps its original pointer listeners (they read el.page live),
      // so we must NOT re-bind — that would stack duplicate drag handlers.
      layoutElement(el);
    });
  });
}
