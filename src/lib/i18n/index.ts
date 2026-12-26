// ── Lightweight in-app internationalization ──────────────────────────────────
// UI-chrome localization only. The user's data (datasets, chunks, editor
// contents, generated output) is NEVER auto-translated by this layer — that is
// a separate, explicit opt-in (see appSettings.translateContent + lib/translate).
//
// A `locale` Svelte store drives a reactive `t()` lookup. Dictionaries are
// plain objects keyed by dotted string; missing keys fall back to en-US so a
// half-translated locale degrades gracefully instead of showing blanks.

import { writable, derived, get } from 'svelte/store';

// Deep per-component strings (Convert/Chunk/Editor/Utilities/Settings), authored
// as flat key→string JSON per locale under ./locales. Merged into DICTS below so
// they layer on top of the inline chrome dictionaries. en-GB inherits en.
import genEn from './locales/en.json';
export type Locale = 'en-US' | 'en-GB' | 'es' | 'fr' | 'zh-Hans' | 'zh-Hant' | 'ar' | 'hi' | 'ta' | 'ml';

export interface LocaleMeta {
  code: Locale;
  label: string;      // shown in the picker, in the language's own script
  dir: 'ltr' | 'rtl';
}

export const LOCALES: LocaleMeta[] = [
  { code: 'en-US',   label: 'English (US)',  dir: 'ltr' },
  { code: 'en-GB',   label: 'English (UK)',  dir: 'ltr' },
  { code: 'es',      label: 'Español',       dir: 'ltr' },
  { code: 'fr',      label: 'Français',      dir: 'ltr' },
  { code: 'zh-Hans', label: '简体中文',       dir: 'ltr' },
  { code: 'zh-Hant', label: '繁體中文',       dir: 'ltr' },
  { code: 'ar',      label: 'العربية',        dir: 'rtl' },
  { code: 'ta',      label: 'தமிழ்',         dir: 'ltr' },
  { code: 'ml',      label: 'മലയാളം',       dir: 'ltr' },
  { code: 'hi',      label: 'हिन्दी',          dir: 'ltr' },
];

export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && LOCALES.some(l => l.code === v);
}

export function localeDir(code: Locale): 'ltr' | 'rtl' {
  return LOCALES.find(l => l.code === code)?.dir ?? 'ltr';
}

// ── Dictionaries ─────────────────────────────────────────────────────────────
// Only the always-visible chrome is translated here (Phase A). en-GB inherits
// en-US except where British spelling differs. Deep per-tool strings remain a
// follow-up; unknown keys fall back to en-US.

type Dict = Record<string, string>;

const en: Dict = {
  'tab.convert': 'Convert',
  'tab.chunk': 'Chunk',
  'tab.editor': 'Data Editor',
  'tab.utilities': 'Tools',
  'tab.tools': 'Tools',
  'tab.photo': 'Image Editor',
  'tab.word': 'Word Editor',
  'tab.sheet': 'Sheet Editor',
  'tab.video': 'Downloader',
  'tab.notepad': 'Notepad',
  'tab.accounts': 'Accounts',
  'tab.home': 'Home',
  'util.catDeveloper': 'Developer',

  'top.share': 'share',
  'top.tour': 'tour',
  'top.download': 'download',
  'top.help': 'help',
  'top.support': 'support',
  'top.commandPlaceholder': 'type a command…',

  'toolbar.import': 'import',
  'toolbar.generate': 'Generate',
  'toolbar.push': 'Push',
  'toolbar.copy': 'copy',
  'toolbar.copied': 'copied',
  'toolbar.download': 'download',
  'convert.view': 'view',
  'convert.stats': 'stats',

  'settings.appearance': 'appearance',
  'settings.language': 'language',
  'settings.accessibility': 'accessibility',
  'settings.workspace': 'workspace',
  'settings.privacy': 'privacy',
  'settings.about': 'about',
  'settings.support': 'support',

  'lang.ui': 'Interface language',
  'lang.translateContent': 'Translate imported / converted content',
  'lang.translateContentHint': 'Off by default — your data is never translated. When on, a Translate action appears on the Convert tab and translates editor text into the selected language with a local model (downloaded on first use).',
  'lang.note': 'Only the interface changes language. Your datasets, chunks, and generated output stay exactly as you wrote them.',

  'action.translate': 'Translate',
  'action.translating': 'Translating…',
};

const enGB: Dict = {
  // British spelling overrides (chrome terms are otherwise identical to en-US)
  'settings.appearance': 'appearance',
};

const es: Dict = {
  'tab.convert': 'Convertir', 'tab.chunk': 'Fragmentar', 'tab.editor': 'Editor', 'tab.utilities': 'Utilidades',
  'top.share': 'compartir', 'top.tour': 'recorrido', 'top.download': 'descargar', 'top.help': 'ayuda', 'top.support': 'apoyar',
  'top.commandPlaceholder': 'escribe un comando…',
  'toolbar.import': 'importar', 'toolbar.generate': 'Generar', 'toolbar.push': 'Enviar', 'toolbar.copy': 'copiar', 'toolbar.copied': 'copiado', 'toolbar.download': 'descargar',
  'convert.view': 'ver', 'convert.stats': 'estadísticas',
  'settings.appearance': 'apariencia', 'settings.language': 'idioma', 'settings.accessibility': 'accesibilidad', 'settings.workspace': 'espacio de trabajo', 'settings.privacy': 'privacidad', 'settings.about': 'acerca de', 'settings.support': 'apoyo',
  'lang.ui': 'Idioma de la interfaz',
  'lang.translateContent': 'Traducir contenido importado / convertido',
  'lang.translateContentHint': 'Desactivado por defecto: tus datos nunca se traducen. Al activarlo, aparece una acción Traducir en la pestaña Convertir que traduce el texto del editor al idioma elegido con un modelo local (se descarga al primer uso).',
  'lang.note': 'Solo cambia el idioma de la interfaz. Tus conjuntos de datos, fragmentos y resultados permanecen tal como los escribiste.',
  'action.translate': 'Traducir', 'action.translating': 'Traduciendo…',
};

const fr: Dict = {
  'tab.convert': 'Convertir', 'tab.chunk': 'Découper', 'tab.editor': 'Éditeur', 'tab.utilities': 'Utilitaires',
  'top.share': 'partager', 'top.tour': 'visite', 'top.download': 'télécharger', 'top.help': 'aide', 'top.support': 'soutenir',
  'top.commandPlaceholder': 'tapez une commande…',
  'toolbar.import': 'importer', 'toolbar.generate': 'Générer', 'toolbar.push': 'Envoyer', 'toolbar.copy': 'copier', 'toolbar.copied': 'copié', 'toolbar.download': 'télécharger',
  'convert.view': 'vue', 'convert.stats': 'stats',
  'settings.appearance': 'apparence', 'settings.language': 'langue', 'settings.accessibility': 'accessibilité', 'settings.workspace': 'espace de travail', 'settings.privacy': 'confidentialité', 'settings.about': 'à propos', 'settings.support': 'soutien',
  'lang.ui': "Langue de l'interface",
  'lang.translateContent': 'Traduire le contenu importé / converti',
  'lang.translateContentHint': "Désactivé par défaut : vos données ne sont jamais traduites. Une fois activé, une action Traduire apparaît dans l'onglet Convertir et traduit le texte de l'éditeur dans la langue choisie avec un modèle local (téléchargé à la première utilisation).",
  'lang.note': "Seule l'interface change de langue. Vos jeux de données, fragments et résultats restent tels que vous les avez écrits.",
  'action.translate': 'Traduire', 'action.translating': 'Traduction…',
};

const zhHans: Dict = {
  'tab.convert': '转换', 'tab.chunk': '分块', 'tab.editor': '编辑器', 'tab.utilities': '工具',
  'top.share': '分享', 'top.tour': '导览', 'top.download': '下载', 'top.help': '帮助', 'top.support': '支持',
  'top.commandPlaceholder': '输入命令…',
  'toolbar.import': '导入', 'toolbar.generate': '生成', 'toolbar.push': '推送', 'toolbar.copy': '复制', 'toolbar.copied': '已复制', 'toolbar.download': '下载',
  'convert.view': '查看', 'convert.stats': '统计',
  'settings.appearance': '外观', 'settings.language': '语言', 'settings.accessibility': '无障碍', 'settings.workspace': '工作区', 'settings.privacy': '隐私', 'settings.about': '关于', 'settings.support': '支持',
  'lang.ui': '界面语言',
  'lang.translateContent': '翻译导入 / 转换的内容',
  'lang.translateContentHint': '默认关闭——您的数据永远不会被翻译。开启后，转换标签页会出现“翻译”操作，使用本地模型（首次使用时下载）将编辑器文本翻译为所选语言。',
  'lang.note': '仅界面切换语言。您的数据集、分块和生成结果保持原样。',
  'action.translate': '翻译', 'action.translating': '翻译中…',
};

const zhHant: Dict = {
  'tab.convert': '轉換', 'tab.chunk': '分塊', 'tab.editor': '編輯器', 'tab.utilities': '工具',
  'top.share': '分享', 'top.tour': '導覽', 'top.download': '下載', 'top.help': '說明', 'top.support': '支持',
  'top.commandPlaceholder': '輸入指令…',
  'toolbar.import': '匯入', 'toolbar.generate': '生成', 'toolbar.push': '推送', 'toolbar.copy': '複製', 'toolbar.copied': '已複製', 'toolbar.download': '下載',
  'convert.view': '檢視', 'convert.stats': '統計',
  'settings.appearance': '外觀', 'settings.language': '語言', 'settings.accessibility': '無障礙', 'settings.workspace': '工作區', 'settings.privacy': '隱私', 'settings.about': '關於', 'settings.support': '支持',
  'lang.ui': '介面語言',
  'lang.translateContent': '翻譯匯入 / 轉換的內容',
  'lang.translateContentHint': '預設關閉——您的資料永遠不會被翻譯。開啟後，轉換分頁會出現「翻譯」操作，使用本機模型（首次使用時下載）將編輯器文字翻譯為所選語言。',
  'lang.note': '僅介面切換語言。您的資料集、分塊與生成結果維持原樣。',
  'action.translate': '翻譯', 'action.translating': '翻譯中…',
};

const ar: Dict = {
  'tab.convert': 'تحويل', 'tab.chunk': 'تقطيع', 'tab.editor': 'محرر', 'tab.utilities': 'أدوات',
  'top.share': 'مشاركة', 'top.tour': 'جولة', 'top.download': 'تنزيل', 'top.help': 'مساعدة', 'top.support': 'دعم',
  'top.commandPlaceholder': 'اكتب أمرًا…',
  'toolbar.import': 'استيراد', 'toolbar.generate': 'توليد', 'toolbar.push': 'رفع', 'toolbar.copy': 'نسخ', 'toolbar.copied': 'تم النسخ', 'toolbar.download': 'تنزيل',
  'convert.view': 'عرض', 'convert.stats': 'إحصاءات',
  'settings.appearance': 'المظهر', 'settings.language': 'اللغة', 'settings.accessibility': 'إمكانية الوصول', 'settings.workspace': 'مساحة العمل', 'settings.privacy': 'الخصوصية', 'settings.about': 'حول', 'settings.support': 'الدعم',
  'lang.ui': 'لغة الواجهة',
  'lang.translateContent': 'ترجمة المحتوى المستورد / المحوَّل',
  'lang.translateContentHint': 'مُعطَّل افتراضيًا — لا تُترجم بياناتك أبدًا. عند التفعيل، يظهر إجراء «ترجمة» في تبويب التحويل يترجم نص المحرر إلى اللغة المختارة باستخدام نموذج محلي (يُنزَّل عند أول استخدام).',
  'lang.note': 'تتغيّر لغة الواجهة فقط. تبقى مجموعات بياناتك ومقاطعك ومخرجاتك كما كتبتها.',
  'action.translate': 'ترجمة', 'action.translating': 'جارٍ الترجمة…',
};

const hi: Dict = {
  'tab.convert': 'रूपांतरण', 'tab.chunk': 'विभाजन', 'tab.editor': 'संपादक', 'tab.utilities': 'उपयोगिताएँ',
  'top.share': 'साझा करें', 'top.tour': 'परिचय', 'top.download': 'डाउनलोड', 'top.help': 'सहायता', 'top.support': 'सहयोग',
  'top.commandPlaceholder': 'कमांड लिखें…',
  'toolbar.import': 'आयात', 'toolbar.generate': 'उत्पन्न करें', 'toolbar.push': 'भेजें', 'toolbar.copy': 'कॉपी', 'toolbar.copied': 'कॉपी हो गया', 'toolbar.download': 'डाउनलोड',
  'convert.view': 'देखें', 'convert.stats': 'आँकड़े',
  'settings.appearance': 'रूप', 'settings.language': 'भाषा', 'settings.accessibility': 'सुगम्यता', 'settings.workspace': 'कार्यक्षेत्र', 'settings.privacy': 'गोपनीयता', 'settings.about': 'परिचय', 'settings.support': 'सहयोग',
  'lang.ui': 'इंटरफ़ेस भाषा',
  'lang.translateContent': 'आयातित / रूपांतरित सामग्री का अनुवाद करें',
  'lang.translateContentHint': 'डिफ़ॉल्ट रूप से बंद — आपके डेटा का कभी अनुवाद नहीं होता। चालू करने पर, रूपांतरण टैब में एक अनुवाद क्रिया दिखती है जो स्थानीय मॉडल (पहली बार उपयोग पर डाउनलोड) से संपादक पाठ को चुनी गई भाषा में अनुवाद करती है।',
  'lang.note': 'केवल इंटरफ़ेस की भाषा बदलती है। आपके डेटासेट, चंक और आउटपुट वैसे ही रहते हैं जैसे आपने लिखे।',
  'action.translate': 'अनुवाद', 'action.translating': 'अनुवाद हो रहा है…',
};

const DICTS: Record<Locale, Dict> = {
  'en-US': en,
  'en-GB': { ...en, ...enGB },
  'es': es, 'fr': fr, 'zh-Hans': zhHans, 'zh-Hant': zhHant, 'ar': ar, 'hi': hi, 'ta': {}, 'ml': {},
};

// ── Extended chrome keys (toolbar actions, status bar, all settings labels) ──
// Merged in below so the always-visible surfaces localize, not just the tabs.
const EXTRA: Partial<Record<Locale, Dict>> = {
  'en-US': {
    'toolbar.combined': 'combined', 'toolbar.zip': 'zip',
    'status.lines': 'lines', 'status.error': 'error', 'status.errors': 'errors', 'status.noErrors': 'no errors', 'status.tokens': 'tokens', 'status.forExact': 'for exact',
    'settings.syntax': 'syntax', 'settings.editor': 'editor', 'settings.convert': 'convert', 'settings.chunk': 'chunk', 'settings.desktop': 'desktop', 'settings.advanced': 'advanced',
  },
  'es': {
    'toolbar.combined': 'combinado', 'toolbar.zip': 'zip',
    'status.lines': 'líneas', 'status.error': 'error', 'status.errors': 'errores', 'status.noErrors': 'sin errores', 'status.tokens': 'tokens', 'status.forExact': 'para exacto',
    'settings.syntax': 'sintaxis', 'settings.editor': 'editor', 'settings.convert': 'convertir', 'settings.chunk': 'fragmentar', 'settings.desktop': 'escritorio', 'settings.advanced': 'avanzado',
  },
  'fr': {
    'toolbar.combined': 'combiné', 'toolbar.zip': 'zip',
    'status.lines': 'lignes', 'status.error': 'erreur', 'status.errors': 'erreurs', 'status.noErrors': 'aucune erreur', 'status.tokens': 'jetons', 'status.forExact': 'pour exact',
    'settings.syntax': 'syntaxe', 'settings.editor': 'éditeur', 'settings.convert': 'convertir', 'settings.chunk': 'découpage', 'settings.desktop': 'bureau', 'settings.advanced': 'avancé',
  },
  'zh-Hans': {
    'toolbar.combined': '合并', 'toolbar.zip': 'zip',
    'status.lines': '行', 'status.error': '个错误', 'status.errors': '个错误', 'status.noErrors': '无错误', 'status.tokens': '词元', 'status.forExact': '精确计算',
    'settings.syntax': '语法', 'settings.editor': '编辑器', 'settings.convert': '转换', 'settings.chunk': '分块', 'settings.desktop': '桌面', 'settings.advanced': '高级',
  },
  'zh-Hant': {
    'toolbar.combined': '合併', 'toolbar.zip': 'zip',
    'status.lines': '行', 'status.error': '個錯誤', 'status.errors': '個錯誤', 'status.noErrors': '無錯誤', 'status.tokens': '詞元', 'status.forExact': '精確計算',
    'settings.syntax': '語法', 'settings.editor': '編輯器', 'settings.convert': '轉換', 'settings.chunk': '分塊', 'settings.desktop': '桌面', 'settings.advanced': '進階',
  },
  'ar': {
    'toolbar.combined': 'مدمج', 'toolbar.zip': 'zip',
    'status.lines': 'أسطر', 'status.error': 'خطأ', 'status.errors': 'أخطاء', 'status.noErrors': 'لا أخطاء', 'status.tokens': 'رموز', 'status.forExact': 'للقيمة الدقيقة',
    'settings.syntax': 'بناء الجملة', 'settings.editor': 'المحرر', 'settings.convert': 'التحويل', 'settings.chunk': 'التقطيع', 'settings.desktop': 'سطح المكتب', 'settings.advanced': 'متقدم',
  },
  'hi': {
    'toolbar.combined': 'संयुक्त', 'toolbar.zip': 'zip',
    'status.lines': 'पंक्तियाँ', 'status.error': 'त्रुटि', 'status.errors': 'त्रुटियाँ', 'status.noErrors': 'कोई त्रुटि नहीं', 'status.tokens': 'टोकन', 'status.forExact': 'सटीक के लिए',
    'settings.syntax': 'सिंटैक्स', 'settings.editor': 'संपादक', 'settings.convert': 'रूपांतरण', 'settings.chunk': 'विभाजन', 'settings.desktop': 'डेस्कटॉप', 'settings.advanced': 'उन्नत',
  },
};

for (const code of Object.keys(DICTS) as Locale[]) {
  const extra = EXTRA[code === 'en-GB' ? 'en-US' : code];
  if (extra) Object.assign(DICTS[code], extra);
}

// ── Phase B: settings-panel content + Convert prep panel ──
const EXTRA2: Partial<Record<Locale, Dict>> = {
  'en-US': {
    'set.theme': 'Display Mode', 'set.showSupport': 'Show support panel', 'set.syntaxTheme': 'syntax theme',
    'set.wordWrap': 'Word wrap', 'set.minimap': 'Minimap', 'set.fontSize': 'Font size',
    'set.sampleThreshold': 'Sample threshold (rows)', 'set.defaultPreset': 'Default preset',
    'set.telemetry': 'Anonymous telemetry', 'set.clearHfToken': 'Clear HF Hub token', 'set.clearAll': 'Clear all stored data…',
    'set.version': 'Version', 'set.coffee': 'Buy me a coffee',
    'set.exportWs': '↓ Export workspace…', 'set.importWs': '↑ Import workspace…',
    'prep.prep': 'prep', 'prep.template': 'Template', 'prep.output': 'Output', 'prep.systemPrompt': 'System prompt', 'prep.chunkSize': 'Chunk size',
    'prep.qa': 'Q&A skeleton', 'prep.contextAnswer': 'Context-answer', 'prep.instruction': 'Instruction',
  },
  'es': {
    'set.theme': 'Modo de visualización', 'set.showSupport': 'Mostrar panel de apoyo', 'set.syntaxTheme': 'tema de sintaxis',
    'set.wordWrap': 'Ajuste de línea', 'set.minimap': 'Minimapa', 'set.fontSize': 'Tamaño de fuente',
    'set.sampleThreshold': 'Umbral de muestreo (filas)', 'set.defaultPreset': 'Preajuste predeterminado',
    'set.telemetry': 'Telemetría anónima', 'set.clearHfToken': 'Borrar token de HF Hub', 'set.clearAll': 'Borrar todos los datos…',
    'set.version': 'Versión', 'set.coffee': 'Cómprame un café',
    'set.exportWs': '↓ Exportar espacio de trabajo…', 'set.importWs': '↑ Importar espacio de trabajo…',
    'prep.prep': 'preparación', 'prep.template': 'Plantilla', 'prep.output': 'Salida', 'prep.systemPrompt': 'Prompt del sistema', 'prep.chunkSize': 'Tamaño de fragmento',
    'prep.qa': 'Esquema P&R', 'prep.contextAnswer': 'Contexto-respuesta', 'prep.instruction': 'Instrucción',
  },
  'fr': {
    'set.theme': 'Mode d’affichage', 'set.showSupport': 'Afficher le panneau de soutien', 'set.syntaxTheme': 'thème de syntaxe',
    'set.wordWrap': 'Retour à la ligne', 'set.minimap': 'Minimap', 'set.fontSize': 'Taille de police',
    'set.sampleThreshold': "Seuil d'échantillon (lignes)", 'set.defaultPreset': 'Préréglage par défaut',
    'set.telemetry': 'Télémétrie anonyme', 'set.clearHfToken': 'Effacer le jeton HF Hub', 'set.clearAll': 'Effacer toutes les données…',
    'set.version': 'Version', 'set.coffee': 'Offrez-moi un café',
    'set.exportWs': "↓ Exporter l'espace de travail…", 'set.importWs': "↑ Importer l'espace de travail…",
    'prep.prep': 'prépa', 'prep.template': 'Modèle', 'prep.output': 'Sortie', 'prep.systemPrompt': 'Invite système', 'prep.chunkSize': 'Taille de segment',
    'prep.qa': 'Squelette Q&R', 'prep.contextAnswer': 'Contexte-réponse', 'prep.instruction': 'Instruction',
  },
  'zh-Hans': {
    'set.theme': '显示模式', 'set.showSupport': '显示支持面板', 'set.syntaxTheme': '语法主题',
    'set.wordWrap': '自动换行', 'set.minimap': '缩略图', 'set.fontSize': '字体大小',
    'set.sampleThreshold': '采样阈值（行）', 'set.defaultPreset': '默认预设',
    'set.telemetry': '匿名遥测', 'set.clearHfToken': '清除 HF Hub 令牌', 'set.clearAll': '清除所有存储的数据…',
    'set.version': '版本', 'set.coffee': '请我喝咖啡',
    'set.exportWs': '↓ 导出工作区…', 'set.importWs': '↑ 导入工作区…',
    'prep.prep': '准备', 'prep.template': '模板', 'prep.output': '输出', 'prep.systemPrompt': '系统提示', 'prep.chunkSize': '分块大小',
    'prep.qa': '问答骨架', 'prep.contextAnswer': '上下文-回答', 'prep.instruction': '指令',
  },
  'zh-Hant': {
    'set.theme': '顯示模式', 'set.showSupport': '顯示支持面板', 'set.syntaxTheme': '語法主題',
    'set.wordWrap': '自動換行', 'set.minimap': '縮圖', 'set.fontSize': '字型大小',
    'set.sampleThreshold': '取樣閾值（列）', 'set.defaultPreset': '預設配置',
    'set.telemetry': '匿名遙測', 'set.clearHfToken': '清除 HF Hub 權杖', 'set.clearAll': '清除所有儲存的資料…',
    'set.version': '版本', 'set.coffee': '請我喝咖啡',
    'set.exportWs': '↓ 匯出工作區…', 'set.importWs': '↑ 匯入工作區…',
    'prep.prep': '準備', 'prep.template': '範本', 'prep.output': '輸出', 'prep.systemPrompt': '系統提示', 'prep.chunkSize': '分塊大小',
    'prep.qa': '問答骨架', 'prep.contextAnswer': '上下文-回答', 'prep.instruction': '指令',
  },
  'ar': {
    'set.theme': 'وضع العرض', 'set.showSupport': 'إظهار لوحة الدعم', 'set.syntaxTheme': 'سمة الصياغة',
    'set.wordWrap': 'التفاف النص', 'set.minimap': 'خريطة مصغّرة', 'set.fontSize': 'حجم الخط',
    'set.sampleThreshold': 'حدّ العيّنة (صفوف)', 'set.defaultPreset': 'الإعداد الافتراضي',
    'set.telemetry': 'قياس مجهول الهوية', 'set.clearHfToken': 'مسح رمز HF Hub', 'set.clearAll': 'مسح جميع البيانات المخزّنة…',
    'set.version': 'الإصدار', 'set.coffee': 'اشترِ لي قهوة',
    'set.exportWs': '↓ تصدير مساحة العمل…', 'set.importWs': '↑ استيراد مساحة العمل…',
    'prep.prep': 'التحضير', 'prep.template': 'قالب', 'prep.output': 'الخرج', 'prep.systemPrompt': 'موجّه النظام', 'prep.chunkSize': 'حجم المقطع',
    'prep.qa': 'هيكل سؤال وجواب', 'prep.contextAnswer': 'سياق-إجابة', 'prep.instruction': 'تعليمات',
  },
  'hi': {
    'set.theme': 'डिस्प्ले मोड', 'set.showSupport': 'सहायता पैनल दिखाएँ', 'set.syntaxTheme': 'सिंटैक्स थीम',
    'set.wordWrap': 'वर्ड रैप', 'set.minimap': 'मिनीमैप', 'set.fontSize': 'फ़ॉन्ट आकार',
    'set.sampleThreshold': 'नमूना सीमा (पंक्तियाँ)', 'set.defaultPreset': 'डिफ़ॉल्ट प्रीसेट',
    'set.telemetry': 'अनाम टेलीमेट्री', 'set.clearHfToken': 'HF Hub टोकन हटाएँ', 'set.clearAll': 'सभी संग्रहीत डेटा हटाएँ…',
    'set.version': 'संस्करण', 'set.coffee': 'मुझे कॉफ़ी पिलाएँ',
    'set.exportWs': '↓ कार्यक्षेत्र निर्यात करें…', 'set.importWs': '↑ कार्यक्षेत्र आयात करें…',
    'prep.prep': 'तैयारी', 'prep.template': 'टेम्पलेट', 'prep.output': 'आउटपुट', 'prep.systemPrompt': 'सिस्टम प्रॉम्प्ट', 'prep.chunkSize': 'चंक आकार',
    'prep.qa': 'प्रश्नोत्तर ढाँचा', 'prep.contextAnswer': 'संदर्भ-उत्तर', 'prep.instruction': 'निर्देश',
  },
};
for (const code of Object.keys(DICTS) as Locale[]) {
  const extra = EXTRA2[code === 'en-GB' ? 'en-US' : code];
  if (extra) Object.assign(DICTS[code], extra);
}

// ── Phase C: Convert toolbar (format settings, JSONL row, push, unlock) ──
const EXTRA3: Partial<Record<Locale, Dict>> = {
  'en-US': {
    'fmt.indent': 'indent:', 'fmt.spaces2': '2 spaces', 'fmt.spaces4': '4 spaces', 'fmt.minified': 'minified',
    'fmt.comma': 'comma', 'fmt.tab': 'tab', 'fmt.pipe': 'pipe', 'fmt.semicolon': 'semicolon',
    'fmt.headerRow': 'header row', 'fmt.compression': 'compression:', 'fmt.none': 'none', 'fmt.hfCompatible': 'HuggingFace compatible',
    'fmt.heading': 'heading', 'fmt.separator': 'separator', 'fmt.rolePrefix': 'role prefix:',
    'fmt.system': 'system:', 'fmt.asInput': 'as input', 'fmt.ignore': 'ignore', 'fmt.splitMultiTurn': 'split multi-turn',
    'fmt.roles': 'roles:', 'fmt.systemTurns': 'system turns',
    'jsonl.user': 'user', 'jsonl.assistant': 'assistant', 'jsonl.filterIncomplete': 'Filter incomplete',
    'jsonl.provider': 'Provider', 'jsonl.model': 'Model', 'jsonl.fallback': 'Fallback system message', 'jsonl.sysPlaceholder': 'Only for examples missing a system message',
    'push.hfHub': 'HF Hub', 'push.openai': 'OpenAI fine-tune', 'push.anthropic': 'Anthropic fine-tune',
    'unlock.title': 'Unlock LLM provider and model?',
    'unlock.sub': "This will let you change the provider or model. Your current output stays untouched — you'll get a separate confirmation if you actually pick a different model.",
    'unlock.unlock': 'unlock', 'unlock.cancel': 'cancel',
  },
  'es': {
    'fmt.indent': 'sangría:', 'fmt.spaces2': '2 espacios', 'fmt.spaces4': '4 espacios', 'fmt.minified': 'minificado',
    'fmt.comma': 'coma', 'fmt.tab': 'tabulación', 'fmt.pipe': 'barra', 'fmt.semicolon': 'punto y coma',
    'fmt.headerRow': 'fila de encabezado', 'fmt.compression': 'compresión:', 'fmt.none': 'ninguna', 'fmt.hfCompatible': 'compatible con HuggingFace',
    'fmt.heading': 'encabezado', 'fmt.separator': 'separador', 'fmt.rolePrefix': 'prefijo de rol:',
    'fmt.system': 'sistema:', 'fmt.asInput': 'como entrada', 'fmt.ignore': 'ignorar', 'fmt.splitMultiTurn': 'dividir multironda',
    'fmt.roles': 'roles:', 'fmt.systemTurns': 'turnos de sistema',
    'jsonl.user': 'usuario', 'jsonl.assistant': 'asistente', 'jsonl.filterIncomplete': 'filtrar incompletos',
    'jsonl.provider': 'Proveedor', 'jsonl.model': 'Modelo', 'jsonl.fallback': 'Mensaje de sistema predeterminado', 'jsonl.sysPlaceholder': 'inyectar en ejemplos sin mensaje de sistema',
    'push.hfHub': 'HF Hub', 'push.openai': 'Ajuste OpenAI', 'push.anthropic': 'Ajuste Anthropic',
    'unlock.title': '¿Desbloquear proveedor y modelo LLM?',
    'unlock.sub': 'Esto te permitirá cambiar el proveedor o el modelo. Tu salida actual no se modifica: recibirás una confirmación aparte si eliges otro modelo.',
    'unlock.unlock': 'desbloquear', 'unlock.cancel': 'cancelar',
  },
  'fr': {
    'fmt.indent': 'indentation :', 'fmt.spaces2': '2 espaces', 'fmt.spaces4': '4 espaces', 'fmt.minified': 'minifié',
    'fmt.comma': 'virgule', 'fmt.tab': 'tabulation', 'fmt.pipe': 'barre', 'fmt.semicolon': 'point-virgule',
    'fmt.headerRow': "ligne d'en-tête", 'fmt.compression': 'compression :', 'fmt.none': 'aucune', 'fmt.hfCompatible': 'compatible HuggingFace',
    'fmt.heading': 'titre', 'fmt.separator': 'séparateur', 'fmt.rolePrefix': 'préfixe de rôle :',
    'fmt.system': 'système :', 'fmt.asInput': 'comme entrée', 'fmt.ignore': 'ignorer', 'fmt.splitMultiTurn': 'diviser multi-tours',
    'fmt.roles': 'rôles :', 'fmt.systemTurns': 'tours système',
    'jsonl.user': 'utilisateur', 'jsonl.assistant': 'assistant', 'jsonl.filterIncomplete': 'filtrer incomplets',
    'jsonl.provider': 'Fournisseur', 'jsonl.model': 'Modèle', 'jsonl.fallback': 'Message système par défaut', 'jsonl.sysPlaceholder': 'injecter dans les exemples sans message système',
    'push.hfHub': 'HF Hub', 'push.openai': 'Fine-tune OpenAI', 'push.anthropic': 'Fine-tune Anthropic',
    'unlock.title': 'Déverrouiller le fournisseur et le modèle LLM ?',
    'unlock.sub': 'Cela vous permettra de changer de fournisseur ou de modèle. Votre sortie actuelle reste intacte — vous recevrez une confirmation distincte si vous choisissez un autre modèle.',
    'unlock.unlock': 'déverrouiller', 'unlock.cancel': 'annuler',
  },
  'zh-Hans': {
    'fmt.indent': '缩进：', 'fmt.spaces2': '2 个空格', 'fmt.spaces4': '4 个空格', 'fmt.minified': '压缩',
    'fmt.comma': '逗号', 'fmt.tab': '制表符', 'fmt.pipe': '竖线', 'fmt.semicolon': '分号',
    'fmt.headerRow': '标题行', 'fmt.compression': '压缩：', 'fmt.none': '无', 'fmt.hfCompatible': '兼容 HuggingFace',
    'fmt.heading': '标题', 'fmt.separator': '分隔符', 'fmt.rolePrefix': '角色前缀：',
    'fmt.system': '系统：', 'fmt.asInput': '作为输入', 'fmt.ignore': '忽略', 'fmt.splitMultiTurn': '拆分多轮',
    'fmt.roles': '角色：', 'fmt.systemTurns': '系统轮次',
    'jsonl.user': '用户', 'jsonl.assistant': '助手', 'jsonl.filterIncomplete': '过滤不完整项',
    'jsonl.provider': '提供商', 'jsonl.model': '模型', 'jsonl.fallback': '默认系统消息', 'jsonl.sysPlaceholder': '注入到没有系统消息的示例中',
    'push.hfHub': 'HF Hub', 'push.openai': 'OpenAI 微调', 'push.anthropic': 'Anthropic 微调',
    'unlock.title': '解锁 LLM 提供商和模型？',
    'unlock.sub': '这将允许你更改提供商或模型。当前输出不受影响——如果你确实选择了其他模型，会另行确认。',
    'unlock.unlock': '解锁', 'unlock.cancel': '取消',
  },
  'zh-Hant': {
    'fmt.indent': '縮排：', 'fmt.spaces2': '2 個空格', 'fmt.spaces4': '4 個空格', 'fmt.minified': '壓縮',
    'fmt.comma': '逗號', 'fmt.tab': '定位字元', 'fmt.pipe': '直線', 'fmt.semicolon': '分號',
    'fmt.headerRow': '標題列', 'fmt.compression': '壓縮：', 'fmt.none': '無', 'fmt.hfCompatible': '相容 HuggingFace',
    'fmt.heading': '標題', 'fmt.separator': '分隔符', 'fmt.rolePrefix': '角色前綴：',
    'fmt.system': '系統：', 'fmt.asInput': '作為輸入', 'fmt.ignore': '忽略', 'fmt.splitMultiTurn': '拆分多輪',
    'fmt.roles': '角色：', 'fmt.systemTurns': '系統輪次',
    'jsonl.user': '使用者', 'jsonl.assistant': '助手', 'jsonl.filterIncomplete': '過濾不完整項',
    'jsonl.provider': '供應商', 'jsonl.model': '模型', 'jsonl.fallback': '預設系統訊息', 'jsonl.sysPlaceholder': '注入到沒有系統訊息的範例中',
    'push.hfHub': 'HF Hub', 'push.openai': 'OpenAI 微調', 'push.anthropic': 'Anthropic 微調',
    'unlock.title': '解鎖 LLM 供應商與模型？',
    'unlock.sub': '這將允許你變更供應商或模型。目前輸出不受影響——若你確實選擇其他模型，會另行確認。',
    'unlock.unlock': '解鎖', 'unlock.cancel': '取消',
  },
  'ar': {
    'fmt.indent': 'مسافة بادئة:', 'fmt.spaces2': 'مسافتان', 'fmt.spaces4': '4 مسافات', 'fmt.minified': 'مصغّر',
    'fmt.comma': 'فاصلة', 'fmt.tab': 'جدولة', 'fmt.pipe': 'شريط عمودي', 'fmt.semicolon': 'فاصلة منقوطة',
    'fmt.headerRow': 'صف العناوين', 'fmt.compression': 'ضغط:', 'fmt.none': 'بلا', 'fmt.hfCompatible': 'متوافق مع HuggingFace',
    'fmt.heading': 'عنوان', 'fmt.separator': 'فاصل', 'fmt.rolePrefix': 'بادئة الدور:',
    'fmt.system': 'النظام:', 'fmt.asInput': 'كمدخل', 'fmt.ignore': 'تجاهل', 'fmt.splitMultiTurn': 'تقسيم متعدد الأدوار',
    'fmt.roles': 'الأدوار:', 'fmt.systemTurns': 'أدوار النظام',
    'jsonl.user': 'مستخدم', 'jsonl.assistant': 'مساعد', 'jsonl.filterIncomplete': 'تصفية غير المكتمل',
    'jsonl.provider': 'المزوّد', 'jsonl.model': 'النموذج', 'jsonl.fallback': 'رسالة النظام الافتراضية', 'jsonl.sysPlaceholder': 'إدراج في الأمثلة التي بلا رسالة نظام',
    'push.hfHub': 'HF Hub', 'push.openai': 'ضبط OpenAI', 'push.anthropic': 'ضبط Anthropic',
    'unlock.title': 'إلغاء قفل مزوّد ونموذج LLM؟',
    'unlock.sub': 'سيتيح لك هذا تغيير المزوّد أو النموذج. يبقى خرجك الحالي دون تغيير — ستحصل على تأكيد منفصل إذا اخترت نموذجًا مختلفًا فعلًا.',
    'unlock.unlock': 'إلغاء القفل', 'unlock.cancel': 'إلغاء',
  },
  'hi': {
    'fmt.indent': 'इंडेंट:', 'fmt.spaces2': '2 स्पेस', 'fmt.spaces4': '4 स्पेस', 'fmt.minified': 'संक्षिप्त',
    'fmt.comma': 'अल्पविराम', 'fmt.tab': 'टैब', 'fmt.pipe': 'पाइप', 'fmt.semicolon': 'अर्धविराम',
    'fmt.headerRow': 'हेडर पंक्ति', 'fmt.compression': 'संपीड़न:', 'fmt.none': 'कोई नहीं', 'fmt.hfCompatible': 'HuggingFace संगत',
    'fmt.heading': 'शीर्षक', 'fmt.separator': 'विभाजक', 'fmt.rolePrefix': 'भूमिका उपसर्ग:',
    'fmt.system': 'सिस्टम:', 'fmt.asInput': 'इनपुट के रूप में', 'fmt.ignore': 'अनदेखा करें', 'fmt.splitMultiTurn': 'बहु-चरण विभाजित करें',
    'fmt.roles': 'भूमिकाएँ:', 'fmt.systemTurns': 'सिस्टम चरण',
    'jsonl.user': 'उपयोगकर्ता', 'jsonl.assistant': 'सहायक', 'jsonl.filterIncomplete': 'अपूर्ण फ़िल्टर करें',
    'jsonl.provider': 'प्रदाता', 'jsonl.model': 'मॉडल', 'jsonl.fallback': 'डिफ़ॉल्ट सिस्टम संदेश', 'jsonl.sysPlaceholder': 'बिना सिस्टम संदेश वाले उदाहरणों में डालें',
    'push.hfHub': 'HF Hub', 'push.openai': 'OpenAI फ़ाइन-ट्यून', 'push.anthropic': 'Anthropic फ़ाइन-ट्यून',
    'unlock.title': 'LLM प्रदाता और मॉडल अनलॉक करें?',
    'unlock.sub': 'इससे आप प्रदाता या मॉडल बदल सकेंगे। आपका मौजूदा आउटपुट अछूता रहता है — यदि आप वास्तव में कोई अलग मॉडल चुनते हैं तो अलग से पुष्टि मिलेगी।',
    'unlock.unlock': 'अनलॉक करें', 'unlock.cancel': 'रद्द करें',
  },
};
for (const code of Object.keys(DICTS) as Locale[]) {
  const extra = EXTRA3[code === 'en-GB' ? 'en-US' : code];
  if (extra) Object.assign(DICTS[code], extra);
}

// ── Generated deep-string dictionaries (./locales/*.json) ──
Object.assign(DICTS['en-US'], genEn);
Object.assign(DICTS['en-GB'], genEn);

export const locale = writable<Locale>('en-US');
const revision = writable(0);
const available = new Set<Locale>(['en-US','en-GB']);
locale.subscribe(code => {
  if (available.has(code) || !Object.hasOwn(DICTS,code)) return;
  import(`./locales/${code}.json`).then(({default: strings}) => {
    Object.assign(DICTS[code],strings);
    available.add(code);
    if (get(locale) === code) revision.update(n => n + 1);
  }).catch(() => { /* Offline: use the bundled chrome and English fallback. */ });
});

/** Reactive translator store: `$t('tab.convert')`. Falls back to en-US, then the key. */
export const t = derived([locale, revision], ([$loc]) => {
  const dict = DICTS[$loc] ?? en;
  return (key: string): string => dict[key] ?? en[key] ?? key;
});

/** Imperative lookup for non-reactive contexts. */
export function translate(key: string): string {
  const dict = DICTS[get(locale)] ?? en;
  return dict[key] ?? en[key] ?? key;
}

/** Apply <html lang> and <html dir> for the active locale. */
export function applyLocaleAttributes(code: Locale): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('lang', code);
  document.documentElement.setAttribute('dir', localeDir(code));
}
