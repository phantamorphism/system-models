# System models

Draws a system as small 3D models with typed messages moving between them, from a plain-text description. You can step inside anything, from the machines down to the code, and compare two versions to see what a change does to the system.

![A live chat system: a browser app, Cloudflare parts and the messages between them](pictures/live-chat.png)

    system Notes

    entity Note as page
      id: id
      text: text
    message SaveNote
      note: Note

    browser Browser
      component Editor
    server Server
      actor Note keeper
        state: note, editors
      database Notes

    flow Save every 5s
      Editor -> Note keeper: SaveNote
      Note keeper -> Notes: Note

## Run it

    python3 build.py        # writes dist/index.html, the whole page in one file

Open `dist/index.html` in a browser. There is nothing to install and no server.

## Test it

    npm ci
    npm test                # builds, then runs every test

## What is where

| Path | What it is |
|---|---|
| `FORMAT.md` | the whole language, written so that an agent can use it |
| `systems/` | the example systems and the platform libraries. `NAME.before.txt` and `NAME.after.txt` are the two sides of a change |
| `js/` | the parser, the layout, the drawing, the simulation and the page |
| `tools/look.cjs` | checks one description and draws every level of it as PNG |
| `tools/icons.cjs` | turns SVG icons into lines of a description |
| `tools/read-code.cjs` | reads a TypeScript project and prints its modules, interfaces and dependencies |
| `licenses/` | licence texts for the icons and code that others made |
| `ICONS.md` | where the icons come from and on what terms |

To add a system, put its text in `systems/` and its name in the list in `build.py`.

## Licence

MIT, see `LICENSE`. That covers this project's own code and texts, not the icons and code that others made: those keep their owners' terms, listed in `ICONS.md`.
