const {translator} = require("../../lib/i18n/messages.ts");

const t = translator("zh-CN");
module.exports = {t, useTranslations: () => t, useLocale: () => "zh-CN"};
