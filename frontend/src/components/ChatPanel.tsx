import { Add, ContentCopy, History, Send } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { ReactNode, useState } from "react";
import { ProjectConversation } from "../api/designer";

interface Props {
  conversations: ProjectConversation[];
  selectedConversationId: string | null;
  conversation: ForgerConversation | null;
  draft: string;
  onSelectConversation: (conversationId: string) => void;
  onStartNewConversation: () => void;
  onDraftChange: (value: string) => void;
  onSendMessage: () => void;
}

function inlineMarkdown(text: string) {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > cursor) nodes.push(text.slice(cursor, match.index));
    const token = match[0];
    if (token.startsWith("`")) {
      nodes.push(<Box key={nodes.length} component="code" sx={{ px: 0.5, py: 0.15, bgcolor: "action.hover", borderRadius: 0.5 }}>{token.slice(1, -1)}</Box>);
    } else if (token.startsWith("**")) {
      nodes.push(<Box key={nodes.length} component="strong">{token.slice(2, -2)}</Box>);
    } else {
      const [, label, href] = token.match(/\[([^\]]+)\]\(([^)]+)\)/) ?? [];
      nodes.push(<a key={nodes.length} href={href} target="_blank" rel="noreferrer">{label}</a>);
    }
    cursor = match.index + token.length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function MarkdownText({ text }: { text: string }) {
  const blocks = text.split(/```/);
  return (
    <Stack spacing={1}>
      {blocks.map((block, index) => {
        if (index % 2 === 1) {
          const lines = block.replace(/^\w+\n/, "");
          return (
            <Box key={index} component="pre" sx={{ m: 0, p: 1.25, overflow: "auto", bgcolor: "action.hover", borderRadius: 1, fontSize: 13 }}>
              <code>{lines.trim()}</code>
            </Box>
          );
        }
        return block.split(/\n{2,}/).filter(Boolean).map((paragraph, paragraphIndex) => {
          const lines = paragraph.split("\n");
          const isList = lines.every((line) => /^[-*]\s+/.test(line.trim()));
          if (isList) {
            return (
              <Box key={`${index}-${paragraphIndex}`} component="ul" sx={{ my: 0, pl: 2.5 }}>
                {lines.map((line, lineIndex) => (
                  <li key={lineIndex}><Typography component="span">{inlineMarkdown(line.replace(/^[-*]\s+/, ""))}</Typography></li>
                ))}
              </Box>
            );
          }
          return (
            <Typography key={`${index}-${paragraphIndex}`} sx={{ whiteSpace: "pre-wrap", lineHeight: 1.55 }}>
              {inlineMarkdown(paragraph)}
            </Typography>
          );
        });
      })}
    </Stack>
  );
}

export function ChatPanel({
  conversations,
  selectedConversationId,
  conversation,
  draft,
  onSelectConversation,
  onStartNewConversation,
  onDraftChange,
  onSendMessage,
}: Props) {
  const [historyOpen, setHistoryOpen] = useState(false);
  return (
    <Box sx={{ height: "100%", minHeight: 0, display: "grid", gridTemplateRows: "auto minmax(0, 1fr) auto", overflow: "hidden" }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ pb: 1.5, borderBottom: 1, borderColor: "divider" }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 800 }}>Project chat</Typography>
          <Typography variant="body2" color="text.secondary">
            {conversation ? conversation.title : "New chat"}
          </Typography>
        </Box>
        <Tooltip title="Chat history">
          <IconButton onClick={() => setHistoryOpen(true)}>
            <History />
          </IconButton>
        </Tooltip>
      </Stack>

      <Stack spacing={2} sx={{ py: 2, pr: 1, overflow: "auto", minHeight: 0 }}>
        {!conversation ? (
          <Typography color="text.secondary">Write a message to start a new project chat.</Typography>
        ) : null}
        {conversation?.messages.map((message) => {
          const isUser = message.role === "user";
          return (
            <Box key={message.messageId}>
              <Box sx={{ display: "flex", justifyContent: isUser ? "flex-end" : "flex-start" }}>
              <Box
                sx={{
                  maxWidth: isUser ? "72%" : "min(820px, 100%)",
                  minWidth: 0,
                  px: isUser ? 1.5 : 0,
                  py: isUser ? 1.25 : 0,
                  borderRadius: isUser ? 1.5 : 0,
                  bgcolor: isUser ? "action.hover" : "transparent",
                }}
              >
                <MarkdownText text={message.text} />
              </Box>
              </Box>
              <Box sx={{ display: "flex", justifyContent: isUser ? "flex-end" : "flex-start", mt: 0.25 }}>
                <Tooltip title="Copy">
                  <IconButton size="small" sx={{ width: 22, height: 22 }} onClick={() => void navigator.clipboard?.writeText(message.text)}>
                    <ContentCopy sx={{ fontSize: 13 }} />
                  </IconButton>
                </Tooltip>
              </Box>
            </Box>
          );
        })}
        {conversation?.activeRun && conversation.activeRun.status !== "completed" ? (
          <Alert severity="info">{conversation.activeRun.status}</Alert>
        ) : null}
      </Stack>

      <Stack spacing={1} sx={{ pt: 1.5, pb: 0.5, borderTop: 1, borderColor: "divider" }}>
        <TextField
          fullWidth
          multiline
          minRows={2}
          maxRows={5}
          label="Message"
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
        />
        <Stack direction="row" justifyContent="space-between">
          <Button size="small" startIcon={<Add />} onClick={onStartNewConversation}>
            New chat
          </Button>
          <Button size="small" startIcon={<Send />} variant="contained" onClick={onSendMessage} disabled={!draft.trim()}>
            Send
          </Button>
        </Stack>
      </Stack>

      <Drawer anchor="right" open={historyOpen} onClose={() => setHistoryOpen(false)}>
        <Box sx={{ width: 360, p: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 800, mb: 1 }}>Chat history</Typography>
          <List disablePadding>
            {conversations.map((item) => (
              <ListItemButton
                key={item.id}
                selected={item.id === selectedConversationId}
                onClick={() => {
                  onSelectConversation(item.id);
                  setHistoryOpen(false);
                }}
                sx={{ borderRadius: 1 }}
              >
                <ListItemText
                  primary={item.title}
                  secondary={item.is_primary ? "Primary" : new Date(item.created_at).toLocaleString()}
                  primaryTypographyProps={{ noWrap: true }}
                />
              </ListItemButton>
            ))}
          </List>
        </Box>
      </Drawer>
    </Box>
  );
}
