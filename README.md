# System models

Draws a system as small 3D models with typed messages moving between them, from a plain-text description. You can step inside anything, from the machines down to the code, compare two versions to see what a change does to the system, and mark what is only planned or on its way out, to see the system after each step of a plan.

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

## See it

    npm run build           # needs Node 20.19 or later, and npm ci once, for Palette

Open `packages/viewer/dist/index.html` in a browser. It is the whole viewer in one file: the examples, an editor and your own documents. There is no server.

**Data model**, at the bottom of the drawing, shows the entities as an ERD: their fields, and which of them belong to which, one or many. Bike hire among the examples starts from one.

**Find**, beside it, finds a part, a type or a flow by its name or by any word about it, such as its note, its state or its fields, and goes there. `/` opens it. The arrow keys go from part to part, Enter steps inside and Backspace comes out.

**Follow the lines**, in the panel of a part, lights up everything it reaches, or everything that reaches it, over all levels. It stays lit while you step in and out. A click on a line shows all that runs along it, and a right click picks a part, or a whole floor, without stepping inside.

**Lines** puts away a kind of line, such as everything that is only read. The parts stay where they are, and what is put away isn't followed either.

**Walk through it**, in the panel of a flow, shows one step at a time, with what it sends, by which operation, and which other flows it sets off. The arrow keys go to the next step and back.

**Where the code is:** write `file: src/booking.ts:12` under a part, and its panel shows that, with a button that copies it. With an address at the part around it, such as `file: https://github.com/acme/shop/blob/main`, it is a link. What has parts in it lists the files in there, and Find knows them too.

**Two systems, one set of types:** put the types in a document of their own that starts with `library Shared types`, and write `use Shared types` in both. Where only one document is at hand, as in artifacts, it can carry a copy of the library, see `with` in `FORMAT.md`.

**A plan in steps:** write `steps: Web shop, Kitchen screen, No more paper` at the left edge, `planned: Web shop` under what a step brings, and `until: No more paper` under what goes with one. Then choose how far to go, and see the system as it is after each step. **Hide the rest** leaves out what isn't there yet, or any more. Bakery orders among the examples does that.

![A bakery's orders after the second of three steps: the kitchen screen is there, and copying the order book by night is gone](pictures/plan-steps.png)

**A design and the platform it runs on:** describe the design by itself, and the version on the platform as another system that says `does Parcel lockers` and, under its parts, which of the design's parts they do. The panel then shows for each part of the design what it asked for, what does it, and what was lost. Parcel lockers on Cell among the examples does that.

![Letters to send, a queue in the design, done on Cell by a database and an alarm](pictures/design-on-cell.png)

**Many types:** put them in groups, with `groups:` at the left edge and lines such as `Orders: Order, PlaceOrder` under it. Each group gets a frame in the data model and a heading in every list. Museum among the examples does that.

![The data model of a museum, its entities in five groups](pictures/type-groups.png)

![The data model of a bike hire system: nine entities with their fields and the lines between them](pictures/data-model.png)

**In [Cell](https://github.com/phantamorphism/workerd-desktop)**, as an app in which people and agents edit systems together: `cell install phantamorphism/system-models`. [More on that](packages/artifact/README.md#in-cell), such as bringing along documents that you have.

## Put it in a page

    import { mount } from 'system-models';
    import chat, { documents } from 'system-models-examples/chat';

    const model = mount(document.getElementById('here'), {
      text: chat.text,
      before: chat.before,          // optional: how it read before, so that the reader can see what changed
      documents,                    // optional: the libraries and systems that the text names
      theme: 'auto',                // or 'light', 'dark'
      onProblems: list => {},       // after each reading: [{ line, message }], empty when all is well
      onChange: state => {},        // the reader moved, picked, paused or compared, or the text changed
      onOpen: name => {},           // the reader wants another document. Without it, none is offered
      onFile: place => {}           // the reader wants the code: { part, file, line, url }. Without it, an address opens in a new tab
    });

    model.update({ text: next });   // any of the above, at any time, and `comparing`, `playing`, `place`
    model.update({ onlyBuilt: true });     // acts it out without what the text says is `planned`
    model.update({ step: 'Web shop', hideRest: true });  // as it is after that step, without what isn't there. Also a number: 0 is today. `null` is the whole plan
    model.update({ hide: ['read'] });       // without the lines that only read
    model.update({ place: { data: true } });  // the data model. `{}` leads back to the top
    model.light(['Note keeper'], '#c05');  // for a moment, such as what somebody else has just changed
    model.state;                    // { at, flow, data, node, type, comparing, playing, planned, onlyBuilt, steps, step, rest, hideRest, differs, problems, notices }
    model.destroy();                // the element is as it was

- The element decides the size. Without a height it is 340 pixels high.
- Any number can stand on one page. Each lives in a shadow root and keeps its own state, so styles, ids and keys never meet the page's or each other's. Nothing is hung on the window or the document, and nothing is stored.
- `panel` can be `false`, or an element of yours to put the details in. `controls: false` leaves out the buttons (Pause, What changed, and Only what is built where something is planned, or a list of the steps where there are any), and `controls: 'play'` only What changed, for a host with a button of its own. `keys: false` leaves out the keys, which otherwise work while the focus is inside. `model.press(event)` hands it one from elsewhere on the page.
- `scroll: 'page'` lets the mouse wheel and a finger scroll the page until someone clicks into the drawing. `scroll: 'drawing'` always gives them to the drawing.
- Everything around the drawing is made of [Palette](https://github.com/phantamorphism/palette), which the build puts in from `package.json`. Its styles and tokens stay inside the shadow roots, so a page that has Palette too, in another version or with a look of its own, isn't changed by it and doesn't change it.
- It loads nothing. It uses the fonts Geist, Geist Serif and Geist Mono around the drawing, and Schibsted Grotesk and JetBrains Mono in it, if the page has them, and the reader's own system fonts if not. A page with a content security policy has to allow inline styles. Browsers: Safari 17.5, Chrome 123, Firefox 125, or later.
- For a page that lays something over the lower end of the drawing: set `--foot` on the element to its height, and nothing that is read or pressed stands under it.

`packages/library/types/index.d.ts` describes all of it. The build writes three files to `packages/library/dist/`:

| File | For |
|---|---|
| `system-models.js` | an import, in a page or with a bundler |
| `system-models.global.js` | one plain script with nothing to load, for a sandboxed frame. It adds one name, `SystemModels` |
| `parse.js` | a server or a worker: only the reading and the checks |

`packages/examples/dist/two-models.html` shows two models on one page.

## Check a text without a browser

    import { check, parse, compare } from 'system-models/parse';

    check(text, { documents });     // { name, kind, problems: [{ line, message }], notices: [{ message, at }] }

A text that is wrong or half written never throws.

## What is where

| Path | What it is |
|---|---|
| `packages/library/` | `system-models`: the parser, the layout, the drawing, the simulation, and `mount` |
| `packages/viewer/` | the viewer: a page of its own that uses the library as any other page would |
| `packages/examples/` | `system-models-examples`: the example systems in `systems/`, the platform libraries in `libraries/`, each built as a module of its own |
| `packages/artifact/` | `system-models-artifact`: system models as a type of [artifacts](https://github.com/phantamorphism/artifacts), documents that agents and people edit together. `npm run artifacts` shows it |
| `packages/blueprint/` | System models as a graph, on top of Blueprint, which is not in this repository. See its [README](packages/blueprint/README.md). |
| `FORMAT.md` | the whole language, written so that an agent can use it |
| `tools/look.cjs` | checks one description and draws every level of it as PNG, or the whole after each step of its plan. What it uses is found beside it, then in the examples |
| `tools/icons.cjs` | turns SVG icons into lines of a description |
| `tools/read-code.cjs` | reads a TypeScript project and prints its modules, interfaces and dependencies, and with `--files` where each of them is |
| `tools/bundle.mjs` | joins the modules into single files for the builds |

`systems/NAME.before.txt` and `NAME.after.txt` are the two sides of a change. To add a system, put its text there and its name in `packages/examples/catalog.json`. A new target is a new folder in `packages/`, added to `workspaces` in `package.json`.

## Test it

    npm ci
    npm test                # builds, then runs every test

## Versions

Every merge to main gets the next small version, as a tag such as `v0.3.1`, from `.github/workflows/versions.yml`. Once a day the same file moves `"follows"` in `package.json` to a small new version of artifacts, if the tests pass. So nobody raises the last number. If a change may ask for changes in a project that uses this one, or looks different there, raise the middle number of `version` in `package.json` in the same pull request. The packages in `packages/` are only used from here, so they keep their own number. [How it works](https://github.com/phantamorphism/workerd-desktop/tree/main/.github/actions/versions).

## Licence

MIT, see `LICENSE`. That covers this project's own code and texts, not the icons and code that others made: those keep their owners' terms, listed in `packages/examples/ICONS.md`. The library holds none of them. Each example module that does starts with their terms, and so does any page built from it.
