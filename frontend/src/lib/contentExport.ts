import { toPng } from "html-to-image";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { Content, ContentSlide, ProjectAsset } from "../api/designer";
import { downloadBlob, downloadDataUrl, renderDocument } from "./designPreview";

const WEBM_EXPORT_FPS = 60;
const WEBM_EXPORT_SCALE = 1;
const DEFAULT_WEBM_EXPORT_SECONDS = 6;

type RuntimeWindow = Window & {
  designerAnimationCanvas?: HTMLCanvasElement;
  designerAnimation?: {
    active?: boolean;
    resize?: (dpr?: number, width?: number, height?: number) => void;
    start?: () => void;
    stopFrame?: () => void;
  };
};

export async function exportContent(content: Content, assets: ProjectAsset[]) {
  if (content.type === "presentation") {
    await exportPresentationPdf(content, assets);
    return;
  }
  if (content.type === "animation") {
    await exportWebm(content, assets);
    return;
  }
  if (content.type === "doc") {
    await exportDocPdf(content, assets);
    return;
  }
  await exportPng(content, assets);
}

function webmMimeType() {
  const types = [
    "video/webm;codecs=vp8",
    "video/webm;codecs=vp9",
    "video/webm",
  ];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? "video/webm";
}

function animationDurationSeconds(content: Content) {
  const value = Number(content.settings.durationSeconds);
  if (!Number.isFinite(value)) return DEFAULT_WEBM_EXPORT_SECONDS;
  return Math.min(300, Math.max(0.5, value));
}

function cssPixels(value: string, fallback: number) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function cssColorToHex(value: string, fallback: string) {
  if (!value || value === "transparent") return fallback;
  if (value.startsWith("#")) return value;
  const match = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return fallback;
  return `#${[match[1], match[2], match[3]].map((part) => Number(part).toString(16).padStart(2, "0")).join("")}`;
}

async function exportPng(content: Content, assets: ProjectAsset[]) {
  const dataUrl = await renderContentToPng(content, assets, null);
  downloadDataUrl(`${content.title || "designer"}.png`, dataUrl);
}

async function exportPresentationPdf(content: Content, assets: ProjectAsset[]) {
  const slides = content.slides.filter((slide) => !slide.archived_at);
  const targets = slides.length > 0 ? slides : [null];
  const pdf = new jsPDF({ orientation: "landscape", unit: "px", format: [content.width, content.height] });
  for (const [index, slide] of targets.entries()) {
    if (index > 0) pdf.addPage([content.width, content.height], "landscape");
    const dataUrl = await renderContentToPng(content, assets, slide);
    pdf.addImage(dataUrl, "PNG", 0, 0, content.width, content.height);
  }
  pdf.save(`${content.title || "designer"}.pdf`);
}

async function exportDocPdf(content: Content, assets: ProjectAsset[]) {
  const iframe = await createExportIframe(content, assets, null);
  const target = iframe.contentDocument?.getElementById("designer-stage") as HTMLElement | null;
  if (!target) {
    iframe.remove();
    return;
  }
  await nextFrame();
  const explicitPages = Array.from(target.querySelectorAll<HTMLElement>(".designer-doc-page"));
  if (explicitPages.length > 0) {
    const pdf = new jsPDF({ orientation: "portrait", unit: "px", format: [content.width, content.height] });
    for (const [index, pageElement] of explicitPages.entries()) {
      if (index > 0) pdf.addPage([content.width, content.height], "portrait");
      await renderSelectableTextPage(pdf, pageElement, content);
    }
    iframe.remove();
    pdf.save(`${content.title || "designer"}.pdf`);
    return;
  }
  await exportLegacyDocPdf(content, target, iframe);
}

async function exportLegacyDocPdf(content: Content, target: HTMLElement, iframe: HTMLIFrameElement) {
  const totalHeight = Math.max(content.height, target.scrollHeight);
  const canvas = await html2canvas(target, {
    backgroundColor: "#ffffff",
    width: content.width,
    height: totalHeight,
    windowWidth: content.width,
    windowHeight: totalHeight,
    scale: 2,
    useCORS: true,
    logging: false,
  });
  const pdf = new jsPDF({ orientation: "portrait", unit: "px", format: [content.width, content.height] });
  const pageCanvas = document.createElement("canvas");
  pageCanvas.width = canvas.width;
  pageCanvas.height = Math.round(content.height * 2);
  const pageContext = pageCanvas.getContext("2d");
  if (!pageContext) {
    iframe.remove();
    return;
  }
  const pages = Math.max(1, Math.ceil(totalHeight / content.height));
  for (let page = 0; page < pages; page += 1) {
    if (page > 0) pdf.addPage([content.width, content.height], "portrait");
    pageContext.clearRect(0, 0, pageCanvas.width, pageCanvas.height);
    pageContext.fillStyle = "#ffffff";
    pageContext.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
    pageContext.drawImage(
      canvas,
      0,
      Math.round(page * content.height * 2),
      canvas.width,
      pageCanvas.height,
      0,
      0,
      pageCanvas.width,
      pageCanvas.height,
    );
    pdf.addImage(pageCanvas.toDataURL("image/png"), "PNG", 0, 0, content.width, content.height);
  }
  iframe.remove();
  pdf.save(`${content.title || "designer"}.pdf`);
}

async function renderSelectableTextPage(pdf: jsPDF, pageElement: HTMLElement, content: Content) {
  const pageRect = pageElement.getBoundingClientRect();
  pdf.setFillColor("#ffffff");
  pdf.rect(0, 0, content.width, content.height, "F");

  const boxes = Array.from(pageElement.querySelectorAll<HTMLElement>(".toc, .conclusion"));
  for (const box of boxes) {
    const rect = box.getBoundingClientRect();
    const style = window.getComputedStyle(box);
    const background = cssColorToHex(style.backgroundColor, "#ffffff");
    const border = cssColorToHex(style.borderTopColor, "#d1d5db");
    pdf.setFillColor(background);
    pdf.rect(rect.left - pageRect.left, rect.top - pageRect.top, rect.width, rect.height, "F");
    pdf.setDrawColor(border);
    pdf.setLineWidth(1);
    pdf.rect(rect.left - pageRect.left, rect.top - pageRect.top, rect.width, rect.height, "S");
  }

  const header = pageElement.querySelector<HTMLElement>(".doc-header");
  if (header) {
    const rect = header.getBoundingClientRect();
    const style = window.getComputedStyle(header);
    pdf.setDrawColor(cssColorToHex(style.borderBottomColor, "#d1d5db"));
    pdf.setLineWidth(1);
    pdf.line(rect.left - pageRect.left, rect.bottom - pageRect.top, rect.right - pageRect.left, rect.bottom - pageRect.top);
  }

  await renderPageImages(pdf, pageElement, pageRect);

  renderListMarkers(pdf, pageElement, pageRect);
  renderDomText(pdf, pageElement, pageRect);
}

function renderListMarkers(pdf: jsPDF, pageElement: HTMLElement, pageRect: DOMRect) {
  const items = Array.from(pageElement.querySelectorAll<HTMLLIElement>("li"));
  for (const item of items) {
    const parent = item.parentElement;
    if (!parent) continue;
    const marker = parent.tagName === "OL" ? `${Array.from(parent.children).indexOf(item) + 1}.` : "-";
    const itemRect = item.getBoundingClientRect();
    const firstTextRect = firstTextRectForElement(item);
    const style = window.getComputedStyle(item);
    const fontSize = cssPixels(style.fontSize, 14);
    const weight = Number.parseInt(style.fontWeight, 10);
    const color = cssColorToHex(style.color, "#1f2937");
    const y = (firstTextRect?.top ?? itemRect.top) - pageRect.top + fontSize * 0.86;

    pdf.setFont("helvetica", weight >= 700 ? "bold" : "normal");
    pdf.setFontSize(fontSize);
    pdf.setTextColor(color);
    pdf.text(marker, itemRect.left - pageRect.left, y);
  }
}

function renderDomText(pdf: jsPDF, pageElement: HTMLElement, pageRect: DOMRect) {
  const walker = document.createTreeWalker(pageElement, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.textContent?.trim()) return NodeFilter.FILTER_REJECT;
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (["SCRIPT", "STYLE"].includes(parent.tagName)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    for (const line of textNodeLines(node)) {
      const style = window.getComputedStyle(line.element);
      const fontSize = cssPixels(style.fontSize, 14);
      const weight = Number.parseInt(style.fontWeight, 10);
      const color = cssColorToHex(style.color, "#1f2937");
      pdf.setFont("helvetica", weight >= 700 ? "bold" : "normal");
      pdf.setFontSize(fontSize);
      pdf.setTextColor(color);
      pdf.text(line.text, line.rect.left - pageRect.left, line.rect.top - pageRect.top + fontSize * 0.86);
    }
  }
}

function firstTextRectForElement(element: HTMLElement) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return node.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const node = walker.nextNode();
  if (!node) return null;
  const range = document.createRange();
  range.selectNodeContents(node);
  const rect = Array.from(range.getClientRects())[0] ?? null;
  range.detach();
  return rect;
}

function textNodeLines(node: Text) {
  const source = node.textContent ?? "";
  const element = node.parentElement;
  if (!source.trim() || !element) return [];

  const lineMap = new Map<number, { text: string; rect: DOMRect; element: HTMLElement }>();
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    const range = document.createRange();
    range.setStart(node, index);
    range.setEnd(node, index + 1);
    const rect = Array.from(range.getClientRects())[0];
    range.detach();
    if (!rect) continue;

    const key = Math.round(rect.top * 10);
    const existing = lineMap.get(key);
    if (!char.trim()) {
      if (existing && !existing.text.endsWith(" ")) existing.text += " ";
      continue;
    }
    if (existing) {
      existing.text += char;
      existing.rect = unionRects(existing.rect, rect);
    } else {
      lineMap.set(key, { text: char, rect, element });
    }
  }

  return Array.from(lineMap.values())
    .map((line) => ({ ...line, text: line.text.replace(/\s+/g, " ").trim() }))
    .filter((line) => line.text)
    .sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left);
}

function unionRects(left: DOMRect, right: DOMRect) {
  const x1 = Math.min(left.left, right.left);
  const y1 = Math.min(left.top, right.top);
  const x2 = Math.max(left.right, right.right);
  const y2 = Math.max(left.bottom, right.bottom);
  return new DOMRect(x1, y1, x2 - x1, y2 - y1);
}

async function renderPageImages(pdf: jsPDF, pageElement: HTMLElement, pageRect: DOMRect) {
  const images = Array.from(pageElement.querySelectorAll<HTMLImageElement>("img"));
  for (const image of images) {
    try {
      if (!image.complete) {
        await new Promise<void>((resolve) => {
          image.onload = () => resolve();
          image.onerror = () => resolve();
        });
      }
      if (!image.naturalWidth || !image.naturalHeight) continue;
      const rect = image.getBoundingClientRect();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");
      if (!context) continue;
      context.drawImage(image, 0, 0);
      pdf.addImage(
        canvas.toDataURL("image/png"),
        "PNG",
        rect.left - pageRect.left,
        rect.top - pageRect.top,
        rect.width,
        rect.height,
      );
    } catch {
      // Keep text export working even if one image cannot be embedded.
    }
  }
}

async function exportWebm(content: Content, assets: ProjectAsset[]) {
  const durationSeconds = animationDurationSeconds(content);
  const iframe = await createExportIframe(content, assets, null);
  const target = iframe.contentDocument?.getElementById("designer-stage") ?? iframe.contentDocument?.body;
  if (!target) {
    iframe.remove();
    return;
  }
  const recordingCanvas = document.createElement("canvas");
  recordingCanvas.width = content.width;
  recordingCanvas.height = content.height;
  const context = recordingCanvas.getContext("2d");
  if (!context) {
    iframe.remove();
    return;
  }
  const runtimeWindow = iframe.contentWindow as RuntimeWindow | null;
  const runtimeCanvas = runtimeWindow?.designerAnimationCanvas;
  if (runtimeCanvas && runtimeWindow?.designerAnimation?.active) {
    runtimeWindow?.designerAnimation?.resize?.(WEBM_EXPORT_SCALE, content.width, content.height);
    runtimeWindow?.designerAnimation?.start?.();
    const stream = runtimeCanvas.captureStream(WEBM_EXPORT_FPS);
    const exportPixelCount = content.width * content.height * WEBM_EXPORT_SCALE * WEBM_EXPORT_SCALE;
    const recorder = new MediaRecorder(stream, {
      mimeType: webmMimeType(),
      videoBitsPerSecond: Math.max(300_000_000, exportPixelCount * 160),
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      runtimeWindow?.designerAnimation?.stopFrame?.();
      iframe.remove();
      downloadBlob(`${content.title || "designer"}.webm`, new Blob(chunks, { type: "video/webm" }));
    };
    recorder.start(250);
    setTimeout(() => recorder.stop(), durationSeconds * 1000);
    return;
  }
  await exportDomWebm(content, target as HTMLElement, recordingCanvas, context, iframe, durationSeconds);
}

async function exportDomWebm(
  content: Content,
  target: HTMLElement,
  recordingCanvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  iframe: HTMLIFrameElement,
  durationSeconds: number,
) {
  const stream = recordingCanvas.captureStream(WEBM_EXPORT_FPS);
  const recorder = new MediaRecorder(stream, {
    mimeType: webmMimeType(),
    videoBitsPerSecond: Math.max(60_000_000, content.width * content.height * 18),
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.onstop = () => downloadBlob(`${content.title || "designer"}.webm`, new Blob(chunks, { type: "video/webm" }));
  recorder.start(250);
  let stopped = false;
  const stopAt = performance.now() + durationSeconds * 1000;
  const captureFrame = async () => {
    if (stopped) return;
    const dataUrl = await rasterizeElement(target, content, 1);
    const image = new window.Image();
    await new Promise<void>((resolve) => {
      image.onload = () => resolve();
      image.src = dataUrl;
    });
    context.clearRect(0, 0, recordingCanvas.width, recordingCanvas.height);
    context.drawImage(image, 0, 0, recordingCanvas.width, recordingCanvas.height);
    if (performance.now() >= stopAt) {
      stopped = true;
      recorder.stop();
      iframe.remove();
      return;
    }
    window.setTimeout(captureFrame, 1000 / 15);
  };
  void captureFrame();
}

async function createExportIframe(content: Content, assets: ProjectAsset[], slide: ContentSlide | null) {
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-10000px";
  iframe.style.top = "0";
  iframe.style.width = `${content.width}px`;
  iframe.style.height = `${content.height}px`;
  iframe.sandbox.add("allow-scripts", "allow-same-origin");
  document.body.appendChild(iframe);
  await new Promise<void>((resolve) => {
    iframe.onload = () => resolve();
    iframe.srcdoc = renderDocument(content, assets, slide);
  });
  await nextFrame();
  return iframe;
}

async function renderContentToPng(content: Content, assets: ProjectAsset[], slide: ContentSlide | null) {
  const iframe = await createExportIframe(content, assets, slide);
  const target = iframe.contentDocument?.getElementById("designer-stage") ?? iframe.contentDocument?.body;
  const dataUrl = await rasterizeElement(target as HTMLElement, content, 2);
  iframe.remove();
  return dataUrl;
}

async function rasterizeElement(target: HTMLElement, content: Content, pixelRatio: number) {
  await nextFrame();
  const canvas = await html2canvas(target, {
    backgroundColor: null,
    width: content.width,
    height: content.height,
    windowWidth: content.width,
    windowHeight: content.height,
    scale: pixelRatio,
    useCORS: true,
    logging: false,
  });
  const dataUrl = canvas.toDataURL("image/png");
  if (dataUrl && dataUrl !== "data:,") {
    return dataUrl;
  }
  return toPng(target, {
    cacheBust: true,
    pixelRatio,
    width: content.width,
    height: content.height,
  });
}

async function nextFrame() {
  await new Promise((resolve) => window.requestAnimationFrame(() => resolve(null)));
}
