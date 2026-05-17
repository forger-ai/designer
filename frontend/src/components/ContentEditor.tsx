import { ReactNode, RefObject, useEffect, useRef, useState } from "react";
import { Add, Archive, BugReport, ChevronLeft, ChevronRight, ContentCopy, Download, PresentToAll, Refresh, Save } from "@mui/icons-material";
import {
  Badge,
  Box,
  Button,
  IconButton,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { Content, Parameter } from "../api/designer";
import { renderDocument, tokenValue } from "../lib/designPreview";
import { ContentSlide, ProjectAsset } from "../api/designer";

interface Props {
  assets: ProjectAsset[];
  draftContent: Content | null;
  selectedSlide: ContentSlide | null;
  saving: boolean;
  iframeRef: RefObject<HTMLIFrameElement>;
  onSelectSlide: (slideId: string) => void;
  onCreateSlide: () => void;
  onArchiveSlide: (slideId: string) => void;
  onDraftChange: (content: Content) => void;
  onSlideChange: (slide: ContentSlide) => void;
  onSaveContent: () => void;
  onExport: () => void;
  onPresent: () => void;
  onReload: () => void;
  contentChat?: ReactNode;
}

interface PreviewLog {
  level: string;
  message: string;
  stack?: string;
  at: string;
}

export function ContentEditor({
  assets,
  draftContent,
  selectedSlide,
  saving,
  iframeRef,
  onSelectSlide,
  onCreateSlide,
  onArchiveSlide,
  onDraftChange,
  onSlideChange,
  onSaveContent,
  onExport,
  onPresent,
  onReload,
  contentChat,
}: Props) {
  const [propertiesOpen, setPropertiesOpen] = useState(true);
  const [panelTab, setPanelTab] = useState<"properties" | "chat">("properties");
  const [debugOpen, setDebugOpen] = useState(false);
  const [previewLogs, setPreviewLogs] = useState<PreviewLog[]>([]);
  const previewFrameRef = useRef<HTMLDivElement | null>(null);
  const [docPreviewScale, setDocPreviewScale] = useState(1);
  const previewSrc = draftContent ? renderDocument(draftContent, assets, selectedSlide, { fitViewport: true }) : "";
  const effectiveParameters = selectedSlide ? selectedSlide.parameters : draftContent?.parameters;
  const isPortrait = draftContent ? draftContent.height > draftContent.width : false;
  const isDoc = draftContent?.type === "doc";
  const errorCount = previewLogs.filter((log) => log.level === "error").length;
  const animationDurationSeconds = Number(draftContent?.settings.durationSeconds ?? 6);

  useEffect(() => {
    if (!isDoc || !draftContent) {
      setDocPreviewScale(1);
      return undefined;
    }

    const updateScale = () => {
      const node = previewFrameRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const availableWidth = Math.max(1, rect.width - 32);
      const availableHeight = Math.max(1, rect.height - 32);
      const nextScale = Math.min(1, availableWidth / draftContent.width, availableHeight / draftContent.height);
      setDocPreviewScale(Math.max(0.1, nextScale));
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    if (previewFrameRef.current) observer.observe(previewFrameRef.current);
    window.addEventListener("resize", updateScale);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateScale);
    };
  }, [draftContent?.height, draftContent?.width, isDoc, draftContent]);

  useEffect(() => {
    setPreviewLogs([]);
  }, [previewSrc]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (event.data?.source !== "designer-preview" || event.data.type !== "log") return;
      setPreviewLogs((logs) => [...logs.slice(-79), {
        level: String(event.data.level || "log"),
        message: String(event.data.message || ""),
        stack: event.data.stack ? String(event.data.stack) : undefined,
        at: String(event.data.at || new Date().toISOString()),
      }]);
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [iframeRef]);

  function copyPreviewLogs() {
    const text = previewLogs
      .map((log) => `[${log.at}] ${log.level.toUpperCase()} ${log.message}${log.stack ? `\n${log.stack}` : ""}`)
      .join("\n");
    void navigator.clipboard?.writeText(text);
  }

  function updateParameter(index: number, value: unknown) {
    if (!draftContent) return;
    onDraftChange({
      ...draftContent,
      parameters: draftContent.parameters.map((parameter, currentIndex) =>
        currentIndex === index ? { ...parameter, value } : parameter,
      ),
    });
  }

  function addParameter() {
    if (!draftContent) return;
    const next: Parameter = { name: "new_parameter", type: "text", value: "" };
    if (selectedSlide) {
      onSlideChange({ ...selectedSlide, parameters: [...selectedSlide.parameters, { ...next, scope: "slide" }] });
      return;
    }
    onDraftChange({ ...draftContent, parameters: [...draftContent.parameters, next] });
  }

  function updateSlideField(field: "title" | "html" | "css" | "js", value: string) {
    if (!selectedSlide) return;
    onSlideChange({ ...selectedSlide, [field]: value });
  }

  function updateSlideParameter(index: number, value: unknown) {
    if (!selectedSlide) return;
    onSlideChange({
      ...selectedSlide,
      parameters: selectedSlide.parameters.map((parameter, currentIndex) =>
        currentIndex === index ? { ...parameter, value } : parameter,
      ),
    });
  }

  function updateContentSetting(name: string, value: unknown) {
    if (!draftContent) return;
    onDraftChange({
      ...draftContent,
      settings: {
        ...draftContent.settings,
        [name]: value,
      },
    });
  }

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", lg: propertiesOpen ? "minmax(0, 1fr) 320px" : "minmax(0, 1fr) 48px" },
        gap: 2,
        alignItems: "start",
        minWidth: 0,
      }}
    >
      <Box sx={{ minWidth: 0, maxHeight: { lg: "calc(100vh - 48px)" }, overflow: { lg: "auto" }, pr: { lg: 0.5 } }}>
        {draftContent ? (
          <Stack spacing={1.5}>
            <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ xs: "stretch", sm: "center" }} spacing={1}>
              <TextField
                size="small"
                label="Title"
                value={draftContent.title}
                onChange={(event) => onDraftChange({ ...draftContent, title: event.target.value })}
                sx={{ width: { xs: "100%", sm: 360 } }}
              />
              <Stack direction="row" spacing={1} justifyContent={{ xs: "flex-end", sm: "flex-start" }}>
                <Tooltip title="Save">
                  <IconButton onClick={onSaveContent} disabled={saving}><Save /></IconButton>
                </Tooltip>
                <Tooltip title="Reload view">
                  <IconButton onClick={onReload}><Refresh /></IconButton>
                </Tooltip>
                <Tooltip title="Export">
                  <IconButton onClick={onExport}><Download /></IconButton>
                </Tooltip>
                {draftContent.type === "presentation" ? (
                  <Tooltip title="Present">
                    <IconButton onClick={onPresent}><PresentToAll /></IconButton>
                  </Tooltip>
                ) : null}
                <Tooltip title="Preview debug">
                  <IconButton onClick={() => setDebugOpen((value) => !value)}>
                    <Badge color={errorCount > 0 ? "error" : "primary"} badgeContent={errorCount || previewLogs.length}>
                      <BugReport />
                    </Badge>
                  </IconButton>
                </Tooltip>
              </Stack>
            </Stack>
            <Box
              ref={previewFrameRef}
              sx={{
                border: 1,
                borderColor: "divider",
                height: { xs: 360, md: "min(72vh, calc(100vh - 170px))" },
                overflow: isDoc ? "auto" : "hidden",
                bgcolor: isDoc ? "#f3f4f6" : "#202124",
                display: "grid",
                placeItems: isDoc ? "start center" : "center",
                p: 2,
              }}
            >
              <Box
                sx={{
                  aspectRatio: isDoc ? "auto" : `${draftContent.width} / ${draftContent.height}`,
                  width: isDoc ? `${draftContent.width * docPreviewScale}px` : isPortrait ? "auto" : "100%",
                  height: isDoc ? `${draftContent.height * docPreviewScale}px` : isPortrait ? "100%" : "auto",
                  maxWidth: isDoc ? "none" : "100%",
                  maxHeight: isDoc ? "none" : "100%",
                  bgcolor: isDoc ? "transparent" : "background.paper",
                  position: "relative",
                  flex: "0 0 auto",
                }}
              >
                <iframe
                  ref={iframeRef}
                  title="Designer preview"
                  srcDoc={previewSrc}
                  sandbox="allow-scripts allow-same-origin"
                  style={{
                    width: isDoc ? `${draftContent.width}px` : "100%",
                    height: isDoc ? `${draftContent.height}px` : "100%",
                    border: 0,
                    display: "block",
                    background: isDoc ? "#f3f4f6" : "#202124",
                    transform: isDoc ? `scale(${docPreviewScale})` : undefined,
                    transformOrigin: isDoc ? "top left" : undefined,
                  }}
                />
              </Box>
            </Box>
            {debugOpen ? (
              <Paper variant="outlined" sx={{ p: 1.25 }}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>Preview debug</Typography>
                  <Stack direction="row" spacing={0.5}>
                    <Tooltip title="Copy logs">
                      <span>
                        <IconButton size="small" onClick={copyPreviewLogs} disabled={!previewLogs.length}>
                          <ContentCopy fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                    <Button size="small" onClick={() => setPreviewLogs([])} disabled={!previewLogs.length}>Clear</Button>
                  </Stack>
                </Stack>
                <Box
                  component="pre"
                  sx={{
                    m: 0,
                    p: 1,
                    maxHeight: 180,
                    overflow: "auto",
                    bgcolor: "#101418",
                    color: "#e6edf3",
                    borderRadius: 1,
                    fontSize: 12,
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                  }}
                >
                  {previewLogs.length
                    ? previewLogs.map((log) => `[${new Date(log.at).toLocaleTimeString()}] ${log.level.toUpperCase()} ${log.message}${log.stack ? `\n${log.stack}` : ""}`).join("\n")
                    : "No preview logs yet."}
                </Box>
              </Paper>
            ) : null}
            <Paper variant="outlined" sx={{ p: 1.5 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, mb: 1.5 }}>Code</Typography>
              <Stack spacing={1.5}>
                {draftContent.type === "presentation" && selectedSlide ? (
                  <>
                    <TextField label="Slide title" value={selectedSlide.title} onChange={(event) => updateSlideField("title", event.target.value)} size="small" />
                    <TextField label="Slide HTML" value={selectedSlide.html} onChange={(event) => updateSlideField("html", event.target.value)} multiline minRows={4} size="small" spellCheck={false} fullWidth />
                    <TextField label="Slide CSS override" value={selectedSlide.css ?? ""} onChange={(event) => updateSlideField("css", event.target.value)} multiline minRows={3} size="small" spellCheck={false} fullWidth />
                    <TextField label="Slide JavaScript" value={selectedSlide.js ?? ""} onChange={(event) => updateSlideField("js", event.target.value)} multiline minRows={2} size="small" spellCheck={false} fullWidth />
                  </>
                ) : (
                  <TextField label="HTML" value={draftContent.html} onChange={(event) => onDraftChange({ ...draftContent, html: event.target.value })} multiline minRows={4} size="small" spellCheck={false} fullWidth />
                )}
                <TextField label="CSS" value={draftContent.css} onChange={(event) => onDraftChange({ ...draftContent, css: event.target.value })} multiline minRows={4} size="small" spellCheck={false} fullWidth />
                <TextField label="JavaScript" value={draftContent.js ?? ""} onChange={(event) => onDraftChange({ ...draftContent, js: event.target.value })} multiline minRows={3} size="small" spellCheck={false} fullWidth />
              </Stack>
            </Paper>
          </Stack>
        ) : (
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Typography color="text.secondary">Create content to preview and export HTML designs.</Typography>
          </Paper>
        )}
      </Box>

      <Paper
        variant="outlined"
        sx={{
          p: propertiesOpen ? 1.5 : 0.5,
          minWidth: 0,
          width: "100%",
          height: { lg: "calc(100vh - 48px)" },
          position: { lg: "sticky" },
          top: 24,
          overflow: "hidden",
          display: "grid",
          gridTemplateRows: propertiesOpen ? "auto auto minmax(0, 1fr)" : "auto",
        }}
      >
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: propertiesOpen ? 1.5 : 0 }}>
          {propertiesOpen ? <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>Properties</Typography> : null}
          <Tooltip title={propertiesOpen ? "Collapse properties" : "Expand properties"}>
            <IconButton size="small" onClick={() => setPropertiesOpen((value) => !value)}>
              {propertiesOpen ? <ChevronRight /> : <ChevronLeft />}
            </IconButton>
          </Tooltip>
        </Stack>
        {propertiesOpen ? (
          <>
        <Tabs value={panelTab} onChange={(_, value) => setPanelTab(value)} sx={{ mb: 1.5, minHeight: 36, flexShrink: 0 }}>
          <Tab value="properties" label="Properties" sx={{ minHeight: 36 }} />
          <Tab value="chat" label="Chat" sx={{ minHeight: 36 }} />
        </Tabs>
        {panelTab === "chat" ? (
          <Box sx={{ minHeight: 0, overflow: "hidden" }}>
            {contentChat}
          </Box>
        ) : (
          <Box sx={{ minHeight: 0, overflow: "auto", pr: 0.5 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>Canvas size</Typography>
        <Stack spacing={1.25} sx={{ mt: 1.25 }}>
          <TextField label="Width" type="number" value={draftContent?.width ?? ""} onChange={(event) => draftContent && onDraftChange({ ...draftContent, width: Number(event.target.value) })} size="small" />
          <TextField label="Height" type="number" value={draftContent?.height ?? ""} onChange={(event) => draftContent && onDraftChange({ ...draftContent, height: Number(event.target.value) })} size="small" />
        </Stack>
        {draftContent?.type === "animation" ? (
          <>
            <Typography variant="subtitle2" sx={{ fontWeight: 800, mt: 2 }}>Animation</Typography>
            <TextField
              label="Duration"
              type="number"
              value={Number.isFinite(animationDurationSeconds) ? animationDurationSeconds : 6}
              onChange={(event) => updateContentSetting("durationSeconds", Math.min(300, Math.max(0.5, Number(event.target.value) || 0.5)))}
              size="small"
              inputProps={{ min: 0.5, max: 300, step: 0.5 }}
              helperText="Seconds used when recording WebM."
              sx={{ mt: 1.25 }}
              fullWidth
            />
          </>
        ) : null}
        {draftContent?.type === "presentation" ? (
          <Stack spacing={1} sx={{ mt: 1.5 }}>
            <Button startIcon={<Add />} variant="outlined" onClick={onCreateSlide}>New slide</Button>
            {draftContent.slides.map((slide) => (
              <Button
                key={slide.id}
                onClick={() => onSelectSlide(slide.id)}
                variant={slide.id === selectedSlide?.id ? "contained" : "text"}
                color={slide.id === selectedSlide?.id ? "secondary" : "inherit"}
                sx={{ justifyContent: "space-between", textAlign: "left", minHeight: 42 }}
                endIcon={
                  <Archive
                    fontSize="small"
                    onClick={(event) => {
                      event.stopPropagation();
                      onArchiveSlide(slide.id);
                    }}
                  />
                }
              >
                {slide.position + 1}. {slide.title}
              </Button>
            ))}
          </Stack>
        ) : null}
        <Typography variant="subtitle2" sx={{ fontWeight: 800, mt: 2 }}>Parameters</Typography>
        <Stack spacing={1.25} sx={{ mt: 1 }}>
          {effectiveParameters?.map((parameter, index) => (
            <TextField
              key={`${parameter.name}-${index}`}
              label={parameter.name}
              type={parameter.type === "number" ? "number" : parameter.type === "color" ? "color" : "text"}
              value={tokenValue(parameter.value)}
              onChange={(event) =>
                selectedSlide
                  ? updateSlideParameter(index, parameter.type === "number" ? Number(event.target.value) : event.target.value)
                  : updateParameter(index, parameter.type === "number" ? Number(event.target.value) : event.target.value)
              }
              size="small"
            />
          ))}
          {draftContent ? <Button startIcon={<Add />} onClick={addParameter}>Add parameter</Button> : null}
        </Stack>
          </Box>
        )}
          </>
        ) : null}
      </Paper>
    </Box>
  );
}
