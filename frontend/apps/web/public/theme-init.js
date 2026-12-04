// Sayfa boyanmadan önce temayı uygular (koyu temada beyaz parlama olmasın).
// Ayrı dosyadadır: içerik güvenlik politikası (CSP) satır içi betiklere izin vermez.
(function () {
  try {
    var saved = localStorage.getItem("ogta-theme");
    var dark = saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  } catch (e) {}
})();
