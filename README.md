# hanchen.wang

Peter Wang's personal site, served by GitHub Pages at https://hanchen.wang.

Edit the pages in `src/`, then build, which writes the served files to the repo root:

```bash
npm install
npm run build
```

The build inlines the styles, the flight map and the avatar into each page, cuts the Geist fonts down to the characters the site uses, prerenders internal links on hover, and adds a visit beacon for the private GoatCounter dashboard at https://hanchenwang.goatcounter.com (bots and headless browsers aren't counted; open the site with `#ignore-me` to stop counting your own browser).

- `src/index.html`: home
- `src/travels/`: flight map and places, 2025–26
- `src/climbing/`: outdoor boulders, 2025–26
