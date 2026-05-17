import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { DeleteForever, RestoreFromTrash } from "@mui/icons-material";
import { Alert, Box, IconButton, Paper, Stack, Tab, Tabs, Tooltip, Typography } from "@mui/material";
import {
  addConversation,
  addNote,
  archiveContent,
  archiveSlide,
  Content,
  ContentSlide,
  createProject,
  createSlide,
  createTemplate,
  createTemplateDetail,
  deleteContent,
  deleteProject,
  deleteTemplate,
  deleteTemplateDetail,
  getProject,
  listProjects,
  Project,
  ProjectDetail,
  reorderContents,
  reorderProjects,
  unarchiveContent,
  updateContent,
  updateSlide,
  uploadAsset,
} from "./api/designer";
import { AssetsPanel } from "./components/AssetsPanel";
import { ChatPanel } from "./components/ChatPanel";
import { ContentEditor } from "./components/ContentEditor";
import { NotesPanel } from "./components/NotesPanel";
import { ProjectHeader } from "./components/ProjectHeader";
import { ProjectSidebar } from "./components/ProjectSidebar";
import { PresentMode } from "./components/PresentMode";
import { TemplatesPanel } from "./components/TemplatesPanel";
import { exportContent } from "./lib/contentExport";
import { AGENT_ID, CONTENT_AGENT_ID } from "./lib/designPreview";

type ProjectTabKey = "notes" | "assets" | "chat" | "templates";
type AppView = "project" | "content" | "archived";

export default function App() {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const autoReloadedRunIdsRef = useRef<Set<string>>(new Set());
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProjectDetail | null>(null);
  const [selectedContentId, setSelectedContentId] = useState<string | null>(null);
  const [selectedSlideId, setSelectedSlideId] = useState<string | null>(null);
  const [view, setView] = useState<AppView>("project");
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [conversation, setConversation] = useState<ForgerConversation | null>(null);
  const [selectedContentConversationId, setSelectedContentConversationId] = useState<string | null>(null);
  const [contentConversation, setContentConversation] = useState<ForgerConversation | null>(null);
  const [projectTab, setProjectTab] = useState<ProjectTabKey>("chat");
  const [composingNewChat, setComposingNewChat] = useState(false);
  const [composingNewContentChat, setComposingNewContentChat] = useState(false);
  const [newNote, setNewNote] = useState("");
  const [newMessage, setNewMessage] = useState("");
  const [newContentMessage, setNewContentMessage] = useState("");
  const [draftContent, setDraftContent] = useState<Content | null>(null);
  const [draftSlide, setDraftSlide] = useState<ContentSlide | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visibleContents = useMemo(
    () => detail?.contents.filter((content) => !content.archived_at) ?? [],
    [detail],
  );
  const archivedContents = useMemo(
    () => detail?.contents.filter((content) => content.archived_at) ?? [],
    [detail],
  );
  const selectedContent = useMemo(
    () => visibleContents.find((content) => content.id === selectedContentId) ?? visibleContents[0] ?? null,
    [selectedContentId, visibleContents],
  );
  const selectedSlide = useMemo(
    () =>
      selectedContent?.type === "presentation"
        ? selectedContent.slides.find((slide) => slide.id === selectedSlideId) ?? selectedContent.slides[0] ?? null
        : null,
    [selectedContent, selectedSlideId],
  );
  const activeSlide = draftSlide ?? selectedSlide;
  const activeSlideIndex = draftContent?.slides.findIndex((slide) => slide.id === activeSlide?.id) ?? -1;
  const projectConversations = useMemo(
    () => detail?.conversations.filter((item) => !item.content_id) ?? [],
    [detail],
  );
  const contentConversations = useMemo(
    () => detail?.conversations.filter((item) => item.content_id === selectedContent?.id) ?? [],
    [detail, selectedContent?.id],
  );

  useEffect(() => {
    void loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProjectId) void loadProject(selectedProjectId);
  }, [selectedProjectId]);

  useEffect(() => {
    setDraftContent(selectedContent ? structuredClone(selectedContent) : null);
  }, [selectedContent]);

  useEffect(() => {
    setDraftSlide(selectedSlide ? structuredClone(selectedSlide) : null);
  }, [selectedSlide]);

  useEffect(() => {
    if (composingNewChat) {
      setConversation(null);
      return;
    }
    const current = projectConversations.find((item) => item.id === selectedConversationId) ?? projectConversations[0];
    if (!current || !window.forgerApp?.getCodexConversation) {
      setConversation(null);
      return;
    }
    setSelectedConversationId(current.id);
    void window.forgerApp.getCodexConversation(current.conversation_id).then(setConversation);
  }, [composingNewChat, projectConversations, selectedConversationId]);

  useEffect(() => {
    if (composingNewContentChat) {
      setContentConversation(null);
      return;
    }
    const current = contentConversations.find((item) => item.id === selectedContentConversationId) ?? contentConversations[0];
    if (!current || !window.forgerApp?.getCodexConversation) {
      setContentConversation(null);
      return;
    }
    setSelectedContentConversationId(current.id);
    void window.forgerApp.getCodexConversation(current.conversation_id).then(setContentConversation);
  }, [composingNewContentChat, contentConversations, selectedContentConversationId]);

  useEffect(() => {
    if (!window.forgerApp?.onCodexConversationEvent) return undefined;
    return window.forgerApp.onCodexConversationEvent((event) => {
      if (event.conversation.conversationId === conversation?.conversationId) {
        setConversation(event.conversation);
      }
      if (event.conversation.conversationId === contentConversation?.conversationId) {
        setContentConversation(event.conversation);
      }
      const run = event.conversation.activeRun;
      const isActiveDesignerConversation =
        event.conversation.conversationId === conversation?.conversationId ||
        event.conversation.conversationId === contentConversation?.conversationId;
      if (detail?.id && isActiveDesignerConversation && run?.status === "completed" && !autoReloadedRunIdsRef.current.has(run.runId)) {
        autoReloadedRunIdsRef.current.add(run.runId);
        void loadProject(detail.id);
      }
    });
  }, [conversation?.conversationId, contentConversation?.conversationId, detail?.id]);

  async function loadProjects() {
    setLoading(true);
    setError(null);
    try {
      const rows = await listProjects();
      setProjects(rows);
      setSelectedProjectId((current) => current ?? rows[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Designer");
    } finally {
      setLoading(false);
    }
  }

  async function loadProject(projectId: string) {
    setError(null);
    const project = await getProject(projectId);
    const activeContents = project.contents.filter((content) => !content.archived_at);
    setDetail(project);
    setSelectedContentId((current) =>
      current && activeContents.some((content) => content.id === current)
        ? current
        : activeContents[0]?.id ?? null,
    );
    const nextContent = activeContents.find((content) => content.id === selectedContentId) ?? activeContents[0];
    setSelectedSlideId((current) =>
      current && nextContent?.slides.some((slide) => slide.id === current)
        ? current
        : nextContent?.slides[0]?.id ?? null,
    );
  }

  async function handleReloadView() {
    if (!detail) return;
    await loadProject(detail.id);
  }

  async function handleCreateProject(projectDraft: { name: string; description: string }) {
    if (!projectDraft.name.trim()) return;
    setSaving(true);
    try {
      const created = await createProject({
        name: projectDraft.name.trim(),
        description: projectDraft.description.trim() || null,
      });
      await loadProjects();
      setSelectedProjectId(created.id);
      setView("project");
      setProjectTab("chat");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create project");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddNote() {
    if (!detail || !newNote.trim()) return;
    await addNote(detail.id, { text: newNote.trim(), source: "user" });
    setNewNote("");
    await loadProject(detail.id);
  }

  async function handleArchiveContent(contentId: string) {
    if (!detail) return;
    await archiveContent(contentId);
    await loadProject(detail.id);
    setSelectedContentId((current) => (current === contentId ? null : current));
    if (selectedContentId === contentId) setView("project");
  }

  async function handleUnarchiveContent(contentId: string) {
    if (!detail) return;
    await unarchiveContent(contentId);
    await loadProject(detail.id);
  }

  async function handleDeleteContent(contentId: string) {
    if (!detail) return;
    if (!window.confirm("Permanently delete this content?")) return;
    try {
      await deleteContent(contentId);
      setSelectedContentId((current) => (current === contentId ? null : current));
      await loadProject(detail.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete content");
    }
  }

  async function handleDeleteProject() {
    if (!detail) return;
    if (!window.confirm(`Delete project "${detail.name}" and all of its local Designer data?`)) return;
    try {
      await deleteProject(detail.id);
      setDetail(null);
      setSelectedContentId(null);
      setSelectedSlideId(null);
      setView("project");
      const rows = await listProjects();
      setProjects(rows);
      setSelectedProjectId(rows[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete project");
    }
  }

  async function handleCreateSlide() {
    if (!draftContent || draftContent.type !== "presentation") return;
    const slide = await createSlide(draftContent.id, {
      title: `Slide ${draftContent.slides.length + 1}`,
      html: "<h2>{{parameter:title}}</h2><p>{{parameter:subtitle}}</p>",
      css: null,
      js: null,
      settings: {},
      parameters: [],
      position: draftContent.slides.length,
    });
    if (detail) await loadProject(detail.id);
    setSelectedSlideId(slide.id);
  }

  async function handleSaveContent() {
    if (!draftContent) return;
    setSaving(true);
    try {
      const saved = await updateContent(draftContent.id, {
        title: draftContent.title,
        width: draftContent.width,
        height: draftContent.height,
        html: draftContent.html,
        css: draftContent.css,
        js: draftContent.js,
        settings: draftContent.settings,
        parameters: draftContent.parameters.map((parameter, position) => ({ ...parameter, position })),
      });
      let savedSlide: ContentSlide | null = null;
      if (draftSlide) {
        savedSlide = await updateSlide(draftSlide.id, {
          title: draftSlide.title,
          html: draftSlide.html,
          css: draftSlide.css ?? null,
          js: draftSlide.js ?? null,
          settings: draftSlide.settings,
          parameters: draftSlide.parameters.map((parameter, position) => ({ ...parameter, position, scope: "slide" })),
          position: draftSlide.position,
        });
      }
      setDraftContent(saved);
      setDraftSlide(savedSlide);
      if (detail) await loadProject(detail.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save content");
    } finally {
      setSaving(false);
    }
  }

  async function handleArchiveSlide(slideId: string) {
    if (!detail) return;
    await archiveSlide(slideId);
    await loadProject(detail.id);
    setSelectedSlideId(null);
  }

  async function handleUploadAsset(event: ChangeEvent<HTMLInputElement>) {
    if (!detail || !event.target.files?.[0]) return;
    await uploadAsset(detail.id, event.target.files[0]);
    event.target.value = "";
    await loadProject(detail.id);
  }

  async function handleCreateConversation(scope: "project" | "content") {
    if (!detail || !window.forgerApp?.createCodexConversation) {
      setError("Forger conversations are not available in this runtime.");
      return null;
    }
    const content = scope === "content" ? selectedContent : null;
    if (scope === "content" && !content) return null;
    const created = await window.forgerApp.createCodexConversation({
      title: content ? `${content.title} chat` : detail.name,
      agentId: content ? CONTENT_AGENT_ID : AGENT_ID,
      metadata: content ? { projectId: detail.id, contentId: content.id } : { projectId: detail.id },
    });
    const linked = await addConversation(detail.id, {
      conversation_id: created.conversationId,
      agent_id: content ? CONTENT_AGENT_ID : AGENT_ID,
      title: created.title,
      is_primary: content ? contentConversations.length === 0 : projectConversations.length === 0,
      content_id: content?.id ?? null,
    });
    await loadProject(detail.id);
    if (content) {
      setSelectedContentConversationId(linked.id);
      setContentConversation(created);
      setComposingNewContentChat(false);
    } else {
      setSelectedConversationId(linked.id);
      setConversation(created);
      setComposingNewChat(false);
    }
    return created;
  }

  function handleNewChatDraft() {
    setComposingNewChat(true);
    setSelectedConversationId(null);
    setConversation(null);
    setNewMessage("");
  }

  function handleNewContentChatDraft() {
    setComposingNewContentChat(true);
    setSelectedContentConversationId(null);
    setContentConversation(null);
    setNewContentMessage("");
  }

  async function handleSendMessage() {
    if (!newMessage.trim() || !window.forgerApp?.sendCodexConversationMessage) return;
    const activeConversation = conversation ?? (await handleCreateConversation("project"));
    if (!activeConversation) return;
    const context = detail
      ? `Designer project id: ${detail.id}\nProject name: ${detail.name}\nUse Designer MCP tools for changes.`
      : undefined;
    const updated = await window.forgerApp.sendCodexConversationMessage({
      conversationId: activeConversation.conversationId,
      message: newMessage.trim(),
      context,
    });
    setNewMessage("");
    setConversation(updated);
  }

  async function handleSendContentMessage() {
    if (!newContentMessage.trim() || !window.forgerApp?.sendCodexConversationMessage || !selectedContent) return;
    const activeConversation = contentConversation ?? (await handleCreateConversation("content"));
    if (!activeConversation) return;
    const context = detail
      ? `Designer project id: ${detail.id}\nProject name: ${detail.name}\nDesigner content id: ${selectedContent.id}\nContent title: ${selectedContent.title}\nContent type: ${selectedContent.type}\nUse Designer MCP tools for changes.`
      : undefined;
    const updated = await window.forgerApp.sendCodexConversationMessage({
      conversationId: activeConversation.conversationId,
      message: newContentMessage.trim(),
      context,
    });
    setNewContentMessage("");
    setContentConversation(updated);
  }

  async function handleReorderProjects(ids: string[]) {
    setProjects((current) => ids.map((id) => current.find((project) => project.id === id)).filter(Boolean) as Project[]);
    await reorderProjects(ids);
    await loadProjects();
  }

  async function handleReorderContents(ids: string[]) {
    if (!detail) return;
    setDetail({ ...detail, contents: ids.map((id) => detail.contents.find((content) => content.id === id)).filter(Boolean) as Content[] });
    await reorderContents(detail.id, ids);
    await loadProject(detail.id);
  }

  async function handleCreateTemplate(draft: { type: Content["type"]; name: string; description: string }) {
    if (!detail || !draft.name.trim()) return;
    await createTemplate(detail.id, {
      type: draft.type,
      name: draft.name.trim(),
      description: draft.description.trim() || null,
      details: [],
    });
    await loadProject(detail.id);
  }

  async function handleDeleteTemplate(templateId: string) {
    if (!detail) return;
    if (!window.confirm("Delete this template and its details?")) return;
    await deleteTemplate(templateId);
    await loadProject(detail.id);
  }

  async function handleCreateTemplateDetail(
    templateId: string,
    draft: { name: string; description: string },
    source: Content | null,
  ) {
    if (!detail || !draft.name.trim()) return;
    const width = source?.width ?? 1200;
    const height = source?.height ?? 800;
    await createTemplateDetail(templateId, {
      name: draft.name.trim(),
      description: draft.description.trim() || null,
      width,
      height,
      html: source?.html ?? "",
      css: source?.css ?? "",
      js: source?.js ?? null,
      settings: source?.settings ?? {},
      parameters: source?.parameters ?? [],
    });
    await loadProject(detail.id);
  }

  async function handleDeleteTemplateDetail(detailId: string) {
    if (!detail) return;
    await deleteTemplateDetail(detailId);
    await loadProject(detail.id);
  }

  async function handleExport() {
    if (!draftContent || !detail) return;
    await exportContent(draftContent, detail.assets);
  }

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default", color: "text.primary" }}>
      <Box
        sx={{
          display: { xs: "block", md: "grid" },
          gridTemplateColumns: { md: "auto minmax(0, 1fr)" },
          minHeight: "100vh",
        }}
      >
        <ProjectSidebar
          projects={projects}
          projectContents={detail?.contents ?? []}
          selectedProjectId={selectedProjectId}
          selectedContentId={selectedContentId}
          activeView={view}
          loading={loading}
          saving={saving}
          onCreateProject={handleCreateProject}
          onSelectProject={(projectId) => {
            setSelectedProjectId(projectId);
            setView("project");
            setProjectTab("chat");
          }}
          onSelectContent={(contentId) => {
            setSelectedContentId(contentId);
            setView("content");
          }}
          onArchiveContent={handleArchiveContent}
          onShowArchived={(projectId) => {
            setSelectedProjectId(projectId);
            setView("archived");
          }}
          onReorderProjects={handleReorderProjects}
          onReorderContents={handleReorderContents}
        />

        <Box
          sx={{
            p: { xs: 2, md: 3 },
            minWidth: 0,
            minHeight: "100vh",
          }}
        >
          {error ? <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert> : null}
          {!detail ? (
            <Paper variant="outlined" sx={{ p: 4 }}>
              <Typography variant="h6">Create a project to start designing.</Typography>
            </Paper>
          ) : (
            <Stack
              spacing={2.25}
              sx={{
                minWidth: 0,
                minHeight: view === "project" ? { md: "calc(100vh - 48px)" } : undefined,
                height: view === "project" ? { md: "calc(100vh - 48px)" } : undefined,
                overflow: view === "project" ? "hidden" : "visible",
              }}
            >
              {view !== "content" ? (
                <ProjectHeader
                  detail={detail}
                  onDeleteProject={view === "project" ? handleDeleteProject : undefined}
                  onReload={handleReloadView}
                />
              ) : null}

              {view === "project" ? (
                <Box
                  sx={{
                    minHeight: 0,
                    flex: 1,
                    overflow: "hidden",
                    display: "grid",
                    gridTemplateRows: "auto minmax(0, 1fr)",
                  }}
                >
                  <Tabs
                    value={projectTab}
                    onChange={(_, value) => setProjectTab(value)}
                    sx={{ borderBottom: 1, borderColor: "divider", minHeight: 44 }}
                  >
                    <Tab value="chat" label="Chat" />
                    <Tab value="notes" label="Notes" />
                    <Tab value="assets" label="Assets" />
                    <Tab value="templates" label="Templates" />
                  </Tabs>
                  <Box sx={{ minWidth: 0, minHeight: 0, overflow: projectTab === "chat" ? "hidden" : "auto", pt: 2 }}>
                  {projectTab === "notes" ? <NotesPanel notes={detail.notes} draft={newNote} onDraftChange={setNewNote} onAddNote={handleAddNote} /> : null}
                  {projectTab === "assets" ? <AssetsPanel assets={detail.assets} onUploadAsset={handleUploadAsset} /> : null}
                  {projectTab === "templates" ? (
                    <TemplatesPanel
                      templates={detail.templates}
                      currentContent={draftContent}
                      onCreateTemplate={handleCreateTemplate}
                      onDeleteTemplate={handleDeleteTemplate}
                      onCreateDetail={handleCreateTemplateDetail}
                      onDeleteDetail={handleDeleteTemplateDetail}
                    />
                  ) : null}
                  {projectTab === "chat" ? (
                    <ChatPanel
                      conversations={projectConversations}
                      selectedConversationId={selectedConversationId}
                      conversation={conversation}
                      draft={newMessage}
                      onSelectConversation={(conversationId) => {
                        setComposingNewChat(false);
                        setSelectedConversationId(conversationId);
                      }}
                      onStartNewConversation={handleNewChatDraft}
                      onDraftChange={setNewMessage}
                      onSendMessage={handleSendMessage}
                      title="Project chat"
                      emptyText="Write a message to start a new project chat."
                    />
                  ) : null}
                  </Box>
                </Box>
              ) : null}

              {view === "archived" ? (
                <Paper variant="outlined" sx={{ p: 2 }}>
                  <Typography variant="h6" sx={{ fontWeight: 800 }}>Archived content</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
                    Archived items are hidden from the normal project content list.
                  </Typography>
                  <Stack spacing={1}>
                    {archivedContents.length === 0 ? (
                      <Typography color="text.secondary">No archived content.</Typography>
                    ) : null}
                    {archivedContents.map((content) => (
                      <Paper key={content.id} variant="outlined" sx={{ p: 1.5 }}>
                        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }} justifyContent="space-between">
                          <Box>
                            <Typography sx={{ fontWeight: 700 }}>{content.title}</Typography>
                            <Typography variant="body2" color="text.secondary">{content.type} · {content.width}x{content.height}</Typography>
                          </Box>
                          <Stack direction="row" spacing={1}>
                            <Tooltip title="Unarchive">
                              <IconButton onClick={() => handleUnarchiveContent(content.id)}>
                                <RestoreFromTrash />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Permanently delete">
                              <IconButton color="error" onClick={() => handleDeleteContent(content.id)}>
                                <DeleteForever />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        </Stack>
                      </Paper>
                    ))}
                  </Stack>
                </Paper>
              ) : null}

              {view === "content" ? (
                <ContentEditor
                  assets={detail.assets}
                  draftContent={draftContent}
                  selectedSlide={draftSlide}
                  saving={saving}
                  iframeRef={iframeRef}
                  onSelectSlide={setSelectedSlideId}
                  onCreateSlide={handleCreateSlide}
                  onArchiveSlide={handleArchiveSlide}
                  onDraftChange={setDraftContent}
                  onSlideChange={setDraftSlide}
                  onSaveContent={handleSaveContent}
                  onExport={handleExport}
                  onPresent={() => setPresenting(true)}
                  onReload={handleReloadView}
                  contentChat={
                    <ChatPanel
                      conversations={contentConversations}
                      selectedConversationId={selectedContentConversationId}
                      conversation={contentConversation}
                      draft={newContentMessage}
                      onSelectConversation={(conversationId) => {
                        setComposingNewContentChat(false);
                        setSelectedContentConversationId(conversationId);
                      }}
                      onStartNewConversation={handleNewContentChatDraft}
                      onDraftChange={setNewContentMessage}
                      onSendMessage={handleSendContentMessage}
                      title="Content chat"
                      emptyText="Write a message to start a new content chat."
                    />
                  }
                />
              ) : null}
            </Stack>
          )}
        </Box>
      </Box>
      {presenting && draftContent?.type === "presentation" && activeSlide ? (
        <PresentMode
          content={draftContent}
          assets={detail?.assets ?? []}
          slide={activeSlide}
          slideIndex={Math.max(0, activeSlideIndex)}
          slideCount={draftContent.slides.length}
          onPrevious={() => {
            const previous = draftContent.slides[Math.max(0, activeSlideIndex - 1)];
            if (previous) setSelectedSlideId(previous.id);
          }}
          onNext={() => {
            const next = draftContent.slides[Math.min(draftContent.slides.length - 1, activeSlideIndex + 1)];
            if (next) setSelectedSlideId(next.id);
          }}
          onClose={() => setPresenting(false)}
        />
      ) : null}
    </Box>
  );
}
