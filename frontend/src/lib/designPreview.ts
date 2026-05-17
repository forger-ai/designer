import { API_BASE_URL } from "../api/client";
import { Content, ContentSlide, ContentType, Parameter, ProjectAsset } from "../api/designer";
import { animationRuntimeScript } from "./animationRuntime";

export const AGENT_ID = "designer-project-agent";
export const CONTENT_AGENT_ID = "designer-content-agent";

export const starterHtml: Record<ContentType, string> = {
  image:
    '<main class="poster"><p class="eyebrow">{{parameter:eyebrow}}</p><h1>{{parameter:title}}</h1><p>{{parameter:subtitle}}</p></main>',
  presentation:
    '<p class="eyebrow">{{parameter:eyebrow}}</p><h1>{{parameter:title}}</h1><p>{{parameter:subtitle}}</p>',
  animation: "",
  doc:
    '<article class="designer-doc"><section class="designer-doc-page"><header class="doc-header"><p class="eyebrow">{{parameter:eyebrow}}</p><h1>{{parameter:title}}</h1><p class="lede">{{parameter:summary}}</p></header><section><h2>{{parameter:section}}</h2><p>{{parameter:body}}</p></section></section></article>',
};

export const starterCss: Record<ContentType, string> = {
  image:
    "body { margin: 0; font-family: Inter, system-ui, sans-serif; } .poster { width: 1200px; height: 800px; display: flex; flex-direction: column; justify-content: end; gap: 18px; padding: 72px; box-sizing: border-box; background: #f7f3ea; color: #17201b; } .eyebrow { color: {{parameter:accent}}; font-weight: 700; text-transform: uppercase; } h1 { font-size: 88px; line-height: 1; margin: 0; letter-spacing: 0; } p { max-width: 760px; font-size: 28px; margin: 0; }",
  presentation:
    "body { margin: 0; font-family: Inter, system-ui, sans-serif; background: #111; } .designer-stage { box-sizing: border-box; padding: 108px; background: #fbfaf6; color: #17201b; display: flex; flex-direction: column; justify-content: center; gap: 32px; } .eyebrow { color: {{parameter:accent}}; font-weight: 700; text-transform: uppercase; } h1 { font-size: 126px; line-height: 1; margin: 0; letter-spacing: 0; } h2 { font-size: 96px; margin: 0; letter-spacing: 0; } p { font-size: 42px; max-width: 1290px; margin: 0; }",
  animation:
    "body { margin: 0; overflow: hidden; background: #101418; font-family: Inter, system-ui, sans-serif; } .designer-stage { background: #101418; overflow: hidden; position: relative; }",
  doc:
    "body { margin: 0; font-family: Inter, system-ui, sans-serif; background: {{parameter:workspace_background}}; color: {{parameter:text_color}}; } .designer-stage { background: {{parameter:workspace_background}}; color: {{parameter:text_color}}; line-height: 1.55; } .designer-doc { display: flex; flex-direction: column; gap: 32px; } .designer-doc-page { width: 794px; min-height: 1123px; box-sizing: border-box; padding: 64px 68px 72px; background: {{parameter:page_background}}; color: {{parameter:text_color}}; page-break-after: always; break-after: page; } .designer-doc-page:last-child { page-break-after: auto; break-after: auto; } .eyebrow { margin: 0 0 14px; color: {{parameter:accent_color}}; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0; } h1 { color: {{parameter:heading_color}}; font-size: 32px; line-height: 1.15; margin: 0; letter-spacing: 0; } .lede { margin: 14px 0 0; max-width: 620px; color: {{parameter:muted_text_color}}; font-size: 15px; line-height: 1.55; } h2 { color: {{parameter:accent_color}}; font-size: 18px; line-height: 1.25; margin: 28px 0 10px; letter-spacing: 0; } p, li { font-size: 14px; line-height: 1.55; } p { margin: 0 0 10px; }",
};

export const starterJs =
  `window.designerAnimation.setScene({
  background: "#101418",
  objects: [
    {
      id: "orb",
      type: "circle",
      x: 140,
      y: 240,
      radius: 90,
      style: {
        fill: "{{parameter:accent}}",
        opacity: 0.85,
        glow: { color: "{{parameter:accent}}", blur: 34, alpha: 0.5 }
      }
    },
    {
      id: "caption",
      type: "text",
      text: "{{parameter:title}}",
      x: 72,
      y: 720,
      style: {
        fill: "#ffffff",
        fontSize: 56,
        fontWeight: 700,
        fontFamily: "Inter, system-ui, sans-serif"
      }
    }
  ],
  timelines: [
    {
      id: "main",
      autoplay: true,
      loop: true,
      tracks: [
        { id: "orb-x", target: "orb", property: "x", from: 140, to: 920, duration: 4, alternate: true, easing: "easeInOut" },
        { id: "orb-y", target: "orb", property: "y", from: 240, to: 520, duration: 4, alternate: true, easing: "easeInOut" },
        { id: "orb-alpha", target: "orb", property: "style.opacity", from: 0.8, to: 1, duration: 1.2, alternate: true, easing: "easeInOut" }
      ]
    }
  ]
});`;

export const starterParameters: Parameter[] = [
  { name: "eyebrow", type: "text", value: "Designer" },
  { name: "title", type: "text", value: "Visual system" },
  { name: "subtitle", type: "text", value: "A local HTML design generated with project memory." },
  { name: "direction", type: "text", value: "Keep the composition clean, useful, and export-ready." },
  { name: "accent", type: "color", value: "#0f766e" },
  { name: "page_background", type: "color", value: "#ffffff" },
  { name: "workspace_background", type: "color", value: "#f3f4f6" },
  { name: "text_color", type: "color", value: "#1f2937" },
  { name: "heading_color", type: "color", value: "#111827" },
  { name: "muted_text_color", type: "color", value: "#4b5563" },
  { name: "accent_color", type: "color", value: "#0f766e" },
  { name: "rule_color", type: "color", value: "#d9dee7" },
  { name: "toc_background", type: "color", value: "#f8fafc" },
  { name: "toc_border_color", type: "color", value: "#d9e2ec" },
  { name: "summary", type: "text", value: "A local document generated with project memory." },
  { name: "section", type: "text", value: "Section" },
  { name: "body", type: "text", value: "Write the document body here." },
];

export function assetUrl(asset: ProjectAsset) {
  return `${API_BASE_URL}${asset.url}`;
}

export function tokenValue(value: unknown) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

export function resolveTokens(text: string, parameters: Parameter[], assets: ProjectAsset[]) {
  let output = text;
  for (const parameter of parameters) {
    output = output.split(`{{parameter:${parameter.name}}}`).join(tokenValue(parameter.value));
  }
  for (const asset of assets) {
    output = output.split(`{{asset:${asset.id}}}`).join(assetUrl(asset));
  }
  return output;
}

export function mergeParameters(globalParameters: Parameter[], slide?: ContentSlide | null) {
  if (!slide) return globalParameters;
  const byName = new Map(globalParameters.map((parameter) => [parameter.name, parameter]));
  for (const parameter of slide.parameters) {
    byName.set(parameter.name, parameter);
  }
  return Array.from(byName.values());
}

export function renderDocument(
  content: Content,
  assets: ProjectAsset[],
  slide?: ContentSlide | null,
  options: { fitViewport?: boolean } = {},
) {
  const parameters = mergeParameters(content.parameters, slide);
  const bodyHtml = slide ? slide.html : content.html;
  const bodyCss = `${content.css}\n${slide?.css ?? ""}`;
  const bodyJs = `${content.js ?? ""}\n${slide?.js ?? ""}`;
  const resolvedHtml = resolveTokens(bodyHtml, parameters, assets);
  const runtimeCanvas =
    content.type === "animation"
      ? '<canvas class="designer-runtime-canvas" aria-label="Animation canvas"></canvas>'
      : "";
  const html = content.type === "animation" ? runtimeCanvas : `${runtimeCanvas}${resolvedHtml}`;
  const css = resolveTokens(bodyCss, parameters, assets);
  const js = resolveTokens(bodyJs, parameters, assets);
  const previewCss = options.fitViewport
    ? content.type === "doc"
      ? `html,body{height:100%;overflow:auto;background:#f3f4f6}.designer-preview-scale{width:${content.width}px;height:auto}.designer-stage{width:${content.width}px;min-height:${content.height}px;height:auto;overflow:visible;background:#f3f4f6}`
      : "body{display:block}.designer-preview-scale{width:100%;height:100%}.designer-stage{width:100%;height:100%}"
    : "";
  const previewDebugScript = `(() => {
    const serialize = (value) => {
      if (value instanceof Error) return value.stack || value.message;
      if (typeof value === "string") return value;
      try { return JSON.stringify(value); } catch { return String(value); }
    };
    const send = (level, values, stack) => {
      try {
        window.parent?.postMessage({
          source: "designer-preview",
          type: "log",
          level,
          message: Array.from(values || []).map(serialize).join(" "),
          stack,
          at: new Date().toISOString()
        }, "*");
      } catch {}
    };
    for (const level of ["log", "info", "warn", "error"]) {
      const original = console[level]?.bind(console);
      console[level] = (...values) => {
        send(level, values);
        original?.(...values);
      };
    }
    window.addEventListener("error", (event) => {
      send("error", [event.message + " at " + event.filename + ":" + event.lineno + ":" + event.colno], event.error?.stack);
    });
    window.addEventListener("unhandledrejection", (event) => {
      send("error", ["Unhandled promise rejection", event.reason], event.reason?.stack);
    });
    send("info", ["Preview boot", { type: "${content.type}", width: ${content.width}, height: ${content.height} }]);
  })();`;
  const animationRuntime = content.type === "animation" ? animationRuntimeScript() : "";
  const stageChildrenCss =
    content.type === "animation"
      ? ""
      : ".designer-stage>:not(.designer-runtime-canvas){position:relative;z-index:3}";
  const documentCss =
    content.type === "doc"
      ? `html,body{height:auto;overflow:visible}.designer-preview-scale{height:auto}.designer-stage{min-height:${content.height}px;height:auto;overflow:visible}.designer-doc-page{width:${content.width}px;min-height:${content.height}px;box-sizing:border-box;break-after:page;page-break-after:always}.designer-doc-page+.designer-doc-page{margin-top:32px}.designer-doc-page:last-child{break-after:auto;page-break-after:auto}`
      : "";
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%;overflow:hidden}.designer-preview-scale{width:${content.width}px;height:${content.height}px}.designer-stage{width:${content.width}px;height:${content.height}px;position:relative;box-sizing:border-box;overflow:hidden;isolation:isolate}.designer-runtime-canvas{position:absolute!important;left:0!important;top:0!important;width:100%!important;height:100%!important;display:block!important;z-index:10!important;pointer-events:none!important;opacity:1!important;visibility:visible!important}${stageChildrenCss}${documentCss}${previewCss}${css}</style></head><body><div id="designer-preview-scale" class="designer-preview-scale"><main id="designer-stage" class="designer-stage" data-designer-width="${content.width}" data-designer-height="${content.height}" data-designer-preview="${options.fitViewport ? "true" : "false"}">${html}</main></div><script>${previewDebugScript}</script><script>${animationRuntime}</script><script>${js}</script></body></html>`;
}

export function downloadDataUrl(filename: string, dataUrl: string) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  link.click();
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
