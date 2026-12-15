# Lian Li Linux gallery

[Open the gallery](https://lianlinux.ezpztool.ch/) · [Install the software](https://github.com/Str-Ale/lian-li-linux/blob/main/docs/hs2-oled-curve.md#installing-the-fork) · [Media terms](MEDIA-TERMS.md)

[![Six films on simulated OLED Curve setups with synchronized fans](site/media/curve-collection.jpg)](https://lianlinux.ezpztool.ch/#curve)

**Around the bend** · [Omen](https://lianlinux.ezpztool.ch/#omen) · [Pelagia](https://lianlinux.ezpztool.ch/#pelagia) · [Apogee](https://lianlinux.ezpztool.ch/#apogee) · [Papillon](https://lianlinux.ezpztool.ch/#papillon) · [Moongate](https://lianlinux.ezpztool.ch/#moongate) · [Slipwake](https://lianlinux.ezpztool.ch/#slipwake)

Choose **Lighting preview** to see each film on the Curve. The [six releases](https://github.com/Str-Ale/lianlinux-gallery/releases) include the silent 48-second panel loops, matching installers, optional lighting, films with sound, lossless scores, wallpapers and checksums.

Original films, soundtracks and synchronized lighting for the HydroShift II OLED Curve. Choose a film in the gallery to watch the web preview. Theme packs, installers and full-quality downloads live on GitHub Releases. The panel plays silently. Gauge and lighting previews are simulations. Some films contain flashes.

The [Linux software fork](https://github.com/Str-Ale/lian-li-linux) hosts the daemon, desktop app and hardware documentation. Existing releases stay at their original URLs, including [Inkfall](https://github.com/Str-Ale/lian-li-linux/releases/tag/inkfall-1), [Scarlet Oath](https://github.com/Str-Ale/lian-li-linux/releases/tag/scarlet-oath-1), [Sundiver](https://github.com/Str-Ale/lian-li-linux/releases/tag/sundiver-1) and [Counterflow](https://github.com/Str-Ale/lian-li-linux/releases/tag/counterflow-1).

## Build and test

Use Node.js 22 or later. There are no package dependencies.

```sh
node build.mjs
node --test tests/*.test.mjs
```

The build replaces the generated `dist/` directory. It renders the cards, carousel, player links and the list of permitted video routes from the JSON files in [themes](themes). The tests use synthetic media and require no hardware or Cloudflare account.

## Add a theme

1. Prepare the release and its credits. Keep the original media terms with the files before generating checksums. Never commit private masters, local captures or credentials.
2. Copy [counterflow.json](themes/counterflow.json) to a new file in `themes/`. Give it a unique lowercase name with hyphens. Set `repo` to `lianlinux-gallery` for new releases here. Use the GitHub release tag, exact asset names, duration in seconds, and a numeric display order. Set `flashes` if needed.
3. Give each preview a unique ID. Use `-rgb` only for lighting previews. Put its poster at `site/media/<id>.webp` and its optimized H.264 preview in R2 under `media/<id>.mp4`. Keep the downloadable originals on GitHub.
4. See [omen.json](themes/omen.json) for a standalone pack with an installer and soundtrack. These cards appear in Around the bend. See [scarlet.json](themes/scarlet.json) for hero scenes, a second preview, lighting and a score, or [inkfall.json](themes/inkfall.json) for a collection. Each additional hero still needs a matching WebP. The first hero by catalog order opens the gallery.
5. Build, test and check the preview deployment before publishing. Confirm that the release links and media permissions are correct.

## Cloudflare Pages

| Setting | Value |
| --- | --- |
| Framework | None |
| Production branch | `main` |
| Root | Repository root |
| Build command | `node build.mjs && node --test tests/*.test.mjs` |
| Output directory | `dist` |
| R2 bucket binding | `MEDIA` |

Connect only this repository through the [Pages GitHub integration](https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/). Bind a dedicated preview bucket to production. Use a separate preview bucket or limit preview builds to trusted branches before granting them access to the same bucket. [Redeploy after adding a binding](https://developers.cloudflare.com/pages/functions/bindings/#r2-buckets).

The Worker streams only cataloged MP4s and handles byte ranges. The public site uses same-origin paths, so the bucket can stay private. A missing binding returns 503. A missing object returns 404. After building, check the deployed site with its HTTPS origin.

```sh
node check-live.mjs https://lianlinux.ezpztool.ch
```

Run the same check against the Pages URL first. It verifies the deployed CSS and player version and requests fresh byte ranges from both ends of every preview. A cached film alone cannot establish that the bucket is connected.

## Rights and credits

The [MIT license](LICENSE) covers the gallery code. [Media terms](MEDIA-TERMS.md) cover the original artwork, previews, films and music unless separately licensed. Counterflow and editable lighting tracks remain MIT-licensed. Third-party materials retain their own licenses.

The fork’s maintainer worked with OpenAI Codex on the gallery and the original films, and with Claude on Counterflow. The Lian Li Linux project icon and upstream software are credited to [sgtaziz and contributors](https://github.com/sgtaziz/lian-li-linux). Omen features a fan interpretation of the Horde mark from Warcraft. This independent gallery is unaffiliated with Lian Li, Blizzard Entertainment or the upstream project.
