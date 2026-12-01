#!/bin/sh
# Gives each visitor their own rate limit behind the Vercel proxy. Run once, from the repo root:
#   sh scripts/set-proxy-secret.sh
# Writes a random secret to .env.proxy (git-ignored, never printed) and stores the same value on the
# Cloudflare Worker. Then rebuild and redeploy Vercel so its /api route sends it.
set -eu
umask 077
[ -f .env.proxy ] || printf 'PROXY_SECRET=%s\n' "$(openssl rand -hex 32)" > .env.proxy
sed -n 's/^PROXY_SECRET=//p' .env.proxy | tr -d '\n' | npx wrangler secret put PROXY_SECRET -c wrangler.d1.jsonc
