import { API_BASE_URL, del, get, patch, post } from "./client";

export type ContentType = "image" | "presentation" | "animation" | "doc";
export type ParameterType = "text" | "number" | "boolean" | "color" | "image_url" | "select" | "json";

export interface Project {
  id: string;
  name: string;
  description?: string | null;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectNote {
  id: string;
  project_id: string;
  text: string;
  source?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectConversation {
  id: string;
  project_id: string;
  content_id?: string | null;
  conversation_id: string;
  agent_id: string;
  title: string;
  is_primary: boolean;
  created_at: string;
}

export interface ProjectAsset {
  id: string;
  project_id: string;
  name: string;
  kind: "image" | "video" | "audio" | "font" | "file";
  mime_type: string;
  size_bytes: number;
  url: string;
  notes?: string | null;
  alt_text?: string | null;
  created_at: string;
}

export interface Parameter {
  id?: string;
  content_id?: string;
  slide_id?: string | null;
  scope?: "global" | "slide";
  name: string;
  type: ParameterType;
  value: unknown;
  config?: unknown;
  position?: number;
}

export interface ContentSlide {
  id: string;
  content_id: string;
  title: string;
  position: number;
  html: string;
  css?: string | null;
  js?: string | null;
  settings: Record<string, unknown>;
  parameters: Parameter[];
  archived_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Content {
  id: string;
  project_id: string;
  type: ContentType;
  title: string;
  position: number;
  width: number;
  height: number;
  html: string;
  css: string;
  js?: string | null;
  settings: Record<string, unknown>;
  parameters: Parameter[];
  slides: ContentSlide[];
  archived_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TemplateDetail {
  id: string;
  template_id: string;
  name: string;
  description?: string | null;
  width: number;
  height: number;
  html: string;
  css: string;
  js?: string | null;
  settings: Record<string, unknown>;
  parameters: Parameter[];
  position: number;
  created_at: string;
  updated_at: string;
}

export interface Template {
  id: string;
  project_id: string;
  type: ContentType;
  name: string;
  description?: string | null;
  position: number;
  details: TemplateDetail[];
  created_at: string;
  updated_at: string;
}

export interface ProjectDetail extends Project {
  notes: ProjectNote[];
  conversations: ProjectConversation[];
  assets: ProjectAsset[];
  contents: Content[];
  templates: Template[];
}

export interface ContentPayload {
  type: ContentType;
  title: string;
  width?: number;
  height?: number;
  html: string;
  css: string;
  js?: string | null;
  settings?: Record<string, unknown>;
  parameters?: Parameter[];
  slides?: Array<{
    title: string;
    html: string;
    css?: string | null;
    js?: string | null;
    settings?: Record<string, unknown>;
    parameters?: Parameter[];
    position?: number;
  }>;
}

export const assetUrl = (asset: ProjectAsset) => `${API_BASE_URL}${asset.url}`;

export const listProjects = () => get<Project[]>("/api/projects");

export const createProject = (body: { name: string; description?: string | null }) =>
  post<Project>("/api/projects", body);

export const getProject = (projectId: string) => get<ProjectDetail>(`/api/projects/${projectId}`);

export const updateProject = (projectId: string, body: { name: string; description?: string | null }) =>
  patch<Project>(`/api/projects/${projectId}`, body);

export const reorderProjects = (ids: string[]) => patch<Project[]>("/api/projects/reorder", { ids });

export const deleteProject = (projectId: string) => del<{ success: boolean }>(`/api/projects/${projectId}`);

export const addNote = (projectId: string, body: { text: string; source?: string | null }) =>
  post<ProjectNote>(`/api/projects/${projectId}/notes`, body);

export const addConversation = (
  projectId: string,
  body: { conversation_id: string; agent_id: string; title: string; is_primary: boolean; content_id?: string | null },
) => post<ProjectConversation>(`/api/projects/${projectId}/conversations`, body);

export const uploadAsset = (projectId: string, file: File) => {
  const body = new FormData();
  body.append("file", file);
  return post<ProjectAsset>(`/api/projects/${projectId}/assets`, body);
};

export const createContent = (projectId: string, body: ContentPayload) =>
  post<Content>(`/api/projects/${projectId}/contents`, body);

export const updateContent = (contentId: string, body: Partial<ContentPayload>) =>
  patch<Content>(`/api/contents/${contentId}`, body);

export const archiveContent = (contentId: string) => post<Content>(`/api/contents/${contentId}/archive`, {});

export const unarchiveContent = (contentId: string) => post<Content>(`/api/contents/${contentId}/unarchive`, {});

export const deleteContent = (contentId: string) => del<{ success: boolean }>(`/api/contents/${contentId}`);

export const reorderContents = (projectId: string, ids: string[]) =>
  patch<Content[]>(`/api/projects/${projectId}/contents/reorder`, { ids });

export const createSlide = (contentId: string, body: {
  title: string;
  html: string;
  css?: string | null;
  js?: string | null;
  settings?: Record<string, unknown>;
  parameters?: Parameter[];
  position?: number;
}) => post<ContentSlide>(`/api/contents/${contentId}/slides`, body);

export const updateSlide = (slideId: string, body: Partial<{
  title: string;
  html: string;
  css: string | null;
  js: string | null;
  settings: Record<string, unknown>;
  parameters: Parameter[];
  position: number;
}>) => patch<ContentSlide>(`/api/slides/${slideId}`, body);

export const archiveSlide = (slideId: string) => post<ContentSlide>(`/api/slides/${slideId}/archive`, {});

export const unarchiveSlide = (slideId: string) => post<ContentSlide>(`/api/slides/${slideId}/unarchive`, {});

export interface TemplatePayload {
  type: ContentType;
  name: string;
  description?: string | null;
  position?: number;
  details?: Array<{
    name: string;
    description?: string | null;
    width: number;
    height: number;
    html: string;
    css: string;
    js?: string | null;
    settings?: Record<string, unknown>;
    parameters?: Parameter[];
    position?: number;
  }>;
}

export interface TemplateDetailPayload {
  name: string;
  description?: string | null;
  width: number;
  height: number;
  html: string;
  css: string;
  js?: string | null;
  settings?: Record<string, unknown>;
  parameters?: Parameter[];
  position?: number;
}

export const createTemplate = (projectId: string, body: TemplatePayload) =>
  post<Template>(`/api/projects/${projectId}/templates`, body);

export const updateTemplate = (templateId: string, body: Partial<TemplatePayload>) =>
  patch<Template>(`/api/templates/${templateId}`, body);

export const deleteTemplate = (templateId: string) => del<{ success: boolean }>(`/api/templates/${templateId}`);

export const createTemplateDetail = (templateId: string, body: TemplateDetailPayload) =>
  post<TemplateDetail>(`/api/templates/${templateId}/details`, body);

export const updateTemplateDetail = (detailId: string, body: Partial<TemplateDetailPayload>) =>
  patch<TemplateDetail>(`/api/template-details/${detailId}`, body);

export const deleteTemplateDetail = (detailId: string) =>
  del<{ success: boolean }>(`/api/template-details/${detailId}`);
