const fs = require("fs");
const path = require("path");

/**
 * app.json'ı ortama göre tamamlar:
 * - Android push (FCM): Firebase'den indirilen google-services.json bu klasöre konursa derlemeye eklenir.
 *   Dosya gizli değildir ama projeye özeldir; yoksa derleme yine çalışır, yalnızca Android push token alınamaz.
 * - Expo push token için EAS proje kimliği: `eas init` app.json'a yazar; yazılmadıysa ortam değişkeninden alınır.
 */
module.exports = ({ config }) => {
  const googleServices = process.env.GOOGLE_SERVICES_JSON ?? "./google-services.json";
  if (fs.existsSync(path.resolve(__dirname, googleServices))) {
    config.android = { ...config.android, googleServicesFile: googleServices };
  }

  const projectId = config.extra?.eas?.projectId ?? process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  if (projectId) {
    config.extra = { ...config.extra, eas: { ...config.extra?.eas, projectId } };
  }

  return config;
};
