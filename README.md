# On Paper

**Burn your home down. On paper.** Draw a plan of your home or the place where you work, or bring one you already have. Touch a room to set it on fire, and see who can't get out. Then change the answer.

[Try it](https://on-paper.amplify.app). It needs no account, and your plan and its picture stay on your device.

![The hall is on fire and the plan has come apart. Two sleepers nobody can reach are orange.](docs/fire.jpg)

A drawn escape plan doesn't answer back. You can mark two ways out of every room and never notice that the only way to your daughter runs through the hall. On Paper finds that room for you.

## What it does

1. **Draw.** Start at the front door and touch the paper flaps: each one unfolds a room. Pull a wall, a door, or a window to where it really is. Touch a wall to put one more door or window in it. Add a back door, a fire escape, a balcony, or another floor. Then say who sleeps where, and touch the rooms that have a smoke alarm.
   Or skip the drawing: [bring a photo or a PDF](#a-plan-you-already-have) of a plan, right from the first screen.
2. **Burn.** Touch any room. The rooms it cuts off fall from the sheet, and the people left behind turn orange.
3. **Fix.** On Paper suggests one change at a time, starting with the one that stops somebody from being left behind.
4. **Drill.** Pick a meeting place and lock the phone. The alarm rings, the clock runs, and you touch each name as they arrive.
5. **Print.** One page for the fridge, with the ways out, what to buy, and who wakes whom.

![Drawing an apartment with a balcony and a fire escape: paper flaps stick out of every wall where another room could go.](docs/drawing.jpg)

## A plan you already have

Take a photo of the plan in your papers, a screenshot of it, or the PDF itself. On Paper finds the walls and lays a sheet of paper on every room, puts in the doors and windows it can see, and guesses which room is which. Then it asks about what a picture can't tell: where the front door is, and who sleeps where.

![The picture of a plan on a blue table. Its lines are chalk now, and a sheet of paper lies on every room.](docs/plan.jpg)

Mistakes are fixed with a finger. Touch a paper to take it off, touch a bare room to cover it, pull an edge, or draw a frame around a room that wasn't found. If nothing can be made out, you can still trace the whole plan that way.

In a longer document, its pages are spread out on the table, and you touch the one with the plan. On Paper looks for the drawing between the writing, the tables, and the photos of the house, and draws a dashed frame around it. If that is the wrong place, draw the frame yourself.

![Four pages of a document on a blue table. Two of them show a floor each and are framed: one with the front door, one more above it.](docs/pages.jpg)

For a home with several floors, touch the page of every floor, bring one picture per floor, or one picture with all of them next to each other.

The reader is in [`public/read.js`](public/read.js). It is plain geometry with no trained model and no server, so the picture never leaves the device. PDF pages are drawn by [PDF.js](https://github.com/mozilla/pdf.js), which is fetched only when somebody brings a PDF.

## Where you work

A shop, a café, or an office gets a sheet of its own, white on blue. Nobody sleeps there, so the questions are different: who hears the alarm, who checks the storeroom, and is the back door ever locked while people are inside?

![A fire in the dining room of a café. Nothing warns whoever is in the restroom.](docs/work.jpg)

## How it decides

The rules are simple and strict on purpose. They are all in [`public/core.js`](public/core.js).

- A burning room can't be crossed, from the first second.
- Nobody wakes up unless an alarm rings. An alarm rings for a fire in its own room, on its own floor, or on a floor below it. If the fire starts in your own bedroom, only an alarm in that room wakes you.
- Small children and older adults need somebody to reach them, unless they have practiced getting out alone.
- A window is a way out on the ground floor, or on the next two floors with an escape ladder. It has to face the street, not a closed yard.
- A back door or a fire escape is a way out like the front door. A balcony is one only when it's low enough. Higher up, it's a place to wait and be seen.
- Smoke climbs open stairs, but it doesn't go down them.
- At work, people get out when they hear the alarm or when it's somebody's job to check their room. A door that is sometimes locked doesn't count.

On Paper doesn't predict flames, smoke, or seconds, and it is not a substitute for advice from your fire department. A business may also need an evacuation plan by law, and this page doesn't replace it. The rules follow the [escape planning advice from NFPA](https://www.nfpa.org/education-and-research/home-fire-safety/escape-planning).

## Run it

You need Node.js 22 or newer. There is nothing to install and nothing to build.

```bash
npm start        # the site on http://localhost:5197
npm test         # the rules and the reader, in about fifteen seconds
npm run check    # the whole site in a real Chrome, in about seven minutes
```

`npm run check` looks for Chrome in the usual places. Set `CHROME` to its path if it's somewhere else, or `SITE` to an address to check a deployed copy.

## How it's tested

The rules are written twice, the second time in a different way and only for the tests. `npm test` builds 14,000 random homes and 6,000 workplaces, burns every room in each one, and compares both answers for every person: 457,203 outcomes. Other tests check that:

- no suggested change ever leaves anybody worse off
- however a home is drawn, and whatever is moved in it afterward, its front door leads outside and every window that counts faces the street
- the reader finds the rooms, doors, and windows of made-up plans in six drawing styles, also in bad photos: askew, in a shadow, out of focus
- the plan is found on a page that also has writing, a table, a photo of the house, or a frame around the sheet
- every home made from a picture can be burned: no rooms overlap, and each one can be reached from the front door
- the drill file is silent until the right moment, then beeps like a smoke alarm

The browser checks draw homes and a shop with a mouse and with a finger, make homes from pictures, documents, and scans, pull every wall and door, put new doors and windows in, make every wrong move they can think of, walk out of every screen, come back after a new release, run whole drills, and print the page on A4 and US Letter.

## The alarm on a locked phone

A locked phone puts a web page to sleep, and its timers sleep too. So the drill doesn't use a timer. It makes a sound file with the whole wait recorded as silence and the alarm at the end, and plays it like a song. See [`public/drill.js`](public/drill.js).

## What's where

| File | What's in it |
| --- | --- |
| `public/core.js` | The fire rules, and which change helps most |
| `public/build.js`, `flaps.js` | Drawing a home room by room |
| `public/move.js` | Moving and adding doors, windows, and ways out, and pulling walls |
| `public/draw.js`, `sheet.js` | The plan in ink, and the page for the fridge |
| `public/read.js`, `reader.js` | Finding walls, rooms, doors, and windows in a picture |
| `public/pages.js`, `pdfjs/` | Opening a PDF, with Mozilla's library |
| `public/tracing.js`, `trace.js` | Fixing what was found with a finger, and making a home of it |
| `public/scene.js`, `flat.js` | The paper and the fire in WebGL 2, and the flat version for browsers without it |
| `public/drill.js`, `mend.js` | The night drill, and the words for each change |
| `public/app.js` | The screens, the finger, and the camera |
| `test/` | The rules and the drawing, checked on random homes |
| `tools/` | The checks in a real browser |

## Hosting

The site is plain files, so any web server can host it. This one runs on AWS Amplify, with its settings in [`amplify.jsonc`](amplify.jsonc). The build step runs the tests before every release.

Then `npm run pack` puts the files of this version into a folder named after their contents. Browsers keep files they have seen. Without the folder, somebody who comes back after a release can get the new page with the old code, and the plan never appears.

## What it can't do

- It doesn't know whether an alarm can be heard through a closed door.
- It reads the walls of a plan, not the words on it. Out of 108 made-up plans in the last measurement, 96 needed no fixing, and 98% of all rooms were found. Out of 144 made-up PDF pages with writing, tables, photos, or a scan on them, 111 needed no fixing. Real plans with a lot of furniture drawn in them need more fixing.
- Rooms are rectangles, and a home has four levels at most: one down and two up from the front door.
- It hasn't been tested with families yet.

## License

[MIT](LICENSE). The font is [Nunito Sans](https://github.com/Fonthausen/NunitoSans), under the [SIL Open Font License](public/fonts/LICENSE.txt). PDF.js 6.5.438 is copyright the Mozilla Foundation, under the [Apache License 2.0](public/pdfjs/LICENSE); the licenses of its decoders are next to it.
