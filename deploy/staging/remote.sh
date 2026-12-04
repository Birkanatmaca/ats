#!/usr/bin/env bash
# OGTA test sunucusu — sunucu tarafı komutları.
# Depo kökündeki ./deploy.sh tarafından SSH üzerinden çağrılır; elle de çalıştırılabilir:
#   bash /opt/ogta/current/deploy/staging/remote.sh status
set -euo pipefail

BASE="${OGTA_BASE:-/opt/ogta}"
SHARED="$BASE/shared"
RELEASES="$BASE/releases"
BACKUPS="$BASE/backups"
ENV_FILE="$SHARED/.env"
KEEP_RELEASES="${KEEP_RELEASES:-3}"
KEEP_BACKUPS="${KEEP_BACKUPS:-10}"
PROJECT=ogta

log() { printf '\033[1;35m>>\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31mHATA:\033[0m %s\n' "$*" >&2; exit 1; }

compose_at() {
  local dir="$1"; shift
  docker compose --project-name "$PROJECT" --env-file "$ENV_FILE" \
    -f "$dir/deploy/staging/docker-compose.yml" "$@"
}

current_dir() {
  [ -L "$BASE/current" ] || fail "Henüz deploy yapılmamış ($BASE/current yok)."
  readlink -f "$BASE/current"
}

compose() { compose_at "$(current_dir)" "$@"; }

env_value() {
  # .env içinden tek bir değeri okur (dosyayı kabukta çalıştırmadan).
  [ -f "$ENV_FILE" ] || return 0
  sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1
}

server_ip() {
  local ip
  ip="$(env_value PUBLIC_HOST)"
  [ -n "$ip" ] || ip="${OGTA_PUBLIC_HOST:-}"
  [ -n "$ip" ] || ip="$(hostname -I 2>/dev/null | awk '{print $1}')"
  printf '%s' "$ip"
}

ensure_env() {
  mkdir -p "$SHARED" "$RELEASES" "$BACKUPS"
  if [ ! -f "$ENV_FILE" ]; then
    log "İlk kurulum: $ENV_FILE oluşturuluyor (rastgele parola ve JWT anahtarı)"
    local host="${OGTA_PUBLIC_HOST:-$(hostname -I | awk '{print $1}')}"
    umask 077
    cat > "$ENV_FILE" <<EOF
OTS_POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 48)
PANEL_PORT=8095
MOBILE_PORT=8096
PUBLIC_HOST=$host
APP_ENV=staging
LOG_LEVEL=info
LANDING_DOMAIN=ogtasis.com
PANEL_DOMAIN=panel.ogtasis.com
MOBILE_DOMAIN=mobile.ogtasis.com
LANDING_URL=https://ogtasis.com
PANEL_URL=https://panel.ogtasis.com
CORS_ALLOWED_ORIGINS=https://panel.ogtasis.com,https://mobile.ogtasis.com,https://ogtasis.com,http://$host:8095,http://$host:8096,http://localhost:5173,http://localhost:8081
OPENAI_API_KEY=
EXPO_ACCESS_TOKEN=
EXPO_PUSH_ENABLED=false
EOF
  fi
  chmod 600 "$ENV_FILE"
  [ -n "$(env_value OTS_POSTGRES_PASSWORD)" ] || fail "$ENV_FILE içinde OTS_POSTGRES_PASSWORD boş."
  [ -n "$(env_value JWT_SECRET)" ] || fail "$ENV_FILE içinde JWT_SECRET boş."
}

# Port başka bir projede kullanılıyorsa deploy'u başlamadan durdurur.
check_ports() {
  local name port owner
  for name in PANEL_PORT MOBILE_PORT; do
    port="$(env_value "$name")"
    case "$name" in PANEL_PORT) port="${port:-8095}" ;; MOBILE_PORT) port="${port:-8096}" ;; esac
    if ss -ltnH 2>/dev/null | awk '{print $4}' | grep -qE "[:.]${port}\$"; then
      owner="$(docker ps --filter "publish=$port" --format '{{.Label "com.docker.compose.project"}}' | head -n 1)"
      if [ "$owner" != "$PROJECT" ]; then
        fail "Port $port dolu (kullanan: ${owner:-docker dışı bir süreç}). $ENV_FILE içinde $name değerini değiştirin."
      fi
    fi
  done
}

postgres_running() {
  [ -n "$(docker ps -q --filter "label=com.docker.compose.project=$PROJECT" --filter "label=com.docker.compose.service=postgres" --filter status=running)" ]
}

cmd_backup() {
  ensure_env
  postgres_running || fail "Veritabanı çalışmıyor; yedek alınamadı."
  local file="$BACKUPS/ogta-$(date +%Y%m%d-%H%M%S).sql.gz"
  local container
  container="$(docker ps -q --filter "label=com.docker.compose.project=$PROJECT" --filter "label=com.docker.compose.service=postgres" | head -n 1)"
  # Yedekler şifre özetlerini ve kişisel veriyi içerir: yalnızca sahibi okuyabilsin.
  chmod 700 "$BACKUPS"
  ( umask 077; docker exec "$container" pg_dump -U ots -d ots --no-owner | gzip > "$file.tmp" )
  mv "$file.tmp" "$file"
  chmod 600 "$BACKUPS"/*.sql.gz 2>/dev/null || true
  log "Yedek: $file ($(du -h "$file" | cut -f1))"
  # Eski yedekleri temizle.
  ls -1t "$BACKUPS"/ogta-*.sql.gz 2>/dev/null | tail -n +"$((KEEP_BACKUPS + 1))" | xargs -r rm -f
}

bring_up() {
  local dir="$1"
  log "İmajlar derleniyor"
  compose_at "$dir" build
  log "Servisler başlatılıyor (veritabanı geçişleri dahil)"
  if ! compose_at "$dir" up -d --remove-orphans --wait --wait-timeout 300; then
    compose_at "$dir" ps -a || true
    echo "----- migrate -----"; compose_at "$dir" logs --no-color --tail 40 migrate || true
    echo "----- backend -----"; compose_at "$dir" logs --no-color --tail 60 backend || true
    return 1
  fi
}

smoke_test() {
  local panel mobile
  panel="$(env_value PANEL_PORT)"; panel="${panel:-8095}"
  mobile="$(env_value MOBILE_PORT)"; mobile="${mobile:-8096}"
  curl -fsS -o /dev/null "http://127.0.0.1:$panel/healthz" || fail "API sağlık kontrolü başarısız (port $panel)."
  curl -fsS -o /dev/null "http://127.0.0.1:$panel/" || fail "Web paneli yanıt vermiyor (port $panel)."
  curl -fsS -o /dev/null "http://127.0.0.1:$mobile/" || fail "Mobil web yanıt vermiyor (port $mobile)."
  local ip; ip="$(server_ip)"
  log "Hazır"
  echo "   Web paneli : http://$ip:$panel"
  echo "   Mobil web  : http://$ip:$mobile"
  echo "   API        : http://$ip:$panel/api/v1  (sağlık: /healthz)"
}

# deploy <release-adı>: $RELEASES/<ad> altına açılmış kaynağı yayına alır.
cmd_deploy() {
  local name="${1:?release adı gerekli}"
  local dir="$RELEASES/$name"
  [ -f "$dir/deploy/staging/docker-compose.yml" ] || fail "Release bulunamadı: $dir"
  ensure_env
  check_ports

  if postgres_running; then
    log "Geçişlerden önce veritabanı yedeği alınıyor"
    cmd_backup
  fi

  local previous=""
  [ -L "$BASE/current" ] && previous="$(readlink -f "$BASE/current")"

  if ! bring_up "$dir"; then
    echo
    fail "Deploy başarısız. Önceki sürüm dosyaları duruyor; geri dönmek için: ./deploy.sh rollback"
  fi

  ln -sfn "$dir" "$BASE/current"
  [ -n "$previous" ] && [ "$previous" != "$dir" ] && ln -sfn "$previous" "$BASE/previous"

  # Eski release klasörlerini temizle (current ve previous korunur).
  local keep_current keep_previous old
  keep_current="$(readlink -f "$BASE/current")"
  keep_previous="$(readlink -f "$BASE/previous" 2>/dev/null || true)"
  ls -1dt "$RELEASES"/*/ 2>/dev/null | tail -n +"$((KEEP_RELEASES + 1))" | while read -r old; do
    old="${old%/}"
    [ "$old" = "$keep_current" ] || [ "$old" = "$keep_previous" ] || rm -rf "$old"
  done
  # Yalnızca bu projenin artık imajlarını sil; diğer projelere dokunma.
  docker image prune -f --filter "label=com.docker.compose.project=$PROJECT" >/dev/null 2>&1 || true

  smoke_test
  [ -f "$dir/RELEASE" ] && { echo; cat "$dir/RELEASE"; }
}

cmd_rollback() {
  ensure_env
  [ -L "$BASE/previous" ] || fail "Geri dönülecek önceki sürüm yok."
  local target current
  target="$(readlink -f "$BASE/previous")"
  current="$(readlink -f "$BASE/current")"
  [ -d "$target" ] || fail "Önceki sürüm klasörü silinmiş: $target"
  log "Geri dönülüyor: $(basename "$target")"
  log "Not: veritabanı geçişleri geri alınmaz; gerekirse yedekten dönün (./deploy.sh restore)."
  bring_up "$target" || fail "Geri dönüş başarısız."
  ln -sfn "$target" "$BASE/current"
  ln -sfn "$current" "$BASE/previous"
  smoke_test
}

cmd_restore() {
  ensure_env
  local file="${1:-}"
  [ -n "$file" ] || file="$(ls -1t "$BACKUPS"/ogta-*.sql.gz 2>/dev/null | head -n 1)"
  [ -n "$file" ] || fail "Yedek bulunamadı."
  case "$file" in /*) ;; *) file="$BACKUPS/$file" ;; esac
  [ -f "$file" ] || fail "Yedek dosyası yok: $file"
  [ "${OGTA_CONFIRM:-}" = "yes" ] || fail "Bu işlem mevcut veritabanını SİLER. Onay için OGTA_CONFIRM=yes verin."
  log "Geri yükleniyor: $file"
  compose stop backend
  compose exec -T postgres psql -U ots -d ots -v ON_ERROR_STOP=1 -q \
    -c 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'
  gunzip -c "$file" | compose exec -T postgres psql -U ots -d ots -v ON_ERROR_STOP=1 -q >/dev/null
  compose start backend
  log "Geri yükleme tamam."
}

cmd_status() {
  if [ -L "$BASE/current" ]; then
    ensure_env
    echo "Yayındaki sürüm: $(basename "$(readlink -f "$BASE/current")")"
    [ -f "$BASE/current/RELEASE" ] && cat "$BASE/current/RELEASE"
    echo
    compose ps -a
    echo
    echo "Yedekler: $(ls -1 "$BACKUPS"/ogta-*.sql.gz 2>/dev/null | wc -l) adet, son: $(ls -1t "$BACKUPS"/ogta-*.sql.gz 2>/dev/null | head -n 1 | xargs -r basename)"
  else
    echo "Henüz deploy yapılmamış."
  fi
}

# Deploy öncesi salt-okunur kontrol: hiçbir şeyi değiştirmez.
cmd_check() {
  command -v docker >/dev/null || fail "docker kurulu değil."
  docker compose version >/dev/null 2>&1 || fail "docker compose eklentisi yok."
  command -v openssl >/dev/null || fail "openssl yok."
  command -v curl >/dev/null || fail "curl yok."
  echo "docker   : $(docker --version)"
  echo "compose  : $(docker compose version --short)"
  echo "disk (/) : $(df -h / | awk 'NR==2{print $4" boş"}')"
  echo "bellek   : $(free -m | awk 'NR==2{print $7" MB kullanılabilir"}')"
  local port owner panel mobile
  panel="$(env_value PANEL_PORT)"; panel="${panel:-8095}"
  mobile="$(env_value MOBILE_PORT)"; mobile="${mobile:-8096}"
  for port in "$panel" "$mobile"; do
    if ss -ltnH 2>/dev/null | awk '{print $4}' | grep -qE "[:.]${port}\$"; then
      owner="$(docker ps --filter "publish=$port" --format '{{.Label "com.docker.compose.project"}}' | head -n 1)"
      if [ "$owner" = "$PROJECT" ]; then echo "port $port: OGTA kullanıyor (tamam)"; else fail "port $port dolu (kullanan: ${owner:-docker dışı süreç})"; fi
    else
      echo "port $port: boş"
    fi
  done
  if [ -f "$ENV_FILE" ]; then echo ".env     : var ($ENV_FILE)"; else echo ".env     : yok — ilk deploy'da oluşturulacak"; fi
  echo "Kontrol tamam."
}

# Alan adlarını sunucudaki ortak Caddy'ye tanımlar. Yalnızca kendi işaretli bloğunu
# değiştirir; diğer projelerin satırlarına dokunmaz. Geçersiz yapılandırmada eski hâline döner.
cmd_domains() {
  ensure_env
  local caddyfile="${CADDYFILE:-/opt/caddy/Caddyfile}" container="${CADDY_CONTAINER:-caddy}"
  [ -f "$caddyfile" ] || fail "Caddyfile bulunamadı: $caddyfile"
  local landing panel mobile
  landing="$(env_value LANDING_DOMAIN)"; landing="${landing:-ogtasis.com}"
  panel="$(env_value PANEL_DOMAIN)"; panel="${panel:-panel.ogtasis.com}"
  mobile="$(env_value MOBILE_DOMAIN)"; mobile="${mobile:-mobile.ogtasis.com}"

  local backup="$caddyfile.bak-ogta-$(date +%Y%m%d-%H%M%S)" tmp
  cp -p "$caddyfile" "$backup"
  tmp="$(mktemp)"
  # Önceki OGTA bloğunu çıkar, yenisini sona ekle.
  sed '/^# >>> ogta$/,/^# <<< ogta$/d' "$caddyfile" > "$tmp"
  cat >> "$tmp" <<CADDY
# >>> ogta
www.$landing {
	redir https://$landing{uri} permanent
}
$landing {
	encode gzip
	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		X-Content-Type-Options "nosniff"
		Referrer-Policy "strict-origin-when-cross-origin"
		Permissions-Policy "geolocation=(self), camera=(self), microphone=(), payment=()"
		# Sayfa başka bir sitenin çerçevesine gömülemez (tıklama tuzağı). API kendi değerini gönderir.
		?X-Frame-Options "SAMEORIGIN"
		?Content-Security-Policy "frame-ancestors 'self'"
	}
	reverse_proxy ogta-landing:80
}
$panel {
	encode gzip
	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		X-Content-Type-Options "nosniff"
		Referrer-Policy "strict-origin-when-cross-origin"
		Permissions-Policy "geolocation=(self), camera=(self), microphone=(), payment=()"
		# Sayfa başka bir sitenin çerçevesine gömülemez (tıklama tuzağı). API kendi değerini gönderir.
		?X-Frame-Options "SAMEORIGIN"
		?Content-Security-Policy "frame-ancestors 'self'"
	}
	request_body {
		max_size 25MB
	}
	reverse_proxy ogta-panel:80
}
$mobile {
	encode gzip
	header {
		Strict-Transport-Security "max-age=31536000; includeSubDomains"
		X-Content-Type-Options "nosniff"
		Referrer-Policy "strict-origin-when-cross-origin"
		Permissions-Policy "geolocation=(self), camera=(self), microphone=(), payment=()"
		# Sayfa başka bir sitenin çerçevesine gömülemez (tıklama tuzağı). API kendi değerini gönderir.
		?X-Frame-Options "SAMEORIGIN"
		?Content-Security-Policy "frame-ancestors 'self'"
	}
	request_body {
		max_size 25MB
	}
	reverse_proxy ogta-mobile:80
}
# <<< ogta
CADDY
  # Dosya kapsayıcıya tek dosya olarak bağlı: inode değişmesin diye yerinde yazılır.
  cat "$tmp" > "$caddyfile"; rm -f "$tmp"
  if docker exec "$container" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 \
    && docker exec "$container" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
    log "Caddy güncellendi: https://$landing  https://$panel  https://$mobile"
    echo "   Yedek: $backup"
  else
    cat "$backup" > "$caddyfile"
    docker exec "$container" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || true
    fail "Caddy yapılandırması geçersiz; eski hâline döndürüldü."
  fi
}

usage() {
  cat <<EOF
Kullanım: remote.sh <komut>
  check | deploy <release> | rollback | domains | status | backup | restore [dosya]
  logs [servis] | restart [servis] | stop | start | psql | compose <argümanlar>
EOF
}

command="${1:-}"; [ $# -gt 0 ] && shift
case "$command" in
  check) cmd_check ;;
  deploy) cmd_deploy "$@" ;;
  rollback) cmd_rollback ;;
  domains) cmd_domains ;;
  status) cmd_status ;;
  backup) cmd_backup ;;
  restore) cmd_restore "$@" ;;
  logs) ensure_env; compose logs --tail "${TAIL:-150}" ${FOLLOW:+-f} "$@" ;;
  restart)
    ensure_env
    # .env değişikliklerinin de uygulanması için yeniden oluşturur.
    if [ $# -gt 0 ]; then compose up -d --force-recreate --no-deps "$@"; else compose up -d --force-recreate --wait --wait-timeout 300; fi
    ;;
  stop) ensure_env; compose stop ;;
  start) ensure_env; compose up -d --wait --wait-timeout 300; smoke_test ;;
  psql) ensure_env; compose exec postgres psql -U ots -d ots "$@" ;;
  compose) ensure_env; compose "$@" ;;
  *) usage; exit 1 ;;
esac
