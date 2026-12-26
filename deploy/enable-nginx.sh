#!/usr/bin/env bash
# Bootstrap only the new HTTP site. Keep the Certbot-managed file on updates.
set -euo pipefail
cd "$(dirname "$0")/.."
domain=horror.alfino.dev
template=deploy/$domain.conf
file=/etc/nginx/sites-available/$domain.conf
link=/etc/nginx/sites-enabled/$domain.conf
fail() { printf '%s\n' "$*" >&2; exit 1; }

[[ $EUID == 0 ]] || fail "Run sudo bash deploy/enable-nginx.sh"
[[ -f "$template" && -d /etc/nginx/sites-available && -d /etc/nginx/sites-enabled ]] ||
  fail "Expected the site template and Ubuntu Nginx site directories."
systemctl is-active --quiet nginx || fail "Nginx is not running."
for path in "$file" "$link"; do
  [[ ! -e "$path" && ! -L "$path" ]] || fail "$path exists. Check the installed site. Skip this script for updates."
done
current=$(nginx -T)
if grep -Fqi "$domain" <<<"$current"; then
  fail "A loaded Nginx file already mentions $domain. Check it before installing."
fi

backend=$(docker compose port game 4173)
[[ $backend =~ ^127\.0\.0\.1:[0-9]+$ ]] || fail "Expected a running loopback-only backend, got $backend"
probe() { curl --noproxy '*' --max-time 5 --fail --silent --show-error "$@"; }
[[ "$(probe "http://$backend/healthz")" == 'pamali ok' ]] || fail "The game is not healthy on $backend"

# Never overwrite an existing file. Undo only what this invocation created.
created=0 linked=0 reloaded=0
rollback() {
  if (( linked )) && [[ "$(readlink "$link")" == "$file" ]]; then unlink "$link"; fi
  if (( created )) && [[ -f "$file" && ! -L "$file" ]]; then unlink "$file"; fi
  if (( reloaded )); then nginx -t && systemctl reload nginx; fi
}
trap rollback EXIT
umask 022
set -C
: >"$file"
created=1
sed "s/127[.]0[.]0[.]1:4176/$backend/g" "$template" >>"$file"
ln -sT "$file" "$link"
linked=1
nginx -t
reloaded=1
systemctl reload nginx
for attempt in 1 2 3 4 5; do
  if [[ "$(probe --resolve "$domain:80:127.0.0.1" "http://$domain/healthz")" == 'pamali ok' ]]; then
    trap - EXIT
    printf 'Nginx routes %s to %s. Check public HTTP health and then enable TLS.\n' "$domain" "$backend"
    exit 0
  fi
  sleep 1
done
fail "Local Nginx health check failed. Removing this new site."
