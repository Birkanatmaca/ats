#!/usr/bin/env bash
# OGTA — test sunucusuna (153.56.210.50) tek komutla deploy.
#
#   ./deploy.sh              çalışma klasörünü sunucuya gönderir, derler, yayına alır
#   ./deploy.sh check        sunucuyu salt-okunur kontrol eder (hiçbir şey değiştirmez)
#   ./deploy.sh status       yayındaki sürüm ve servis durumu
#   ./deploy.sh logs [servis] [-f]
#   ./deploy.sh rollback     bir önceki sürüme döner
#   ./deploy.sh help         tüm komutlar
#
# Ayarlar (ortam değişkeni veya depo kökünde .deploy.env dosyası):
#   DEPLOY_HOST=153.56.210.50  DEPLOY_USER=root  DEPLOY_PORT=22  DEPLOY_PATH=/opt/ogta
#   SKIP_TESTS=1   deploy öncesi backend testlerini atla
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

if [ -f "$ROOT/.deploy.env" ]; then
  # shellcheck disable=SC1091
  set -a; . "$ROOT/.deploy.env"; set +a
fi

HOST="${DEPLOY_HOST:-153.56.210.50}"
SSH_USER="${DEPLOY_USER:-root}"
PORT="${DEPLOY_PORT:-22}"
BASE="${DEPLOY_PATH:-/opt/ogta}"
REMOTE_SCRIPT="deploy/staging/remote.sh"
# Sunucuya giden klasörler: yığının derlenmesi için gereken her şey, fazlası değil.
SOURCES=(backend frontend/apps/web frontend/apps/mobile landing deploy/migrate.sh deploy/staging)

log() { printf '\033[1;35m>>\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31mHATA:\033[0m %s\n' "$*" >&2; exit 1; }

SSH_OPTS=(-p "$PORT" -o ConnectTimeout=10 -o ServerAliveInterval=30)

remote() {
  # Sunucu betiğini stdin'den çalıştırır: sunucuda henüz dosya yokken de çalışır.
  ssh "${SSH_OPTS[@]}" "$SSH_USER@$HOST" \
    "OGTA_BASE='$BASE' OGTA_PUBLIC_HOST='$HOST' ${REMOTE_ENV:-} bash -s -- $*" < "$ROOT/$REMOTE_SCRIPT"
}

remote_tty() {
  # Etkileşimli komutlar (psql, canlı log) için: yayındaki sürümün betiğini kullanır.
  ssh -t "${SSH_OPTS[@]}" "$SSH_USER@$HOST" \
    "OGTA_BASE='$BASE' OGTA_PUBLIC_HOST='$HOST' ${REMOTE_ENV:-} bash '$BASE/current/$REMOTE_SCRIPT' $*"
}

quote_args() {
  local out="" arg
  for arg in "$@"; do out="$out $(printf '%q' "$arg")"; done
  printf '%s' "$out"
}

preflight() {
  if [ "${SKIP_TESTS:-0}" = "1" ]; then
    log "Testler atlandı (SKIP_TESTS=1)"
    return
  fi
  if command -v go >/dev/null 2>&1; then
    log "Backend testleri"
    (cd backend && go build ./... && go test ./... >/dev/null) || fail "Backend testleri başarısız. (Atlamak için SKIP_TESTS=1)"
  else
    log "go bulunamadı; backend testleri atlandı"
  fi
}

cmd_deploy() {
  command -v git >/dev/null || fail "git gerekli."
  preflight

  local stamp sha dirty release
  stamp="$(date +%Y%m%d-%H%M%S)"
  sha="$(git rev-parse --short HEAD 2>/dev/null || echo nogit)"
  dirty=""
  [ -n "$(git status --porcelain -- "${SOURCES[@]}" 2>/dev/null)" ] && dirty="-degisiklikli"
  release="$stamp-$sha"

  log "Sunucu kontrolü ($SSH_USER@$HOST)"
  remote check >/dev/null || fail "Sunucu kontrolü başarısız: ./deploy.sh check"

  local info; info="$(mktemp)"
  {
    echo "Sürüm   : $release$dirty"
    echo "Dal     : $(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo '-')"
    echo "Commit  : $(git log -1 --format='%h %s' 2>/dev/null || echo '-')"
    echo "Tarih   : $(date '+%Y-%m-%d %H:%M:%S %z')"
    echo "Gönderen: $(git config user.name 2>/dev/null || whoami)"
  } > "$info"

  log "Kaynak gönderiliyor → $BASE/releases/$release"
  # Git'in izlediği + henüz eklenmemiş (ama .gitignore'da olmayan) dosyalar gider;
  # node_modules, dist, .env gibi yok sayılanlar gitmez. Commit edilmemiş değişiklikler dahildir.
  # shellcheck disable=SC2029
  git ls-files -z --cached --others --exclude-standard -- "${SOURCES[@]}" \
    | perl -0 -ne 'chomp; print "$_\0" if -f $_' \
    | COPYFILE_DISABLE=1 tar --no-xattrs --null -T - -czf - \
    | ssh "${SSH_OPTS[@]}" "$SSH_USER@$HOST" \
        "set -e; mkdir -p '$BASE/releases/$release'; tar --warning=no-unknown-keyword -xzf - -C '$BASE/releases/$release'"
  scp -q -P "$PORT" -o ConnectTimeout=10 "$info" "$SSH_USER@$HOST:$BASE/releases/$release/RELEASE"
  rm -f "$info"

  remote deploy "$release"
}

usage() {
  cat <<EOF
OGTA deploy — hedef: $SSH_USER@$HOST:$BASE

  ./deploy.sh [deploy]        Gönder, derle, geçişleri uygula, yayına al (önce DB yedeği alır)
  ./deploy.sh check           Sunucu ön kontrolü (salt-okunur)
  ./deploy.sh status          Yayındaki sürüm ve servisler
  ./deploy.sh logs [servis]   Son loglar; canlı izlemek için sona -f  (servis: backend, web, mobile, postgres, migrate)
  ./deploy.sh restart [servis] Servisleri yeniden oluşturur (.env değişikliği sonrası)
  ./deploy.sh rollback        Bir önceki sürüme dön (DB geçişleri geri alınmaz)
  ./deploy.sh backup          Veritabanı yedeği al ($BASE/backups)
  ./deploy.sh restore [dosya] Yedekten dön (onay ister; dosya verilmezse en son yedek)
  ./deploy.sh domains         Alan adlarını (ogtasis.com, panel., mobile.) Caddy'ye tanımlar / günceller
  ./deploy.sh env             Sunucudaki .env dosyasını düzenle
  ./deploy.sh psql            Veritabanı konsolu
  ./deploy.sh stop | start    Yığını durdur / başlat (veri silinmez)
  ./deploy.sh ssh             Sunucuya bağlan

Ortam: DEPLOY_HOST, DEPLOY_USER, DEPLOY_PORT, DEPLOY_PATH, SKIP_TESTS=1
EOF
}

command="${1:-deploy}"; [ $# -gt 0 ] && shift
case "$command" in
  deploy) cmd_deploy ;;
  check | status | backup | rollback | stop | start | domains) remote "$command" ;;
  restart) remote restart "$(quote_args "$@")" ;;
  logs)
    follow=""; args=()
    for arg in "$@"; do if [ "$arg" = "-f" ]; then follow=1; else args+=("$arg"); fi; done
    if [ -n "$follow" ]; then
      REMOTE_ENV="FOLLOW=1" remote_tty logs "$(quote_args ${args[@]+"${args[@]}"})"
    else
      remote logs "$(quote_args ${args[@]+"${args[@]}"})"
    fi
    ;;
  restore)
    printf 'Sunucudaki veritabanı SİLİNİP yedekten geri yüklenecek (%s). Devam için "evet" yazın: ' "$HOST"
    read -r answer
    [ "$answer" = "evet" ] || fail "Vazgeçildi."
    REMOTE_ENV="OGTA_CONFIRM=yes" remote restore "$(quote_args "$@")"
    ;;
  env) ssh -t "${SSH_OPTS[@]}" "$SSH_USER@$HOST" "\${EDITOR:-nano} '$BASE/shared/.env'" && echo "Uygulamak için: ./deploy.sh restart" ;;
  psql) remote_tty psql ;;
  ssh) ssh -t "${SSH_OPTS[@]}" "$SSH_USER@$HOST" "cd '$BASE' 2>/dev/null; exec \$SHELL -l" ;;
  help | -h | --help) usage ;;
  *) usage; exit 1 ;;
esac
