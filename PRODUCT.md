# Garden Designer — product description

A prototype of a garden-design simulation for semi-professional garden designers.
You draw a plot, plant it, and then move the garden through time: the hour of the
day, the week of the year, and the next twenty years of growth. The drawing
answers back — shadows swing round and lengthen, the light warms towards evening,
leaves arrive and colour and fall, and the planting grows up until a whip of a
birch is a tree that shades half the garden.

This document is about the product: where it came from, who it is for, what it
does, what was deliberately left out, and what it is meant to find out. For
running the code, see [`README.md`](README.md).

---

## Where it came from

The brief that started this asked for a browser-launchable prototype of a garden
design simulation app, to support **ideation and early testing of garden ideas**,
and to be **tested with gardeners for feedback**. In its own terms it asked for:

- a plot of land drawn on a canvas
- a drag-and-drop **plant library**, listing plants by **English and Latin name**,
  categorised by genus, family, type, colour, size and variety
- plants drawn in a **sketchy line-art style, with colour**
- plants that can be **moved around the plot**
- the ability to say **where north is**, **where on the globe** the garden is, and
  **how high above sea level** — so that weather and seasonal conditions can be
  simulated
- **sliders for time of day, time of year, and age of the garden out to twenty
  years**
- a design that **reacts to those sliders**: plants changing size, colour and
  shape; shadows moving and the light warming and cooling through the day; leaves
  dropping or staying green and autumn colour arriving with the season; plants
  growing according to their annual growth rate over the years

Soil type and suitability alerts were named as a later step.

Two constraints did more to shape the result than any of the features:

> *"Limit the library to a few representative plants, but do research on them."*

> *"I want to test the depth of interaction with this application idea rather
> than make it comprehensive."*

That is a decision about what the prototype is for. It is not a plant database
with a viewer attached; it is a simulation with just enough plants to exercise
it. Everything below follows from taking that seriously.

A few open questions were settled before building:

| Question | Decision |
|---|---|
| Which views? | Plan view as the main canvas, with an elevation strip beneath it |
| How delivered? | A repo app to iterate on, **and** a single self-contained HTML file to send to testers |
| Where in the world? | UK / north-west Europe, London by default, metric throughout |
| Which optional extras? | The sun/shade overlay only — soil alerts, save/load and a plant info panel were cut |

Everything after that came from using it: ten plants became thirty, then a
hundred and fifty-five, and the palette has gone on growing since, plus a phone
layout, a 360° view from inside the garden, adjustable eye height, duplicating a
plant in place, undo, and filtering the library by growing conditions.

## Who it is for

Semi-professional garden designers, at the stage where an idea is still soft —
working out where the tree goes, whether the terrace will still get evening sun
in ten years, what the border does in February. Not a documentation or
specification tool, and not for the finished planting plan.

## The problem it addresses

A planting plan is a drawing of a single instant, and that instant is never the
one that matters. It is drawn at nursery size on a summer's day, and everything
a client actually asks about is somewhere else in time:

- *What does it look like in October?*
- *Will that tree shade the terrace at breakfast?*
- *How big is this in ten years?*
- *Is there anything there at all in January?*

Those questions get answered from experience and imagination, and they get
answered differently by the designer and by the client, who are not picturing the
same garden. This prototype tries to put the answer on screen, so the two of them
are looking at the same thing and can disagree about something real.

## Principles

**Depth over breadth first.** The palette began at ten plants deeply simulated
rather than a hundred stubs, and grew to a hundred and fifty-five as testing
demanded specific plants. It then roughly doubled again, for a different reason:
a working garden designer read the library as a designer rather than as a tester
and found it full of holes — almost nothing to clip, two conifers, two ferns, and
nothing at all for wet ground. That second growth was chosen by asking what gets
specified, not what the model still needed to be shown. The rule has not changed:
every entry is researched rather than invented, and carries a source link. What
breadth buys is that a designer can look for the plant they actually had in mind;
what depth buys is that it behaves correctly when they find it.

**Real models, not plausible fakes.** The sun is the NOAA solar position
algorithm, not a sine wave — because a gardener will spot a fake sun immediately,
and because a real one makes latitude, altitude and the north dial genuinely
consequential rather than decorative. The same goes for growth curves and leafing
dates.

**Honest about what it does not know.** Where the model simplifies, it is written
down (see *Known trade-offs*) rather than smoothed over.

---

## What it does

### Three ways of looking at the garden

**Plan** — the main canvas. Plot outline, metre grid, scale bar, north arrow,
plant footprints and cast shadows.

**Elevation** — a measured slice through the plan, taken along a sight line you
can drag to either end, and **as deep as you choose** — from five metres, which
reads a single row cleanly, out to twenty, which takes in a whole border layered
front to back. The band shaded on the plan always shows exactly what the strip is
drawing, so a plant missing from the elevation is never a mystery. Plants in the band are drawn side-on against a height
ruler, depth-sorted. This is where height, silhouette, leaf-drop and autumn
colour are legible.

**360°** — an eye placed anywhere on the plan, which you drag to turn and tilt.
Plan and elevation are both drawings; this is the first view that answers what a
client actually asks — *what will it look like from the terrace* — and it is a
genuinely different projection, where distance matters and a shrub two metres
away can hide a tree twenty metres off. Eye level is adjustable, from a
seven-year-old to a tall adult, with a separate ground offset for a raised
terrace or an upstairs window.

**A realistic picture (trial).** The three views above are for the designer, who
can look at a sketch and see a garden. A customer cannot, and should not have to.
**Generate picture**, on the 360° view, makes one image of that view in 3D — the
same spot, direction, hour, week and year — to save and show. It is made on the
machine, sends nothing anywhere, and the same design always gives the same
picture. The sketch is untouched.

**Site photos** put the real surroundings behind that picture. The designer
stands in the middle of the plot and takes one photo of each side, facing
outwards, on the phone's 0.5× lens. The four are joined into one background that
stands on the boundary of the plot. Each can be turned, moved up or down,
straightened, and told which lens it was. A side without a photo gets invented
trees. The three sketch views do not use them.

The trial is there to answer one question: does a customer understand this
picture more readily than the sketch? If not, it goes.

### The plant library

The library is searchable by common name, Latin name, genus or family, each
card showing both names, mature dimensions, foliage type and a sketch
thumbnail. Drag onto the plan to place; on a phone, tap to drop one in the
middle and then drag it into position.

A **planted count** on each card shows how many of that plant are already on the
plan, and clicking it steps the selection through them.

Filtering runs on eight axes. Type, a *Planted* toggle and the planting-style
buttons stay visible; the rest fold behind a **Growing conditions** disclosure:

| Axis | Values |
|---|---|
| Type | trees · shrubs · conifers · climbers · grasses · ferns · perennials · bulbs · annuals |
| Aspect | full sun · dappled shade · semi shade · shade |
| Soil type | clay · loam · sand · chalk |
| Soil pH | acidic · neutral · alkaline |
| Drainage | free draining · water retentive · waterlogged · bog · pond |
| Foliage | deciduous · evergreen · dies back |
| Size | small · medium · large |
| Hardy to | H4+ · H5+ · H6+ · H7 — a threshold, so asking for H5 includes the hardier H6 and H7 plants too |

Chips that would empty the list are **dimmed rather than hidden**, given the
filters already set. That admits honestly where the palette is thin — *pond*
still matches nothing, because there is no true aquatic here yet — and it
surfaces real horticulture: choose dappled shade and chalk together and the
*Trees* chip thins right out, because most of the dappled-tolerant trees here are
lime-haters.

Dappled shade is treated as a category in its own right, not a midpoint between
sun and shade. It is the moving, broken light under a deciduous canopy, and it is
what a hellebore or a Japanese maple actually wants rather than merely tolerates.

**Planting styles** are buttons beside the types, of which there is one so far:
**Mediterranean**. A style cuts across the types — a Mediterranean garden has
trees, shrubs, grasses and bulbs — so, like *Planted*, it is a switch that
combines with whichever type is chosen: Mediterranean and Shrubs together shows
the Mediterranean shrubs, still grouped under their type. Its plants are listed,
with their numbers, in `PLANTS.md`.

A style is a designer's grouping, not a botanical one, and that is why its
members are a list written by hand rather than worked out from sun and soil.
"Mediterranean" means the dry, sunny, silver and aromatic garden, so it takes in
Brachyglottis from New Zealand, Baptisia from the American prairie, the shrubby
Mexican sages and edelweiss from the Alps, because each does that job. Bugle is
in it by choice although it wants damp shade, as ground cover for the shadier
edge of a dry garden; a test names it as the one member that does not take full
sun and free drainage, so a second exception cannot slip in unnoticed.

### Placing and editing

Drag to place, drag to move. Right-click a plant — long-press on a touchscreen —
for **Add another**, which plants a second of the same kind just beside it, or
⌘/Ctrl-D on the selection. Planting is done in threes and fives rather than ones.
The copy gets fresh randomness, so it is a second plant of the same kind rather
than a clone of the same individual.

**Undo** is ⌘/Ctrl-Z, redo ⇧⌘Z or Ctrl-Y, with buttons in the header that name
what they will undo. It covers the design — planting and the plot outline — and
not the view: scrubbing to April or turning to face west are not edits, and
including them would bury a deleted border under a scrub of the season slider.

### Walls and raised beds

Two built things can be drawn on the plan. A **wall** is a run of points with a
height and a thickness — a garden wall, or a solid fence, which is the same thing
thinner. A **raised bed** is a closed outline with a low height — anything from
two centimetres, which is an edging holding gravel back from soil rather than a
bed you step up into, to a metre and a fifth, above which it is a terrace wall
and should be drawn as one.

A bed can be drawn freehand, clicking round its edge, or as an **oval**: two
clicks give opposite corners of the box it fills, and a box near enough to
square gives a circle, which is the common case of a round bed round a specimen
tree. Ovals are upright — a bed at an angle is drawn freehand, which is what
that tool is good at.

Both are part of the simulation rather than marks on a drawing, which was the
decision that shaped the work:

- **A wall casts a real shadow.** It is stepped across the sun map with
  everything else, as an opaque swept footprint rather than a dappled canopy. A
  1.8 m south boundary wall takes a measurable share of a small garden's light,
  and takes far more of it in December than in June — which is exactly the
  question a designer has about the bed in front of it.
- **A wall blocks the 360° view.** It is depth-sorted with the planting, so it
  hides what is behind it and is hidden by what is in front. This is the view
  where a boundary wall stops being a line and becomes the thing you are looking
  at from the terrace.
- **A wall or a bed can be built again beside itself.** Beds come in pairs and
  runs far more often than they come alone — two matching borders either side of
  a path, a row of them down a plot — and redrawing the second by hand never
  quite matches the first. The copy keeps the height, the thickness and the
  shape, takes its own line work so that two built things do not look like one
  drawing twice, and lands clear of its original rather than overlapping it,
  which would read as one lumpy bed. Where it lands is chosen so the whole
  outline stays on the plot; if the bed is nearly as big as the plot and nothing
  fits, it is nudged clear anyway, because the person asked for one and can drag
  it.
- **An oval is a many-cornered outline, not a curve.** There is no curve
  anywhere in this app's geometry and the oval tool does not add one: it writes
  out an outline of forty-odd corners, which is what a freehand bed already is.
  That is why an oval casts a real shadow, blocks the 360° view, lifts the
  plants standing in it and overlaps its neighbours correctly without any of
  that code being told it exists. It is also why a design with an oval bed in it
  opens in a build that has never heard of ovals, as a bed with forty corners.
  What the app remembers beyond the outline is a single marker saying the bed
  was drawn as an oval, and it buys one thing: four grab handles on the ends of
  the axes instead of one on each of the forty corners. Dragging a handle
  stretches the whole shape and keeps the opposite side where it was. Lose the
  marker and nothing is damaged — the bed is simply handled corner by corner.
- **A raised bed is drawn as one solid mass**, sides and soil together, rather
  than as a set of separate walls. This was arrived at the hard way. Hiding the
  walls that face away works for a rectangle and fails for the shapes people
  actually draw: a bed clicked out freehand has a dozen corners and is usually
  concave, and on a concave shape "facing away" is not the same as "hidden".
  Walls that were needed got dropped and the garden showed through the gaps —
  the bed read as empty, and a plant standing over a gap had neither wall nor
  soil beneath it. Drawn whole, there is no inside to leak through, whatever
  shape the bed is, and it is drawn *only* that way — never also as separate
  walls. A pass that redrew a bed's front walls over it, to put the near wall
  ahead of the planting, did real harm and was never needed: on a concave
  outline the test for "facing the viewer" also passes for segments round the
  back, each then drawn as a full-height wall at its own distance and outlined,
  so the bed came out panelled with seams and stacked into phantom tiers. A
  plant is drawn upward from its base on the soil and never reaches below it,
  so it cannot cover the wall in front of it anyway. A wall — the built kind —
  is still drawn face by face, because it is open on both sides and you can
  walk round it.

  Distance is paid for in colour rather than in transparency. Fading a
  structure with alpha, as the planting is faded, makes it see-through: a bed
  behind shows through a bed in front, so two that are yards apart look as
  though they overlap, and the soil reads washed out and empty. Built things
  stay opaque and lighten towards the haze instead. Nor is the mass outlined —
  stroking it draws every seam between one side and the next, and an
  eleven-cornered bed comes out looking like a fence rather than a block of
  earth.

  The mass is drawn at the bed's *far* edge, so plants standing in it are
  painted afterwards and grow out of the soil. Its front walls are then drawn a
  second time, at their own distance, because the near wall belongs between you
  and the planting — drawn once at the far edge, the plants show straight
  through it and the bed looks transparent. A mistake in choosing which walls
  to redraw is now harmless: the solid mass is already underneath.
- **Where two beds overlap, the taller one holds the soil.** A plant standing on
  the overlap is given the taller bed's height, and the taller bed's surface is
  the one drawn — the two have to agree, or the plant hangs in the air above the
  shorter bed. Hand-drawn beds overlap by a few centimetres almost every time,
  so this is the ordinary case rather than an exotic one.
- **A raised bed lifts what grows in it.** A plant standing in one is drawn from
  the top of the bed in the elevation and the 360° view, and casts its shadow
  from there — longer, and starting further out. A bed that raised nothing would
  be decoration.

Both can be changed after they are drawn. Selecting one shows a handle at every
corner, and dragging a handle reshapes it; dragging the middle moves the whole
thing. **Redraw shape** starts the outline again from scratch while keeping the
height and thickness, for when the shape is wrong enough that nudging corners is
not the answer. A redraw abandoned halfway leaves the original exactly as it was
— the old shape stays on the plan while the new one is drawn, both as something
to line up against and so that changing your mind costs nothing.

Height is adjustable per structure and is where the interest is: it is the one
number that decides both the shadow and what you can see over. A wall runs from
0.2 m to 4 m, a bed from 10 cm to 1.2 m — above which it is a terrace wall and
should be drawn as one.

### Saving a design

Designs are saved as named projects, with Save, Save as copy, New, rename,
Open and Delete. A marker in the header shows when there are unsaved changes,
and ⌘/Ctrl-S saves over the open design.

A design can also be **exported to a JSON file and imported back**, which is what
carries it between machines — laptop to phone, or a tester's garden back to the
designer — since saved projects otherwise never leave the browser they were made
in. An imported design arrives unsaved, so Save is what adopts it onto that
device. The file is indented rather than minified: a designer who opens one in a
text editor should be able to read it.

A saved design is the plot, the planting and the site — not the time of day, the
season, or where you are standing. The same reasoning as undo: those are ways of
looking at a design rather than parts of one, and reopening a garden to find the
clock wound back to whenever it was saved would be a surprise rather than a
restoration.

Two failures are handled explicitly rather than left to chance, because both are
silent until they are not:

- **A plant that is no longer in the library.** Looking a species up throws on an
  unknown id, and there is no error boundary, so an unfiltered load would not
  lose one plant — it would white-screen the app, and would do it again on every
  reload, with the bad data still in storage and no way back through the
  interface. Unknown plants are dropped at the load boundary and counted, and the
  app says *"2 plants could not be restored"*. No id has ever been renamed or
  removed in this project's history, but curating the palette down is an open
  question above, and that edit is exactly the one this guards against.
- **A design saved by a newer version.** Saves carry a version stamp, and a file
  from the future is refused in words rather than guessed at — guessing is how a
  newer design gets silently truncated to an older shape and then saved back.

An imported file is the first genuinely untrusted input the app accepts: it has
been off the machine, may have been edited by hand, and may have been written by
another version. It therefore goes through exactly the same boundary as a stored
design rather than a second, more trusting path written for the occasion — so
every guard above applies to it automatically.

### Buying a plant in part-grown

A plant can go in as **nursery stock** or as a **ten-year-old specimen**, chosen
before it is placed. A specimen carries ten years of growth from the day the
garden goes in and stays that far ahead for the whole life of the design — so at
year 0 it is already a tree with everything around it still a whip, and at year
20 it is a thirty-year-old.

This is per plant rather than per garden on purpose. The garden-wide version of
it is the age slider, which already exists; what this adds is the thing a
designer actually does, which is buy structure in for one or two key plants and
let the rest catch up. It is also the honest way to show what that money buys:
the specimen shades the terrace on day one, and the shade map says so.

The eye cannot be dragged off the plan. Standing a little outside the garden is
a real thing to want — you look at a border from the house, not from inside it —
so there is a margin around the plot rather than a hard edge at it. What is not
allowed is losing the eye altogether: once it is off the drawing, or hidden
behind the view below, there is nothing left to take hold of and the 360° view
is stuck wherever it was abandoned. **Centre** puts it back in the middle of the
plot, for a design where that has already happened. It sits in the 360° view's
own control bar, because that is where you are standing when you notice the eye
has gone; the Site panel carries the same button, further from the moment of
need.

### The lie of the land

A garden can be given a **fall** — so many metres of drop across the plot, in a
direction — because a garden on a slope is a different garden and everything
here assumed flat ground at nothing.

Stated as a fall rather than a gradient because that is how a site is measured
and how a designer says it: *it drops about a metre from the house to the back
fence*. The gradient is reported back (1 in 7, and so on), since that is the
number that decides steps and drainage.

It is a single plane. **Dips and mounds are deliberately not here** — they need a
way to sculpt ground rather than two numbers, and the payoff is in how the
drawing looks rather than in what it tells you.

What it changes:

- **The elevation** cuts a real profile. Across the fall it is a ramp; along the
  contour it is level; both are true of the same garden at once.
- **The 360° view** carries the eye up or down with the ground under it, and
  every plant with the ground under that — so looking up a slope, the planting
  steps away above you.
- **The plan** gets contours at a round interval, labelled, the way a survey
  would draw them.
- **The sun and shade map**, which is where it earns its place. A shadow thrown
  downhill chases ground falling away beneath it and reaches much further; one
  thrown uphill meets rising ground and is cut short. So the same tree on the
  same day shades a quite different piece of a sloping garden, and the map says
  so.

### The site

North set by a draggable dial, latitude and longitude by UK preset (London,
Bristol, Manchester, Edinburgh, Penzance, Aviemore) or free entry, and altitude
in metres. A live readout gives sun altitude and compass direction, sunrise,
sunset and daylight hours, and says how the growing season shifts relative to
London.

### Time

Three sliders — time of day, time of year, age of garden out to twenty years —
with a combined readout and a button that runs the day. Everything on all three
canvases is a function of those three numbers and the site, so nothing is ever
out of step with anything else.

### Sun and shade

An overlay that walks the sun across the sky and accumulates how much direct sun
each quarter-metre of the plot receives on that day, banded into the vocabulary
designers use: full sun, partial shade, shade, with the percentage of the plot in
each.

### On a phone

The page never scrolls on a phone, deliberately. Published as an artifact it
lives inside a sheet in a host app, and a swipe past the end of the document
chains upward and reads as a dismiss — the pane closes underneath you mid-gesture.
So the phone layout fits the viewport exactly, with the library and site settings
as sheets that slide up over the canvas and scroll internally.

---

## What is simulated, and why a designer can trust it

**Sun position.** The NOAA solar position equations — fractional year, equation
of time, declination, hour angle, then altitude and azimuth. Sunrise and sunset
come out within a couple of minutes of published times, and the tests check that
against London figures rather than against the code's own output. At London the
noon sun reaches about 62° at midsummer and about 15° at midwinter, so the same
tree throws a shadow roughly four times longer in December than in June, for
free. British Summer Time is applied on the UK/EU rule, so a June evening still
has sun at 21:00.

**Light colour.** Sun altitude sets a colour temperature, from about 1900 K at
the horizon to 5800 K high. Hue and brightness are applied separately — the tint
is whichever light is falling on a surface, the beam in sun or the blue sky in
shadow, normalised so that it only shifts colour, with brightness applied on top.

**Growth.** A logistic curve from nursery stock to mature size, with height and
spread on separate curves, which reproduces the familiar habit of a young tree
shooting upward for a decade before broadening out. Clipped subjects like the yew
gain a fixed amount each year and then stop, because somebody is cutting them.
Where a nursery gives a realistic twenty-year size well below the RHS *ultimate*
figure, the curve is tuned to hit the twenty-year number, since that is the range
the slider covers.

![Mid-October at twenty years: the birch gone yellow, the maple scarlet, and a 17° sun throwing shadows clear off the plot](docs/img/plan-october-year20.png)

**Phenology.** Day-of-year anchors per species — bud burst, full leaf, autumn
onset, leaf fall, flowering — smoothed into a continuous phase. Anchors shift
with the site using Hopkins' bioclimatic law: spring about four days later per
degree of latitude north and per 120 m of altitude, autumn the other way. Put the
same garden 400 m up and bud burst slips a fortnight while leaf fall comes a
fortnight early. This is what makes the altitude field do real work.

**Sun and shade.** The sun is stepped across the sky and every canopy projected
onto the ground, accumulating light per cell over the whole daylight window.
Walls and raised beds cast into the same map, as opaque swept footprints rather
than ellipses — a solid thing, not a dappled one.

## The plant palette

The palette is chosen to span the axes the simulation exercises — vigorous to
slow, evergreen to fully dormant, sun to deep shade, tree to groundcover, and
now bulb, fern and climber as well.

The count of each type is in `PLANTS.md`, which is written from the library
itself; stating it here as well would be a second copy, free to drift.

| Type | Examples |
|---|---|
| Trees | birch, amelanchier, magnolia, crab apple, cherry, beech, hornbeam, oak, lime, ornamental pear, cercis, parrotia, liquidambar, ginkgo, Chusan palm; a Japanese flowering cherry, a pear and an ancient specimen olive; and pleached, umbrella, fan and cordon trained trees |
| Shrubs | hydrangeas, lavender, roses, rhododendron, box, privet, Portugal laurel, osmanthus, pittosporum, escallonia, berberis, fatsia, camellia, pieris, skimmia, yucca, sages, cistus, ballota, brachyglottis, beaked yucca, cherry laurel, bay, spotted laurel |
| Conifers | clipped yew, dwarf mountain pine, Italian cypress, thuja, blue juniper, Lawson cypress, blue Atlas cedar, cryptomeria |
| Climbers | clematis, ivy, honeysuckle, passion flower, star jasmine, wisteria, climbing rose, Boston ivy, climbing hydrangea, akebia, campsis, golden hop, sweet pea |
| Grasses | miscanthus, molinia, calamagrostis, stipa, pennisetum, hakonechloa, carex, panicum, sesleria, festuca, luzula, umbrella bamboo, pampas grass, quaking grass |
| Ferns | male fern, soft tree fern, soft shield fern, hart's tongue, Japanese painted fern, shuttlecock fern, polypody |
| Perennials | hellebore, hosta, epimedium, geranium, aster, peony, dahlia, delphinium, Japanese anemone, achillea, astrantia, nepeta, sedum, heuchera, bergenia, astilbe, rodgersia, ligularia, water iris, red valerian, baptisia, edelweiss, a trailing stonecrop |
| Bulbs | snowdrop, cyclamen, narcissus, allium, tulips, crocus, camassia, fritillary, muscari, bluebell, erythronium, colchicum, eremurus |
| Annuals | cosmos, love-in-a-mist, marigold, ammi, opium poppy, cerinthe, snapdragon, zinnia |

Everything after the first hundred and fifty-five is a deliberate expansion
rather than an accumulation. Those first hundred and fifty-five grew out of
testing — plants were added because the model needed something to exercise. Read
as a working palette instead, that list was full of holes: four clipped subjects
and no privet, hawthorn, laurel or box substitute; two conifers; two ferns; no
wisteria, no Japanese anemone, no catmint; and nothing whatever for wet ground,
so the wettest end of the drainage axis matched nothing at all. The expansion
was chosen by asking what a UK designer actually specifies. Clipped subjects,
conifers, ferns and climbers have each multiplied several times over — the
tallies are in `PLANTS.md` — and bog and waterside planting exists for the
first time.

Some plants now appear twice, as a plant and as a clipped hedge — beech, copper
beech, sarcococca, field maple. That is deliberate: a 2.5 m hedge and a 20 m
forest tree are not the same thing to design with, and the growth model treats
them differently, since a clipped subject climbs to the height it is held at and
then stops. `PLANTS.md` carries the running checklist of what is in, what is
queued, and which entries are only partly modelled.

One thing was deliberately left out. A waterlily needs a drawing shape the app
does not have — sixteen plant forms and none of them is flat pads on water — so
the wet end stops at bog and marginal planting. Adding one would also break the
check that records that nothing in the library is a pond plant. Both are real
work, not a data row.

Several exist to exercise a specific behaviour, and it is worth knowing which,
because each is a case where a naive implementation silently does nothing rather
than failing loudly:

| Plant | What it exercises |
|---|---|
| Saucer magnolia | flowers on completely bare wood, weeks before a leaf |
| Laurustinus | a flowering window that crosses the new year (November–April) |
| Dogwood 'Midwinter Fire' | grown for the colour of its leafless stems |
| Crab apple, rowan | fruit still held long after leaf fall |
| Ornamental onion | a bulb: dormant in high summer, not in winter |
| Cosmos | an annual — the same size in year 20 as in year 1 |
| Giant oat grass | evergreen foliage *and* standing winter seedheads at once |
| Cider gum | the fastest grower here, and evergreen, so it shades in winter too |
| Winter jasmine | yellow flower on bare stems in January, on a support rather than a trunk |
| Soft tree fern | almost all trunk, at two or three centimetres of growth a year |
| Houttuynia | the only plant here that will grow at a pond margin |
| Foxglove | a biennial, which the age slider cannot honestly represent at all |
| Ivy | flowers in October and fruits through winter — the calendar the other way up |
| Rhododendron | acid soil or nothing: the one plant here chalk rules out completely |
| Giant viper's bugloss | monocarpic — a rosette for a year or two, then one spire, then dead |
| Apple | a grafted tree, where the rootstock and not the variety decides the size |
| Lungwort | flowers open pink and age blue, so one plant carries both at once |
| Burnet rose | black hips, which almost no other rose has |
| Three tulips | a succession inside one genus: a species tulip in mid-April, a Darwin hybrid in late April, a parrot into May |

### The shapes they are drawn with

Sixteen plant forms, because a plant drawn in the wrong shape is worse than not
drawn: a rounded crown, a multi-stem, a clipped column, a dense mound, a grass
tussock, a leafy clump, see-through airy stems, an allium globe, a flower spire
over basal leaves, a fern shuttlecock, a tree fern on its trunk, a climber drawn
as a sheet of leaf on a trellis rather than a mass on a trunk — and four trained
trees: pleached, umbrella, fan and cordon.

The climber is the one worth explaining. Its recorded spread is *how wide a face
it covers*, not how far it stands off its support — so it is drawn in plan as a
shallow band rather than a disc, and in elevation against a faint trellis. Without
that trellis a clematis reads as a small multi-stemmed tree, which is exactly what
a mass of leaf on stems looks like.

The trained trees are forms, not species — any of several trees can be grown
each way — so each is one entry named for its shape, with its seasons borrowed
from the tree most often trained that way: a pleached tree leafs and colours like
hornbeam, an umbrella like lime, a fan like a Morello cherry and a cordon like an
apple. They are clipped subjects, bought part-trained and held at their trained
size, so none grows on into the tree it is modelled on. Their heads are drawn as
one crisp clipped shape and their fruit on their own framework, rather than as a
free-grown crown: a crown's blossom is spread across the upper half of the plant,
which on a fan would have put the cherries in the air between the ribs. The clear
stem of a pleached or umbrella tree is a fixed height in metres, not a share of
the plant, because it is sold at that height and does not grow. The pleached tree,
the fan and the cordon are flat, so like a climber they are drawn as a shallow
band in plan and can be turned to lie along a wall, a row of wires or a screen.

---

## Deliberately not built

**Suitability alerts.** The plant data now carries aspect, soil pH, soil type,
drainage and a hardiness rating, and the library filters on all of them — so you
can find plants for a chalky, dry, shady corner. What does *not* exist is the
other direction: nothing warns you when a plant already on the plan is in the
wrong place. That is the obvious next step, and the data is ready for it. The
palette now contains genuinely borderline subjects for it to have something to
say about — mānuka and pink jasmine at H2–H3, a tree fern that needs wrapping,
and a dahlia whose tubers will not survive a frost in the ground.

**A plant info panel.** Cards carry names and dimensions; there is no deeper
per-plant page. Cut to keep the focus on the simulation.

## Known trade-offs

- **The realistic picture is an impression, not a photograph.** Plants are grown
  from the same height, spread, colours and season as everything else, so sizes
  and shadows can be trusted. Their character cannot, yet: the library does not
  record what a leaf looks like, so it is chosen by genus, and a plant without a
  rule of its own gets an ordinary oval one. Trees, multistems, shrubs, clipped
  shapes and leafy clumps are the ones the trial set out to get right; grasses,
  ferns, spires, climbers and trained trees are plainer.
- **The realistic picture assumes what the app does not know.** Ground is drawn
  as lawn, with bare soil around each plant; a thick wall is pale masonry and a
  thin one timber; beds are timber-sided. Past the plot is a
  line of trees and scrub in haze.
- **Site photos are flat, and from another day.** They were taken from one spot,
  so a fence on the boundary is right from anywhere in the garden, but anything
  beyond it drifts out of place as the viewer leaves the middle. They are dimmed
  and warmed for the hour, but their shadows do not move and a July tree stays in
  leaf behind a January garden. Something close to a corner can show twice where
  two photos meet. Whatever is above the lawn in a photo stays in it, including
  what the design would clear.
- **Site photos show people's homes.** They stay in the browser like everything
  else, and the location a phone writes into a photo is thrown away. An exported
  project contains them, because it would be no use without, so whoever is sent
  the file sees them. The panel says so.
- **Without site photos, the trees behind the realistic picture are invented.** Nothing is recorded
  about the neighbours, and with only grass and sky the garden looked as if it
  stood on a plain. So the trees are kept ordinary and far off, with no roofs or
  fences to be mistaken for real ones. They follow the seasons but cast no shade
  on the garden, and they stay the same size through the twenty years. A customer
  should be told that they are scenery.
- **The realistic picture is never wider than 90°.** The 360° view can open to
  180° because it bends. A flat picture cannot, so a wider view is cropped to its
  middle, and the picture says so.
- **The 360° view runs from 45° to 180° wide, and the wide end bends.** At 180°
  it shows everything in front of you, one shoulder to the other — the whole of a
  garden from one spot, which is what it was widened for. The cost is the
  projection's: it is cylindrical, so every straight line across the view bows,
  and past about 120° a gardener's word for the result was "deformed". That is
  accepted rather than fixed, because a flat projection cannot show 180° at all.
  Narrower is still there for a picture that keeps its lines straight. The floor
  on how much sky and ground the view must show was lowered so that asking for a
  narrow view actually gives one; the cost is seeing less up and down at once,
  which the tilt answers.
- **The plan and the view below it share the height, and the divider between
  them can be dragged.** Presets remain for the common cases; the divider is for
  when neither fits the plot in hand — a long shallow garden wants the plan
  short and the elevation deep, a square one the other way about.
- **Depth of the slice is a way of looking, not part of the design.** It is not
  saved with a project, for the same reason the position of the sight line is
  not: both are how you are inspecting a garden rather than anything about the
  garden itself.
- **The elevation strip has empty sky either side.** Its scale is uniform in both
  directions, so once there is a 14 m tree in a 13 m slice, the vertical is the
  binding constraint and the content cannot fill a short wide strip without
  distorting the drawing. The Compact / Normal / Tall control raises the shared
  scale, which fills the width as a side effect.
- **"Hours of direct sun" counts partial transmission proportionally.** A cell
  under a bare birch that passes 78% of the light accrues 0.78 h per hour. That is
  a reasonable reading of dappled shade, but it is not the strict horticultural
  definition of unobstructed hours.
- **Band thresholds scale on short days.** "Full sun means six hours" is a
  growing-season convention; six hours of an eight-hour December day is 72% of all
  available light, so the thresholds are capped at a share of daylight and the
  legend says so when that applies.
- **A climber stops at 2.2 m and then runs as far along as its own vigour
  says.** There is no house, pergola or boundary wall here, so a climber is
  drawn against an implied trellis; letting one head for its catalogue height
  made a clematis go up like a column. Height is therefore bounded by the
  trellis and width is not — it is the plant's own researched spread, from a
  metre and a half of fence for Japanese honeysuckle to five for crimson glory
  vine.

  Two things were tried first and are recorded because both are tempting.
  Conserving the area, putting all the surplus height into width, is arguably
  truer of the plant and produced a mountain clematis sixteen metres along and a
  vine twenty-seven — wider than most gardens and unusable on the drawing.
  Bounding the width as well flattened every climber to the same size from about
  year four, exactly when a designer most wants to know which one is the thug.

  Vigour now shows twice: a rampant climber reaches the top of the trellis
  sooner — eighteen months for a montana against four years for a winter
  jasmine — and covers more of the fence once it is there. The library card
  shows the size a plant will actually reach here rather than the catalogue
  figure.
- **Which way a climber's plane runs is chosen, not guessed.** A climber is the
  one plant here with an orientation that matters, since it is a flat thing on a
  support; the rest are masses that look much the same from any side. Selecting
  one offers the four compass lines a fence commonly takes, or any angle
  between. The labels follow the north dial rather than assuming north is up the
  page. Until it is set, the plant keeps a stable angle of its own, decided when
  it went in — and since September 2026 that angle is settled in one place, so
  the band drawn on the plan and the band measured on the sun map are the same
  band. The same is true of a pleached tree, a fan and a cordon, which are flat
  in exactly the same sense.
- **A climber still has no wall to climb.** Walls and raised beds now exist, but
  nothing connects a climber to one: a clematis is drawn against its implied
  trellis wherever it is placed, whether or not there is a wall behind it.
  Attaching a climber to a structure is the obvious next step and is not built.
  There are still no pergolas, houses or overhead structures of any kind.
- **Winter-growing plants are approximated.** Phenology anchors run within one
  calendar year, so a cyclamen whose leaves appear in November and die back in
  May is shown with foliage from January instead. It is right for eight months of
  the twelve and wrong for the other four, and the plant's notes say so.
- **A biennial is modelled as a perennial.** Foxglove flowers in its second year
  and dies; the age slider carries it on indefinitely. A self-seeding colony does
  persist, so the picture is defensible, but the individual plant is not.
- **Light, not lighting.** Plants are lit as flat tinted shapes. There is no
  self-shading, no shadow cast by one plant onto another's foliage in elevation,
  and no cloud, rain, wind or frost — "weather" here means the sun and the season,
  not the forecast.
- **Pond still matches nothing.** Houttuynia now answers the bog end of the
  drainage axis, but there is no true aquatic in the palette, so the wettest chip
  remains dimmed.
- **A bought-in specimen never sulks.** A plant placed at ten years old is put
  straight onto the curve of one grown on site for ten years, and grows on from
  there. Real semi-mature transplants check badly: they sit and recover for
  several seasons, sometimes never catch up with a smaller plant put in beside
  them, and are far likelier to fail outright. None of that is modelled, so the
  age option shows the size a specimen is bought at rather than the risk it
  carries.
- **A slope bounds shadows; it does not compute sunlight on a tilted surface.**
  The map counts hours of direct sun, and a slope changes those hours by moving
  shadows about. What it does not model is the other half of the physics: that a
  south-facing slope receives more energy per square metre than level ground
  from the very same hours. An empty sloping garden therefore reads exactly like
  an empty flat one, when in truth it is warmer or colder. That is the larger
  half of why aspect matters, and it is not here.
- **Structures stand on the ground under the middle of their run.** A wall
  crossing a slope is drawn level rather than stepped or raked, which is what a
  built wall usually does — but a long one on a steep fall will float at one end
  and bury itself at the other.
- **A wall is a flat, solid, opaque plane.** No thickness in elevation beyond a
  drawn coping, no openings, no gates, no gaps between boards, and no light
  through or around anything. A close-boarded fence and a brick wall behave
  identically, and a slatted screen — which a designer would reach for precisely
  because it filters rather than blocks — cannot be represented at all.
- **In the elevation, each straight run of a wall has one depth.** That is
  exact for a run parallel to the A–B line and for one crossing it end on, which
  covers a fence along the edges of a plot seen square on. A run lying at a slant
  to the line is still drawn at the depth of its middle, so a plant standing near
  one end of a long slanting run can be drawn on the wrong side of it. Cutting
  runs into short pieces would sort them exactly, but draws a vertical stroke at
  every joint along an unbroken wall; the 360° view has none of this, and is the
  one to trust for a slanting fence. Until September 2026 the whole wall had one
  depth — the average of its corners — which put a fence traced round a plot's
  edges in front of every plant between the A–B line and the back fence.
- **A tree trained flat is drawn face-on in the elevation and 360° view.** A
  pleached tree, a fan or a cordon turns on the plan, but side-on views always
  show it at its full width, as they do a climber — so a row of pleached trees
  seen end-on looks like a screen rather than a line of narrow stems. Its
  *shadow* is no longer round: everything grown flat now shades the band it
  occupies, pointing whichever way it has been turned, in the drawing and on the
  sun map alike. What remains is the picture of the plant itself in the two
  side-on views.
- **A flat plant's shadow is a band, and only approximately so when the sun runs
  along it.** The band is swept along the shadow and measured as the ground it
  covers, which is right when the sun crosses the plane — the case that decides
  a bed in front of a fence. With the sun running nearly parallel to the plane,
  the real shadow narrows to almost nothing while this still throws the band's
  own depth, so such a plant is drawn very slightly shadier than it is. Until
  September 2026 it was worse in the other direction and by an order of
  magnitude: the sun map shaded a disc as wide as the plant had run along its
  fence, so a mature Boston ivy — seven metres of ivy a foot deep — put a
  seven-metre circle of shade on the map while the plan drew the band. One
  climber in a small garden took 7% of the plot out of full sun; it now takes
  1.5%, and turning it changes the map, which it never did before.
- **A shape can be reshaped but not re-pointed.** Corners can be dragged and the
  whole outline can be drawn again, but there is no way to add a corner to an
  existing shape or take one away. Turning a four-sided bed into a six-sided one
  means redrawing it.
- **Nothing sits on top of a structure.** A plant is raised by a bed it stands
  in, but nothing can be placed on a wall, and there is no planting in the face
  of one. The ground under a wall is treated as shaded rather than as unplantable.
- **Saved projects stay on one device; a file is how they move.** Projects live
  in the browser's own storage, which is what lets saving work with no backend at
  all — but they are per-browser and per-device, and they are gone if site data is
  cleared. Export and import carry a design between machines, and are the only way
  a tester's garden reaches anyone else. A share link encoding the design in the
  URL fragment would do the same without the file step, and is not built.
- **Export takes two different routes, and neither is guaranteed.** On an
  ordinary page it is a download link. Published as an artifact the page is
  framed in a sandbox that never lets a page start its own download, so it asks
  the host instead, and the viewer confirms each save and may decline. The app
  prefers whichever route exists and reports only what actually happened — the
  one outcome ruled out is claiming to have written a file that was never
  written.
- **UK and north-west Europe.** The solar maths is global, but the plant palette,
  the phenology baselines and the summer-time rule are not.
- **The whole state is on the browser's global object, in the build testers
  receive.** `window.gardenStore` is not a debug build's leftover; it is
  deliberate, and the browser checks drive the real app through it rather than
  trying to automate drag-and-drop. It also means a tester can be walked through
  an exact scenario over a call. The cost is that anyone who opens the console
  can read and rewrite the design. In this app that costs nothing worth
  protecting: there are no accounts, nothing is transmitted, and whoever has the
  console already has the garden on the screen in front of them, and can reach
  the projects and site photos saved in that browser without any help from this.
  It is written down here because that reasoning stops being true the moment this
  grows a login or a server, and at that point the door has to be shut — exposed
  only behind a flag the checks pass, rather than to everyone who opens the page.

---

## What testing with gardeners should settle

The prototype exists to answer questions about the idea, not about the code:

1. **Is scrubbing time the right interaction?** Does moving through the day, the
   year and twenty years tell a designer something they did not already know, or
   is it a novelty that wears off in a minute?
2. **Which view earns its place?** Plan, elevation and 360° are three answers to
   *what will this look like*. Early signs are that the 360° view is the one that
   makes people stop talking about the drawing and start talking about the garden
   — but that needs testing, not assuming.
3. **Is the palette the right size?** It started at ten on a
   depth-over-breadth argument, grew to a hundred and fifty-five because
   testing kept asking for specific plants, and then on past that because a
   designer wanted to work in it. The open question is now the
   opposite one: whether a list this long is harder to work with than a curated
   short one, and whether the filters carry the weight the scrolling no longer
   does. At this size the answer matters — eight filter axes, a search box and
   one planting-style button are now the only way through. Size and hardiness
   were added once the palette passed two hundred, and a Mediterranean button
   after it; flowering month, a sort, and a designer's own saved groups are still
   missing.
4. **Is the sun/shade map read as analysis or as decoration?**
5. **Would this be shown to a client, or is it a designer's private tool?**
6. **What is the first thing they try to do that it cannot do?**

To set up a scenario directly — on a call, rather than by dragging — the store is
exposed in the browser console:

```js
const s = window.gardenStore.getState();
s.addPlant('betula-jacquemontii', { x: 4, y: 3 });
s.setTime({ doy: 288, hour: 15, year: 12 });   // mid-October afternoon, 12 years on
s.toggle('showOverlay');
```

The moments that have landed hardest so far: the same design at year 0 versus
year 20; mid-October at twenty years, when the birch goes yellow and the maple
scarlet; and January, when half the planting simply is not there — but the
dogwood stems are flaming orange and the laurustinus is in full flower.

---

## Roadmap

### Saving a design as a named project — done

Built as described above. Both hazards recorded here before building did turn
out to be real: the unknown-id crash was reproduced deliberately, by tampering
with a stored design to rename one plant and remove another, and it is now a
counted message instead of a white screen. The version stamp is in place, with
the migration seam left open at the one point that will need it.

Export and import of a JSON file followed, and designs now move between devices.
What remains unbuilt is the **share link** — the design encoded in the URL
fragment, never sent to a server, so it still works on static hosting. It would
need no backend and no file step, and it would arrive through the same guarded
boundary the file already uses. It is the one route that would get a tester's
garden back without asking them to find and send an attachment.

### Publishing it — done

**Live at <https://marekkultys.com/proto-garden-designer/>.** The repository is
public and GitHub Actions publishes the single-file build on every merge to
`master`, with the model and store tests as a gate in front of it. Actions is
free on public repositories and a run takes about a minute.

The decision that got it there: **go public rather than pay to stay private.**
GitHub Pro does let you publish Pages from a private repository, but the
published *site* is public regardless — private Pages is an organisation and
Enterprise Cloud feature, and GitHub's own answer to individuals asking for it is
that it is not available to them. So Pro would have bought a hidden source tree
and an open app, which is the wrong half for a prototype whose whole value is in
what gardeners say after using it.

If it ever does need to be genuinely private, a JavaScript password prompt is
theatre — the app has already been downloaded before the check runs. What works
without a backend is **Cloudflare Pages behind Zero Trust Access**: about half an
hour of clicking, free for a small number of users, per-tester email
one-time-PIN, revocable, and the repo can go private again. The cost is a URL
that is not on GitHub.

### Which domain it is served from

The URL is the repository name appended to the custom domain on the **user
site** — `marek-kultys.github.io`, which serves `marekkultys.com`. Project sites
inherit that domain automatically, but only while they carry no custom domain of
their own, so this repo's Pages *Custom domain* field is deliberately left blank.

A domain attached to a **project** repo behaves differently, and the difference
is easy to miss because the DNS looks identical — both cases CNAME to
`marek-kultys.github.io`. A project-repo domain serves that one repository at its
root and nothing underneath it. `melayerka.com` is the custom domain on the
`melayerka_art` repo, which is why `melayerka.com/proto-garden-designer` is a
404 and always will be while that arrangement holds.

Two ways to serve this app from that domain, if it should live under that name:

- **A subdomain** — `garden.melayerka.com`, one CNAME record at OVH pointing to
  `marek-kultys.github.io`, then set as this repo's custom domain. Cheap and it
  cannot disturb the existing site. The cost is that a repo has only one home, so
  the app *moves* off `marekkultys.com/proto-garden-designer` rather than gaining
  a second address.
- **Publishing into the `melayerka_art` repo** — the workflow writes the built
  file into a folder there, and it is served as an ordinary path of that site.
  This is the only way to get `melayerka.com/proto-garden-designer` specifically.
  It costs a cross-repository write, which means a token to manage, and it ties
  the two projects' deployments together.

### Walls and raised beds — done

Built as described above, and the first change to reach every part of the app at
once: the sun map, all three views, undo, saving and the file format. Two bugs
worth recording, because both looked like the drawing being wrong when it was
not:

- **The sun map ignored the walls entirely** at first. The renderer had been
  extended and the *model* had not been given them, so the plan drew a shadow
  while the overlay reported 99% full sun. Two ways of answering the same
  question had been allowed to disagree.
- **A wall's drawn shadow erased itself.** The swept shadow is filled as a
  single path so overlapping parts do not double-darken — but a nonzero fill
  cancels where subpaths of opposite winding overlap, and a sweep produces side
  quads wound against their own footprint. The fix is to normalise the winding
  before filling. Worth knowing because the symptom is a shadow that is simply
  absent, with nothing in the code obviously wrong.

### Further out

Suitability alerts against the soil and aspect data already held. A drawing shape
for floating aquatics, which is the only thing still standing between the palette
and a pond — marginals and bog planting now exist, but a waterlily has no form the
app can draw. More ways through a library of this size: filtering by size and by
hardiness now exists, so what is left is flowering month, a sort, and saved groups
of plants a designer returns to.

Both of the earlier items here are done. Marginals and bog planting landed with
the palette expansion, so the wet end of the drainage axis now means something;
and the palette itself was deepened, which answers "once the interaction has been
judged worth deepening" in the affirmative — the judgement came from a garden
designer using it for real work.
