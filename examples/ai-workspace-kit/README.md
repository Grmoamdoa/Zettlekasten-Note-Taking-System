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
   notes, and how much initial content to include. There is no form to fill out,
   no required wording, and no technical instruction to repeat. The uploaded
   file tells the AI how to construct and return the result.
3. Download the `.lattice` file returned by the AI.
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
> myself as I work.

The example deliberately has no binary attachments. Text alone is sufficient
for an AI to create folders, notebook and canvas notes, pages, formatted blocks,
and durable links. Images and PDFs are best added later in Lattice unless the
actual files are also supplied to the AI.

## Technical contract for the generating AI

The generating AI reads this contract directly from the uploaded reference;
the user does not need to mention any of it. The returned file must preserve
these wrapper values, including the complete `aiWorkspaceContract` object:

```json
{
  "format": "lattice-workspace",
  "formatVersion": 1,
  "schemaVersion": 3,
  "exportedAt": "an ISO-8601 timestamp",
  "aiWorkspaceContract": { "version": 1 },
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

Every text block must explicitly include `fontSize`, `lineHeight`, and
`"overflow": "shrink"`. A notebook page is exactly 820 by 1060 layout units:
keep every block inside those bounds and do not overlap text blocks. Use a
minimum authored font size of 12. If the content does not fit legibly, shorten
it or create another page instead of relying on Lattice's UI defaults. Lattice
preflights files carrying this contract before replacing the active workspace,
so invalid geometry, missing layout fields, unsafe HTML, duplicate IDs, and
broken references are rejected rather than imported silently.

Repository contributors can normalize a draft into the explicit reference
style with:

```sh
npm run prepare:ai-workspace -- input.lattice output.lattice
```
