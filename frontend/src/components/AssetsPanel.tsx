import { ChangeEvent } from "react";
import { UploadFile } from "@mui/icons-material";
import { Box, Button, Paper, Typography } from "@mui/material";
import { ProjectAsset } from "../api/designer";
import { assetUrl, fileSize } from "../lib/designPreview";

interface Props {
  assets: ProjectAsset[];
  onUploadAsset: (event: ChangeEvent<HTMLInputElement>) => void;
}

export function AssetsPanel({ assets, onUploadAsset }: Props) {
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Button component="label" startIcon={<UploadFile />} variant="contained">
        Upload asset
        <input hidden type="file" onChange={onUploadAsset} />
      </Button>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" }, gap: 1.5, mt: 2 }}>
        {assets.map((asset) => (
          <Paper key={asset.id} variant="outlined" sx={{ p: 1.5 }}>
            {asset.kind === "image" ? (
              <Box component="img" src={assetUrl(asset)} alt={asset.alt_text || asset.name} sx={{ width: "100%", aspectRatio: "16 / 10", objectFit: "cover", borderRadius: 1, bgcolor: "action.hover" }} />
            ) : null}
            <Typography sx={{ mt: 1, fontWeight: 700 }}>{asset.name}</Typography>
            <Typography variant="caption" color="text.secondary">{asset.kind} · {fileSize(asset.size_bytes)}</Typography>
            <Typography variant="caption" sx={{ display: "block", mt: 0.5 }}>{"{{asset:" + asset.id + "}}"}</Typography>
          </Paper>
        ))}
      </Box>
    </Paper>
  );
}
