# Accéder à Lookout depuis Internet (HTTPS)

Lookout répond en HTTP simple (port 8090). Pour l'atteindre hors de chez toi, place-le derrière un **reverse proxy** qui gère le HTTPS. Il te faut un nom de domaine (ou un sous-domaine gratuit d'un service de DNS dynamique comme DuckDNS) qui pointe vers ton IP publique, et les ports 80 et 443 redirigés vers le proxy sur ta box.

Lookout fait confiance au proxy quand il tourne sur la même machine ou sur ton réseau local : les cookies de connexion passent automatiquement en mode sécurisé.

## Option 1 : Caddy (le plus simple)

Caddy obtient et renouvelle le certificat tout seul. À côté de Lookout, dans le même `docker-compose.yml` :

```yaml
services:
  lookout:
    image: ghcr.io/thecraftlab/lookout:latest
    restart: unless-stopped
    volumes:
      - lookout-data:/data
    # pas de « ports » : seul Caddy parle à Lookout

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

Et un fichier `Caddyfile` à côté :

```
ecrire.exemple.fr {
    reverse_proxy lookout:8090
}
```

## Option 2 : Nginx Proxy Manager

Si tu utilises déjà Nginx Proxy Manager :

1. Hosts > Proxy Hosts > Add Proxy Host.
2. Domaine : `ecrire.exemple.fr`. Scheme `http`, forward hostname : l'IP de la machine où tourne Lookout, port `8090`.
3. Onglet SSL : demande un certificat Let's Encrypt, coche « Force SSL ».

## Ensuite

- Ouvre `https://ecrire.exemple.fr` et connecte-toi.
- Garde l'inscription libre coupée (Administration > Réglages de l'installation), sauf si tu fais confiance à tous ceux qui peuvent atteindre la page.
- Utilise des mots de passe longs. Lookout bloque un compte 15 minutes après 5 mauvais mots de passe.
