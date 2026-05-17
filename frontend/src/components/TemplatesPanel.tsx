import { Add, Delete, LibraryAdd } from "@mui/icons-material";
import {
  Box,
  Button,
  Divider,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { Content, ContentType, Template } from "../api/designer";

interface Props {
  templates: Template[];
  currentContent: Content | null;
  onCreateTemplate: (draft: { type: ContentType; name: string; description: string }) => void;
  onDeleteTemplate: (templateId: string) => void;
  onCreateDetail: (templateId: string, draft: { name: string; description: string }, source: Content | null) => void;
  onDeleteDetail: (detailId: string) => void;
}

const contentTypes: ContentType[] = ["image", "presentation", "animation", "doc"];

export function TemplatesPanel({
  templates,
  currentContent,
  onCreateTemplate,
  onDeleteTemplate,
  onCreateDetail,
  onDeleteDetail,
}: Props) {
  const [draft, setDraft] = useState<{ type: ContentType; name: string; description: string }>({
    type: "image",
    name: "",
    description: "",
  });
  const [detailDrafts, setDetailDrafts] = useState<Record<string, { name: string; description: string }>>({});

  function detailDraft(templateId: string) {
    return detailDrafts[templateId] ?? { name: currentContent?.title ?? "", description: "" };
  }

  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: 1.5 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 800, mb: 1.5 }}>New template</Typography>
        <Stack direction={{ xs: "column", md: "row" }} spacing={1}>
          <TextField
            select
            label="Type"
            size="small"
            value={draft.type}
            onChange={(event) => setDraft({ ...draft, type: event.target.value as ContentType })}
            sx={{ minWidth: 150 }}
          >
            {contentTypes.map((type) => <MenuItem key={type} value={type}>{type}</MenuItem>)}
          </TextField>
          <TextField
            label="Name"
            size="small"
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            sx={{ flex: 1 }}
          />
          <TextField
            label="Description"
            size="small"
            value={draft.description}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
            sx={{ flex: 1 }}
          />
          <Button
            variant="contained"
            startIcon={<Add />}
            disabled={!draft.name.trim()}
            onClick={() => {
              onCreateTemplate(draft);
              setDraft({ type: "image", name: "", description: "" });
            }}
          >
            Create
          </Button>
        </Stack>
      </Paper>

      {templates.length === 0 ? <Typography color="text.secondary">No templates yet.</Typography> : null}
      {templates.map((template) => {
        const currentDraft = detailDraft(template.id);
        return (
          <Paper key={template.id} variant="outlined" sx={{ p: 1.5 }}>
            <Stack direction="row" justifyContent="space-between" spacing={1}>
              <Box>
                <Typography sx={{ fontWeight: 800 }}>{template.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {template.type}{template.description ? ` · ${template.description}` : ""}
                </Typography>
              </Box>
              <Tooltip title="Delete template">
                <IconButton color="error" onClick={() => onDeleteTemplate(template.id)}>
                  <Delete />
                </IconButton>
              </Tooltip>
            </Stack>
            <Divider sx={{ my: 1.5 }} />
            <Stack spacing={1}>
              {template.details.map((detail) => (
                <Stack key={detail.id} direction="row" spacing={1} alignItems="center">
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700 }} noWrap>{detail.name}</Typography>
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {detail.width}x{detail.height}{detail.description ? ` · ${detail.description}` : ""}
                    </Typography>
                  </Box>
                  <Tooltip title="Delete detail">
                    <IconButton size="small" color="error" onClick={() => onDeleteDetail(detail.id)}>
                      <Delete fontSize="small" />
                    </IconButton>
                  </Tooltip>
                </Stack>
              ))}
            </Stack>
            <Stack direction={{ xs: "column", md: "row" }} spacing={1} sx={{ mt: 1.5 }}>
              <TextField
                label="Detail name"
                size="small"
                value={currentDraft.name}
                onChange={(event) => setDetailDrafts({ ...detailDrafts, [template.id]: { ...currentDraft, name: event.target.value } })}
                sx={{ flex: 1 }}
              />
              <TextField
                label="Detail description"
                size="small"
                value={currentDraft.description}
                onChange={(event) => setDetailDrafts({ ...detailDrafts, [template.id]: { ...currentDraft, description: event.target.value } })}
                sx={{ flex: 1 }}
              />
              <Button
                startIcon={<LibraryAdd />}
                disabled={!currentDraft.name.trim()}
                onClick={() => {
                  onCreateDetail(template.id, currentDraft, currentContent);
                  setDetailDrafts({ ...detailDrafts, [template.id]: { name: "", description: "" } });
                }}
              >
                Add detail
              </Button>
            </Stack>
          </Paper>
        );
      })}
    </Stack>
  );
}
