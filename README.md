# SF residential street width map

Single-page map of how much clear width San Francisco's residential streets have, between the curbs and
parked cars. Live at https://sfstreetwidthmap.strey.us, deployed as static assets on Cloudflare Workers.

## Run locally

    npm install
    npm run preview     # build, then serve with Wrangler (production-like) at http://localhost:8787
    npm run dev         # or Vite with live reload
    npm test

The built data in `public/data/` is all the app needs.

## Refresh the data

    python3 -m venv .venv && .venv/bin/pip install -r pipeline/requirements.txt
    npm run data                                  # reuses files already in data/raw/
    .venv/bin/python pipeline/download.py --force # re-download everything, then npm run data

On Ubuntu without `python3-venv`, create the environment with `python3 -m venv --without-pip .venv`
and install pip into it with https://bootstrap.pypa.io/get-pip.py.

Run `npm test` afterwards. One test pins the Sanchez block between 24th and Jersey at 44.5 ft.

## Deploy

Public at https://sfstreetwidthmap.strey.us (see `public/robots.txt` and `public/sitemap.xml`).

    npm run deploy

Config is in `wrangler.jsonc` (Worker name `sf-street-width-map`).

## Layout

- `pipeline/` download and width/parking calculations
- `src/model.ts` clear-width rules used by the map and panel
- `src/method.ts` the public "Method & sources" page
- `research/DATA_SOURCES.md` data source notes

## Open checks

- Field-measure several blocks and parked cars.
- Confirm the current fire code edition and wording.
- Derived data includes OpenStreetMap information (ODbL).

## License

The code is released under the [MIT License](LICENSE). The data has its own terms, below.

## Data licensing

City datasets from https://data.sf.gov are published under the Public Domain Dedication and License.
The derived files in `public/data/` also include information from
[OpenStreetMap](https://www.openstreetmap.org/copyright) contributors and are offered under the
[Open Database License](https://opendatacommons.org/licenses/odbl/).
