import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Minus, Plus } from 'lucide-react';
import { modShortcut, SelectionToolbar } from './SelectionToolbar';
import { getDocument, GlobalWorkerOptions, TextLayer, } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
GlobalWorkerOptions.workerSrc = workerUrl;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;
const MAX_PDF_CHAT_CHARS = 80000;
function cleanPdfText(raw) {
    return raw
        .replace(/\u00a0/g, ' ')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}
async function readPageText(pdf, pageNumber) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    let raw = '';
    for (const item of content.items) {
        if (!('str' in item) || typeof item.str !== 'string')
            continue;
        raw += item.str;
        raw += 'hasEOL' in item && item.hasEOL ? '\n' : ' ';
    }
    return cleanPdfText(raw);
}
function pdfScopeHeader(name, scope, pageNumber, pageCount, truncated) {
    if (scope === 'page')
        return `From ${name}, page ${pageNumber} of ${pageCount}:`;
    if (truncated)
        return `From ${name}, excerpt of ${pageCount} pages:`;
    return `From ${name}, all ${pageCount} pages:`;
}
async function readPdfForChat(pdf, name, scope, pageNumber) {
    const pageCount = pdf.numPages;
    const page = Math.min(Math.max(pageNumber, 1), pageCount);
    if (scope === 'page') {
        const body = await readPageText(pdf, page);
        return {
            scope,
            pageNumber: page,
            pageCount,
            truncated: false,
            text: `${pdfScopeHeader(name, scope, page, pageCount, false)}\n\n${body || '(No selectable text on this page.)'}`,
        };
    }
    const blocks = [];
    let used = 0;
    let truncated = false;
    for (let number = 1; number <= pageCount; number += 1) {
        const body = (await readPageText(pdf, number)) || '(No selectable text on this page.)';
        const block = `[page ${number}]\n${body}`;
        const separator = blocks.length > 0 ? 2 : 0;
        if (used + separator + block.length > MAX_PDF_CHAT_CHARS) {
            truncated = true;
            const room = MAX_PDF_CHAT_CHARS - used - separator;
            if (room > 400)
                blocks.push(block.slice(0, room).trimEnd());
            break;
        }
        blocks.push(block);
        used += separator + block.length;
    }
    if (blocks.length < pageCount)
        truncated = true;
    let body = blocks.join('\n\n');
    if (!body)
        body = '(This PDF has no selectable text.)';
    if (truncated)
        body += '\n\n[The rest of the PDF was omitted because it is too long.]';
    return {
        scope,
        pageNumber: page,
        pageCount,
        truncated,
        text: `${pdfScopeHeader(name, scope, page, pageCount, truncated)}\n\n${body}`,
    };
}
function scrollAnchor(scroller) {
    const pages = scroller.querySelectorAll('[data-pdf-page]');
    if (pages.length === 0)
        return null;
    const scrollTop = scroller.scrollTop;
    let pageEl = pages[0];
    pages.forEach((el) => {
        if (el.offsetTop <= scrollTop + 1)
            pageEl = el;
    });
    const height = pageEl.offsetHeight || 1;
    return {
        page: Number(pageEl.dataset.pdfPage) || 1,
        ratio: Math.min(1, Math.max(0, (scrollTop - pageEl.offsetTop) / height)),
    };
}
function restoreScrollAnchor(scroller, anchor) {
    const pageEl = scroller.querySelector(`[data-pdf-page="${anchor.page}"]`);
    if (!pageEl)
        return;
    const top = pageEl.offsetTop + anchor.ratio * pageEl.offsetHeight;
    if (Math.abs(scroller.scrollTop - top) < 1)
        return;
    scroller.scrollTop = top;
}
function typingOutside(root) {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !root || root.contains(active))
        return false;
    return (active instanceof HTMLTextAreaElement ||
        active instanceof HTMLInputElement ||
        active.isContentEditable);
}
function sendShortcutLabel() {
    return modShortcut('L');
}
function cleanSelection(raw) {
    return raw
        .replace(/\u00a0/g, ' ')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
}
function selectionTarget(root) {
    if (!root)
        return null;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || selection.rangeCount === 0)
        return null;
    const anchor = selection.anchorNode;
    const focus = selection.focusNode;
    if (!anchor || !focus || !root.contains(anchor) || !root.contains(focus))
        return null;
    const anchorHost = anchor instanceof Element ? anchor : anchor.parentElement;
    const focusHost = focus instanceof Element ? focus : focus.parentElement;
    if (!anchorHost?.closest('.textLayer') || !focusHost?.closest('.textLayer'))
        return null;
    const text = cleanSelection(selection.toString());
    if (!text)
        return null;
    const range = selection.getRangeAt(0);
    const rects = range.getClientRects();
    let rect = null;
    for (let index = 0; index < rects.length; index += 1) {
        const candidate = rects.item(index);
        if (candidate && (candidate.width > 0 || candidate.height > 0)) {
            rect = candidate;
            break;
        }
    }
    const bounds = range.getBoundingClientRect();
    if (!rect) {
        if (bounds.width === 0 && bounds.height === 0)
            return null;
        rect = bounds;
    }
    return { text, rect, bounds };
}
function selectionWithin(root) {
    return selectionTarget(root)?.text ?? '';
}
function rectInScroller(rect, scroller) {
    const bounds = scroller.getBoundingClientRect();
    return (rect.bottom > bounds.top + 2 &&
        rect.top < bounds.bottom - 2 &&
        rect.right > bounds.left &&
        rect.left < bounds.right);
}
function isBenignPdfError(error) {
    return (error instanceof Error &&
        (error.name === 'RenderingCancelledException' || error.name === 'AbortException'));
}
function PdfPageCanvas({ pdf, pageNumber, scale, }) {
    const canvasRef = useRef(null);
    const textRef = useRef(null);
    useEffect(() => {
        const canvas = canvasRef.current;
        const textLayerEl = textRef.current;
        if (!canvas || !textLayerEl)
            return;
        let cancelled = false;
        const taskHolder = { current: null };
        const textHolder = { current: null };
        void (async () => {
            const page = await pdf.getPage(pageNumber);
            if (cancelled)
                return;
            const viewport = page.getViewport({ scale });
            const context = canvas.getContext('2d');
            if (!context)
                return;
            const pixelRatio = window.devicePixelRatio || 1;
            canvas.width = Math.floor(viewport.width * pixelRatio);
            canvas.height = Math.floor(viewport.height * pixelRatio);
            canvas.style.width = `${viewport.width}px`;
            canvas.style.height = `${viewport.height}px`;
            textLayerEl.replaceChildren();
            textLayerEl.style.width = `${viewport.width}px`;
            textLayerEl.style.height = `${viewport.height}px`;
            const task = page.render({
                canvasContext: context,
                viewport,
                transform: pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0],
            });
            taskHolder.current = task;
            try {
                await task.promise;
            }
            catch (error) {
                if (!cancelled && !isBenignPdfError(error))
                    throw error;
                return;
            }
            if (cancelled)
                return;
            const textLayer = new TextLayer({
                textContentSource: page.streamTextContent({
                    includeMarkedContent: true,
                    disableNormalization: true,
                }),
                container: textLayerEl,
                viewport,
            });
            textHolder.current = textLayer;
            await textLayer.render();
        })().catch((error) => {
            if (cancelled || isBenignPdfError(error))
                return;
        });
        return () => {
            cancelled = true;
            taskHolder.current?.cancel();
            textHolder.current?.cancel();
        };
    }, [pdf, pageNumber, scale]);
    return (_jsxs(_Fragment, { children: [_jsx("canvas", { ref: canvasRef }), _jsx("div", { ref: textRef, className: "textLayer" })] }));
}
function PdfPage({ pdf, pageNumber, scale, width, height, scroller, }) {
    const holderRef = useRef(null);
    const [visible, setVisible] = useState(pageNumber <= 2);
    useEffect(() => {
        const el = holderRef.current;
        if (!el || !scroller)
            return;
        const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { root: scroller, rootMargin: '900px 0px' });
        observer.observe(el);
        return () => observer.disconnect();
    }, [scroller, pageNumber, scale, width, height]);
    return (_jsx("div", { ref: holderRef, "data-pdf-page": pageNumber, className: "pdf-page relative mx-auto bg-white shadow-[0_1px_4px_rgba(0,0,0,0.14)]", style: { width, height, ['--scale-factor']: String(scale) }, children: visible ? _jsx(PdfPageCanvas, { pdf: pdf, pageNumber: pageNumber, scale: scale }) : null }));
}
export function PdfViewer({ file, onSendSelection, onSendPdf, }) {
    const rootRef = useRef(null);
    const addRef = useRef(null);
    const sendRef = useRef(onSendSelection);
    const sendPdfRef = useRef(onSendPdf);
    sendRef.current = onSendSelection;
    sendPdfRef.current = onSendPdf;
    const [scroller, setScroller] = useState(null);
    const [pdf, setPdf] = useState(null);
    const [error, setError] = useState(null);
    const [fitScale, setFitScale] = useState(null);
    const [zoom, setZoom] = useState(1);
    const [pageLayout, setPageLayout] = useState(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [selectable, setSelectable] = useState(null);
    const [menu, setMenu] = useState(null);
    const menuOpenRef = useRef(false);
    menuOpenRef.current = menu != null;
    const selectingRef = useRef(false);
    const [addMenu, setAddMenu] = useState(null);
    const [adding, setAdding] = useState(false);
    const [addError, setAddError] = useState(null);
    const addMenuOpenRef = useRef(false);
    addMenuOpenRef.current = addMenu != null;
    const engagedRef = useRef(false);
    const busyRef = useRef(false);
    const pdfRef = useRef(null);
    pdfRef.current = pdf;
    const pageRef = useRef(currentPage);
    pageRef.current = currentPage;
    const sendScopeRef = useRef(() => { });
    const scrollAnchorRef = useRef(null);
    const shortcut = sendShortcutLabel();
    const scale = fitScale == null ? 0 : fitScale * zoom;
    const sendScope = (scope) => {
        const doc = pdfRef.current;
        if (!doc || busyRef.current)
            return;
        if (scroller) {
            const anchor = scrollAnchor(scroller);
            if (anchor)
                scrollAnchorRef.current = anchor;
        }
        busyRef.current = true;
        setAdding(true);
        setAddError(null);
        setAddMenu(null);
        const pageNumber = pageRef.current;
        const name = file.name;
        void readPdfForChat(doc, name, scope, pageNumber)
            .then((payload) => {
            if (!pdfRef.current)
                return;
            sendPdfRef.current(payload);
        })
            .catch(() => {
            setAddError('Could not read that PDF for chat.');
        })
            .finally(() => {
            busyRef.current = false;
            setAdding(false);
        });
    };
    sendScopeRef.current = sendScope;
    useEffect(() => {
        let cancelled = false;
        let loadingTask = null;
        setPdf(null);
        setError(null);
        setFitScale(null);
        setPageLayout(null);
        setCurrentPage(1);
        setSelectable(null);
        setMenu(null);
        if (!window.daedalus?.readFileBytes) {
            setError('Restart Polymatica AI to open this PDF.');
            return;
        }
        void (async () => {
            try {
                const raw = await window.daedalus.readFileBytes(file.id);
                if (cancelled)
                    return;
                const data = raw instanceof Uint8Array ? new Uint8Array(raw) : new Uint8Array(raw);
                const task = getDocument({ data, useSystemFonts: true });
                loadingTask = task;
                const doc = await task.promise;
                if (cancelled) {
                    await doc.destroy();
                    return;
                }
                setPdf(doc);
            }
            catch (err) {
                if (cancelled)
                    return;
                const name = err instanceof Error ? err.name : '';
                if (name === 'PasswordException') {
                    setError('This PDF is password protected.');
                    return;
                }
                setError(err instanceof Error ? err.message : 'Could not open this PDF.');
            }
        })();
        return () => {
            cancelled = true;
            void loadingTask?.destroy();
        };
    }, [file.id]);
    useEffect(() => {
        if (!pdf || !scroller)
            return;
        let cancelled = false;
        const measure = () => {
            void pdf.getPage(1).then((page) => {
                if (cancelled)
                    return;
                const width = page.getViewport({ scale: 1 }).width || 1;
                const available = Math.max(scroller.clientWidth - 48, 240);
                const next = Math.round((available / width) * 1000) / 1000;
                const anchor = scrollAnchor(scroller);
                if (anchor)
                    scrollAnchorRef.current = anchor;
                setFitScale((prev) => (prev !== null && Math.abs(prev - next) < 0.01 ? prev : next));
            });
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(scroller);
        return () => {
            cancelled = true;
            observer.disconnect();
        };
    }, [pdf, scroller]);
    useEffect(() => {
        if (!pdf || scale <= 0)
            return;
        let cancelled = false;
        void (async () => {
            const next = [];
            for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
                const page = await pdf.getPage(pageNumber);
                if (cancelled)
                    return;
                const viewport = page.getViewport({ scale });
                next.push({ width: viewport.width, height: viewport.height });
            }
            if (!cancelled)
                setPageLayout({ scale, boxes: next });
        })();
        return () => {
            cancelled = true;
        };
    }, [pdf, scale]);
    useEffect(() => {
        if (!pdf)
            return;
        let cancelled = false;
        void (async () => {
            const limit = Math.min(pdf.numPages, 12);
            for (let pageNumber = 1; pageNumber <= limit; pageNumber += 1) {
                const page = await pdf.getPage(pageNumber);
                if (cancelled)
                    return;
                const content = await page.getTextContent();
                if (cancelled)
                    return;
                const found = content.items.some((item) => 'str' in item && item.str.trim().length > 0);
                if (found) {
                    setSelectable(true);
                    return;
                }
            }
            if (!cancelled)
                setSelectable(false);
        })();
        return () => {
            cancelled = true;
        };
    }, [pdf]);
    useEffect(() => {
        if (!scroller)
            return;
        const updatePage = () => {
            const pages = scroller.querySelectorAll('[data-pdf-page]');
            const edge = scroller.scrollTop + 64;
            let page = 1;
            pages.forEach((el) => {
                if (el.offsetTop <= edge)
                    page = Number(el.dataset.pdfPage) || page;
            });
            setCurrentPage(page);
        };
        const onScroll = (event) => {
            if (event.isTrusted) {
                const anchor = scrollAnchor(scroller);
                if (anchor)
                    scrollAnchorRef.current = anchor;
            }
            updatePage();
        };
        updatePage();
        scroller.addEventListener('scroll', onScroll, { passive: true });
        return () => scroller.removeEventListener('scroll', onScroll);
    }, [scroller, pageLayout]);
    useLayoutEffect(() => {
        if (!scroller || !pageLayout)
            return;
        const anchor = scrollAnchorRef.current;
        if (!anchor)
            return;
        restoreScrollAnchor(scroller, anchor);
    }, [scroller, pageLayout]);
    useEffect(() => {
        const onKey = (event) => {
            if (event.repeat || event.shiftKey || event.altKey)
                return;
            if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'l')
                return;
            const text = selectionWithin(rootRef.current);
            if (text) {
                event.preventDefault();
                event.stopPropagation();
                window.getSelection()?.removeAllRanges();
                setMenu(null);
                setAddMenu(null);
                sendRef.current(text);
                return;
            }
            if (!engagedRef.current || typingOutside(rootRef.current) || busyRef.current)
                return;
            event.preventDefault();
            event.stopPropagation();
            sendScopeRef.current('page');
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, []);
    useEffect(() => {
        const root = rootRef.current;
        if (!root)
            return;
        const showFromSelection = () => {
            const hit = selectionTarget(root);
            const next = hit && scroller && rectInScroller(hit.rect, scroller)
                ? {
                    left: Math.round(hit.rect.left),
                    top: Math.round(hit.rect.top),
                    bottom: Math.round(hit.bounds.bottom),
                    text: hit.text,
                }
                : null;
            setMenu((current) => {
                if (!next && !current)
                    return current;
                if (next &&
                    current &&
                    next.left === current.left &&
                    next.top === current.top &&
                    next.bottom === current.bottom &&
                    next.text === current.text) {
                    return current;
                }
                return next;
            });
        };
        const onPointerDown = (event) => {
            const target = event.target;
            if (!(target instanceof Node))
                return;
            const root = rootRef.current;
            engagedRef.current = Boolean(root && root.contains(target));
            const inAddControl = target instanceof Element && Boolean(addRef.current?.contains(target));
            if (addMenuOpenRef.current && !inAddControl)
                setAddMenu(null);
            if (target instanceof Element && target.closest('[data-selection-toolbar]'))
                return;
            const host = target instanceof Element ? target : target.parentElement;
            const inText = Boolean(host?.closest('.textLayer') && root?.contains(host));
            if (inText) {
                selectingRef.current = true;
                setMenu(null);
                return;
            }
            selectingRef.current = false;
            setMenu(null);
        };
        const onPointerUp = () => {
            if (!selectingRef.current)
                return;
            selectingRef.current = false;
            requestAnimationFrame(showFromSelection);
        };
        const onSelectionChange = () => {
            if (selectingRef.current)
                return;
            showFromSelection();
        };
        const onKey = (event) => {
            if (event.key !== 'Escape')
                return;
            if (addMenuOpenRef.current) {
                event.preventDefault();
                event.stopPropagation();
                setAddMenu(null);
                return;
            }
            if (!menuOpenRef.current)
                return;
            event.preventDefault();
            event.stopPropagation();
            window.getSelection()?.removeAllRanges();
            setMenu(null);
        };
        const onScroll = () => {
            if (addMenuOpenRef.current)
                setAddMenu(null);
            if (selectingRef.current)
                return;
            showFromSelection();
        };
        window.addEventListener('pointerdown', onPointerDown, true);
        window.addEventListener('pointerup', onPointerUp, true);
        document.addEventListener('selectionchange', onSelectionChange);
        window.addEventListener('keydown', onKey, true);
        window.addEventListener('resize', onScroll);
        scroller?.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            window.removeEventListener('pointerdown', onPointerDown, true);
            window.removeEventListener('pointerup', onPointerUp, true);
            document.removeEventListener('selectionchange', onSelectionChange);
            window.removeEventListener('keydown', onKey, true);
            window.removeEventListener('resize', onScroll);
            scroller?.removeEventListener('scroll', onScroll);
        };
    }, [scroller]);
    const scrollToPage = (pageNumber) => {
        if (!scroller)
            return;
        const el = scroller.querySelector(`[data-pdf-page="${pageNumber}"]`);
        if (!el)
            return;
        scroller.scrollTo({ top: Math.max(0, el.offsetTop - 16) });
    };
    const pageCount = pdf?.numPages ?? 0;
    return (_jsxs("div", { ref: rootRef, className: "pdf-viewer flex h-full min-h-0 flex-col bg-white select-text", children: [_jsx("div", { className: "border-b border-zinc-200 px-6 py-3", children: _jsx("div", { className: "truncate text-sm font-medium text-zinc-900", children: file.name }) }), _jsxs("div", { className: "flex items-center gap-2 border-b border-zinc-200 px-3 py-1.5", children: [_jsx("button", { type: "button", "aria-label": "Previous page", disabled: currentPage <= 1, onClick: () => scrollToPage(currentPage - 1), className: "flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer disabled:cursor-default", children: _jsx(ChevronUp, { className: "h-4 w-4" }) }), _jsx("div", { className: "min-w-[4.5rem] text-center text-[12px] tabular-nums text-zinc-600", children: pageCount > 0 ? `${currentPage} / ${pageCount}` : '—' }), _jsx("button", { type: "button", "aria-label": "Next page", disabled: pageCount === 0 || currentPage >= pageCount, onClick: () => scrollToPage(currentPage + 1), className: "flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer disabled:cursor-default", children: _jsx(ChevronDown, { className: "h-4 w-4" }) }), _jsx("div", { className: "mx-1 h-4 w-px bg-zinc-200" }), _jsx("button", { type: "button", "aria-label": "Zoom out", disabled: zoom <= MIN_ZOOM, onClick: () => setZoom((value) => Math.max(MIN_ZOOM, Math.round((value - 0.25) * 100) / 100)), className: "flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer disabled:cursor-default", children: _jsx(Minus, { className: "h-3.5 w-3.5" }) }), _jsxs("button", { type: "button", onClick: () => setZoom(1), className: "min-w-[3.25rem] rounded-md px-1.5 py-1 text-center text-[12px] tabular-nums text-zinc-600 hover:bg-zinc-100 cursor-pointer", title: "Fit width", children: [Math.round(zoom * 100), "%"] }), _jsx("button", { type: "button", "aria-label": "Zoom in", disabled: zoom >= MAX_ZOOM, onClick: () => setZoom((value) => Math.min(MAX_ZOOM, Math.round((value + 0.25) * 100) / 100)), className: "flex h-7 w-7 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 cursor-pointer disabled:cursor-default", children: _jsx(Plus, { className: "h-3.5 w-3.5" }) }), _jsxs("div", { ref: addRef, className: "relative z-20 ml-auto shrink-0", children: [_jsxs("div", { className: "flex items-center overflow-hidden rounded-md border border-zinc-200", children: [_jsx("button", { type: "button", disabled: !pdf || adding, onClick: () => sendScope('page'), title: addError
                                            ? addError
                                            : selectable === false
                                                ? `Add page ${currentPage} to chat. This PDF has no selectable text.`
                                                : `Add page ${currentPage} to chat (${shortcut})`, className: "h-7 px-2.5 text-[12px] text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 cursor-pointer disabled:cursor-default", children: adding ? 'Adding…' : 'Add to Chat' }), _jsx("button", { type: "button", "aria-label": "Choose what to add to chat", "aria-haspopup": "menu", "aria-expanded": addMenu != null, disabled: !pdf || adding, onMouseDown: (event) => event.preventDefault(), onClick: () => {
                                            if (addMenu) {
                                                setAddMenu(null);
                                                return;
                                            }
                                            setAddMenu({ selection: selectionWithin(rootRef.current) });
                                        }, className: "flex h-7 w-6 items-center justify-center border-l border-zinc-200 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 cursor-pointer disabled:cursor-default", children: _jsx(ChevronDown, { className: "h-3.5 w-3.5" }) })] }), addMenu && (_jsxs("div", { role: "menu", className: "absolute right-0 top-full z-30 mt-1 w-56 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg", children: [_jsxs("button", { type: "button", role: "menuitem", onClick: () => sendScope('page'), className: "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-zinc-800 hover:bg-zinc-100 cursor-pointer", children: [_jsx("span", { children: "This page" }), _jsx("span", { className: "text-[11px] text-zinc-400", children: addMenu.selection ? currentPage : shortcut })] }), _jsxs("button", { type: "button", role: "menuitem", onClick: () => sendScope('document'), className: "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-zinc-800 hover:bg-zinc-100 cursor-pointer", children: [_jsx("span", { children: "Entire PDF" }), _jsx("span", { className: "text-[11px] text-zinc-400", children: pageCount === 1 ? '1 page' : `${pageCount} pages` })] }), addMenu.selection && (_jsxs("button", { type: "button", role: "menuitem", onClick: () => {
                                            const text = addMenu.selection;
                                            window.getSelection()?.removeAllRanges();
                                            setMenu(null);
                                            setAddMenu(null);
                                            sendRef.current(text);
                                        }, className: "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-zinc-800 hover:bg-zinc-100 cursor-pointer", children: [_jsx("span", { children: "Selection" }), _jsx("span", { className: "text-[11px] text-zinc-400", children: shortcut })] }))] }))] })] }), _jsxs("div", { ref: setScroller, className: "relative min-h-0 flex-1 overflow-auto bg-zinc-100", children: [error && _jsx("p", { className: "px-6 py-8 text-sm text-zinc-500", children: error }), !error && !pdf && _jsx("p", { className: "px-6 py-8 text-sm text-zinc-400", children: "Opening PDF\u2026" }), pdf && pageLayout && pageLayout.boxes.length === pdf.numPages && (_jsx("div", { className: "flex flex-col gap-4 px-6 py-5", children: pageLayout.boxes.map((box, index) => (_jsx(PdfPage, { pdf: pdf, pageNumber: index + 1, scale: pageLayout.scale, width: box.width, height: box.height, scroller: scroller }, `${file.id}-${index + 1}`))) }))] }), menu && (_jsx(SelectionToolbar, { anchor: { left: menu.left, top: menu.top, bottom: menu.bottom }, actions: [
                    {
                        label: 'Add to Chat',
                        shortcut,
                        onClick: () => {
                            const text = menu.text;
                            window.getSelection()?.removeAllRanges();
                            setMenu(null);
                            sendRef.current(text);
                        },
                    },
                ] }))] }));
}
