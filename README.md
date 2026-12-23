# The Vault

This is the vault where I keep all my thoughts, stories, creations and secrets.

It is plain HTML, CSS and JavaScript. A small script in `tools/` writes the parts nobody should have to keep up to date
by hand: project pages, story lists, thumbnails, social images and the sitemap. Netlify runs it on every push.

## Run it locally

```sh
npm install --prefix tools      # once
npm run build --prefix tools    # after adding or changing a story or project
python3 -m http.server 8000     # then open http://localhost:8000
```

## Add a story

1. Copy `templates/story-template.html` to `stories/my-story/index.html`. The folder name becomes the address.
2. Fill in the title, description, date and tags, and write.
3. Push.

Everything else comes from the page itself: its place on the homepage and in `/stories`, the links to the older and newer
story, the reading time, the thumbnail, the social image and the sitemap entry. "This week", "Last month" and "2 days
ago" are worked out when somebody opens the page, so they stay right without a new push.

| Tag in the `<head>` | What it does |
| --- | --- |
| `<meta name="draft" content="true">` | Keeps an unfinished story out of every list |
| `<meta property="article:modified_time" content="2026-01-31">` | Shows "Updated 31 January 2026" |

### Interactive stories

[templates/interactive-examples.html](templates/interactive-examples.html) shows everything a story can contain, with the
code to copy: code that readers can edit, live shaders, and components of your own.

`<my-thing>` loads `components/my-thing/my-thing.js` when a reader scrolls near it. For a one-off, keep the script next to
the story and point at it: `<my-thing component="./my-thing.js">`.

## Add a project

1. Copy `templates/project-template.json` to `projects/my-project/project.json`. The folder name becomes the address.
2. Describe the project. The build draws the diagram, once for wide screens and once for phones.
3. Run the build and look at `/projects/my-project/`. If something doesn't fit, the build says what and where.

| Field | Meaning |
| --- | --- |
| `category` | `AI and data`, `Systems`, `Games and simulation` or `Web` |
| `featured` | Place on the homepage (`1` comes first), or `false` |
| `screenshot` | Optional. Describes `thumbnail.webp` from the same folder, which is then shown on the page |
| `highlights` | Two or three things worth knowing |

The diagram should explain the project at a glance, so five to ten boxes are plenty.

- **`nodes`** are the boxes. `at` is `[column, row]`, counted from 0. Mark the most important one `"kind": "core"`, and
  things you didn't build `"kind": "external"`. `label` fits two lines of 13 characters, `sub` two lines of 21.
- **`edges`** are the arrows, in the order the story is told. They find their own way around boxes. Optional: `label`,
  `both` for an arrow at each end, `dashed`, and `out` / `in` (`top`, `right`, `bottom`, `left`) to choose a side.
- **`groups`** are optional frames around boxes that belong together.
- **`steps`** explain the diagram one part at a time. `show` lists the boxes to light up, and the arrows between them light
  up too. To choose the arrows yourself, add `"edges": ["app>store"]`.

Icons:

![All diagram icons with their names](assets/generated/icons.svg)

## Change the music tile

Edit the album list at the top of `components/now-playing/now-playing.js`. The comment above it says where to find an
album's cover.

## Change the location tiles

The maps on the homepage are drawn from OpenStreetMap data. To draw one for a new place, give a file name, its latitude
and longitude, and the width of the map in kilometres (12 suits a city):

```sh
npm run map --prefix tools -- indore 22.7196 75.8577 12
```

That writes `assets/images/map-indore.png`. Then change the picture and the name in `index.html`. Keep the small
OpenStreetMap link in the tile, because the licence asks for that credit.

## Fonts

`assets/fonts/web` holds small copies with only the characters the site needs. If one is ever missing, make a new small copy
from the full font. The full fonts are in the git history, and `git ls-tree --name-only 24cb3dc assets/fonts/` lists them.
This needs `pip install fonttools brotli`:

```sh
git show 24cb3dc:assets/fonts/Iosevka-Bold.woff2 > /tmp/full-font
pyftsubset /tmp/full-font --flavor=woff2 \
  --unicodes="U+0020-024F,U+02BB-02DD,U+2000-22FF,U+23CF-23FA,U+2500-25FF,U+2605-2606,U+2713-2717" \
  --output-file="assets/fonts/web/Iosevka-Bold.woff2"
```
