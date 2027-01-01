# How a system is described

Plain text. Indentation means "inside". An agent can write or edit it; the page draws every level, flow and change from it.
Examples: `packages/examples/systems/*.txt`. Run `npm run build` to rebuild the page (`packages/viewer/dist/index.html`).

    system Photo sharing
    about One line on what it is for.

    entity Photo as picture        # a noun. It owns a colour, wherever it travels
      about One picture, as it was uploaded      # what it means, for whoever reads. No colon, so it isn't a field
      id: id
      owner: User                  # a field may be another type
    message UploadPhoto            # asked of someone. Takes the colour of the entity it carries
      photo: Photo
    event PhotoReady               # something that happened
      photo: Photo

    contract FrameSource           # a promise several things can keep
      gives: Frame

    cloud Cloudflare               # <kind> <name>, names are unique in a system
      worker Photos API
        route POST /photos
          step Check session
            note: Optional, one sentence
      actor Lead agent
        is: Agent                  # keeps this contract
        state: history, open tasks

    flow Upload every 9s                                   # starts on a clock
      Upload button -> Check session: UploadPhoto          # sends
      Check session ~> Photo files: Photo                  # streams
      Check session <- sessions: Session                   # reads
      Camera or Network stream ~> Frame source: Frame      # either one
    flow Make thumbnails when Thumbnail jobs gets MakeThumb, 1 in 5   # starts on an arrival

- `#` starts a comment, up to the end of the line. In a line of words, such as `note:` or `about`, only `#` with a space after it does, so `note: Waits for #12` keeps all of its text.
- `file:` under a part says where its code is: a path from the top of the repository, with the line if that helps, or an address. Paths inside a part with an address go on from there, so the panel can lead to them. A folder ends with a slash. What changed tells when something moved to another file, and not when only its line did, or the version in its address.

        worker Sales API
          file: https://github.com/acme/shop/blob/main
          step Place booking
            file: src/booking.ts:12

- Under a type every line with a colon is a field. Worth a look says so when one reads like a note or a plan.
- A line in a flow runs once whoever starts it was last reached in that flow.
- `planned` under a part or a flow says that it isn't built yet, and `planned: second version` says when it will be. What is inside such a part isn't built either, nor any line to it. It is drawn faintly. **Only what is built** acts the system out without it, so it shows how far the system gets today. What changed says what has been built since.

        worker Summaries
          planned: second version
        flow Summarise when Articles gets Article
          planned
          Articles -> Summaries: Article

  - Under a field it is about that field alone. Under a type it has no colon, so that it isn't a field, and then it is about all of the type and every line that carries it. In the data model they are drawn faintly, with the lines that start from them.

        entity Article as page
          title: text
          summary: text
            planned: second version
        entity Digest
          planned second version
          articles: Article[]

- Linking to a container enters it through its first child.
- `called: Front desk` under a part or a flow is what people read, while its name stays the same everywhere else. A change to it is a change, not a new part.
- `like: An agent` under a part says that it works like another part, so that what is inside is described once. Its lines then stand for the way through the other: here what the Planner sends the Builder goes through an inbox too.

        worker An agent
          queue Inbox
          process Loop
            is: Agent
        worker Builder
          like: An agent
        flow Plan every 9s
          Planner -> Builder: Task

  - What it doesn't say itself it has from the other: its contract, and the lines `delivers`, `keeps`, `retries`, `works`, `lag` and `repeat`. How many there are, who can reach it and where its dead letters go stay its own.
  - A line of dashes and dots joins the two. Only what the text says of each is acted out.
- Under `is:` stands what a part doesn't keep of a contract, line by line. What isn't named is kept. So two platforms can keep the same contract and still differ:

        contract Host
          run: Task -> Result
          sleep: until
          files: path -> text
        cloud Small cloud
          is: Host
            files: in part, no folders       # the words after the comma are for whoever reads
            sleep: missing

  - It works under `is:` in a shape too, for every part of that kind, and then `sleep: kept` under a part takes it back.
  - Worth a look names a line of a flow that uses `by sleep` what isn't there, or only in part. In a design that is put on a platform it is what was lost, and the panel says it of whatever a part could be swapped for.
- `link A -> B: Type` at the top level is a line that is there but that no flow runs along.
- `new` before a type starts a fresh one. `+ink`, `+box`, `+text` mark a picture as it passes.
- A plan can have steps, in their order, on one line at the left edge. `planned` and `until` then name them:

      steps: Web shop, Kitchen screen, No more paper

      server Shop server
        planned: Web shop                # there once this step is done
      files Order book
        until: No more paper             # there until this step is done, and gone from then on
      flow Print it for the book every 11s
        planned: Web shop
        until: No more paper             # both is fine
        Shop server -> Order book: Order

  - The page then offers **Today** and each step, and draws and acts out the system as it is after it: what isn't built yet faintly, what is gone as an outline. **Hide the rest** leaves both out. **The whole plan** is everything at once.
  - A field or a type can name a step too, and the data model then follows the plan.
  - What is inside a part comes and goes with it, and so does every line to it. So a flow that two steps share can name both the old part and the new one.
  - What names no step counts as after the last one, and is there under **Later**. Worth a look says so when a name is meant as a step and isn't one.
  - `until: second version` works without steps too, and then there is **Today** and **Later**.
  - In a system that stands in another, steps of the same name are the same. The list is that of the outer one.
- Many types are easier to read in groups, given once at the left edge:

      groups:
        Orders: Order, PlaceOrder, CakeReady
        Kitchen: Bake

  - Each group has a frame of its own in the data model, and a heading wherever types are listed. A type keeps its name, and everything that uses it goes on using that.
  - A type is in one group at most. Those in none come last. A type from a library stays in the group that it has there, unless it is put in another here.
  - Without groups, more than twenty types are listed as entities, messages and events.
- The entities are also drawn as a data model, an ERD: a card for each with its fields, and a line from each field that names another entity. The type says how many: `User` one, `User?` none or one, `User[]` any number, `User | Team` one of the two.
  - A field doesn't say how many share what it names, so its own end of the line is drawn as any number. Two entities that name each other get a line for each field, marked only at the end that the field speaks of.
  - Messages and events aren't in it. A system can be nothing but its entities, with no parts or flows yet.
- Looks for entities: picture, ticket, coin, page, terminal, bubble, tag, drop, key, person, bolt, box.
- Kinds with their own body: server, laptop, phone, board, sensor, valve, browser, tab, component, webworker, serviceworker, cloud, worker, process, cluster, pod, container, queue, topic, database, table, bucket, files, actor, person, route, step, camera, model, external, clock, module, interface, class, function. Any other word works and gets a plain block.
- New bodies and icons are defined in the same text, at the top level:

      shape gateway                      # then use it as a kind: gateway Front gate
        about: checks who may come in
        box 70 30 6                      # width, depth, height
        box 12 26 46 at -26 0 6          # "at X Y Z" is the middle of its base. Without it, a solid stands on the last one
        box 12 26 46 at 26 0 6
          right rect 8 10 10 20 ink      # draws on the last solid: its left, right or top face
        prism 6 24 14 at 0 0 52          # sides, radius, height

      look receipt                       # then: entity Receipt as receipt
        path M7 0H31V27L19 24L7 27Z      # marks on a card 38 wide and 28 high
        line 12 8 26 8 white

  - Solids: box, roof (width depth height), cylinder, glass (radius height), cone (bottom top height), prism (sides radius height), ball (radius).
  - Marks: rect X Y W H, circle X Y R, line X Y X Y, path (SVG path data), text X Y SIZE WORDS. All but text can end with a style: on a face ink, dark, screen, slot, fade, light; on an icon colour, white, deep, ink.
  - A plot is 80 by 80 and 100 high; anything bigger is shrunk to fit. Far solids are drawn first, whatever the order in the text.
  - A shape can borrow: `like: queue` makes it behave like a queue, and look like one unless it has solids of its own. `like` can name another shape too.
  - `tag: SQS` names it, on a small nameplate if it has no icon. `in: pod` makes it an error to put one anywhere else.
  - A shape or look named like a built-in one replaces it in that system. Each system has its own.
- Documents refer to each other by the name on their first line. There are no addresses or versions: a set of documents is one folder.

      library Finance                    # types, shapes, looks and contracts, no parts or flows
      entity Money as tag
        value: decimal

      system Card payment
      use Finance                        # or: use Finance, People
      external Payment provider
        from: Provider platform          # a whole system stands in this part

      system Provider platform
      outside cloud Any shop             # stands in for whoever it talks to

  - `use` brings in everything a library holds, including what that library uses. Imported entities keep the library's colour where they can.
  - The same name from two places with different meanings is an error, never a silent pick.
  - `outside` parts let a system be drawn on its own. They fall away when it stands in another, and what they used to send has to come from the host.
  - Lines to a system's inner parts read `Payment provider/Payment record`. The part's own name leads to its first inner part.
  - Lines that cross in or out are checked against what the inner system says it takes and gives, from its lines to and from its `outside` parts.
  - Circles are reported. A change in a library or an inner system shows under What changed in every system built on it, and is accepted in its own document.
- A document can carry another one with it, for where only this one is at hand, such as an artifact. So two documents can use one set of types:

      system Shop front
      use Shared types                   # the same as ever

      with library Shared types          # or: with system Provider platform. At the left edge, and the whole document inside
        entity Order as page
          id: id
        message PlaceOrder
          order: Order

  - It is a copy. It doesn't follow the other document by itself, and it goes before one of the same name that is at hand. Where both are there, Worth a look says when they differ.
  - It belongs to this document, so whoever can read this one can read all of it.
  - What it holds is still its own: it needs `use` or `from:` like any other document, and the same names inside it don't meet the ones out here.
- One system can carry out another, such as a design put on a platform. Each stays a document of its own:

      system Parcel lockers on Cell
      use Cell
      does Parcel lockers                # the design. Found like any other document, and its types aren't brought in

      cellobject Wall
        cellstorage Records
          does: Doors, Letters to send   # these parts of the design. Several parts can do one
        cellalarm Send again
          does: Letters to send

  - A part with the same name as one in the design counts as doing it, unless a `does:` line says who does.
  - **How it does Parcel lockers**, in the panel, lists the parts of the design. Each leads to a view of its own: what the design asked for, what does it here, and what was lost: a promise that nobody who does it makes, or a type that none of them gets or sends. What is inside those who do it counts too, and what passes between two parts that one part does here isn't lost.
  - Worth a look names the parts that nothing does, and those that lose something. What is planned here shows as not built yet.
- Libraries that come with it: Cloudflare, AWS, Google Cloud, Kubernetes and Databases, each with a library of icons beside it (sources and terms in ICONS.md), and Cell, which draws its parts without icons. `use AWS`, then `sqs Order queue`. No two of them use the same word, so one system can use them all. Open a library on the page to see its words.
- Code goes inside whatever runs it (a process, a worker, a pod), and holds only more code. Describe what others depend on, not every function:

      worker Sales API
        module booking
          exposes: placeBooking, BookingStore     # what other modules may use
          function placeBooking
            takes: BuySeat                        # a flow that sends it anything else is an error
            gives: Booking
            uses: BookingStore, other/helper      # depends on. "module/name" when two share a name
          interface BookingStore                  # one method a line, and it counts as a contract
            save: Booking
            find: id -> Booking?
        module storage
          class AuroraStore
            is: BookingStore                      # keeps that interface

  - `tools/read-code.cjs SRC_DIR --host "worker API"` reads a TypeScript project and prints this level. For a change, run it on both versions and give each the other with `--with`, so both are folded the same way. It says on stderr what it left out. With `--files src/` every part also says which file and line it is from. See `packages/examples/systems/code.*.txt`.
  - `is: One, Two` when a class keeps more than one interface.
  - `uses` stays inside one running thing. Between two of them, write a message in a flow.
  - Inside code the page draws dependencies, and the messages that cross the edge. Following a flow shows the messages between functions.
  - The page points out, under Worth a look: modules that depend on each other in a circle, use of a part its module doesn't expose, and use of a class directly when it keeps an interface. What changed says which of those are new.
- Icons: any SVG file becomes an `icon` block. `node tools/icons.cjs NAME=FILE.svg --from "Pack, version, licence"` prints it (also `PACK.json#icon` for Iconify sets and React icon modules), and dropping an SVG on the page does the same.

      icon rocket                        # marks on a card 100 by 100. "fill COLOUR PATH", "cut" for even-odd, "line COLOUR WIDTH PATH"
        from: Tabler, MIT
        fill #326ce5 M0 0L100 0L100 100Z

      shape launcher
        like: worker
        cylinder 30 8
        icon rocket 64 14                # SIZE DEPTH: cut out in clay, standing. "icon rocket 50 6 lies" lays it flat. "at X Y Z" places it

  - `as: published` in an icon block keeps the artwork exactly as its owner drew it, on a card facing us. Use it for packs whose terms don't let you change the artwork.
  - A shape with `like: queue` and nothing but icons keeps the queue's own body, with the icon on it or behind it (y below -9).
  - `entity Photo as rocket` uses an icon as the look of what moves.
- What a part really does. A kind says it in its shape block, a part can say otherwise, and it is acted out:

      shape sqs
        like: queue
        tag: SQS                         # its name in messages. Drawn as a nameplate only when there is no icon
        is: SQS                          # the contract below comes with it
        delivers: at least once          # or at most once, exactly once, about once. At least once: some things arrive twice
        keeps: 14 days                   # holds what nobody has taken, so a failure is tried again
        retries: 3
        works: 10 at a time              # the rest wait in line
        lag: 2 s                         # reads can be this far behind (seconds on the drawing, not a promise)
        called by: lambda, worker        # who can reach it. Anything else is an error. Matches a kind or what it is like, or anything around the caller
        written by: aurora               # only who may change it. Anyone may still read
        calls: lambda, sqs               # who it can send to
        limit: 256 KB a message          # any number of these, shown in the panel
      contract SQS                       # its real operations, one a line
        SendMessage: body -> message id

      sqs Orders                         # on a part, any of the lines above, and:
        fails: 1 in 5                    # for the drawing: every other failure works on a second try
        dead letters: Failed orders      # draws the line there
        repeat: safe                     # also fine on a kind. Getting the same thing twice does no harm
        copies: 3                        # or: one for each Order. Then each order has one of its own

      flow Buy every 4s
        Shop -> Orders: PlaceOrder by SendMessage    # which operation. Checked against the contract
      flow Expire when Seat map gets Hold, after 10s # an alarm or a delay

  - What finds a flow or a part busy waits. When more than a few wait for a flow, it runs several times at once. So nothing is lost for being too much, and a pile that keeps growing is there to see.
  - `copies: one for each Order` names a type. What one of them does never holds up another: with `works: 1 at a time` only what is about the same order waits. Worth a look names what comes in without saying which order it is about.
  - `works` and `fails` on a part you can step into hold for whatever crosses into it.
  - Old data read from something that lags is followed onwards, into whatever stores it and whoever reads that.
  - Worth a look also points out: things that can arrive twice where that isn't safe, failures with nowhere to go, reads that can see old data right after a write, something that arrives at a queue, topic, route or step and goes nowhere from there, a field that names a type that isn't there, and a line between two tables with no field behind it.
  - What changed says what a swap does to behaviour, not only to names. A part that moved and changed says both.
- A change is two descriptions, before and after (`photos.before.txt`, `photos.after.txt`). The difference is worked out, never written by hand. A flow that starts in another way or has other steps is named with them, and so is a note that reads differently.

Code: in `packages/library/src`, `model.js` reads and compares, `forms.js` draws the bodies and types, `shapes.js` the ones a text defines, `imports.js` joins documents, `design.js` says how one carries out another, `code.js` works out dependencies in code, `place.js` where the code of a part is, `icons.js` reads SVG and carves it, `nature.js` says how parts behave, `plan.js` what is there at each step of a plan, `groups.js` which types belong together, `scene.js` lays out one level, `data.js` the data model, `reach.js` follows the lines from a part, `find.js` finds something by a word, `route.js` finds the roads, `sim.js` runs the flows, `mount.js` is the live view. `packages/viewer/app.js` is the page round it.
Tests: `npm ci`, then `npm test`. In `packages/library/test`, `parse.cjs` reads without a browser, `types.cjs` checks the types and `mount.cjs` mounts models in a simulated page. In `packages/examples/test`, `docs.cjs` checks documents that refer to each other, `code.cjs` code and the platform libraries, `modules.cjs` the built modules. In `packages/viewer/test`, `walk.cjs` presses everything in the viewer, `shapes.cjs` defines new shapes, `pages.cjs` moves between documents, `icons.cjs` reads SVG and adds icons. `tools/test/read-code.cjs` checks the TypeScript reader. `node tools/look.cjs FILE.txt OUT_DIR` checks one document and draws all its levels.
