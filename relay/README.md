# Relay

Passes on where visitors stand and when they chime, so they can see and hear each other in the plaza. It runs on Cloudflare's free plan as one Durable Object, and stores nothing. See [ADR 0020](../docs/decisions/0020-other-visitors.md).

## Setting it up

You need a free Cloudflare account. From this folder:

1. `npx wrangler login` opens the browser to sign in.
2. `npx wrangler deploy` prints the address, such as `https://srujan-universe-relay.example.workers.dev`.
3. Put that address, with `wss://` in place of `https://` and no slash at the end, in two files:
   - `index.html`: the `srujan-relay` tag
   - `vercel.json`: after `https://api.github.com` in `connect-src`
4. Build and deploy the site. `tests/visitors.spec.ts` fails if the two do not match.

If the site moves to another domain, add it to `ORIGINS` in `wrangler.jsonc` and deploy the relay again.

## Changing it

The live site uses whatever is deployed, and so do Vercel's previews. The relay tells each page its `VERSION`, and a page sends colours and chimes only to a relay that knows them. So the relay and the site can be deployed in either order. Deploying the relay drops every connection, and pages come back by themselves within a few seconds.

## Turning it off

Empty the `srujan-relay` tag and deploy the site. `npx wrangler delete` removes the relay itself.

## Trying it here

`npx wrangler dev --var ORIGINS:http://127.0.0.1:4173`
