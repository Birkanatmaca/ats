-- Servis rotasının harita üzerindeki gidiş/dönüş güzergahı (yol üzerinden çizilmiş nokta dizisi
-- ve müdürün elle eklediği ara noktalar). Biçim: internal/domain/transport RoutePath.
ALTER TABLE service_routes
  ADD COLUMN IF NOT EXISTS path JSONB;
