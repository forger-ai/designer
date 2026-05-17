import { useEffect, useState } from "react";
import {
  Add,
  Archive,
  Article,
  ChevronLeft,
  ChevronRight,
  DragIndicator,
  ExpandLess,
  ExpandMore,
  Image,
  Movie,
  Slideshow,
} from "@mui/icons-material";
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { Content, ContentType, Project } from "../api/designer";

interface Props {
  projects: Project[];
  projectContents: Content[];
  selectedProjectId: string | null;
  selectedContentId: string | null;
  activeView: "project" | "content" | "archived";
  loading: boolean;
  saving: boolean;
  onCreateProject: (draft: { name: string; description: string }) => void;
  onSelectProject: (projectId: string) => void;
  onSelectContent: (contentId: string) => void;
  onArchiveContent: (contentId: string) => void;
  onShowArchived: (projectId: string) => void;
  onReorderProjects: (ids: string[]) => void;
  onReorderContents: (ids: string[]) => void;
}

const blankProject = { name: "", description: "" };

function contentIcon(type: ContentType) {
  if (type === "presentation") return <Slideshow fontSize="small" />;
  if (type === "animation") return <Movie fontSize="small" />;
  if (type === "doc") return <Article fontSize="small" />;
  return <Image fontSize="small" />;
}

export function ProjectSidebar({
  projects,
  projectContents,
  selectedProjectId,
  selectedContentId,
  activeView,
  loading,
  saving,
  onCreateProject,
  onSelectProject,
  onSelectContent,
  onArchiveContent,
  onShowArchived,
  onReorderProjects,
  onReorderContents,
}: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(selectedProjectId);
  const [projectDialogOpen, setProjectDialogOpen] = useState(false);
  const [projectDraft, setProjectDraft] = useState(blankProject);

  useEffect(() => {
    setExpandedProjectId(selectedProjectId);
  }, [selectedProjectId]);

  const activeContents = projectContents.filter((content) => !content.archived_at);
  const archivedCount = projectContents.filter((content) => content.archived_at).length;

  function reorder(ids: string[], draggedId: string, targetId: string) {
    const from = ids.indexOf(draggedId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0 || from === to) return ids;
    const next = [...ids];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
  }

  function submitProject() {
    if (!projectDraft.name.trim()) return;
    onCreateProject(projectDraft);
    setProjectDraft(blankProject);
    setProjectDialogOpen(false);
  }

  return (
    <Paper
      square
      elevation={0}
      sx={{
        borderRight: 1,
        borderColor: "divider",
        width: { xs: "100%", md: collapsed ? 64 : 320 },
        minWidth: { md: collapsed ? 64 : 320 },
        height: { xs: "auto", md: "100vh" },
        position: { xs: "relative", md: "sticky" },
        top: 0,
        p: collapsed ? 1 : 2,
        overflow: "auto",
        transition: "width 160ms ease, min-width 160ms ease",
      }}
    >
      <Stack spacing={2} sx={{ minHeight: "100%" }}>
        <Stack direction="row" alignItems="flex-start" justifyContent="space-between">
          {collapsed ? null : (
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 800 }}>
                Designer
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                Projects and generated content.
              </Typography>
            </Box>
          )}
          <Tooltip title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            <IconButton size="small" onClick={() => setCollapsed((value) => !value)}>
              {collapsed ? <ChevronRight /> : <ChevronLeft />}
            </IconButton>
          </Tooltip>
        </Stack>

        {collapsed ? (
          <Stack spacing={1} alignItems="center">
            <Tooltip title="New project">
              <IconButton color="primary" onClick={() => setProjectDialogOpen(true)}>
                <Add />
              </IconButton>
            </Tooltip>
            {projects.map((project) => (
              <Tooltip key={project.id} title={project.name}>
                <Button
                  variant={project.id === selectedProjectId ? "contained" : "outlined"}
                  onClick={() => onSelectProject(project.id)}
                  sx={{ minWidth: 40, width: 40, height: 40, p: 0 }}
                >
                  {project.name.slice(0, 1).toUpperCase()}
                </Button>
              </Tooltip>
            ))}
          </Stack>
        ) : (
          <>

        <Button startIcon={<Add />} variant="contained" fullWidth onClick={() => setProjectDialogOpen(true)}>
          New project
        </Button>

        <Divider />
        {loading ? <CircularProgress size={22} /> : null}
        <Box sx={{ minHeight: 0, flex: 1, overflow: "auto" }}>
          <List disablePadding>
            {projects.map((project) => {
              const expanded = expandedProjectId === project.id;
              const isSelected = project.id === selectedProjectId;
              const projectActive = isSelected && activeView !== "content";
              const contents = isSelected ? activeContents : [];
              return (
                <Box
                  key={project.id}
                  draggable
                  onDragStart={(event) => event.dataTransfer.setData("text/project-id", project.id)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    const draggedId = event.dataTransfer.getData("text/project-id");
                    if (draggedId) onReorderProjects(reorder(projects.map((item) => item.id), draggedId, project.id));
                  }}
                >
                  <ListItemButton
                    selected={projectActive}
                    onClick={() => {
                      onSelectProject(project.id);
                      setExpandedProjectId(expanded ? null : project.id);
                    }}
                    sx={{ borderRadius: 1, mb: 0.5 }}
                  >
                    <ListItemIcon sx={{ minWidth: 28, color: "text.secondary" }}>
                      <DragIndicator fontSize="small" />
                    </ListItemIcon>
                    <ListItemText
                      primary={project.name}
                      secondary={project.description}
                      primaryTypographyProps={{ fontWeight: 800, noWrap: true }}
                      secondaryTypographyProps={{ noWrap: true }}
                    />
                    {expanded ? <ExpandLess /> : <ExpandMore />}
                  </ListItemButton>
                  {expanded ? (
                    <Stack spacing={0.5} sx={{ pl: 1, mb: 1.5 }}>
                      {contents.map((content) => (
                        <ListItemButton
                          key={content.id}
                          draggable
                          onDragStart={(event) => event.dataTransfer.setData("text/content-id", content.id)}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={(event) => {
                            event.preventDefault();
                            const draggedId = event.dataTransfer.getData("text/content-id");
                            if (draggedId) onReorderContents(reorder(activeContents.map((item) => item.id), draggedId, content.id));
                          }}
                          selected={content.id === selectedContentId && activeView === "content"}
                          onClick={() => onSelectContent(content.id)}
                          sx={{ borderRadius: 1, minHeight: 40 }}
                        >
                          <ListItemIcon sx={{ minWidth: 34 }}>{contentIcon(content.type)}</ListItemIcon>
                          <ListItemText primary={content.title} primaryTypographyProps={{ noWrap: true }} />
                          <Tooltip title="Archive">
                            <IconButton
                              edge="end"
                              size="small"
                              onClick={(event) => {
                                event.stopPropagation();
                                onArchiveContent(content.id);
                              }}
                            >
                              <Archive fontSize="small" />
                            </IconButton>
                          </Tooltip>
                        </ListItemButton>
                      ))}
                      <ListItemButton
                        onClick={() => onShowArchived(project.id)}
                        sx={{ borderRadius: 1, color: "text.secondary", minHeight: 40 }}
                      >
                        <ListItemIcon sx={{ minWidth: 34 }}>
                          <Archive fontSize="small" />
                        </ListItemIcon>
                        <ListItemText primary={`Archived (${archivedCount})`} />
                      </ListItemButton>
                    </Stack>
                  ) : null}
                </Box>
              );
            })}
          </List>
        </Box>
          </>
        )}
      </Stack>

      <Dialog open={projectDialogOpen} onClose={() => setProjectDialogOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>New project</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              autoFocus
              label="Project name"
              value={projectDraft.name}
              onChange={(event) => setProjectDraft({ ...projectDraft, name: event.target.value })}
            />
            <TextField
              label="Description"
              value={projectDraft.description}
              onChange={(event) => setProjectDraft({ ...projectDraft, description: event.target.value })}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setProjectDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={submitProject} disabled={saving || !projectDraft.name.trim()}>
            Create
          </Button>
        </DialogActions>
      </Dialog>

    </Paper>
  );
}
