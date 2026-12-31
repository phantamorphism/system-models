# System models

A system model is a description in plain text that is drawn as small 3D models with typed messages moving between them. People watch it in a browser and step into the parts. You write the text. You never place or draw anything.

## Make one

`artifact_create` with `type: "systemmodel"`, a `title` and the whole description inside `<model><source>`:

    {"artifact": "notes", "type": "systemmodel", "title": "Notes",
     "content": "<model><source>\nsystem Notes\n\nentity Note as page\n  text: text\n\nserver Server\n  actor Note keeper\n  database Notes\n\nflow Save every 5s\n  Note keeper -> Notes: Note\n</source></model>"}

Or create it without content and send the text with `artifact_systemmodel_write`.

## Change one

- `artifact_read` gives the text exactly as it is. Read it before you change it.
- `artifact_systemmodel_edit` replaces exact text: `{"edits": [{"old": "…", "new": "…"}]}`. Quote whole lines with their indentation. An empty `old` adds to the end.
- `artifact_systemmodel_rename` changes a name everywhere it is used. Don't do that with edits.
- `artifact_systemmodel_write` replaces the whole text. Use it for a new start, not for a change.
- Ids belong to lines. You meet them in notes about what others changed and in what somebody has selected. `artifact_read` with `node` shows that line with what is inside it, and `artifact_move` moves it with all of that.

## What the reply tells you

Whatever you send is stored, also when it is half finished. Lines that can't be read are left out of the drawing and listed in the reply, and under the text when you read it, on lines that start with `#!`. Those lines aren't part of the document. Finish with none left.

"Worth a look" is not a mistake. It is something the text says about the system, such as a message that can arrive twice where that isn't safe. Fix it, or tell the person.

## A good one

- Types first, then the parts, then the flows.
- 3 to 8 parts on a level. Put more inside something.
- Names as people say them: "Thumbnail jobs", not "thumbJobsQ2".
- Every part is in a flow, or holds one that is.
- For a change people should see before it counts, make a draft with `artifact_fork`.

