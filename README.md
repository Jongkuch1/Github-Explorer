# GitHub Profile Explorer

Type a GitHub username and see what that person builds: the languages they write, sized by how many projects use each one, and a list of their projects.

**Live site:** https://jongkuch-github-explorer.vercel.app

## What it does

- **Profile:** name, photo, bio, location, website, followers and the year they joined.
- **Languages:** one tile per language. The widest tile is the language used in the most projects, and the others are sized against it. Press a tile to see only those projects.
- **Projects:** description, language, stars, forks and when each one was last updated. Sort by last updated, most stars or name.
- **Shareable address:** every profile has its own link, for example `?user=torvalds`, and the browser's Back button works.
- **Light and dark mode**, remembered between visits.
- **Clear messages** when a username does not exist, the connection drops or GitHub's search limit is reached.

## Design

The page itself is ink on paper. The only colour comes from the person's languages, in the same colours GitHub uses, so every profile looks different. The typeface is [Schibsted Grotesk](https://fonts.google.com/specimen/Schibsted+Grotesk). The layout works from small phones to wide screens.

## Files

Everything is in `Github-Profile-Explorer/`.

| File | What it holds |
| --- | --- |
| `Index.html` | The page |
| `styles.css` | All styles |
| `script.js` | Search, drawing, filtering and sorting |

## How it works

The browser calls two public addresses of the [GitHub REST API](https://docs.github.com/en/rest):

| Address | Used for |
| --- | --- |
| `/users/{username}` | The profile |
| `/users/{username}/repos` | Up to 100 projects, most recently updated first |

No key or sign-in is needed. GitHub allows 60 of these calls an hour from one internet address, which is about 30 searches.

- Language tiles leave out projects copied (forked) from other people.
- A project counts under its main language, as GitHub reports it.
- Names, bios and descriptions are escaped before they are shown, and only `http` and `https` links are allowed.

## Run it

```bash
cd Github-Profile-Explorer
python3 -m http.server 8000
```

Then open http://localhost:8000/Index.html.

## Hosting

The site is hosted on Vercel. Every push to `main` publishes the three files, with `Index.html` served as the home page.

## License

MIT

## Author

Jongkuch Anyar
