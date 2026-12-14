# Midnight Order — cinematic dossier soundtrack

The dossier UI plays a real, user-supplied MP3 through the browser's `<audio>` element.

## Supply the track

Place the full recording in:

`site/assets/through-the-misty-halls.mp3`

The supplied original was ~48 MB. An optimized full-length 48 kbps mono version (~21 MB, 59m39s) was prepared separately for upload. The GitHub web upload interface supports files up to 25 MB, so the optimized version can be uploaded in the browser.

Use GitHub's `site/assets` upload screen, select `through-the-misty-halls.mp3`, and commit it to `main`. The existing GitHub Pages workflow will republish `site/**` changes.

## Playback behavior

The soundtrack is enabled with a 35% default volume when someone enters the dossiers. Browsers that require a click to start audio show a play hint; this is a browser autoplay restriction. The volume slider persists its chosen level locally. The recording loops and pauses on archive exit.

The archive does not contain a hidden YouTube embed or generated placeholder music.

## Cloudflare

Uploading or changing the soundtrack is frontend-only: no Cloudflare Worker redeployment or database migration is required. The Worker source has separately been updated with the new family role titles; deploy that Worker revision if API role labels should match the displayed dossier labels.
