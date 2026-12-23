# Sim upgrades by slot

Load the upgrade results CSV from [WoWSims](https://www.wowsims.com/forever/) and get the best 1 to 5 upgrades for each gear slot, with icons, bosses, item tooltips on hover and Wowhead links.

**https://tidewarden.github.io/sim-upgrades/**

Everything runs in the browser. The CSV is kept in local storage and never uploaded; only item numbers go to Wowhead.

Run locally with `python3 -m http.server`, test with `node --test`.

Item sources in `sources.json` come from the [WoWSims Forever](https://github.com/wowsims/forever) database (MIT). Rebuild them with `tools/build_sources.py`.

Run `python3 tools/stamp.py` before committing a change to a `.js` or `.css` file.
