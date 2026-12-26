# Deploy PAMALI at horror.alfino.dev

The game runs in one Docker Compose project named `pamali`. The existing Ubuntu Nginx service handles HTTPS and forwards `/coop` WebSocket upgrades. The server keeps the 2–4 player rooms in memory. Restarting it disconnects active rooms. Solo saves stay in each player's browser.

| Project | Host port |
| --- | --- |
| Ink Duel | Keep its existing port, normally 4174 |
| Highway Roll | Keep its existing port, normally 4175 |
| PAMALI | `127.0.0.1:4176` → container port `4173` |

Keep 4176 private. Only the existing HTTP and HTTPS listeners need to accept public game traffic. [Docker's port publishing guide](https://docs.docker.com/engine/network/port-publishing/) covers loopback binding and the same-network caveat for Docker releases before 28.

## 1. Clone the branch and check the host

Publish the source to GitHub first. Include the files at the repository root, `game/`, `tools/build.mjs` and `deploy/`. Docker builds the client and server from the lockfile. A fresh clone needs neither prebuilt files nor a Node installation on the VPS.

On Ubuntu, replace the two quoted values with the GitHub clone URL and the branch you published. Keep the checkout outside any existing web root.

```bash
repo='YOUR_GITHUB_CLONE_URL'
branch='YOUR_BRANCH'
git clone --single-branch --branch "$branch" "$repo" "$HOME/pamali"
cd "$HOME/pamali"
sudo systemctl is-active nginx
sudo nginx -t
sudo certbot plugins
sudo docker compose version
sudo docker compose ls
sudo docker ps --format 'table {{.Names}}\t{{.Ports}}'
sudo ss -ltn 'sport = :4176'
getent ahosts horror.alfino.dev
```

Confirm that the domain points to this VPS, the Nginx plugin is available in Certbot, and the existing proxy passes its test. If DNS also publishes an IPv6 address, make sure it reaches the same site. The supplied Nginx template uses IPv4. Check for an existing `pamali` project before proceeding. If it is already this game, go to [Updates](#updates).

**No environment file is required for the normal VPS setup.** If 4176 is occupied, copy `.env.example` to `.env` once and edit `PAMALI_PORT` to a free port. The installer detects the actual loopback port. Keep `.env` out of Git.

## 2. Start the game

Run in the checkout and stop if any step fails.

```bash
cd "$HOME/pamali"
sudo docker compose config --quiet
sudo docker compose up -d --build --wait
sudo docker compose ps
backend=$(sudo docker compose port game 4173)
curl -fsS "http://$backend/healthz"
sudo docker compose exec -T game node deploy/check.mjs
```

Expect a healthy container, `pamali ok`, and three PASS messages. The check downloads the game, creates a temporary four-player room, verifies that all four clients see the van move and disconnects. For startup errors, use `sudo docker compose logs --tail=80 game`. [Compose waits for health checks](https://docs.docker.com/reference/cli/docker/compose/up/) with `--wait`.

## 3. Add the Nginx site once

```bash
sudo bash deploy/enable-nginx.sh
curl -fsS http://horror.alfino.dev/healthz
```

The installer creates only `/etc/nginx/sites-available/horror.alfino.dev.conf` and its matching `sites-enabled` link. It checks the running backend, refuses an existing site for the hostname, tests Nginx before reloading, and rolls back its new files on failure. The template forwards the browser host and [WebSocket upgrade headers](https://nginx.org/en/docs/http/websocket.html).

The public HTTP check must return **pamali ok**. If it returns another site, check DNS and Nginx first. Use curl for this step since a browser can force HTTPS for a .dev domain.

## 4. Enable HTTPS and verify co-op

Use the existing Certbot installation for this single hostname. Follow its prompts.

```bash
sudo certbot --nginx --redirect -d horror.alfino.dev
sudo nginx -t
curl -fsS https://horror.alfino.dev/healthz
sudo docker compose exec -T game node deploy/check.mjs https://horror.alfino.dev
sudo certbot renew --cert-name horror.alfino.dev --dry-run
curl -fsS https://higwayroll.alfino.dev/healthz
curl -fsS https://inkduel.alfino.dev/healthz
```

If Certbot chose a different certificate name, use the name from `sudo certbot certificates` for the dry run. Verify that your existing renewal timer or cron job is active. [Certbot's Nginx guide](https://eff-certbot.readthedocs.io/en/stable/using.html#nginx) explains installation and renewal.

Run an external check from the Windows project folder with Node 22 or newer and dependencies installed. This also works if the VPS cannot reach itself through public DNS.

```powershell
node deploy/check.mjs https://horror.alfino.dev
```

Open [the game](https://horror.alfino.dev) on two devices. Choose **Main Bersama → Buat ruang**, share the five-character code, then choose **Gabung** on the other device. Enable the mic only when desired. If solo works but rooms fail, verify that Nginx forwards `/coop` to the same container, preserves `Host`, and that `PAMALI_ORIGIN` matches the browser's HTTPS origin exactly, without a trailing slash.

### Voice and local testing

- The game server exchanges WebRTC signaling. Peer audio travels directly between browsers. The Compose default uses [Cloudflare's STUN endpoint](https://developers.cloudflare.com/realtime/turn/) for network address discovery when peers join. STUN does not carry the audio. Set `PAMALI_STUN=` to disable this discovery or provide your own STUN URL.
- There is no TURN relay. Some restrictive networks block direct voice even when multiplayer works. See [WebRTC peer connections](https://webrtc.org/getting-started/peer-connections). For microphone access use HTTPS or localhost.
- To test Compose over plain HTTP on one computer, set both `PAMALI_ORIGIN=` and `PAMALI_STUN=` in a local `.env`, recreate the game service, and visit `http://localhost:4176/`. Leave the production origin set to `https://horror.alfino.dev` on the VPS.

## Updates

Keep the same checkout, Compose name, port, Nginx site and certificate. Finish any active co-op sessions first. Preserve the current image as a local rollback tag before rebuilding.

```bash
cd "$HOME/pamali"
sudo docker image tag "$(sudo docker compose images -q game)" pamali-game:previous
git pull --ff-only
sudo docker compose up -d --build --wait game
sudo docker compose exec -T game node deploy/check.mjs
curl -fsS https://horror.alfino.dev/healthz
```

If an update fails, these commands restore the previous image for this default Compose project. The checkout stays at the new commit, so fix or revert it before the next build.

```bash
cd "$HOME/pamali"
sudo docker image tag pamali-game:previous pamali-game:latest
sudo docker compose up -d --no-build --force-recreate --wait game
sudo docker compose exec -T game node deploy/check.mjs
```

To stop only PAMALI, run `sudo docker compose stop game` in its checkout. Resume with `sudo docker compose up -d --wait game`. A stopped backend will return 502 from its Nginx site.
