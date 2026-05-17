import { DeleteForever, Refresh } from "@mui/icons-material";
import { Box, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import { ProjectDetail } from "../api/designer";

export function ProjectHeader({
  detail,
  onDeleteProject,
  onReload,
}: {
  detail: ProjectDetail;
  onDeleteProject?: () => void;
  onReload: () => void;
}) {
  return (
    <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={2}>
      <Box>
        <Typography variant="h4" sx={{ fontWeight: 800 }}>{detail.name}</Typography>
        <Typography color="text.secondary">{detail.description || "No description yet."}</Typography>
      </Box>
      <Stack direction="row" spacing={0.5}>
        <Tooltip title="Reload view">
          <IconButton onClick={onReload}>
            <Refresh />
          </IconButton>
        </Tooltip>
        {onDeleteProject ? (
          <Tooltip title="Delete project">
            <IconButton color="error" onClick={onDeleteProject}>
              <DeleteForever />
            </IconButton>
          </Tooltip>
        ) : null}
      </Stack>
    </Stack>
  );
}
