## A system model

A document is a system: parts inside parts, the types that move between them, and flows that say who sends what to whom. It is drawn in 3D, as a board and as text, and the flows are acted out. It is a graph of Blueprint, so everything below about graphs holds. This is what the kinds here mean.

### Two ways to write it

- **For a new system**, send a description to `artifact_systemmodel_describe`. It is the shortest way, see the example below.
- **For a change**, use `artifact_systemmodel_edit` with operations by id. The query `outline` shows the ids, and `text` the whole system as a description.

```
system Photo sharing
about People upload pictures, and everybody sees them small.
use Cloudflare

entity Photo as picture
  id: id
  owner: User
message MakeThumb
  photo: Photo

person Visitor
cfworker Photos API
  note: Checks who is asking
  file: src/api.ts
r2 Photo files
cfqueue Thumbnail jobs
  dead letters: Failed jobs
cfqueue Failed jobs
cfworker Thumbnailer
  repeat: safe

flow Upload every 9s
  Visitor -> Photos API: Photo
  Photos API ~> Photo files: Photo
  Photos API -> Thumbnail jobs: MakeThumb
flow Make thumbnails when Thumbnail jobs gets MakeThumb, 1 in 2
  Thumbnail jobs -> Thumbnailer: MakeThumb
  Thumbnailer <- Photo files: Photo
```

In a flow, `->` sends, `~>` streams and `<-` reads. `A or B -> C: Photo` is either one. `new Photo` starts a fresh one, `+box` marks it as it passes, `by SendMessage` names the operation of the other end's contract.

### As a graph

- **Parts** are nodes of kinds such as server, worker, process, queue, topic, database, table, bucket, files, actor, person, route, step, camera, model, external, browser, phone, cloud, cluster, pod, container, clock, and code: module, interface, class, function. A library brings more: put `@system-models/aws` into the vocabulary and use `sqs`, `lambda` and so on. The query `kinds` lists them.
- **Types** are nodes of the kind entity (a noun, it owns a color wherever it travels), message (asked of someone) or event (something that happened), with their fields in `props.fields`. A field that isn't built yet has `planned` beside its name and type, "yes" or when it will be. A type that isn't has the status `planned`. Their id is their name, such as `MakeThumb`. They stand in the node `types`, and so do contracts (`contract.SQS`), looks and icons. Make that node (kind `shelf`) if it isn't there. Another name for one of these goes through `artifact_systemmodel_rename`, never through its label.
- **Groups of types**: a node of the kind `shelf` inside `types`, with the types in it, such as `{ "id": "types.orders", "parent": "types", "kind": "shelf", "label": "Orders" }`. A type keeps its id, and everything that uses it goes on using that. `artifact_systemmodel_group` makes one and puts types in it. Give more than twenty types groups by what they are about. Without any they stand apart as entities, messages and events.
- **Lines** are edges: `message`, `stream` or `read`, with `props.type`, the id of the type they carry. A read goes from what is read to who reads it. `reference` joins two tables whose rows name each other's, and nothing moves along it. `uses` joins code to code in the same running thing.
- **Flows** need `props`: { "every": 9 } for a clock, or { "when": "thumbnail-jobs", "gets": "MakeThumb", "nth": 2, "after": 3 }. Their steps are lines, in order. A step runs once whoever starts it was last reached in the flow. Step props: `or`, `new`, `marks`, `by`.
- **What a part is like** stands in its props: `state` (what it holds), `delivers`, `keeps`, `retries`, `works` (at a time), `lag`, `failsOneIn`, `deadLetters`, `repeat`, `copies`, `each` (there is one of it for each of this type, such as one record for each `Order`), `calledBy`, `limits`, `is` (the contract it keeps), `promise` (the lines of that contract that it keeps "in part" or that are "missing", each with `name`, `how` and maybe `why`), `like` (the id of another part that it works like: what it doesn't say itself it has from there, and its lines stand for the way through that one, so what is inside is described once). It is acted out, and what follows from it is reported: things that can arrive twice where that isn't safe, failures with nowhere to go, reads that see old data. A part that isn't built yet has the status `planned`, and in the prop `planned` when it will be.
- **Where the code of a part is** stands in its `ref`: `{ "type": "file", "value": "src/booking.ts:12" }`, a path from the top of the repository, or `{ "type": "url", "value": "https://github.com/acme/shop/blob/main" }`. Paths inside a part with an address go on from there.
- **A plan in steps**: one node of the kind `plan` in `types`, with the steps in their order, `"steps": [{ "name": "Web shop" }, { "name": "No more paper" }]`. A part or a flow with a step's name in `planned` is there once that step is done, and one with it in `until` is gone from then on. The 3D view then shows the system after each step.
- A kind of your own: `artifact_systemmodel_kind` with the lines of its shape. Solids: `box W D H`, `roof W D H`, `cylinder R H`, `glass R H`, `cone BOTTOM TOP H`, `prism SIDES R H`, `ball R`, each with an optional `at X Y Z`, on a plot of 80 by 80 and 100 high. A solid without `at` stands on the last one. `right rect 8 10 10 20 ink` draws on the last solid's left, right or top face. `like: queue` makes it behave and look like one, `tag: SQS` names it. Any line about what a part is like can stand there too.
- **Types that several systems share** stand in a library of their own, a text that starts with `library Shared types`. Hand it to `artifact_systemmodel_bring` in each system that uses them. It is kept as a node of the kind `document`, and its types are used as if they were described here: a line carries `PlaceOrder`, though no node has that id. It is a copy. When the library changes, bring it again. Whoever can read the system can read the copy, so ask when you aren't sure that they may. A whole system goes in the same way, and a part shows it with `from`.
- **A system that carries out another**, such as a design put on a platform: bring the design in with `design: true`, and give each part the prop `does` with the names of the design's parts that it does. Parts of the same name are matched by themselves. `issues` then says what nothing does and what was lost, and the query `design` gives all of it.
- Looks for entities: picture, ticket, coin, page, terminal, bubble, tag, drop, key, person, bolt, box.

### A good system model

- Name parts after what they are in this system, and types after what they mean. One noun, one type. What a type means, where its name doesn't say it all, goes into its `summary`.
- Put into the graph what somebody would ask about. Three to seven parts on one level.
- Every line belongs to a flow. A flow starts on a clock or when something arrives.
- After a change ask for `issues`. What is worth a look is often a real gap in the design.
