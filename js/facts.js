// Қызылорда ғимараттары туралы ашық дереккөздерден алынған анықтама + BuildxAi моделінің құрылыс құны бағасы.
// Әр дерек дереккөзге байланған; ашық дерек жоқ жерде бұл тура айтылады.
// Тексерілген күні: 2026-12-05. Фактілер тек ашық мақалалардан; сілтемесіз дерек жоқ.

export const FACTS = [
  {
    id: 'aytbay', match: /айтбай|aitbay|aytbay|aitbai/i,
    title: 'Айтбай мешіті', kind: 'Мешіт, сәулет ескерткіші', year: '1878', height: 14,
    facts: [
      'Құрылысы 1875 жылы басталып, шамамен үш жыл жүрген (1878 ж. аяқталған).',
      'Биіктігі шамамен 14 м, 500-ге дейін намазхан сыяды.',
      'Демеушісі — бұхаралық көпес Айтбай Балтабаев, мешіт соның атымен аталған.',
      '1982 жылы республикалық маңызы бар ескерткіштер тізіміне енгізілген.',
      'Ішінде тереңдігі шамамен 4,5 м көне құдық бар.',
    ],
    sources: [['kupi.com — Aitbay Mosque', 'https://www.kupi.com/en-ae/explore/kazakhstan/kyzylorda/aitbay-mosque']],
  },
  {
    id: 'aray', match: /aray\s*city|арай\s*сити|aray\s*mall|арай.*молл/i,
    title: 'Aray City Mall', kind: 'Сауда-ойын-сауық орталығы',
    facts: [
      'Мекенжайы: Нұрсұлтан Назарбаев даңғылы, 13а (2ГИС).',
      'Орталықта 8 залды, 908 орындық кинотеатр бар — қаладағы алғашқы лазерлік кинотеатр.',
      'Құрылыс құны мен ашылған жылы туралы ашық дерек табылмады — BuildxAi моделінің бағасы көрсетілген.',
    ],
    sources: [['tengrinews.kz — Aray City Mall-дағы лазерлік кинотеатр', 'https://tengrinews.kz/cinema/v-kyzylorde-poiavilsia-pervyi-lazernyi-kinoteatr-367762/'],
              ['2ГИС — Aray City Mall іздеу', 'https://2gis.kz/kyzylorda/search/Aray%20City%20Mall']],
  },
  {
    id: 'station', match: /вокзал|vokzal|railway station|теміржол/i,
    title: 'Қызылорда теміржол вокзалы', kind: 'Вокзал, тарихи ғимарат', year: '1905',
    facts: [
      'Қаладағы ең көне ғимарат — 1905 жылы салынған (ол кезде қала Перовск деп аталған).',
      '2024 жылы алғаш рет күрделі жөндеуден өтіп, айналасы абаттандырылды.',
    ],
    sources: [['kazpravda.kz — «Вагончик тронется, вокзал останется»', 'https://kazpravda.kz/n/vagonchik-tronetsya-vokzal-ostanetsya/'],
              ['inform.kz — 2024 жылы жөнделген вокзалдар', 'https://www.inform.kz/ru/vtreh-krupnih-gorodah-kazahstana-obnovili-zheleznodorozhnievokzali-acff2a']],
  },
  {
    id: 'muratbayev', match: /(стадион|stadium|stadion).*(муратб|мұратб|muratb)|(муратб|мұратб|muratb).*(стадион|stadium|stadion)/i,
    title: 'Ғани Мұратбаев атындағы стадион', kind: 'Стадион', year: '1968–1969',
    facts: [
      'Құрылысы 1968 жылы басталып, 1969 жылы 29 қазанда пайдалануға берілген.',
      'Сыйымдылығы — 6 800 орын; «Қайсар» футбол клубының үй алаңы болған.',
      '2001 және 2010 жылдары жаңартылды.',
    ],
    sources: [['Wikipedia — Gani Muratbayev Stadium', 'https://en.wikipedia.org/wiki/Gani_Muratbayev_Stadium'], ['kazpravda.kz — жаңа стадион құрылысы', 'https://kazpravda.kz/n/v-kyzylorde-dan-start-stroitelstvu-futbolnogo-stadiona/']],
  },
  {
    id: 'kaisar', match: /кайсар|қайсар|kaisar|kaysar|кызылорда арена|қызылорда арена/i,
    title: '«Қайсар Арена» стадионы', kind: 'Стадион (УЕФА 4-санат)',
    facts: [
      'Сол жағалауда, 11 мың көрерменге арналған; УЕФА-ның 4-санатына сәйкес.',
      'Кешеннің жалпы ауданы 20 мың м²-ден астам: бокс, күрес, гимнастика, ауыр атлетика залдары бар.',
      'Баланстық құны — 25,7 млрд ₸ (2026 жылғы сенімгерлік басқаруға беру лоты бойынша).',
    ],
    sources: [['gov.kz — 11 мың орындық жаңа стадион ашылды', 'https://www.gov.kz/memleket/entities/kyzylorda/press/news/details/1081202'],
              ['gov.kz — УЕФА стандартындағы үшінші стадион', 'https://www.gov.kz/memleket/entities/tsm/press/news/details/1080735?lang=ru'],
              ['bes.media — «Кайсар Арена» сауда-саттыққа шықты', 'https://bes.media/amp/noviy-stadion-kaysar-arena-vistavili-na-torgi-v-kizilorde/']],
  },
  {
    id: 'theatre', match: /бекежанов|bekezhanov|драм.*театр|театр/i,
    title: 'Н. Бекежанов атындағы музыкалық драма театры', kind: 'Театр',
    facts: [
      'Мекенжайы: Әйтеке би көшесі, 44А.',
      'Театр 1960 жылы Қызылордаға көшіп келген, 1967 жылы Нартай Бекежановтың есімі берілген.',
      'Қызылорда — қазақ театрының бесігі: 1926 жылы 13 қаңтарда осында алғашқы кәсіби қазақ театрының шымылдығы ашылған.',
      'Президент саябағы аумағында 510 орындық, ауданы 11 мың м² жаңа театр ғимараты салынуда.',
    ],
    sources: [['gov.kz — мәдениет мекемелерінің мекенжайлары', 'https://www.gov.kz/memleket/entities/kyzylorda/press/article/details/762'],
              ['komandirovka.ru — театр тарихы', 'https://www.komandirovka.ru/sights/kizilorda/kyizyilordinskiy-oblastnoy-muzyikalno-dramaticheskiy-teatr-im-nbekejanova/'],
              ['kazpravda.kz — «Здесь зарождалась история театра»', 'https://kazpravda.kz/n/zdes-zarozhdalas-istoriya-teatra/'],
              ['24.kz — жаңа драма театрдың капсуласы', 'https://24.kz/ru/news/culture/764506-v-kyzylorde-zalozhili-kapsulu-na-meste-budushchego-dramteatra']],
  },
  {
    id: 'korkyt-uni', match: /(коркыт|қорқыт|korkyt).*(университет|university|универ)|(университет|university).*(коркыт|қорқыт|korkyt)/i,
    title: 'Қорқыт Ата атындағы Қызылорда университеті', kind: 'Университет', year: '1937',
    facts: [
      '2022 жылы 85 жылдығын атап өтті (тарихы 1937 жылдан басталады).',
      '10 мыңнан астам студент, 113 білім беру бағдарламасы.',
      'Алғаш рет QS World University Rankings 2024 әлемдік рейтингіне енді.',
    ],
    sources: [['informburo.kz — QS рейтингіне енді', 'https://informburo.kz/special/kyzylordinskii-universitet-imeni-korkyt-ata-vosel-v-reiting-lucsix-universitetov-mira'],
              ['nur.kz — 85 жылдық мерейтой', 'https://www.nur.kz/society/2003209-dvudiplomnye-programmy-i-tsifrovizatsiya-kak-pomenyalsya-format-obucheniya-v-kyzylordinskom-universitete-im-korkyt-ata/']],
  },
  {
    id: 'airport', match: /аэропорт|әуежай|airport|аэровокзал/i,
    title: 'Қорқыт Ата әуежайының терминалы', kind: 'Әуевокзал',
    facts: [
      'Жаңа жолаушылар терминалының ауданы — шамамен 7,5 мың м².',
      'Өткізу қабілеті — жылына 2 млн жолаушыға дейін, бұрынғыдан 7 есе көп.',
      'Булат Өтемұратов қоры Verny Capital қолдауымен салып (35 млн $), жергілікті билікке тегін берген. 2024 жылдың қарашасында алғашқы жолаушыларды қабылдады.',
    ],
    sources: [['bes.media — Қызылорданың жаңа әуежайы', 'https://bes.media/amp/noviy-aeroport-kizilordi-prinyal-pervih-passazhirov/']],
  },
];

export const LEFT_BANK = {
  facts: [
    'Сырдарияның сол жағалауы — ауданы 1532 га жаңа қала жобасы; 3 млн м²-ден астам тұрғын үй жоспарланған.',
    'Мұратбаев көшесіндегі көпір қаланың ескі бөлігін сол жағалаумен жалғайды.',
    'Сол жағалаудың №2 шағынауданында 470 пәтерлік 10 көппәтерлі үй пайдалануға берілген.',
  ],
  sources: [['zakon.kz — сол жағалаудағы жаңа қала (1532 га)', 'https://www.zakon.kz/redaktsiia-zakonkz/4763060-bolee-50-tys.-zhitelejj-kyzylordy.html'],
            ['kapital.kz — Мұратбаев көшесіндегі көпір', 'https://kapital.kz/economic/46288/na-levom-beregu-syrdar-i-budet-novyy-gorod.html'],
            ['nur.kz — сол жағалаудың дамуы', 'https://www.nur.kz/society/2198334-kak-rasshiryaetsya-i-razvivaetsya-levoberezhe-goroda-kyzylorda/']],
};

export const MOSQUE_CONTEXT = {
  fact: '2025 жылы Қазақстанда 20 мешіт пайдалануға берілді, оның 11-і — Қызылорда облысында.',
  source: ['finratings.kz — 2025 жылғы жаңа мешіттер', 'https://finratings.kz/news/11123-kyzylorda-ili-astana-gde-v-kazakhstane-otkrylos-bolshe-vsego-mechetei/'],
};

// Бүгінгі құрылыстың бағдарлы құны, ₸ / м² жалпы аудан (BuildxAi моделі, ±25 %)
export const RATES = { mall: 420000, comm: 350000, rel: 480000, pub: 330000, apart: 250000, house: 190000, ind: 200000, gar: 90000, other: 260000 };
export const KIND_KK = { mall: 'Сауда орталығы', comm: 'Коммерциялық ғимарат', rel: 'Діни ғимарат (мешіт)', pub: 'Қоғамдық ғимарат', apart: 'Көппәтерлі үй', house: 'Жеке үй', ind: 'Өнеркәсіп / қойма', gar: 'Гараж / қосалқы құрылыс', other: 'Ғимарат' };

export function factsFor(name) { return name ? FACTS.find(f => f.match.test(name)) : null; }

const n0 = (v) => Math.round(v).toLocaleString('ru-RU');

// Ғимарат карточкасын жинау
export function buildingCard({ name, cat, height, levels, footprint, address, start }) {
  const f = factsFor(name);
  const floors = levels || (cat === 'rel' ? 1 : Math.max(1, Math.round((height || 4) / 3.3)));
  const total = footprint * floors;
  const rate = RATES[cat] || RATES.other;
  return {
    title: f?.title || name || KIND_KK[cat] || 'Ғимарат',
    kind: f?.kind || KIND_KK[cat] || 'Ғимарат',
    rows: [
      ['Қабат саны', (levels ? levels + ' қабат (OSM)' : '≈ ' + floors + ' қабат (баға)')],
      ['Биіктігі', '≈ ' + Math.round(f?.height || height || floors * 3.3) + ' м'],
      ['Құрылыс алаңы', n0(footprint) + ' м²'],
      ['Жалпы аудан', '≈ ' + n0(total) + ' м²'],
      ['Салынған жылы', f?.year || start || 'ашық дерек жоқ'],
      ...(address ? [['Мекенжай', address]] : []),
    ],
    cost: total * rate, rate,
    facts: [...(f?.facts || []), ...(cat === 'rel' ? [MOSQUE_CONTEXT.fact] : [])],
    sources: [...(f?.sources || []), ...(cat === 'rel' ? [MOSQUE_CONTEXT.source] : [])],
  };
}
