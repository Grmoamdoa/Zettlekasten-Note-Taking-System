# AI-generated workspace example for Lattice

`sample-ai-generated-zettelkasten.lattice` is a real, importable Lattice
workspace and a format reference for an AI. A person can upload this one file,
describe the workspace they want in ordinary language, and ask the AI to return
a new `.lattice` file based on that description.

The aim is a useful starting foundation, not a complete or final knowledge
base. The AI can establish broad folders, maps, starter notes, project areas,
prompts, and a few meaningful connections. The person can then develop the
workspace through normal use.

## How to use it

1. Upload `sample-ai-generated-zettelkasten.lattice` to an AI that can read and
   return files.
2. Describe the desired workspace naturally. Mention whatever feels relevant:
   its purpose, major areas, current interests or projects, useful starter
   notes, and how much initial content to include. There is no form to fill out.
3. Ask the AI to use the attached file as the exact technical format reference
   and return a downloadable, uncompressed JSON file with a `.lattice`
   extension.
4. In Lattice, export the current workspace as a backup. Importing another
   workspace replaces the active local workspace.
5. Open the workspace menu, choose **Import workspace**, and select the newly
   generated file.

For example, a person could simply say:

> Build me a starting workspace for learning documentary filmmaking. I want
> broad areas for story development, interviewing, cinematography, sound,
> editing, research, and active films. Add a home note that explains the
> structure, a few genuinely useful starter notes in each area, and links where
> the relationship is obvious. Keep it lightweight because I want to shape it
> myself as I work. Return the result as `documentary-workspace.lattice`.

The example deliberately has no binary attachments. Text alone is sufficient
for an AI to create folders, notebook and canvas notes, pages, formatted blocks,
and durable links. Images and PDFs are best added later in Lattice unless the
actual files are also supplied to the AI.

## Technical contract for the generating AI

The returned file must preserve these wrapper values:

```json
{
  "format": "lattice-workspace",
  "formatVersion": 1,
  "schemaVersion": 3,
  "exportedAt": "an ISO-8601 timestamp",
  "workspace": {},
  "attachments": []
}
```

Within `workspace`, every ID must be unique and every referenced folder, note,
page, block, and link target must exist. `workspace.schemaVersion` must also be
`3`. The first note should be a useful home or start-here note. Keep
`templateLayouts`, `files`, `notebookTemplates`, and `trash` as arrays even when
they are empty. Every page needs `blocks`, `strokes`, `regions`, and
`attachments` arrays. Text blocks store safe HTML fragments; scripts,
event-handler attributes, and non-web protocols must never be included.
