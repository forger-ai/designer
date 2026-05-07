import { NoteAdd } from "@mui/icons-material";
import { Button, Paper, Stack, TextField, Typography } from "@mui/material";
import { ProjectNote } from "../api/designer";

interface Props {
  notes: ProjectNote[];
  draft: string;
  onDraftChange: (value: string) => void;
  onAddNote: () => void;
}

export function NotesPanel({ notes, draft, onDraftChange, onAddNote }: Props) {
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction={{ xs: "column", md: "row" }} spacing={1}>
        <TextField fullWidth label="Project note" value={draft} onChange={(event) => onDraftChange(event.target.value)} />
        <Button startIcon={<NoteAdd />} variant="contained" onClick={onAddNote}>Add</Button>
      </Stack>
      <Stack spacing={1.5} sx={{ mt: 2 }}>
        {notes.map((note) => (
          <Paper key={note.id} variant="outlined" sx={{ p: 1.5 }}>
            <Typography>{note.text}</Typography>
            <Typography variant="caption" color="text.secondary">{note.source || "note"}</Typography>
          </Paper>
        ))}
      </Stack>
    </Paper>
  );
}
