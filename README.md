# Sama web

**Which side has the sunset? Sama answers that before you choose a seat. Every flight in the search is a picture of the sky it
will really fly through, on that day and at that hour, and every row in the cabin has a left and a right window to look out of.**
Sama (سماء) is the Arabic word for sky.

This repository is the web app: search, seats, payment, boarding passes, the board, the map, and the desks where an airline
decides. Vue 3, TypeScript, canvas, and no component library.
Server (Rust): **[Flight-Booking-System-be](https://github.com/vaseem148/Flight-Booking-System-be)**

![The start page: the sky between Dubai and London tomorrow afternoon, with the sun going down over eastern Europe](docs/start.webp)

> Sama is not an airline. The airports, the sun, the moon and the mountains are real. The flights, the prices and the bank are
> made up, and no card is ever charged.

## What is in it

|                                                                        |                                                                                                                                                                                       |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ![Three flights to London with their skies](docs/flights.webp)         | **Search by sky.** Time runs from left to right, each dot is the sun. The line under it says what passes by and which side to sit on. Above: what the days around it cost.            |
| ![The cabin from above with a window on each side](docs/seats.webp)    | **Seats with a view.** Move along the cabin and both windows show what is outside there. Somebody else may take the seat in the meantime; then the map says so.                       |
| ![A trip with its countdown and its sky](docs/trip.webp)               | **A trip that knows what time it is.** Check-in, gate, boarding, height and speed, sunset, belt. Nobody has to wait for the day: the buttons under the picture put the clock forward. |
| ![Three boarding passes](docs/passes.webp)                             | **Boarding passes** with the barcode that airports read, printable, and open without a network.                                                                                       |
| ![The globe with 35 aircraft and the line of dusk](docs/map.webp)      | **Everything that is in the air now**, on a globe with the night in four steps: day, civil, nautical and astronomical twilight.                                                       |
| ![The departures board](docs/board.webp)                               | **The board** of any of the 53 airports, letter by letter, with the Arabic names.                                                                                                     |
| ![71 aircraft as lines, their flights as bars of sky](docs/fleet.webp) | **Which aircraft flies what.** Take a bar and make it late. The next flight waits for the same aircraft, and the bars move.                                                           |
| ![Paper strips of all flights](docs/desk.webp)                         | **The operations desk:** a strip for every flight, moved from bay to bay as in a tower. Cancel a flight you have booked, and hear of it as a passenger in the other window.           |
| ![A square for every day and city](docs/sales.webp)                    | **The sales desk.** How full the next four weeks are. Move the price of a city, and the search shows it.                                                                              |
| ![Three posters of three skies](docs/posters.webp)                     | **Something for the wall.** The sky of your own flight, seen from your own side, as a print of 50 by 70 centimetres.                                                                  |

![Search, seats, boarding pass and the flight in the air on a phone](docs/phones.webp)

## Quick start

Needs Node 22.18 or newer and pnpm. Start the [server](https://github.com/vaseem148/Flight-Booking-System-be) first; it
listens on port 4024.

```bash
pnpm install
pnpm dev            # http://localhost:3024
```

Three cards to try: `4242 4242 4242 4242` works, `4000 0025 0000 3155` asks for a code, `4000 0000 0000 9995` is empty. They
are also buttons on the page.

What to do first: book a flight for tomorrow, open the [operations desk](http://localhost:3024/desk) in a second window, and
cancel it.

## How it is built

```
src/sky         the print: inks, bands, hills, windows, the poster
src/cabin       seats from above, for a mouse, a thumb and the arrow keys
src/globe       the earth at this hour, on a canvas
src/pages       one file for every address
src/ui          what the pages share
src/lib         the server, the clock, words for times and prices
src/sw.js       the app without a network
scripts         a journey through the app in real browsers
```

- **The server sends numbers, the browser prints.** A sky arrives as three rows: how high the sun stands, on which side, land or
  water. Twelve inks and two tables turn them into a picture. The same function draws the start page, the list, the window at
  row 31, the bars of the fleet and the poster with 3,000 points.
- **The clock is a value like any other.** Everything that depends on the hour takes it from one place, so it can be put
  forward, and the whole app lives in the evening of next Tuesday.
- **One line for news per browser.** Browsers allow six connections to a server, and an open line takes one of them. The windows
  agree among themselves which one listens (Web Locks) and tell each other what it hears (BroadcastChannel).
- **An order has a name before it leaves.** Press "Pay" twice, lose the network in between, reload the page: it is one payment.
- **Passes stay.** The files of the app are kept once, and trips are copied when they are looked at. Without a network the
  page says so and shows the last state it knows.
- **It is light.** A phone loads 415 KB for the start page, 258 of them the letters. There is not one photograph.

Why it looks the way it does is in [design/NOTES.md](design/NOTES.md).

## Tests

```bash
pnpm test            # inks, words, times, prices
pnpm build && pnpm drive journey
pnpm drive pages
pnpm drive weight
```

`pnpm drive` starts a server of its own (build it first with `cargo build --release` next door) and real browsers, with a plug
in between that can be pulled.

- **journey:** three people book seats while somebody else looks at the same map. An empty card, then one that asks for a code.
  Check-in, the network goes, the passes still open, take-off. Then the desk cancels a flight, and seven windows of its
  passenger say so in less than a second. A delay reaches the next flight of the same aircraft.
- **pages:** 14 pages in eight widths from 320 to 1,920 pixels. Nothing may stick out, and axe may find nothing against WCAG 2.2 AA.
- **weight:** what the first visit costs a phone.

## Deploy

`pnpm build`, then let the server serve `dist` (`WEB_DIR=../sama-web/dist`). One address, nothing else to set up. If the app
lives somewhere else, build it with `VITE_API=https://…` and name its address in `WEB_ORIGINS` of the server.

## Limits

- English, with the Arabic names of the cities. The texts are written into the pages; there is no second language yet.
- The hills at the bottom are different for every flight, but they do not come from a map. Land and water do.
- The sky is always clear.
- Bookings belong to the browser that made them. There are no accounts; reference and family name open one anywhere else.

## License

[MIT](LICENSE). Coastlines: [Natural Earth](https://www.naturalearthdata.com), public domain. Typefaces: Archivo, B612 Mono and
Noto Kufi Arabic, all under the SIL Open Font License.
