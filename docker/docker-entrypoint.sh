#!/bin/sh

APP_USER=sesterix

# ── Compte du moteur ─────────────────────────────────────────────────
# Le moteur ne tourne plus en root. PUID / PGID (facultatifs, comme sur Unraid ou un NAS) choisissent
# les identifiants à qui appartiennent les données ; par défaut 1000:1000.
if [ -n "$PGID" ] && [ "$PGID" != "$(id -g "$APP_USER")" ]; then groupmod -o -g "$PGID" "$APP_USER"; fi
if [ -n "$PUID" ] && [ "$PUID" != "$(id -u "$APP_USER")" ]; then usermod -o -u "$PUID" "$APP_USER"; fi
chown -R "$APP_USER:$APP_USER" "/home/$APP_USER"

# S'assurer que le dossier des uploads existe dans le volume de données
mkdir -p /app/data/uploads

# Données écrites par une version précédente (en root) ou après un changement de PUID/PGID :
# elles sont rendues au compte du moteur, une seule fois.
if find /app/data \( ! -user "$APP_USER" -o ! -group "$APP_USER" \) -print -quit | grep -q .; then
    echo "Attribution du dossier de données au compte $APP_USER ($(id -u "$APP_USER"):$(id -g "$APP_USER"))..."
    chown -R "$APP_USER:$APP_USER" /app/data
fi

# ── Protection par mot de passe (optionnel) ──────────────────────────
# Si SESTERIX_PASSWORD est défini, activer le Basic Auth Nginx.
# Sinon, l'application reste ouverte (comportement par défaut).
# Les installations d'avant le changement de nom gardent OMNIBANK_PASSWORD / OMNIBANK_USER,
# et l'utilisateur par défaut « omnibank » que leur navigateur a déjà enregistré.
AUTH_PASSWORD="${SESTERIX_PASSWORD:-$OMNIBANK_PASSWORD}"
if [ -n "$SESTERIX_PASSWORD" ]; then DEFAULT_USER="sesterix"; else DEFAULT_USER="omnibank"; fi
AUTH_USER="${SESTERIX_USER:-${OMNIBANK_USER:-$DEFAULT_USER}}"
if [ -n "$AUTH_PASSWORD" ]; then
    # Générer le fichier .htpasswd avec le mot de passe fourni
    printf "%s:%s\n" "$AUTH_USER" "$(printf '%s' "$AUTH_PASSWORD" | openssl passwd -apr1 -stdin)" > /etc/nginx/.htpasswd
    # Activer la configuration d'authentification
    cp /app/docker/nginx-auth.conf /etc/nginx/conf.d/auth.conf
    echo "🔒 Protection par mot de passe activée (utilisateur: $AUTH_USER)"
else
    # Désactiver l'auth (fichier vide)
    echo "" > /etc/nginx/conf.d/auth.conf
    echo "🔓 Aucun mot de passe configuré — accès libre"
fi

# Démarrer Nginx en arrière-plan
echo "Démarrage de Nginx..."
nginx

# Démarrer Uvicorn au premier plan sur le port interne 8435
# uvloop + httptools = event loop C optimisé (~2-4x plus rapide que asyncio par défaut)
# Un seul worker pour éviter les erreurs "database is locked" avec SQLite
# Nginx reste lancé par root (maître) avec ses ouvriers www-data ; Uvicorn passe au compte du moteur.
echo "Démarrage d'Uvicorn sur le port 8435 (uvloop, compte $APP_USER)..."
export HOME="/home/$APP_USER"
exec setpriv --reuid="$APP_USER" --regid="$APP_USER" --init-groups \
    uvicorn app.main:app --host 127.0.0.1 --port 8435 --loop uvloop --http httptools
