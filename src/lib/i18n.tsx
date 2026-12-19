import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { LANGUAGES, type Language, type Mode } from "@/lib/fiqh-options";

const STORAGE_KEY = "fiqhgpt-lang";

export type UiCopy = {
  // Brand & Sidebar
  subtitle: string;
  newChat: string;
  temporaryChat: string;
  myFatwaCases: string;
  firmWorkspace: string;
  yourChats: string;
  loadingChats: string;
  noSavedChats: string;
  signInNotice: string;
  adminLibrary: string;
  referenceBooks: string;
  settings: string;
  personalData: string;
  appearance: string;
  system: string;
  dark: string;
  light: string;
  signOut: string;
  signInCreate: string;

  // Top bar & language
  shafiiBadge: string;
  tips: string;
  temporaryBadge: string;
  notSignedIn: string;
  languageLabel: string;

  // Modes
  modes: Record<Mode, { label: string; arabic: string; blurb: string; suggestions: string[] }>;
  selectModeLabel: string;

  // Empty state & zakat cards
  askHeading: string;
  personalTitle: string;
  personalDesc: string;
  firmTitle: string;
  firmDesc: string;

  // Composer & messages
  askPlaceholder: (modeLabel: string) => string;
  photoPlaceholder: string;
  takePhoto: string;
  uploadPhoto: string;
  connect: string;
  chooseFirm: string;
  photoCaption: string;
  disclaimer: string;
  consultingLibrary: string;
  checkingDetails: string;
  copy: string;
  copied: string;
  retry: string;
  ascendCouncil: string;
  extendedThinking: string;
  thinkingComplete: string;
  groundedNotice: string;
  thinkSteps: string[];
  personalMemoryTitle: string;
  personalMemoryDesc: string;
  enable: string;
  notNow: string;

  // Tips dialog
  masalaTipsTitle: string;
  masalaTipsDesc: string;
  masalaTipsList: string[];

  // Book mentions
  mentionBooksTitle: string;
  mentionBooksEmpty: string;
  removeBookLabel: string;
  selectBookHint: string;
  faraidTipsTitle: string;
  faraidTipsDesc: string;
  zakatTipsTitle: string;
  zakatTipsDesc: string;
  noZakatTitle: string;
  notZakatableList: string[];
  hawlNote: string;
};

const COPY: Record<Language, UiCopy> = {
  en: {
    subtitle: "Shafi'i fiqh assistant",
    newChat: "New chat",
    temporaryChat: "Temporary chat",
    myFatwaCases: "My fatwa cases",
    firmWorkspace: "Firm workspace",
    yourChats: "Your chats",
    loadingChats: "Loading your chats…",
    noSavedChats: "Your saved chats will appear here.",
    signInNotice:
      "Sign in to keep your chats. Without an account every chat is temporary and disappears when you leave.",
    adminLibrary: "Admin & library",
    referenceBooks: "Reference books",
    settings: "Settings",
    personalData: "Personal data",
    appearance: "Appearance",
    system: "System",
    dark: "Dark",
    light: "Light",
    signOut: "Sign out",
    signInCreate: "Sign in / create account",

    shafiiBadge: "Shafi'i",
    tips: "Tips",
    temporaryBadge: "Temporary chat — not saved",
    notSignedIn: "Not signed in — this chat won't be saved",
    languageLabel: "Language",

    modes: {
      fatwa: {
        label: "Mas'ala",
        arabic: "المسألة",
        blurb: "Shafi'i rulings on worship, transactions, and daily life.",
        suggestions: [
          "Is it valid to combine Maghrib and Isha while travelling?",
          "What is the ruling on selling a debt for cash?",
          "Does touching one's wife break wudu?",
        ],
      },
      faraid: {
        label: "Faraid",
        arabic: "الفرائض",
        blurb: "Inheritance law with full share calculation for every heir.",
        suggestions: [
          "A man died leaving a wife, 2 sons, 1 daughter and his mother. The estate is 240000.",
          "A woman died leaving her husband, her father and two full sisters.",
          "Explain how 'awl works with an example.",
        ],
      },
      zakat: {
        label: "Zakat",
        arabic: "الزكاة",
        blurb: "Zakat of wealth and zakat al-fitr with nisab checks.",
        suggestions: [
          "I have 12000 in cash, 90 grams of gold and 3000 of debt. How much zakat do I owe?",
          "How much zakat al-fitr for a family of six?",
          "Is zakat due on money saved for a house?",
        ],
      },
    },
    selectModeLabel: "Fiqh mode",

    askHeading: "What would you like to ask?",
    personalTitle: "Personal",
    personalDesc: "Your own wealth, gold and silver, savings, and zakat al-fitr.",
    firmTitle: "Firm (Enterprise)",
    firmDesc:
      "Zakat al-maal for a business: your books, every line classified, and a dated statement.",

    askPlaceholder: (m) => `Ask ${m} in English or Arabic…`,
    photoPlaceholder: "What is the ruling on what this photo shows?",
    takePhoto: "Take a photo",
    uploadPhoto: "Upload a photo",
    connect: "Connect",
    chooseFirm: "Choose a firm",
    photoCaption: "Ask a sharia question about this photo.",
    disclaimer:
      "Answers are drawn from uploaded Shafi'i kithabs and may contain mistakes. Verify serious matters with a qualified mufti.",
    consultingLibrary: "Consulting the library",
    checkingDetails: "Checking what else is needed",
    copy: "Copy",
    copied: "Copied",
    retry: "Retry",
    ascendCouncil: "Ascend this case to a fatwa council",
    extendedThinking: "Extended thinking",
    thinkingComplete: "Thinking complete",
    groundedNotice: "Answer grounded in the cited passages",
    thinkSteps: [
      "Reading the mas'ala",
      "Searching the Shafi'i kithabs",
      "Checking the Shafi'i position",
      "Composing the answer",
    ],
    personalMemoryTitle: "Turn on personal intelligence?",
    personalMemoryDesc:
      "FiqhGPT can remember details you share — like your location or circumstances — to personalize later chats. You can review or clear everything anytime in Personal data.",
    enable: "Enable",
    notNow: "Not now",

    masalaTipsTitle: "Mas'ala tips — Shafi'i fiqh",
    masalaTipsDesc: "The more precise the question, the more precise the Shafi'i ruling.",
    masalaTipsList: [
      "You can ask questions in English, Arabic, or with Arabic fiqh terms.",
      "Type @ in the chat box to mention and select a specific kithab (e.g. @Fathul Mueen) to retrieve rulings directly from it.",
      "Describe the situation clearly — who, what, when, and where it happened.",
      "Mention anything that changes the ruling: travel, illness, a contract, or an oath.",
      "Ask one question at a time so the answer stays focused with its citations.",
      "If the library has no passage on your case, send it to the mas'ala council from the sidebar.",
    ],
    mentionBooksTitle: "Select a kithab",
    mentionBooksEmpty: "No matching kithab found",
    removeBookLabel: "Remove selected kithab",
    selectBookHint: "Type @ to focus a kithab",
    faraidTipsTitle: "Faraid tips — heirs and their portions",
    faraidTipsDesc:
      "Tell the assistant every surviving relative and the value of the estate, and it will work out the shares.",
    zakatTipsTitle: "Zakat tips — what zakat is due on",
    zakatTipsDesc:
      "Give your figures for each item below and the assistant will check the nisab and the amount due.",
    noZakatTitle: "No zakat is due on",
    notZakatableList: [
      "The home you live in, your furniture and personal clothing",
      "A car or tools used for work, not for resale",
      "Jewellery in regular personal use (according to the Shafi'i school)",
      "Debts you owe — these are deducted before the calculation",
    ],
    hawlNote:
      "Wealth must also be held for a full lunar year (hawl) before zakat falls due, except crops, which are due at harvest.",
  },

  ar: {
    subtitle: "مساعد الفقه الشافعي",
    newChat: "محادثة جديدة",
    temporaryChat: "محادثة مؤقتة",
    myFatwaCases: "قضاياي الفقهية",
    firmWorkspace: "مساحة الشركة",
    yourChats: "محادثاتك",
    loadingChats: "جارٍ تحميل المحادثات…",
    noSavedChats: "ستظهر محادثاتك المحفوظة هنا.",
    signInNotice: "سجّل الدخول لحفظ محادثاتك. بدون حساب تكون المحادثات مؤقتة وتختفي عند المغادرة.",
    adminLibrary: "الإدارة والمكتبة",
    referenceBooks: "الكتب المرجعية",
    settings: "الإعدادات",
    personalData: "البيانات الشخصية",
    appearance: "المظهر",
    system: "النظام",
    dark: "داكن",
    light: "فاتح",
    signOut: "تسجيل الخروج",
    signInCreate: "تسجيل الدخول / إنشاء حساب",

    shafiiBadge: "الشافعي",
    tips: "إرشادات",
    temporaryBadge: "محادثة مؤقتة — غير محفوظة",
    notSignedIn: "غير مسجل الدخول — لن يتم حفظ المحادثة",
    languageLabel: "اللغة",

    modes: {
      fatwa: {
        label: "المسألة",
        arabic: "المسألة",
        blurb: "أحكام العبادات والمعاملات والحياة اليومية على المذهب الشافعي.",
        suggestions: [
          "هل يجوز الجمع بين المغرب والعشاء في السفر؟",
          "ما حكم بيع الدين نقداً في المذهب الشافعي؟",
          "هل لمس الزوجة ينقض الوضوء عند الشافعية؟",
        ],
      },
      faraid: {
        label: "الفرائض",
        arabic: "الفرائض",
        blurb: "أحكام المواريث وحساب السهام والأنصبة لكل وارث.",
        suggestions: [
          "توفي رجل وترك زوجة وابنين وبنتاً وأماً، والتركة 240000.",
          "توفيت امرأة وتركت زوجاً وأباً وأختين شقيقتين.",
          "اشرح العول في الفرائض مع مثال عملي.",
        ],
      },
      zakat: {
        label: "الزكاة",
        arabic: "الزكاة",
        blurb: "زكاة المال وزكاة الفطر مع حساب النصاب والمقدار الواجب.",
        suggestions: [
          "لدي 12000 نقداً و90 غراماً من الذهب وعليّ دين 3000، كم زكاتي؟",
          "كم مقدار زكاة الفطر لأسرة من ستة أفراد؟",
          "هل تجب الزكاة في المال المدخر لبناء بيت؟",
        ],
      },
    },
    selectModeLabel: "نوع المسألة",

    askHeading: "عمّ تودّ أن تسأل؟",
    personalTitle: "شخصي",
    personalDesc: "زكاة أموالك وذهبك وفضتك ومدخراتك وزكاة الفطر.",
    firmTitle: "الشركات والمؤسسات",
    firmDesc: "زكاة عروض التجارة والشركات مع تصنيف البنود وإصدار بيان مؤرخ.",

    askPlaceholder: (m) => `اسأل في ${m} بالعربية أو الإنجليزية…`,
    photoPlaceholder: "ما الحكم الشرعي لما يظهر في هذه الصورة؟",
    takePhoto: "التقاط صورة",
    uploadPhoto: "رفع صورة",
    connect: "اتصال",
    chooseFirm: "اختر شركة",
    photoCaption: "اسأل سؤالاً فقهياً حول هذه الصورة.",
    disclaimer:
      "تُستمد الإجابات من كتب الفقه الشافعي المرفوعة وقد يقع فيها خطأ. تحقّق من المسائل المهمة مع مفتٍ مؤهل.",
    consultingLibrary: "جارٍ البحث في المكتبة الشافعية",
    checkingDetails: "جارٍ التحقق من التفاصيل المطلوبة",
    copy: "نسخ",
    copied: "تم النسخ",
    retry: "إعادة المحاولة",
    ascendCouncil: "إحالة المسألة إلى مجلس الإفتاء",
    extendedThinking: "تفكير معمّق",
    thinkingComplete: "اكتمل التحليل",
    groundedNotice: "الإجابة مستندة إلى النصوص المقتبسة",
    thinkSteps: [
      "قراءة المسألة",
      "البحث في الكتب الشافعية المرفوعة",
      "مراجعة المعتمد في المذهب الشافعي",
      "صياغة الجواب",
    ],
    personalMemoryTitle: "تفعيل الذاكرة الشخصية؟",
    personalMemoryDesc:
      "يمكن لـ FiqhGPT تذكّر التفاصيل التي تشاركها لتخصيص الإجابات لاحقاً. يمكنك مراجعة البيانات أو مسحها في أي وقت.",
    enable: "تفعيل",
    notNow: "ليس الآن",

    masalaTipsTitle: "إرشادات المسائل — الفقه الشافعي",
    masalaTipsDesc: "كلما كان السؤال أدق كانت الفتوى أدق.",
    masalaTipsList: [
      "يمكنك طرح السؤال بالعربية أو بالإنجليزية وستصلك الإجابة باللغة المختارة.",
      "اكتب @ في مربع المحادثة للإشارة إلى كتاب محدد واختياره ليُستخرج الجواب منه مباشرة.",
      "صف الواقعة بدقة: من، وماذا، ومتى، وأين.",
      "اذكر ما قد يغيّر الحكم كالسفر أو المرض أو العقد أو اليمين.",
      "اطرح مسألة واحدة في كل سؤال لتكون الإجابة مركزة وموثقة.",
      "إذا لم يغطّ الكتاب مسألتك فأحلها إلى مجلس الإفتاء من القائمة الجانبية.",
    ],
    mentionBooksTitle: "اختر كتابًا",
    mentionBooksEmpty: "لا يوجد كتاب مطابق",
    removeBookLabel: "إزالة الكتاب المختار",
    selectBookHint: "اكتب @ لاختيار كتاب",
    faraidTipsTitle: "إرشادات الفرائض — الورثة وأنصبتهم",
    faraidTipsDesc: "اذكر جميع الورثة الأحياء وقيمة التركة لحساب الأنصبة بدقة.",
    zakatTipsTitle: "إرشادات الزكاة — الأموال الزكوية",
    zakatTipsDesc: "أدخل الأرقام لكل بند ليتحقق النظام من النصاب والمقدار الواجب.",
    noZakatTitle: "لا زكاة في",
    notZakatableList: [
      "البيت المسكون والأثاث والملابس الشخصية",
      "السيارة أو أدوات العمل غير المعدة للتجارة",
      "الحليّ المباح للاستعمال المعتاد على المذهب الشافعي",
      "الديون التي عليك — تُخصم قبل الحساب عند الاقتضاء",
    ],
    hawlNote: "يُشترط مرور حول قمري كامل على المال باستثناء الزروع والثمار فتجب عند الحصاد.",
  },

  ml: {
    subtitle: "ശാഫിഈ ഫിഖ്ഹ് സഹായി",
    newChat: "പുതിയ ചാറ്റ്",
    temporaryChat: "താൽക്കാലിക ചാറ്റ്",
    myFatwaCases: "എന്റെ ഫത്‌വ കേസുകൾ",
    firmWorkspace: "സ്ഥാപന വർക്ക്‌സ്‌പേസ്",
    yourChats: "നിങ്ങളുടെ ചാറ്റുകൾ",
    loadingChats: "ചാറ്റുകൾ ലോഡ് ചെയ്യുന്നു…",
    noSavedChats: "സേവ് ചെയ്ത ചാറ്റുകൾ ഇവിടെ കാണാം.",
    signInNotice: "ചാറ്റുകൾ സൂക്ഷിക്കാൻ സൈൻ ഇൻ ചെയ്യുക. അക്കൗണ്ടില്ലാത്ത ചാറ്റുകൾ താൽക്കാലികമായിരിക്കും.",
    adminLibrary: "അഡ്മിൻ & ലൈബ്രറി",
    referenceBooks: "റഫറൻസ് കിതാബുകൾ",
    settings: "ക്രമീകരണങ്ങൾ",
    personalData: "വ്യക്തിഗത വിവരങ്ങൾ",
    appearance: "തീം",
    system: "സിസ്റ്റം",
    dark: "ഡാർക്ക്",
    light: "ലൈറ്റ്",
    signOut: "സൈൻ ഔട്ട്",
    signInCreate: "സൈൻ ഇൻ / അക്കൗണ്ട് നിർമ്മിക്കുക",

    shafiiBadge: "ശാഫിഈ",
    tips: "സൂചനകൾ",
    temporaryBadge: "താൽക്കാലിക ചാറ്റ് — സേവ് ചെയ്യില്ല",
    notSignedIn: "സൈൻ ഇൻ ചെയ്തിട്ടില്ല — ചാറ്റ് സേവ് ചെയ്യില്ല",
    languageLabel: "ഭാഷ",

    modes: {
      fatwa: {
        label: "മസ്അല",
        arabic: "المسألة",
        blurb: "ശാഫിഈ മദ്ഹബ് പ്രകാരമുള്ള ഇബാദത്ത്, മുആമലാത്ത് വിധികൾ.",
        suggestions: [
          "യാത്രയിൽ മഗ്‌രിബും ഇശാഉം ജംആക്കി നിസ്കരിക്കാമോ?",
          "കടം പണത്തിന് വിൽക്കുന്നതിന്റെ വിധി എന്താണ്?",
          "ഭാര്യയെ തൊട്ടാൽ വുളൂഅ് മുറിയുമോ?",
        ],
      },
      faraid: {
        label: "ഫറാഇദ്",
        arabic: "الفرائض",
        blurb: "അനന്തരാവകാശ നിയമങ്ങളും ഓരോ അവകാശിയുടെയും ഓഹരി കണക്കും.",
        suggestions: [
          "ഒരാൾ മരണപ്പെട്ടു; ഭാര്യ, 2 ആൺമക്കൾ, 1 മകൾ, ഉമ്മ എന്നിവർ ഉണ്ട്. സ്വത്ത് 240000.",
          "ഒരു സ്ത്രീ മരണപ്പെട്ടു; ഭർത്താവും പിതാവും രണ്ട് സഹോദരിമാരും ഉണ്ട്.",
          "അവൽ ('awl) എങ്ങനെയാണ് പ്രവർത്തിക്കുന്നത് എന്ന് ഉദാഹരണസഹിതം വിശദീകരിക്കുക.",
        ],
      },
      zakat: {
        label: "സകാത്ത്",
        arabic: "الزكاة",
        blurb: "സമ്പത്തിന്റെ സകാത്തും ഫിത്ർ സകാത്തും നിസാബ് പരിശോധനയോടെ.",
        suggestions: [
          "എന്റെ കൈവശം 12000 പണവും 90 ഗ്രാം സ്വർണ്ണവും 3000 കടവുമുണ്ട്. എത്ര സകാത്ത് നൽകണം?",
          "ആറ് പേരുള്ള കുടുംബത്തിന് ഫിത്ർ സകാത്ത് എത്രയാണ്?",
          "വീട് വെക്കാൻ സൂക്ഷിച്ച പണത്തിന് സകാത്ത് നിർബന്ധമാണോ?",
        ],
      },
    },
    selectModeLabel: "വിഭാഗം",

    askHeading: "എന്താണ് ചോദിക്കാനുള്ളത്?",
    personalTitle: "വ്യക്തിഗതം",
    personalDesc: "നിങ്ങളുടെ പണം, സ്വർണ്ണം, വെള്ളി, സമ്പാദ്യം, ഫിത്ർ സകാത്ത്.",
    firmTitle: "സ്ഥാപനം (ബിസിനസ്)",
    firmDesc: "വ്യാപാര സ്ഥാപനങ്ങളുടെ സകാത്ത് കണക്കും സ്റ്റേറ്റ്‌മെന്റും.",

    askPlaceholder: (m) => `${m} സംബന്ധിച്ച് ഇംഗ്ലീഷിലോ അറബിയിലോ ചോദിക്കുക…`,
    photoPlaceholder: "ഈ ചിത്രത്തിലുള്ളതിന്റെ ശറഈ വിധി എന്താണ്?",
    takePhoto: "ഫോട്ടോ എടുക്കുക",
    uploadPhoto: "ഫോട്ടോ അപ്‌ലോഡ് ചെയ്യുക",
    connect: "കണക്ട്",
    chooseFirm: "സ്ഥാപനം തിരഞ്ഞെടുക്കുക",
    photoCaption: "ഈ ചിത്രത്തെക്കുറിച്ച് ശറഈ ചോദ്യം ചോദിക്കുക.",
    disclaimer:
      "അപ്‌ലോഡ് ചെയ്ത ശാഫിഈ കിതാബുകളിൽ നിന്നാണ് ഉത്തരങ്ങൾ. ഗൗരവമുള്ള വിഷയങ്ങൾ യോഗ്യനായ മുഫ്തിയോട് ഉറപ്പുവരുത്തുക.",
    consultingLibrary: "കിതാബുകളിൽ പരിശോധിക്കുന്നു",
    checkingDetails: "കൂടുതൽ വിവരങ്ങൾ പരിശോധിക്കുന്നു",
    copy: "പകർത്തുക",
    copied: "പകർത്തി",
    retry: "വീണ്ടും ശ്രമിക്കുക",
    ascendCouncil: "ഫത്‌വ കൗൺസിലിലേക്ക് അയക്കുക",
    extendedThinking: "വിശദമായ വിശകലനം",
    thinkingComplete: "വിശകലനം പൂർത്തിയായി",
    groundedNotice: "ഉദ്ധരിച്ച കിതാബുകളെ ആസ്പദമാക്കിയുള്ള ഉത്തരം",
    thinkSteps: [
      "മസ്അല വായിക്കുന്നു",
      "ശാഫിഈ കിതാബുകളിൽ തിരയുന്നു",
      "ശാഫിഈ മദ്ഹബ് വിധി പരിശോധിക്കുന്നു",
      "ഉത്തരം തയ്യാറാക്കുന്നു",
    ],
    personalMemoryTitle: "വ്യക്തിഗത ഓർമ്മ സജീവമാക്കണോ?",
    personalMemoryDesc:
      "ഭാവിയിലെ ഉത്തരങ്ങൾ മെച്ചപ്പെടുത്താൻ നിങ്ങൾ നൽകുന്ന വിവരങ്ങൾ FiqhGPT-ക്ക് ഓർമ്മിച്ചുവെക്കാം.",
    enable: "സജീവമാക്കുക",
    notNow: "ഇപ്പോൾ വേണ്ട",

    masalaTipsTitle: "മസ്അല സൂചനകൾ — ശാഫിഈ ഫിഖ്ഹ്",
    masalaTipsDesc: "ചോദ്യം വ്യക്തമാകുംതോറും വിധിയും കൃത്യമാകും.",
    masalaTipsList: [
      "നിങ്ങൾക്ക് ഇംഗ്ലീഷിലോ അറബിയിലോ മലയാളത്തിലോ ചോദിക്കാം; തിരഞ്ഞെടുത്ത ഭാഷയിൽ ഉത്തരം ലഭിക്കും.",
      "ഒരു പ്രത്യേക കിതാബിൽ നിന്ന് മാത്രം മറുപടി ലഭിക്കാൻ ചാറ്റ് ബോക്സിൽ @ ടൈപ്പ് ചെയ്ത് ആ കിതാബ് തിരഞ്ഞെടുക്കുക.",
      "സാഹചര്യം വ്യക്തമായി വിവരിക്കുക — ആര്, എന്ത്, എപ്പോൾ, എവിടെ.",
      "യാത്ര, രോഗം, കരാർ, നേർച്ച തുടങ്ങിയവ വിധിയെ മാറ്റുമെങ്കിൽ അതും പറയുക.",
      "ഓരോ തവണയും ഒരു ചോദ്യം ചോദിച്ചാൽ വ്യക്തമായ തെളിവുകളോടെ ഉത്തരം ലഭിക്കും.",
      "കിതാബിൽ ഉത്തരം ലഭിച്ചില്ലെങ്കിൽ സൈഡ്‌ബാറിലെ കൗൺസിലിലേക്ക് അയക്കുക.",
    ],
    mentionBooksTitle: "ഒരു കിതാബ് തിരഞ്ഞെടുക്കുക",
    mentionBooksEmpty: "യോജിക്കുന്ന കിതാബ് കണ്ടെത്തിയില്ല",
    removeBookLabel: "തിരഞ്ഞെടുത്ത കിതാബ് നീക്കം ചെയ്യുക",
    selectBookHint: "കിതാബ് തിരഞ്ഞെടുക്കാൻ @ ടൈപ്പ് ചെയ്യുക",
    faraidTipsTitle: "ഫറാഇദ് സൂചനകൾ — അവകാശികളും ഓഹരികളും",
    faraidTipsDesc: "ജീവിച്ചിരിക്കുന്ന എല്ലാ അവകാശികളെയും സ്വത്തിന്റെ മൂല്യവും നൽകുക.",
    zakatTipsTitle: "സകാത്ത് സൂചനകൾ",
    zakatTipsDesc: "ഓരോ ഇനത്തിന്റെയും കണക്ക് നൽകിയാൽ നിസാബും സകാത്ത് തുകയും കണക്കാക്കാം.",
    noZakatTitle: "സകാത്ത് നിർബന്ധമില്ലാത്തവ",
    notZakatableList: [
      "താമസിക്കുന്ന വീട്, ഫർണിച്ചർ, വ്യക്തിഗത വസ്ത്രങ്ങൾ",
      "വിൽപ്പനയ്ക്കല്ലാതെ ജോലിക്ക് ഉപയോഗിക്കുന്ന വാഹനവും ഉപകരണങ്ങളും",
      "സാധാരണ ഉപയോഗിക്കുന്ന സ്വർണ്ണാഭരണങ്ങൾ (ശാഫിഈ മദ്ഹബ് പ്രകാരം)",
      "നൽകാനുള്ള കടങ്ങൾ",
    ],
    hawlNote: "സകാത്ത് നിർബന്ധമാകാൻ ഒരു ഹിജ്‌റ വർഷം (ഹൗൽ) പൂർത്തിയാകണം (വിളകൾ കൊയ്ത്ത് സമയത്ത്).",
  },

  ur: {
    subtitle: "شافعی فقہ اسسٹنٹ",
    newChat: "نئی گفتگو",
    temporaryChat: "عارضی گفتگو",
    myFatwaCases: "میرے فتویٰ کیسز",
    firmWorkspace: "کاروباری ورک اسپیس",
    yourChats: "آپ کی گفتگو",
    loadingChats: "لوڈ ہو رہا ہے…",
    noSavedChats: "آپ کی محفوظ گفتگو یہاں ظاہر ہوگی۔",
    signInNotice: "گفتگو محفوظ رکھنے کے لیے سائن ان کریں۔ بغیر اکاؤنٹ تمام گفتگو عارضی رہے گی۔",
    adminLibrary: "ایڈمن اور کتب خانہ",
    referenceBooks: "حوالہ جاتی کتب",
    settings: "ترتیبات",
    personalData: "ذاتی ڈیٹا",
    appearance: "ظاہری شکل",
    system: "سسٹم",
    dark: "ڈارک",
    light: "لائٹ",
    signOut: "سائن آؤٹ",
    signInCreate: "سائن ان / نیا اکاؤنٹ",

    shafiiBadge: "شافعی",
    tips: "رہنمائی",
    temporaryBadge: "عارضی گفتگو — محفوظ نہیں",
    notSignedIn: "سائن ان نہیں — گفتگو محفوظ نہیں ہوگی",
    languageLabel: "زبان",

    modes: {
      fatwa: {
        label: "مسئلہ",
        arabic: "المسألة",
        blurb: "فقہ شافعی کے مطابق عبادات، معاملات اور روزمرہ مسائل کے احکام۔",
        suggestions: [
          "کیا سفر میں مغرب اور عشاء کو جمع کرنا جائز ہے؟",
          "نقد کے بدلے قرض بیچنے کا شرعی حکم کیا ہے؟",
          "کیا بیوی کو چھونے سے وضو ٹوٹ جاتا ہے؟",
        ],
      },
      faraid: {
        label: "فرائض",
        arabic: "الفرائض",
        blurb: "وراثت کے احکام اور ہر وارث کے حصے کا مکمل حساب۔",
        suggestions: [
          "ایک شخص کا انتقال ہوا؛ بیوی، 2 بیٹے، 1 بیٹی اور ماں موجود ہیں۔ ترکہ 240000 ہے۔",
          "ایک خاتون کا انتقال ہوا؛ شوہر، والد اور دو سگی بہنیں موجود ہیں۔",
          "عول کیسے کام کرتا ہے؟ مثال کے ساتھ سمجھائیں۔",
        ],
      },
      zakat: {
        label: "زکوٰۃ",
        arabic: "الزكاة",
        blurb: "زکوٰۃ المال اور صدقہ فطر نصاب اور مقدار کے حساب کے ساتھ۔",
        suggestions: [
          "میرے پاس 12000 نقد، 90 گرام سونا اور 3000 قرض ہے۔ کتنی زکوٰۃ واجب ہے؟",
          "چھ افراد کے خاندان کے لیے صدقہ فطر کتنا ہوگا؟",
          "کیا گھر بنانے کے لیے جمع رقم پر زکوٰۃ واجب ہے؟",
        ],
      },
    },
    selectModeLabel: "شعبہ",

    askHeading: "آپ کیا پوچھنا چاہتے ہیں؟",
    personalTitle: "ذاتی",
    personalDesc: "آپ کی نقدی، سونا، چاندی، بچت اور صدقہ فطر۔",
    firmTitle: "کاروبار / فرم",
    firmDesc: "کاروباری مالِ تجارت کی زکوٰۃ اور مکمل حسابی گوشوارہ۔",

    askPlaceholder: (m) => `${m} کے بارے میں انگریزی یا عربی میں پوچھیں…`,
    photoPlaceholder: "اس تصویر میں موجود چیز کا شرعی حکم کیا ہے؟",
    takePhoto: "تصویر لیں",
    uploadPhoto: "تصویر اپلوڈ کریں",
    connect: "کنیکٹ",
    chooseFirm: "فرم منتخب کریں",
    photoCaption: "اس تصویر کے بارے میں شرعی سوال پوچھیں۔",
    disclaimer:
      "جوابات شافعی کتب سے اخذ کیے گئے ہیں اور غلطی کا امکان رہتا ہے۔ اہم مسائل مستند مفتی سے تصدیق کرائیں۔",
    consultingLibrary: "شافعی کتب میں تلاش جاری ہے",
    checkingDetails: "مزید تفصیلات دیکھی جا رہی ہیں",
    copy: "کاپی",
    copied: "کاپی ہو گیا",
    retry: "دوبارہ کوشش",
    ascendCouncil: "مسئلہ فتویٰ کونسل کو بھیجیں",
    extendedThinking: "گہرا تجزیہ",
    thinkingComplete: "تجزیہ مکمل",
    groundedNotice: "جواب مستند حوالوں پر مبنی ہے",
    thinkSteps: [
      "مسئلہ سمجھا جا رہا ہے",
      "شافعی کتب میں تلاش",
      "مذہب شافعی کا حکم دیکھا جا رہا ہے",
      "جواب مرتب کیا جا رہا ہے",
    ],
    personalMemoryTitle: "ذاتی یادداشت فعال کریں؟",
    personalMemoryDesc: "FiqhGPT آئندہ بہتر جواب کے لیے آپ کی بتائی ہوئی تفصیلات یاد رکھ سکتا ہے۔",
    enable: "فعال کریں",
    notNow: "ابھی نہیں",

    masalaTipsTitle: "مسئلہ پوچھنے کی رہنمائی — فقہ شافعی",
    masalaTipsDesc: "سوال جتنا واضح ہوگا، جواب اتنا ہی درست ہوگا۔",
    masalaTipsList: [
      "آپ انگریزی یا عربی میں سوال پوچھ سکتے ہیں؛ جواب منتخب زبان میں ملے گا۔",
      "کسی خاص کتاب سے جواب حاصل کرنے کے لیے چیٹ باکس میں @ لکھ کر کتاب منتخب کریں۔",
      "صورتِ حال مکمل واضح کریں — کون، کیا، کب اور کہاں۔",
      "سفر، بیماری، معاہدہ یا قسم جیسی تفصیلات ضرور لکھیں۔",
      "ایک وقت میں ایک سوال پوچھیں تاکہ حوالوں کے ساتھ واضح جواب ملے۔",
      "اگر کتاب میں جواب نہ ملے تو سائیڈبار سے فتویٰ کونسل کو ارسال کریں۔",
    ],
    mentionBooksTitle: "کتاب منتخب کریں",
    mentionBooksEmpty: "کوئی موزوں کتاب نہیں ملی",
    removeBookLabel: "منتخب کتاب ہٹائیں",
    selectBookHint: "کتاب منتخب کرنے کے لیے @ لکھیں",
    faraidTipsTitle: "فرائض کی رہنمائی — ورثاء اور حصے",
    faraidTipsDesc: "تمام زندہ ورثاء اور کل ترکہ کی مالیت بتائیں۔",
    zakatTipsTitle: "زکوٰۃ کی رہنمائی",
    zakatTipsDesc: "ہر مد کی رقم درج کریں تاکہ نصاب اور واجب زکوٰۃ معلوم ہو سکے۔",
    noZakatTitle: "ان اشیاء پر زکوٰۃ واجب نہیں",
    notZakatableList: [
      "رہائشی مکان، فرنیچر اور ذاتی کپڑے",
      "ذاتی سواری یا کام کے اوزار جو فروخت کے لیے نہ ہوں",
      "روزمرہ استعمال کے زیورات (مذہب شافعی کے مطابق)",
      "واجب الادا قرض",
    ],
    hawlNote: "زکوٰۃ کے لیے مال پر پورا قمری سال (حول) گزرنا ضروری ہے، سوائے فصلوں کے۔",
  },
};

type LanguageContextValue = {
  lang: Language;
  setLang: (next: Language) => void;
  rtl: boolean;
  t: UiCopy;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readStoredLanguage(): Language {
  if (typeof window === "undefined") return "en";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (LANGUAGES.some((l) => l.value === raw)) return raw as Language;
  } catch {
    /* ignore */
  }
  return "en";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>("en");

  useEffect(() => {
    setLangState(readStoredLanguage());
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = (next: Language) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  };

  const rtl = Boolean(LANGUAGES.find((l) => l.value === lang)?.rtl);
  const t = COPY[lang];

  return (
    <LanguageContext.Provider value={{ lang, setLang, rtl, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: "en",
      setLang: () => undefined,
      rtl: false,
      t: COPY.en,
    };
  }
  return ctx;
}
