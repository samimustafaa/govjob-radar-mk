import type { Priority, Source, SourceKind } from './types'

/*
  Predefined source registry. Domains marked `verified: true` were checked to
  belong to the public institution. Municipalities whose official domain could
  not be confirmed stay unverified: the user can add the domain after checking
  the institution's official page, and until then they are never presented as
  monitored.
*/

type Entry = {
  id: string
  mkd: string
  sq: string
  domain: string
  kind: SourceKind
  priority: Priority
  url?: string
  jobsUrl?: string
  note?: string
}

const MINISTRIES: Entry[] = [
  { id: 'min-vlada', mkd: 'Влада на Република Северна Македонија', sq: 'Qeveria e Republikës së Maqedonisë së Veriut', domain: 'vlada.mk', kind: 'ministry', priority: 2 },
  { id: 'min-mvr', mkd: 'Министерство за внатрешни работи', sq: 'Ministria e Punëve të Brendshme', domain: 'mvr.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-mod', mkd: 'Министерство за одбрана', sq: 'Ministria e Mbrojtjes', domain: 'mod.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-mfa', mkd: 'Министерство за надворешни работи', sq: 'Ministria e Punëve të Jashtme', domain: 'mfa.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-finance', mkd: 'Министерство за финансии', sq: 'Ministria e Financave', domain: 'finance.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-pravda', mkd: 'Министерство за правда', sq: 'Ministria e Drejtësisë', domain: 'pravda.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-economy', mkd: 'Министерство за економија', sq: 'Ministria e Ekonomisë', domain: 'economy.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-mtc', mkd: 'Министерство за транспорт и врски', sq: 'Ministria e Transportit dhe Lidhjeve', domain: 'mtc.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-mon', mkd: 'Министерство за образование и наука', sq: 'Ministria e Arsimit dhe Shkencës', domain: 'mon.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-zdravstvo', mkd: 'Министерство за здравство', sq: 'Ministria e Shëndetësisë', domain: 'zdravstvo.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-kultura', mkd: 'Министерство за култура', sq: 'Ministria e Kulturës', domain: 'kultura.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-mzsv', mkd: 'Министерство за земјоделство, шумарство и водостопанство', sq: 'Ministria e Bujqësisë, Pylltarisë dhe Ujërave', domain: 'mzsv.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-moepp', mkd: 'Министерство за животна средина и просторно планирање', sq: 'Ministria e Mjedisit Jetësor dhe Planifikimit Hapësinor', domain: 'moepp.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-mls', mkd: 'Министерство за локална самоуправа', sq: 'Ministria e Vetëqeverisjes Lokale', domain: 'mls.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-mtsp', mkd: 'Министерство за труд и социјална политика', sq: 'Ministria e Punës dhe Politikës Sociale', domain: 'mtsp.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-mep', mkd: 'Министерство за европски прашања', sq: 'Ministria për Çështje Evropiane', domain: 'mep.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-mja', mkd: 'Министерство за јавна администрација', sq: 'Ministria e Administratës Publike', domain: 'mja.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-moz', mkd: 'Министерство за односи меѓу заедниците', sq: 'Ministria për Marrëdhënie Ndërmjet Bashkësive', domain: 'moz.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-mdt', mkd: 'Министерство за дигитална трансформација', sq: 'Ministria e Transformimit Digjital', domain: 'mdt.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-ms', mkd: 'Министерство за спорт', sq: 'Ministria e Sportit', domain: 'ms.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-energy', mkd: 'Министерство за енергетика', sq: 'Ministria e Energjisë', domain: 'energy.gov.mk', kind: 'ministry', priority: 2 },
  { id: 'min-mk', mkd: 'Министерство за култура и туризам', sq: 'Ministria e Kulturës dhe Turizmit', domain: 'kultura.gov.mk', kind: 'ministry', priority: 2, note: 'legacy-domain' },
]

const INSTITUTIONS: Entry[] = [
  { id: 'ins-ujp', mkd: 'Управа за јавни приходи', sq: 'Drejtoria e të Ardhurave Publike', domain: 'ujp.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-customs', mkd: 'Царинска управа', sq: 'Drejtoria Doganore', domain: 'customs.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-cuk', mkd: 'Централен регистар на Република Северна Македонија', sq: 'Regjistri Qendror i Republikës së Maqedonisë së Veriut', domain: 'cuk.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-dzr', mkd: 'Државен завод за ревизија', sq: 'Zyra Shtetërore e Auditimit', domain: 'dzr.mk', kind: 'institution', priority: 3 },
  { id: 'ins-stat', mkd: 'Државен завод за статистика', sq: 'Enti Shtetëror i Statistikave', domain: 'stat.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-katastar', mkd: 'Агенција за катастар на недвижности', sq: 'Agjencia e Kadastrës së Pasurive të Paluajtshme', domain: 'katastar.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-arhiv', mkd: 'Државен архив на Република Северна Македонија', sq: 'Arkivi Shtetëror i Republikës së Maqedonisë së Veriut', domain: 'arhiv.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-fva', mkd: 'Финансиска полиција', sq: 'Policia Financiare', domain: 'fva.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-bro', mkd: 'Биро за развој на образованието', sq: 'Byroja për Zhvillimin e Arsimit', domain: 'bro.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-dpi', mkd: 'Државен просветен инспекторат', sq: 'Inspektorati Shtetëror i Arsimit', domain: 'dpi.mon.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-dit', mkd: 'Државен инспекторат за труд', sq: 'Inspektorati Shtetëror i Punës', domain: 'dit.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-ufr', mkd: 'Управа за финансиска разузнавачка служба', sq: 'Drejtoria për Shërbimin e Inteligjencës Financiare', domain: 'ufr.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-azlp', mkd: 'Агенција за заштита на лични податоци', sq: 'Agjencia për Mbrojtjen e të Dhënave Personale', domain: 'azlp.mk', kind: 'institution', priority: 3 },
  { id: 'ins-dik', mkd: 'Државна изборна комисија', sq: 'Komisioni Shtetëror i Zgjedhjeve', domain: 'dik.mk', kind: 'institution', priority: 3 },
  { id: 'ins-dksk', mkd: 'Државна комисија за спречување на корупцијата', sq: 'Komisioni Shtetëror për Parandalimin e Korrupsionit', domain: 'dksk.mk', kind: 'institution', priority: 3 },
  { id: 'ins-avmu', mkd: 'Агенција за аудио и аудиовизуелни медиумски услуги', sq: 'Agjencia për Shërbime Mediatike Audio dhe Audiovizuale', domain: 'avmu.mk', kind: 'institution', priority: 3 },
  { id: 'ins-erc', mkd: 'Енергетска регулаторна комисија', sq: 'Komisioni Rregullator i Energjisë', domain: 'erc.org.mk', kind: 'institution', priority: 3 },
  { id: 'ins-caa', mkd: 'Агенција за цивилно воздухопловство', sq: 'Agjencia e Aviacionit Civil', domain: 'caa.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-aek', mkd: 'Агенција за електронски комуникации', sq: 'Agjencia për Komunikacione Elektronike', domain: 'aek.mk', kind: 'institution', priority: 3 },
  { id: 'ins-malmed', mkd: 'Агенција за лекови и медицински средства', sq: 'Agjencia e Barnave dhe Pajisjeve Mjekësore', domain: 'malmed.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-dzs', mkd: 'Државен здравствен инспекторат', sq: 'Inspektorati Shtetëror i Shëndetësisë', domain: 'dzs.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-bjn', mkd: 'Биро за јавни набавки', sq: 'Byroja për Prokurime Publike', domain: 'bjn.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-ipardpa', mkd: 'Агенција за финансиска поддршка во земјоделството', sq: 'Agjencia për Mbështetje Financiare në Bujqësi', domain: 'ipardpa.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-arm', mkd: 'Армија на Република Северна Македонија', sq: 'Armata e Republikës së Maqedonisë së Veriut', domain: 'arm.mil.mk', kind: 'institution', priority: 3 },
  { id: 'ins-ads', mkd: 'Агенција за државни служби', sq: 'Agjencia e Shërbimeve Shtetërore', domain: 'ads.gov.mk', kind: 'institution', priority: 3 },
  { id: 'ins-ams', mkd: 'Агенција за млади и спорт', sq: 'Agjencia për Rini dhe Sport', domain: 'ams.gov.mk', kind: 'institution', priority: 3 },
]

const COMPANIES: Entry[] = [
  { id: 'com-navigation', mkd: 'Македонска навигација', sq: 'Navigacioni Maqedonas', domain: 'mnavigation.m-nav.info', kind: 'company', priority: 4 },
  { id: 'com-mepso', mkd: 'МЕПСО', sq: 'MEPSO', domain: 'mepso.com.mk', kind: 'company', priority: 4 },
  { id: 'com-mzi', mkd: 'Македонски железници', sq: 'Hekurudhat Maqedonase', domain: 'mzi.mk', kind: 'company', priority: 4 },
  { id: 'com-roads', mkd: 'Јавно претпријатие за државни патишта', sq: 'Ndërmarrja Publike për Rrugë Shtetërore', domain: 'roads.org.mk', kind: 'company', priority: 4 },
  { id: 'com-posta', mkd: 'Пошта на Северна Македонија', sq: 'Posta e Maqedonisë së Veriut', domain: 'posta.com.mk', kind: 'company', priority: 4 },
  { id: 'com-sumi', mkd: 'Јавно претпријатие „Македонски шуми“', sq: 'Ndërmarrja Publike “Pyjet Maqedonase”', domain: 'mkdsumi.com.mk', kind: 'company', priority: 4 },
  { id: 'com-jasen', mkd: 'Јавно претпријатие „Јасен“', sq: 'Ndërmarrja Publike “Jasen”', domain: 'jasen.com.mk', kind: 'company', priority: 4 },
  { id: 'com-adsdp', mkd: 'АДСДП', sq: 'ADSDP', domain: 'adsdp.mk', kind: 'company', priority: 4 },
  { id: 'com-tec', mkd: 'ТЕЦ Неготино', sq: 'TEC Negotino', domain: 'tecnegotino.com.mk', kind: 'company', priority: 4 },
]

/* All 80 municipalities. A blank domain means "official domain not verified
   yet"; the user sets it in Institutions and only then is it monitored. */
export const MUNICIPALITY_NAMES: [string, string, string][] = [
  ['Аеродром', 'Aerodrom', 'aerodrom.gov.mk'],
  ['Бутел', 'Butel', ''],
  ['Гази Баба', 'Gazi Baba', 'gazibaba.gov.mk'],
  ['Ѓорче Петров', 'Gjorçe Petrov', ''],
  ['Карпош', 'Karposh', 'karpos.gov.mk'],
  ['Кисела Вода', 'Kisela Voda', 'kiselavoda.gov.mk'],
  ['Центар', 'Qendër', 'centar.gov.mk'],
  ['Чаир', 'Çair', 'cair.gov.mk'],
  ['Шуто Оризари', 'Shuto Orizari', ''],
  ['Сарај', 'Saraj', 'saraj.gov.mk'],
  ['Арачиново', 'Araçinovë', ''],
  ['Берово', 'Berovë', 'berovo.gov.mk'],
  ['Битола', 'Manastir', 'bitola.gov.mk'],
  ['Богданци', 'Bogdancë', ''],
  ['Боговиње', 'Bogovinë', ''],
  ['Босилово', 'Bosillovë', ''],
  ['Брвеница', 'Bërvenicë', 'brvenica.gov.mk'],
  ['Валандово', 'Valandovë', 'valandovo.gov.mk'],
  ['Василево', 'Vasilevë', 'vasilevo.gov.mk'],
  ['Вевчани', 'Vevçan', 'vevcani.gov.mk'],
  ['Велес', 'Veles', 'veles.gov.mk'],
  ['Виница', 'Vinicë', 'vinica.gov.mk'],
  ['Врапчиште', 'Vrapçisht', ''],
  ['Гевгелија', 'Gjevgjeli', 'gevgelija.gov.mk'],
  ['Гостивар', 'Gostivar', 'gostivar.gov.mk'],
  ['Градско', 'Gradskë', 'gradsko.gov.mk'],
  ['Дебар', 'Dibër', ''],
  ['Дебарца', 'Debarcë', ''],
  ['Делчево', 'Dellçevë', 'delcevo.gov.mk'],
  ['Демир Капија', 'Demir Kapi', ''],
  ['Демир Хисар', 'Demir Hisar', 'demirhisar.gov.mk'],
  ['Дојран', 'Dojran', 'dojran.gov.mk'],
  ['Долнени', 'Dollnen', ''],
  ['Желино', 'Zhelinë', ''],
  ['Зелениково', 'Zelenikovë', 'zelenikovo.gov.mk'],
  ['Зрновци', 'Zrnovcë', 'zrnovci.gov.mk'],
  ['Илинден', 'Ilinden', 'ilinden.gov.mk'],
  ['Јегуновце', 'Jegunoc', ''],
  ['Кавадарци', 'Kavadarci', 'kavadarci.gov.mk'],
  ['Карбинци', 'Karbincë', 'karbinci.gov.mk'],
  ['Кичево', 'Kërçovë', 'kicevo.gov.mk'],
  ['Кочани', 'Koçan', 'kocani.gov.mk'],
  ['Конче', 'Konçë', 'konce.gov.mk'],
  ['Кратово', 'Kratovë', ''],
  ['Крива Паланка', 'Kriva Pallankë', 'krivapalanka.gov.mk'],
  ['Кривогаштани', 'Krivogashtan', 'krivogastani.gov.mk'],
  ['Крушево', 'Krushevë', 'krusevo.gov.mk'],
  ['Куманово', 'Kumanovë', 'kumanovo.gov.mk'],
  ['Липково', 'Lipkovë', ''],
  ['Лозово', 'Llozovë', ''],
  ['Македонска Каменица', 'Kamenica e Madhe', ''],
  ['Македонски Брод', 'Brod', ''],
  ['Маврово и Ростуше', 'Mavrovë dhe Rostushë', 'mavrovoirostuse.gov.mk'],
  ['Могила', 'Mogilë', 'mogila.gov.mk'],
  ['Неготино', 'Negotinë', 'negotino.gov.mk'],
  ['Новаци', 'Novacë', ''],
  ['Ново Село', 'Novosellë', 'novoselo.gov.mk'],
  ['Охрид', 'Ohër', 'ohrid.gov.mk'],
  ['Пехчево', 'Pehçevë', 'pehcevo.gov.mk'],
  ['Петровец', 'Petrovec', 'petrovec.gov.mk'],
  ['Пласница', 'Plasnicë', 'plasnica.gov.mk'],
  ['Прилеп', 'Prilep', ''],
  ['Пробиштип', 'Probishtip', 'probistip.gov.mk'],
  ['Радовиш', 'Radovish', 'radovis.gov.mk'],
  ['Ранковце', 'Rankovcë', 'rankovce.gov.mk'],
  ['Ресен', 'Resnjë', 'resen.gov.mk'],
  ['Росоман', 'Rosoman', ''],
  ['Сопиште', 'Sopishtë', ''],
  ['Старо Нагоричане', 'Nagorican i Vjetër', 'staronagoricane.gov.mk'],
  ['Струга', 'Strugë', 'struga.gov.mk'],
  ['Струмица', 'Strumicë', 'strumica.gov.mk'],
  ['Студеничани', 'Studeniçan', 'studenicani.gov.mk'],
  ['Свети Николе', 'Sveti Nikollë', 'svetinikole.gov.mk'],
  ['Теарце', 'Tearcë', 'tearce.gov.mk'],
  ['Тетово', 'Tetovë', 'tetova.gov.mk'],
  ['Центар Жупа', 'Qendër Zhupë', ''],
  ['Чашка', 'Çashkë', 'caska.gov.mk'],
  ['Чешиново-Облешево', 'Çeshinovë-Obleshevë', ''],
  ['Чучер-Сандево', 'Çuçer-Sandevë', ''],
  ['Штип', 'Shtip', 'stip.gov.mk'],
]

const PUBLIC_EDUCATION: Entry[] = [
  { id: 'edu-ukim', mkd: 'Универзитет „Св. Кирил и Методиј“ во Скопје', sq: 'Universiteti “Shën Kirili dhe Metodi” në Shkup', domain: 'ukim.edu.mk', kind: 'education', priority: 5 },
  { id: 'edu-unite', mkd: 'Државен универзитет во Тетово', sq: 'Universiteti Shtetëror në Tetovë', domain: 'unite.edu.mk', kind: 'education', priority: 5 },
  { id: 'edu-ugd', mkd: 'Универзитет „Гоце Делчев“ Штип', sq: 'Universiteti “Goce Dellçev” Shtip', domain: 'ugd.edu.mk', kind: 'education', priority: 5 },
  { id: 'edu-uist', mkd: 'Универзитет за информатички науки и технологии', sq: 'Universiteti i Shkencave të Informacionit dhe Teknologjisë', domain: 'uist.edu.mk', kind: 'education', priority: 5 },
  { id: 'edu-uklo', mkd: 'Универзитет „Св. Климент Охридски“ Битола', sq: 'Universiteti “Shën Klimenti i Ohrit” Manastir', domain: 'uklo.edu.mk', kind: 'education', priority: 5 },
  { id: 'cul-mnt', mkd: 'Македонски народен театар', sq: 'Teatri Kombëtar Maqedonas', domain: 'mnt.mk', kind: 'culture', priority: 5 },
  { id: 'cul-filharmonija', mkd: 'Филхармонија на Република Северна Македонија', sq: 'Filarmonia e Republikës së Maqedonisë së Veriut', domain: 'filharmonija.mk', kind: 'culture', priority: 5 },
]

function fromEntry(e: Entry, builtin = true): Source {
  const url = e.url ?? `https://${e.domain}/`
  return {
    id: e.id,
    institution: e.mkd,
    institutionSq: e.sq,
    domain: e.domain,
    kind: e.kind,
    label: 'official',
    priority: e.priority,
    url,
    jobsUrl: e.jobsUrl ?? url,
    adapter: 'auto',
    verified: true,
    builtin,
    note: e.note,
  }
}

export function builtinSources(): Source[] {
  const municipalities: Source[] = MUNICIPALITY_NAMES.map(([mkd, sq, domain], index) => {
    const id = `mun-${index + 1}`
    const url = domain ? `https://${domain}/` : ''
    return {
      id,
      institution: `Општина ${mkd}`,
      institutionSq: `Komuna ${sq}`,
      domain,
      kind: 'municipality',
      label: 'official',
      priority: 5,
      url,
      jobsUrl: url,
      adapter: 'auto',
      verified: Boolean(domain),
      builtin: true,
      note: domain ? undefined : 'domain-unverified',
    }
  })
  const skopje: Source = {
    id: 'mun-skopje',
    institution: 'Град Скопје',
    institutionSq: 'Qyteti i Shkupit',
    domain: 'skopje.gov.mk',
    kind: 'municipality',
    label: 'official',
    priority: 5,
    url: 'https://skopje.gov.mk/',
    jobsUrl: 'https://skopje.gov.mk/',
    adapter: 'auto',
    verified: true,
    builtin: true,
  }
  return [
    ...PRIORITY_1,
    ...MINISTRIES.filter((e) => !e.note || e.note !== 'legacy-domain').map((e) => fromEntry(e)),
    ...INSTITUTIONS.map((e) => fromEntry(e)),
    ...COMPANIES.map((e) => fromEntry(e)),
    skopje,
    ...municipalities,
    ...PUBLIC_EDUCATION.map((e) => fromEntry(e)),
  ]
}

export const PRIORITY_INTERVALS: Record<Priority, number> = {
  1: 2.5 * 60_000,
  2: 5 * 60_000,
  3: 10 * 60_000,
  4: 15 * 60_000,
  5: 15 * 60_000,
}

export const PRIORITY_LABELS: Record<Priority, string> = {
  1: 'P1',
  2: 'P2',
  3: 'P3',
  4: 'P4',
  5: 'P5',
}
