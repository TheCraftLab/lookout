# Access Lookout from the Internet (HTTPS)

Lookout listens on plain HTTP (port 8090). To reach it from outside your home, put it behind a **reverse proxy** that handles HTTPS. You need a domain name (or a free subdomain from a dynamic DNS service such as DuckDNS) pointing to your public IP, and ports 80 and 443 forwarded to the proxy on your router.

Lookout trusts the proxy when it runs on the same machine or on your local network, so login cookies are marked secure automatically.

## Option 1: Caddy (simplest)

Caddy gets and renews the certificate by itself. Next to Lookout in the same `docker-compose.yml`:

```yaml
services:
  lookout:
    image: ghcr.io/thecraftlab/lookout:latest
    restart: unless-stopped
    volumes:
      - lookout-data:/data
    # no "ports": only Caddy talks to Lookout

  caddy:
    image: caddy:2
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile
      - caddy-data:/data

volumes:
  lookout-data:
  caddy-data:
```

And a `Caddyfile` next to it:

```
writing.example.com {
    reverse_proxy lookout:8090
}
```

## Option 2: Nginx Proxy Manager

If you already use Nginx Proxy Manager:

1. Hosts > Proxy Hosts > Add Proxy Host.
2. Domain: `writing.example.com`. Scheme `http`, forward hostname: the IP of the machine running Lookout, port `8090`.
3. SSL tab: request a new Let's Encrypt certificate, tick "Force SSL".

## Afterwards

- Open `https://writing.example.com` and log in.
- Keep open registration off (Administration > Installation settings) unless you trust everyone who can reach the page.
- Use long passwords. Lookout blocks an account for 15 minutes after 5 wrong passwords.
