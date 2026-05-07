import { useEffect } from "react";
import { ArrowBack, ArrowForward, Close } from "@mui/icons-material";
import { Box, IconButton, Stack, Typography } from "@mui/material";
import { Content, ContentSlide, ProjectAsset } from "../api/designer";
import { renderDocument } from "../lib/designPreview";

interface Props {
  content: Content;
  assets: ProjectAsset[];
  slide: ContentSlide;
  slideIndex: number;
  slideCount: number;
  onPrevious: () => void;
  onNext: () => void;
  onClose: () => void;
}

export function PresentMode({
  content,
  assets,
  slide,
  slideIndex,
  slideCount,
  onPrevious,
  onNext,
  onClose,
}: Props) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowLeft") onPrevious();
      if (event.key === "ArrowRight" || event.key === " ") onNext();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose, onNext, onPrevious]);

  return (
    <Box sx={{ position: "fixed", inset: 0, zIndex: 2000, bgcolor: "#050505", display: "grid", placeItems: "center" }}>
      <iframe
        title="Presentation"
        srcDoc={renderDocument(content, assets, slide)}
        sandbox="allow-scripts allow-same-origin"
        style={{
          width: `min(100vw, calc(100vh * ${content.width} / ${content.height}))`,
          height: `min(100vh, calc(100vw * ${content.height} / ${content.width}))`,
          border: 0,
          background: "white",
        }}
      />
      <Stack direction="row" spacing={1} alignItems="center" sx={{ position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)", bgcolor: "rgba(20,20,20,0.72)", color: "white", borderRadius: 1, px: 1.5, py: 1 }}>
        <IconButton color="inherit" onClick={onPrevious} disabled={slideIndex <= 0}><ArrowBack /></IconButton>
        <Typography variant="body2">{slideIndex + 1} / {slideCount}</Typography>
        <IconButton color="inherit" onClick={onNext} disabled={slideIndex >= slideCount - 1}><ArrowForward /></IconButton>
      </Stack>
      <IconButton onClick={onClose} sx={{ position: "fixed", top: 16, right: 16, color: "white", bgcolor: "rgba(20,20,20,0.72)" }}>
        <Close />
      </IconButton>
    </Box>
  );
}
