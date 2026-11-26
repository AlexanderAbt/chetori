// Kursinhalte: gesprochenes Teheraner Alltagspersisch.
//
// t      Umschrift (das Einzige, was die App anzeigt)
// fa     Persische Schrift in Umgangssprache-Schreibung – NUR für die Sprachausgabe (TTS),
//        wird nie angezeigt. Wenn du hier etwas änderst, wird das Audio neu erzeugt.
// de     Deutsche Bedeutung
// note   kurzer Hinweis
// formal förmliche/schriftsprachliche Variante (Umschrift), fnote = Erklärung dazu
// gap    (Sätze) das Wort, das im Lückentext fehlt
//
// Stimmen: 'f' = weiblich, 'm' = männlich (IDs stehen in tools/voices.json)

export const units = [
  { id: 'u1', title: 'Erste Schritte' },
  { id: 'u2', title: 'Unterwegs im Alltag' },
  { id: 'u3', title: 'Menschen und Zeit' },
];

export const lessons = [
  // ───────────────────────────── Lektion 1
  {
    id: 'l01', unit: 'u1',
    title: 'Salâm!', subtitle: 'Begrüßen und verabschieden',
    intro: 'Du triffst morgens deine Nachbarin im Treppenhaus. Hier lernst du, wie man auf Persisch grüßt und sich verabschiedet.',
    words: [
      { t: 'salâm', fa: 'سلام', de: 'Hallo', note: 'Passt immer – unter Freunden, im Laden, zu Älteren.' },
      { t: 'sobh bekheyr', fa: 'صبح بخیر', de: 'Guten Morgen' },
      { t: 'shab bekheyr', fa: 'شب بخیر', de: 'Gute Nacht', note: 'Sagt man abends beim Verabschieden.' },
      { t: 'khodâfez', fa: 'خدافظ', de: 'Tschüss, auf Wiedersehen', formal: 'khodâ hâfez', fnote: 'Wörtlich „Gott beschütze (dich)“. Gesprochen verschluckt man das „hâ“.' },
      { t: 'felan', fa: 'فعلاً', de: 'Bis dann', note: 'Wörtlich „vorerst“. Locker, unter Freunden und Bekannten.' },
      { t: 'merci', fa: 'مرسی', de: 'Danke', note: 'Ja, aus dem Französischen – das häufigste Danke im Alltag.' },
      { t: 'bebakhshid', fa: 'ببخشید', de: 'Entschuldigung' },
      { t: 'bâshe', fa: 'باشه', de: 'Okay, alles klar', note: 'Das Allzweck-„Okay“: einverstanden, geht klar.' },
    ],
    sentences: [
      { t: 'salâm, sobh bekheyr!', fa: 'سلام، صبح بخیر!', de: 'Hallo, guten Morgen!', gap: 'sobh' },
      { t: 'sobh-e shomâ ham bekheyr.', fa: 'صبح شما هم بخیر.', de: 'Ihnen auch einen guten Morgen.', gap: 'ham', note: 'ham = auch. Das „-e“ verbindet zwei Wörter: sobh-e shomâ = „Ihr Morgen“.' },
      { t: 'bebakhshid, diram shode.', fa: 'ببخشید، دیرم شده.', de: 'Entschuldigung, ich bin spät dran.', gap: 'bebakhshid', note: 'Wörtlich: „Es ist mir spät geworden.“' },
      { t: 'bâshe, khodâfez!', fa: 'باشه، خدافظ!', de: 'Okay, tschüss!', gap: 'khodâfez' },
      { t: 'merci, felan!', fa: 'مرسی، فعلاً!', de: 'Danke, bis dann!', gap: 'felan' },
    ],
    tips: [
      { after: 'words', title: 'Tschüss auf Persisch', text: '„khodâfez“ ist die gesprochene Kurzform von „khodâ hâfez“. Unter Freunden reicht oft ein „felan!“ – oder sogar ein englisches „bây!“.' },
      { after: 2, title: 'Du oder Sie?', text: 'Persisch hat wie Deutsch zwei Formen: „to“ (du) und „shomâ“ (Sie bzw. ihr). Nachbarn, Ältere und Fremde sprichst du mit „shomâ“ an.' },
    ],
    dialog: {
      title: 'Im Treppenhaus', voices: { A: 'f', B: 'm' }, names: { A: 'Nachbarin', B: 'Du' }, learner: 'B',
      lines: [
        { s: 'A', t: 'salâm, sobh bekheyr!', fa: 'سلام، صبح بخیر!', de: 'Hallo, guten Morgen!' },
        { s: 'B', t: 'salâm! sobh-e shomâ ham bekheyr.', fa: 'سلام! صبح شما هم بخیر.', de: 'Hallo! Ihnen auch einen guten Morgen.' },
        { s: 'A', t: 'bebakhshid, diram shode.', fa: 'ببخشید، دیرم شده.', de: 'Entschuldigung, ich bin spät dran.' },
        { s: 'B', t: 'bâshe! khodâfez.', fa: 'باشه! خدافظ.', de: 'Okay! Tschüss.' },
        { s: 'A', t: 'merci, felan!', fa: 'مرسی، فعلاً!', de: 'Danke, bis dann!' },
      ],
    },
  },

  // ───────────────────────────── Lektion 2
  {
    id: 'l02', unit: 'u1',
    title: 'Chetori?', subtitle: 'Wie geht’s?',
    intro: 'Du triffst deine Freundin Sârâ auf der Straße. Ihr fragt euch gegenseitig, wie es geht.',
    words: [
      { t: 'chetori?', fa: 'چطوری؟', de: 'Wie geht’s dir?', note: 'Wörtlich: „Wie bist du?“', formal: 'hâl-e shomâ chetor ast?', fnote: 'So steht es im Lehrbuch – gesprochen klingt das sehr steif.' },
      { t: 'khubam', fa: 'خوبم', de: 'Mir geht’s gut', note: 'khub = gut, -am = ich bin.' },
      { t: 'khubi?', fa: 'خوبی؟', de: 'Geht’s dir gut?' },
      { t: 'man', fa: 'من', de: 'ich' },
      { t: 'to', fa: 'تو', de: 'du' },
      { t: 'bad nistam', fa: 'بد نیستم', de: 'Nicht schlecht', note: 'Wörtlich: „Ich bin nicht schlecht.“' },
      { t: 'âli', fa: 'عالی', de: 'super, toll' },
      { t: 'mamnun', fa: 'ممنون', de: 'danke', note: 'Etwas wärmer als „merci“. Beides hörst du ständig.' },
    ],
    sentences: [
      { t: 'salâm Sârâ, chetori?', fa: 'سلام سارا، چطوری؟', de: 'Hallo Sârâ, wie geht’s dir?', gap: 'chetori' },
      { t: 'merci, khubam. to chetori?', fa: 'مرسی، خوبم. تو چطوری؟', de: 'Danke, gut. Und dir?', gap: 'khubam', note: 'Wörtlich: „Danke, ich bin gut. Wie bist du?“' },
      { t: 'manam khubam, mamnun.', fa: 'منم خوبم، ممنون.', de: 'Mir geht’s auch gut, danke.', gap: 'mamnun', note: 'manam = man + ham (ich auch). Beim Sprechen verschmelzen die Wörter.' },
      { t: 'merci, âliyam!', fa: 'مرسی، عالی‌ام!', de: 'Danke, mir geht’s super!', gap: 'âliyam' },
      { t: 'shomâ chetorin?', fa: 'شما چطورین؟', de: 'Wie geht es Ihnen?', gap: 'shomâ', note: '-in ist die höfliche Endung (Sie/ihr).', formal: 'shomâ chetor hastid?' },
      { t: 'khob, man bâyad beram.', fa: 'خب، من باید برم.', de: 'Also, ich muss los.', gap: 'bâyad', note: 'khob = also, na gut. beram = (dass) ich gehe.', formal: 'man bâyad beravam' },
    ],
    tips: [
      { after: 2, title: 'Die Person steckt im Ende', text: 'Persisch hängt die Person hinten an: khub-am (ich bin gut), khub-i? (bist du gut?), khub-in? (sind Sie gut?). Das Wort für „sein“ verschwindet dabei fast ganz.' },
      { after: 6, title: 'Gesprochen ist kürzer', text: 'Gesprochenes Persisch kürzt kräftig: aus „beravam“ wird „beram“, aus „hastid“ wird „-in“. Diese App bringt dir nur die gesprochene Form bei – damit klingst du wie ein Mensch und nicht wie ein Lehrbuch.' },
    ],
    dialog: {
      title: 'Auf der Straße', voices: { A: 'm', B: 'f' }, names: { A: 'Du (Rezâ)', B: 'Sârâ' }, learner: 'A',
      lines: [
        { s: 'A', t: 'salâm Sârâ, chetori?', fa: 'سلام سارا، چطوری؟', de: 'Hallo Sârâ, wie geht’s dir?' },
        { s: 'B', t: 'salâm Rezâ! merci, khubam. to chetori?', fa: 'سلام رضا! مرسی، خوبم. تو چطوری؟', de: 'Hallo Rezâ! Danke, gut. Und dir?' },
        { s: 'A', t: 'manam khubam, mamnun.', fa: 'منم خوبم، ممنون.', de: 'Mir geht’s auch gut, danke.' },
        { s: 'B', t: 'âli! khob, man bâyad beram.', fa: 'عالی! خب، من باید برم.', de: 'Super! Also, ich muss los.' },
        { s: 'A', t: 'bâshe. felan khodâfez!', fa: 'باشه. فعلاً خدافظ!', de: 'Okay. Tschüss, bis dann!' },
        { s: 'B', t: 'khodâfez!', fa: 'خدافظ!', de: 'Tschüss!' },
      ],
    },
  },

  // ───────────────────────────── Lektion 3
  {
    id: 'l03', unit: 'u1',
    title: 'Esmet chiye?', subtitle: 'Sich vorstellen',
    intro: 'Auf einer Party lernst du Shirin kennen. Ihr stellt euch vor.',
    words: [
      { t: 'esm', fa: 'اسم', de: 'Name' },
      { t: 'esmam', fa: 'اسمم', de: 'mein Name' },
      { t: 'esmet chiye?', fa: 'اسمت چیه؟', de: 'Wie heißt du?', formal: 'esm-e shomâ chist?', fnote: 'Schriftsprache. Gesprochen und höflich sagt man „esmetun chiye?“.' },
      { t: 'chi', fa: 'چی', de: 'was', formal: 'che', fnote: 'Gesprochen wird aus „che“ meist „chi“, aus „chist“ (was ist) „chiye“.' },
      { t: 'khoshbakhtam', fa: 'خوشبختم', de: 'Freut mich', note: 'Wörtlich: „Ich bin glücklich.“' },
      { t: 'manam hamintor', fa: 'منم همین‌طور', de: 'Ich auch / Gleichfalls' },
      { t: 'dust', fa: 'دوست', de: 'Freund, Freundin', note: 'Persisch unterscheidet nicht zwischen Freund und Freundin.' },
      { t: 'in', fa: 'این', de: 'das, dies' },
    ],
    sentences: [
      { t: 'salâm, esmam Shirin-e.', fa: 'سلام، اسمم شیرینه.', de: 'Hallo, ich heiße Shirin.', gap: 'esmam', note: '„-e“ heißt hier „ist“: esmam Shirin-e = mein Name ist Shirin.', formal: 'esm-e man Shirin ast.' },
      { t: 'esmetun chiye?', fa: 'اسمتون چیه؟', de: 'Wie heißen Sie?', gap: 'chiye', note: '-etun = Ihr (höflich).', formal: 'esmetân', fnote: 'Aus dem geschriebenen „-etân“ wird gesprochen „-etun“.' },
      { t: 'khoshbakhtam, Jonas!', fa: 'خوشبختم یوناس!', de: 'Freut mich, Jonas!', gap: 'khoshbakhtam' },
      { t: 'manam hamintor.', fa: 'منم همین‌طور.', de: 'Mich auch. / Gleichfalls.', gap: 'hamintor' },
      { t: 'in dustam Thomas-e.', fa: 'این دوستم توماسه.', de: 'Das ist mein Freund Thomas.', gap: 'dustam', note: 'dust-am = mein Freund.' },
      { t: 'esm-e dustet chiye?', fa: 'اسم دوستت چیه؟', de: 'Wie heißt dein Freund?', gap: 'dustet', note: 'dust-et = dein Freund.' },
    ],
    tips: [
      { after: 2, title: 'Mein, dein, Ihr', text: 'Besitz hängt man hinten an: esm-am (mein Name), esm-et (dein Name), esm-etun (Ihr Name). Ein eigenes Wort für „mein“ brauchst du nicht.' },
      { after: 4, title: 'Aus „ân“ wird „un“', text: 'Im Teheraner Persisch wird „ân“ oft zu „un“: Tehrân → Tehrun, nân (Brot) → nun, -etân → -etun. Das wirst du ständig hören.' },
    ],
    dialog: {
      title: 'Auf der Party', voices: { A: 'f', B: 'm' }, names: { A: 'Shirin', B: 'Du (Jonas)' }, learner: 'B',
      lines: [
        { s: 'A', t: 'salâm, esmam Shirin-e. esmet chiye?', fa: 'سلام، اسمم شیرینه. اسمت چیه؟', de: 'Hallo, ich heiße Shirin. Wie heißt du?' },
        { s: 'B', t: 'salâm! esmam Jonas-e.', fa: 'سلام! اسمم یوناسه.', de: 'Hallo! Ich heiße Jonas.' },
        { s: 'A', t: 'khoshbakhtam, Jonas!', fa: 'خوشبختم یوناس!', de: 'Freut mich, Jonas!' },
        { s: 'B', t: 'manam hamintor. in dustam Thomas-e.', fa: 'منم همین‌طور. این دوستم توماسه.', de: 'Mich auch. Das ist mein Freund Thomas.' },
        { s: 'A', t: 'salâm Thomas, khoshbakhtam!', fa: 'سلام توماس، خوشبختم!', de: 'Hallo Thomas, freut mich!' },
      ],
    },
  },

  // ───────────────────────────── Lektion 4
  {
    id: 'l04', unit: 'u1',
    title: 'Ahl-e kojâyi?', subtitle: 'Herkunft und Sprachen',
    intro: 'Shirin will wissen, woher du kommst – und staunt, dass du Persisch lernst.',
    words: [
      { t: 'kojâ', fa: 'کجا', de: 'wo' },
      { t: 'ahl-e kojâyi?', fa: 'اهل کجایی؟', de: 'Woher kommst du?', note: 'Wörtlich: „Von wo stammst du?“' },
      { t: 'Âlmân', fa: 'آلمان', de: 'Deutschland' },
      { t: 'Âlmâni', fa: 'آلمانی', de: 'deutsch, Deutsche(r)' },
      { t: 'fârsi', fa: 'فارسی', de: 'Persisch' },
      { t: 'ye kam', fa: 'یه کم', de: 'ein bisschen', formal: 'yek kam', fnote: 'Gesprochen fällt das k von „yek“ (ein) weg.' },
      { t: 'balad', fa: 'بلد', de: 'können, sich auskennen', note: '„fârsi baladi?“ = Kannst du Persisch?' },
      { t: 'kheyli', fa: 'خیلی', de: 'sehr, viel', note: 'Eins der häufigsten Wörter überhaupt.' },
    ],
    sentences: [
      { t: 'man Âlmâniyam.', fa: 'من آلمانی‌ام.', de: 'Ich bin Deutsche(r).', gap: 'Âlmâniyam' },
      { t: 'tu Berlin zendegi mikonam.', fa: 'تو برلین زندگی می‌کنم.', de: 'Ich wohne in Berlin.', gap: 'tu', note: 'zendegi mikonam = ich lebe, wohne.', formal: 'dar Berlin zendegi mikonam.', fnote: '„dar“ (in) steht nur in Texten. Gesprochen sagt man „tu“.' },
      { t: 'fârsi baladi?', fa: 'فارسی بلدی؟', de: 'Kannst du Persisch?', gap: 'baladi' },
      { t: 'ye kam fârsi baladam.', fa: 'یه کم فارسی بلدم.', de: 'Ich kann ein bisschen Persisch.', gap: 'kam' },
      { t: 'dâram fârsi yâd migiram.', fa: 'دارم فارسی یاد می‌گیرم.', de: 'Ich lerne gerade Persisch.', gap: 'dâram', note: 'dâram … = ich bin gerade dabei. Wie das englische „I am learning“.' },
      { t: 'kheyli khub harf mizani!', fa: 'خیلی خوب حرف می‌زنی!', de: 'Du sprichst sehr gut!', gap: 'kheyli', note: 'harf zadan = sprechen; harf mizani = du sprichst.' },
    ],
    tips: [
      { after: 2, title: '„tu“ oder „to“?', text: 'Achtung, Verwechslungsgefahr: „tu“ mit langem u heißt „in“, „to“ mit kurzem o heißt „du“. tu Tehrun = in Teheran.' },
      { after: 6, title: 'Lob annehmen', text: 'Iraner loben Ausländer, die Persisch sprechen, sehr gern. Die klassische Antwort: „lotf dâri“ – das ist nett von dir (wörtlich: „du hast Güte“).' },
    ],
    dialog: {
      title: 'Im Café', voices: { A: 'f', B: 'm' }, names: { A: 'Shirin', B: 'Du' }, learner: 'B',
      lines: [
        { s: 'A', t: 'ahl-e kojâyi?', fa: 'اهل کجایی؟', de: 'Woher kommst du?' },
        { s: 'B', t: 'man Âlmâniyam. tu Berlin zendegi mikonam.', fa: 'من آلمانی‌ام. تو برلین زندگی می‌کنم.', de: 'Ich bin Deutscher. Ich wohne in Berlin.' },
        { s: 'A', t: 'che jâleb! fârsi baladi?', fa: 'چه جالب! فارسی بلدی؟', de: 'Wie interessant! Kannst du Persisch?' },
        { s: 'B', t: 'ye kam. dâram yâd migiram.', fa: 'یه کم. دارم یاد می‌گیرم.', de: 'Ein bisschen. Ich lerne es gerade.' },
        { s: 'A', t: 'âfarin! kheyli khub harf mizani.', fa: 'آفرین! خیلی خوب حرف می‌زنی.', de: 'Bravo! Du sprichst sehr gut.' },
        { s: 'B', t: 'merci, lotf dâri.', fa: 'مرسی، لطف داری.', de: 'Danke, das ist nett von dir.' },
      ],
    },
  },

  // ───────────────────────────── Lektion 5
  {
    id: 'l05', unit: 'u1',
    title: 'Dastet dard nakone', subtitle: 'Danke, bitte und Ta’ârof',
    intro: 'Du bist bei Freunden zu Besuch. Gastfreundschaft ist in Iran heilig – und hat ihre eigenen Spielregeln.',
    words: [
      { t: 'lotfan', fa: 'لطفاً', de: 'bitte (wenn du um etwas bittest)' },
      { t: 'khâhesh mikonam', fa: 'خواهش می‌کنم', de: 'Gern geschehen / Bitte sehr', note: 'Antwort auf „Danke“ – oder ein dringendes „Ich bitte dich!“.' },
      { t: 'kheyli mamnun', fa: 'خیلی ممنون', de: 'Vielen Dank' },
      { t: 'befarmâ', fa: 'بفرما', de: 'Bitte schön (beim Anbieten)', note: 'Damit bietet man etwas an, bittet herein oder lässt jemandem den Vortritt. Höflich: befarmâyin.' },
      { t: 'dastet dard nakone', fa: 'دستت درد نکنه', de: 'Danke (für deine Mühe)', note: 'Wörtlich: „Deine Hand soll nicht schmerzen.“ Höflich: dastetun dard nakone.' },
      { t: 'ghâbel nadâre', fa: 'قابل نداره', de: 'Nicht der Rede wert', note: 'Wörtlich: „Es ist (deiner) nicht würdig.“' },
      { t: 'nush-e jân', fa: 'نوش جان', de: 'Guten Appetit / Lass es dir schmecken' },
      { t: 'ta’ârof', fa: 'تعارف', de: 'Höflichkeitsritual, Floskel', note: 'Der Apostroph steht für einen kurzen Stopp in der Stimme.' },
    ],
    sentences: [
      { t: 'befarmâ, chây!', fa: 'بفرما، چای!', de: 'Bitte, nimm dir Tee!', gap: 'befarmâ', note: 'chây = Tee' },
      { t: 'merci, dastet dard nakone.', fa: 'مرسی، دستت درد نکنه.', de: 'Danke, das ist lieb von dir.', gap: 'dastet' },
      { t: 'khâhesh mikonam, ghâbel nadâre.', fa: 'خواهش می‌کنم، قابل نداره.', de: 'Gern geschehen, nicht der Rede wert.', gap: 'ghâbel' },
      { t: 'ta’ârof nakon!', fa: 'تعارف نکن!', de: 'Zier dich nicht!', gap: 'ta’ârof', note: 'Das sagen Gastgeber, wenn du höflich ablehnst.' },
      { t: 'ye kam âb, lotfan.', fa: 'یه کم آب لطفاً.', de: 'Ein bisschen Wasser, bitte.', gap: 'lotfan', note: 'âb = Wasser' },
      { t: 'kheyli khoshmazast!', fa: 'خیلی خوشمزه‌ست!', de: 'Das ist sehr lecker!', gap: 'khoshmazast', note: 'khoshmaze = lecker', formal: 'kheyli khoshmaze ast.' },
    ],
    tips: [
      { after: 'words', title: 'Ta’ârof', text: 'Ta’ârof ist das iranische Höflichkeitsspiel: anbieten, ablehnen, nochmal anbieten. Wird dir etwas angeboten, ist ein erstes „na, merci“ normal – beim zweiten oder dritten Mal greifst du zu.' },
      { after: 3, title: '„ghâbel nadâre“ im Laden', text: 'Sagt ein Verkäufer oder Taxifahrer „ghâbel nadâre“, ist das reine Höflichkeit. Du bezahlst trotzdem – am besten mit einem freundlichen „khâhesh mikonam“.' },
    ],
    dialog: {
      title: 'Zu Besuch', voices: { A: 'f', B: 'm' }, names: { A: 'Gastgeberin', B: 'Du' }, learner: 'B',
      lines: [
        { s: 'A', t: 'befarmâ, chây!', fa: 'بفرما، چای!', de: 'Bitte, nimm dir Tee!' },
        { s: 'B', t: 'merci, dastet dard nakone.', fa: 'مرسی، دستت درد نکنه.', de: 'Danke, das ist lieb von dir.' },
        { s: 'A', t: 'khâhesh mikonam. shirini ham befarmâ!', fa: 'خواهش می‌کنم. شیرینی هم بفرما!', de: 'Gern. Nimm dir auch Gebäck!' },
        { s: 'B', t: 'na, merci.', fa: 'نه، مرسی.', de: 'Nein, danke.' },
        { s: 'A', t: 'ta’ârof nakon!', fa: 'تعارف نکن!', de: 'Zier dich nicht!' },
        { s: 'B', t: 'bâshe, mamnun. kheyli khoshmazast!', fa: 'باشه، ممنون. خیلی خوشمزه‌ست!', de: 'Okay, danke. Das ist sehr lecker!' },
        { s: 'A', t: 'nush-e jân!', fa: 'نوش جان!', de: 'Lass es dir schmecken!' },
      ],
    },
  },

  // ───────────────────────────── Lektion 6
  {
    id: 'l06', unit: 'u2',
    title: 'Ye chây mikhâm', subtitle: 'Im Teehaus bestellen',
    intro: 'Du sitzt in einem Teehaus in Teheran und bestellst etwas zu trinken.',
    words: [
      { t: 'chây', fa: 'چای', de: 'Tee' },
      { t: 'ghahve', fa: 'قهوه', de: 'Kaffee' },
      { t: 'âb', fa: 'آب', de: 'Wasser' },
      { t: 'mikhâm', fa: 'می‌خوام', de: 'ich möchte', formal: 'mikhâham', fnote: 'Gesprochen fällt das „ha“ weg.' },
      { t: 'dârin?', fa: 'دارین؟', de: 'Haben Sie …?', formal: 'dârid?', fnote: 'Die höfliche Endung „-id“ wird gesprochen zu „-in“.' },
      { t: 'chashm', fa: 'چشم', de: 'Gerne, wird gemacht', note: 'Wörtlich „Auge“ – gemeint ist „auf meinen Augen“.' },
      { t: 'dige', fa: 'دیگه', de: 'noch, sonst', note: 'dige chi? = Sonst noch was?', formal: 'digar' },
      { t: 'hesâb', fa: 'حساب', de: 'Rechnung' },
      { t: 'âghâ', fa: 'آقا', de: 'Herr (Anrede)', note: 'So sprichst du Kellner, Verkäufer und Fahrer an. Bei Frauen: khânum.' },
    ],
    sentences: [
      { t: 'ye chây mikhâm, lotfan.', fa: 'یه چای می‌خوام، لطفاً.', de: 'Ich möchte einen Tee, bitte.', gap: 'mikhâm' },
      { t: 'ghahve dârin?', fa: 'قهوه دارین؟', de: 'Haben Sie Kaffee?', gap: 'dârin' },
      { t: 'bâ shir, bi shekar.', fa: 'با شیر، بی شکر.', de: 'Mit Milch, ohne Zucker.', gap: 'bi', note: 'bâ = mit, bi = ohne' },
      { t: 'ye âb ham, lotfan.', fa: 'یه آب هم، لطفاً.', de: 'Und ein Wasser, bitte.', gap: 'âb' },
      { t: 'âghâ, bebakhshid!', fa: 'آقا، ببخشید!', de: 'Entschuldigung! (zum Kellner)', gap: 'âghâ' },
      { t: 'hesâb chand mishe?', fa: 'حساب چند می‌شه؟', de: 'Was macht die Rechnung?', gap: 'hesâb', note: 'Wörtlich: „Wie viel wird die Rechnung?“', formal: 'hesâb chand mishavad?' },
    ],
    tips: [
      { after: 'words', title: '„chashm“ – auf meinen Augen', text: 'Bittest du jemanden um etwas, hörst du oft „chashm!“: sehr gern, mach ich. Du kannst es selbst sagen, wenn dich jemand um etwas bittet.' },
      { after: 4, title: '„ye“ = ein', text: '„ye“ ist das gesprochene „yek“ (eins) und funktioniert wie „ein“: ye chây = ein Tee, ye âb = ein Wasser.' },
    ],
    dialog: {
      title: 'Im Teehaus', voices: { A: 'm', B: 'f' }, names: { A: 'Kellner', B: 'Du' }, learner: 'B',
      lines: [
        { s: 'A', t: 'salâm, befarmâyin!', fa: 'سلام، بفرمایین!', de: 'Hallo, was darf es sein?' },
        { s: 'B', t: 'salâm. ye chây mikhâm, lotfan.', fa: 'سلام. یه چای می‌خوام، لطفاً.', de: 'Hallo. Ich möchte einen Tee, bitte.' },
        { s: 'A', t: 'chashm. dige chi?', fa: 'چشم. دیگه چی؟', de: 'Gern. Sonst noch etwas?' },
        { s: 'B', t: 'ye âb ham, lotfan.', fa: 'یه آب هم، لطفاً.', de: 'Und ein Wasser, bitte.' },
        { s: 'A', t: 'chashm, alân miyâram.', fa: 'چشم، الان میارم.', de: 'Gern, ich bringe es sofort.' },
        { s: 'B', t: 'âghâ, bebakhshid, hesâb chand mishe?', fa: 'آقا، ببخشید، حساب چند می‌شه؟', de: 'Entschuldigung, was macht die Rechnung?' },
        { s: 'A', t: 'ghâbel nadâre.', fa: 'قابل نداره.', de: 'Nicht der Rede wert.' },
        { s: 'B', t: 'merci, khâhesh mikonam. befarmâyin.', fa: 'مرسی، خواهش می‌کنم. بفرمایین.', de: 'Danke, ich bitte Sie. Hier, bitte.' },
      ],
    },
  },

  // ───────────────────────────── Lektion 7
  {
    id: 'l07', unit: 'u2',
    title: 'Chand tâ?', subtitle: 'Zahlen von 1 bis 10',
    intro: 'In der Bäckerei kaufst du frisches Brot. Dafür brauchst du die Zahlen von eins bis zehn.',
    words: [
      { t: 'yek', fa: 'یک', de: 'eins', note: 'Vor einem Nomen meist nur „ye“: ye chây.' },
      { t: 'do', fa: 'دو', de: 'zwei' },
      { t: 'se', fa: 'سه', de: 'drei' },
      { t: 'châr', fa: 'چار', de: 'vier', formal: 'chahâr', fnote: 'Gesprochen fast immer „châr“.' },
      { t: 'panj', fa: 'پنج', de: 'fünf' },
      { t: 'shish', fa: 'شیش', de: 'sechs', formal: 'shesh', fnote: 'Gesprochen meist „shish“.' },
      { t: 'haft', fa: 'هفت', de: 'sieben' },
      { t: 'hasht', fa: 'هشت', de: 'acht' },
      { t: 'noh', fa: 'نُه', de: 'neun' },
      { t: 'dah', fa: 'دَه', de: 'zehn' },
      { t: 'chand?', fa: 'چند؟', de: 'wie viel? wie viele?' },
      { t: 'nun', fa: 'نون', de: 'Brot', formal: 'nân' },
    ],
    sentences: [
      { t: 'chand tâ?', fa: 'چند تا؟', de: 'Wie viele (Stück)?', gap: 'chand', note: 'tâ = Stück' },
      { t: 'se tâ nun mikhâm.', fa: 'سه تا نون می‌خوام.', de: 'Ich möchte drei Brote.', gap: 'nun' },
      { t: 'do tâ chây, lotfan.', fa: 'دو تا چای، لطفاً.', de: 'Zwei Tee, bitte.', gap: 'do' },
      { t: 'hamin. chande?', fa: 'همین. چنده؟', de: 'Das war’s. Wie viel macht das?', gap: 'chande', note: 'hamin = genau das. chand-e? = wie viel ist (es)?' },
      { t: 'chand sâlete?', fa: 'چند سالته؟', de: 'Wie alt bist du?', gap: 'sâlete', note: 'Wörtlich: „Wie viele Jahre sind deine?“' },
      { t: 'panj tâ bedin, lotfan.', fa: 'پنج تا بدین، لطفاً.', de: 'Geben Sie mir bitte fünf (Stück).', gap: 'panj', note: 'bedin = geben Sie' },
    ],
    tips: [
      { after: 'words', title: 'Zahlen im Alltag', text: 'Zwei Zahlen klingen im Alltag anders als im Buch: „chahâr“ wird zu „châr“, „shesh“ zu „shish“.' },
      { after: 2, title: '„tâ“ – das Zählwort', text: 'Beim Zählen setzt man „tâ“ zwischen Zahl und Ding: do tâ chây, se tâ nun. Das Ding bleibt dabei in der Einzahl – wörtlich „drei Stück Brot“.' },
    ],
    dialog: {
      title: 'In der Bäckerei', voices: { A: 'm', B: 'f' }, names: { A: 'Bäcker', B: 'Du' }, learner: 'B',
      lines: [
        { s: 'A', t: 'salâm, befarmâ!', fa: 'سلام، بفرما!', de: 'Hallo, bitte schön!' },
        { s: 'B', t: 'salâm. se tâ nun mikhâm, lotfan.', fa: 'سلام. سه تا نون می‌خوام، لطفاً.', de: 'Hallo. Ich möchte drei Brote, bitte.' },
        { s: 'A', t: 'se tâ? chashm. dige chi?', fa: 'سه تا؟ چشم. دیگه چی؟', de: 'Drei? Gern. Sonst noch was?' },
        { s: 'B', t: 'hamin. chande?', fa: 'همین. چنده؟', de: 'Das war’s. Wie viel macht das?' },
        { s: 'A', t: 'noh hezâr toman.', fa: 'نُه هزار تومن.', de: 'Neuntausend Toman.' },
        { s: 'B', t: 'befarmâyin.', fa: 'بفرمایین.', de: 'Hier, bitte.' },
        { s: 'A', t: 'merci, nush-e jân!', fa: 'مرسی، نوش جان!', de: 'Danke, lass es dir schmecken!' },
      ],
    },
  },

  // ───────────────────────────── Lektion 8
  {
    id: 'l08', unit: 'u2',
    title: 'In chande?', subtitle: 'Einkaufen auf dem Basar',
    intro: 'Auf dem Basar gefällt dir ein Tuch. Der Preis ist Verhandlungssache.',
    words: [
      { t: 'un', fa: 'اون', de: 'das da, jenes', formal: 'ân' },
      { t: 'chande?', fa: 'چنده؟', de: 'Was kostet es? / Wie viel ist es?' },
      { t: 'gerun', fa: 'گرون', de: 'teuer', formal: 'gerân' },
      { t: 'arzun', fa: 'ارزون', de: 'billig', formal: 'arzân' },
      { t: 'takhfif', fa: 'تخفیف', de: 'Rabatt' },
      { t: 'hezâr', fa: 'هزار', de: 'tausend' },
      { t: 'toman', fa: 'تومن', de: 'Toman (Währung)', note: 'Preise nennt man in Toman. 1 Toman = 10 Rial.', formal: 'tomân' },
      { t: 'faghat', fa: 'فقط', de: 'nur' },
    ],
    sentences: [
      { t: 'in chande?', fa: 'این چنده؟', de: 'Was kostet das?', gap: 'in' },
      { t: 'kheyli gerune!', fa: 'خیلی گرونه!', de: 'Das ist sehr teuer!', gap: 'gerune', formal: 'kheyli gerân ast!' },
      { t: 'ye kam takhfif midin?', fa: 'یه کم تخفیف می‌دین؟', de: 'Geben Sie ein bisschen Rabatt?', gap: 'takhfif', formal: 'midahid' },
      { t: 'arzuntar nadârin?', fa: 'ارزون‌تر ندارین؟', de: 'Haben Sie nichts Billigeres?', gap: 'arzuntar', note: '-tar = -er: arzun-tar = billiger. na- verneint: nadârin = haben Sie nicht.' },
      { t: 'faghat negâ mikonam, merci.', fa: 'فقط نگا می‌کنم، مرسی.', de: 'Ich schaue nur, danke.', gap: 'faghat', formal: 'negâh', fnote: 'Das h am Ende von „negâh“ (Blick) verschwindet beim Sprechen.' },
      { t: 'un yeki chande?', fa: 'اون یکی چنده؟', de: 'Und was kostet das andere da?', gap: 'un', note: 'un yeki = „jenes eine“, das andere.' },
    ],
    tips: [
      { after: 2, title: 'Das gesprochene „ist“', text: '„-e“ am Wortende heißt „ist“: gerun-e = (es) ist teuer, chand-e? = wie viel ist (es)? Im Buch stünde „ast“.' },
      { after: 6, title: 'Tausender weglassen', text: 'Weil Preise in Iran sehr hoch sind, lassen viele das „hezâr“ einfach weg: „sisad toman“ kann dann 300.000 Toman heißen. Wenn du unsicher bist, frag nach: „hezâr toman?“' },
    ],
    dialog: {
      title: 'Auf dem Basar', voices: { A: 'm', B: 'f' }, names: { A: 'Händler', B: 'Du' }, learner: 'B',
      lines: [
        { s: 'A', t: 'befarmâyin, khânum!', fa: 'بفرمایین، خانم!', de: 'Bitte schön, die Dame!' },
        { s: 'B', t: 'salâm. in chande?', fa: 'سلام. این چنده؟', de: 'Hallo. Was kostet das?' },
        { s: 'A', t: 'sisad hezâr toman.', fa: 'سیصد هزار تومن.', de: '300.000 Toman.' },
        { s: 'B', t: 'vây, kheyli gerune! ye kam takhfif midin?', fa: 'وای، خیلی گرونه! یه کم تخفیف می‌دین؟', de: 'Oh, das ist sehr teuer! Geben Sie ein bisschen Rabatt?' },
        { s: 'A', t: 'bâshe, barâ shomâ devist.', fa: 'باشه، برا شما دویست.', de: 'Okay, für Sie 200.' },
        { s: 'B', t: 'merci, mikhâmesh.', fa: 'مرسی، می‌خوامش.', de: 'Danke, ich nehme es.', note: 'mikhâm-esh = ich will es.' },
        { s: 'A', t: 'mobârak bâshe!', fa: 'مبارک باشه!', de: 'Viel Freude damit!', note: 'Wörtlich „Es sei gesegnet“ – das sagt man, wenn jemand etwas Neues gekauft hat.' },
      ],
    },
  },

  // ───────────────────────────── Lektion 9
  {
    id: 'l09', unit: 'u2',
    title: 'Metro kojâst?', subtitle: 'Nach dem Weg fragen',
    intro: 'Du suchst die U-Bahn. Eine Passantin hilft dir weiter.',
    words: [
      { t: 'kojâst?', fa: 'کجاست؟', de: 'Wo ist …?', note: 'kojâ (wo) + st (ist)' },
      { t: 'injâ', fa: 'اینجا', de: 'hier' },
      { t: 'unjâ', fa: 'اونجا', de: 'dort', formal: 'ânjâ' },
      { t: 'mostaghim', fa: 'مستقیم', de: 'geradeaus' },
      { t: 'dast-e râst', fa: 'دست راست', de: 'rechts', note: 'Wörtlich: „rechte Hand“' },
      { t: 'dast-e chap', fa: 'دست چپ', de: 'links' },
      { t: 'nazdik', fa: 'نزدیک', de: 'nah' },
      { t: 'dur', fa: 'دور', de: 'weit' },
      { t: 'khiyâbun', fa: 'خیابون', de: 'Straße', formal: 'khiyâbân' },
    ],
    sentences: [
      { t: 'bebakhshid, metro kojâst?', fa: 'ببخشید، مترو کجاست؟', de: 'Entschuldigung, wo ist die U-Bahn?', gap: 'kojâst' },
      { t: 'mostaghim berin, ba’d dast-e râst.', fa: 'مستقیم برین، بعد دست راست.', de: 'Gehen Sie geradeaus, dann rechts.', gap: 'mostaghim', note: 'berin = gehen Sie. ba’d = dann, danach.', formal: 'beravid' },
      { t: 'kheyli dure?', fa: 'خیلی دوره؟', de: 'Ist es sehr weit?', gap: 'dure' },
      { t: 'na, nazdike.', fa: 'نه، نزدیکه.', de: 'Nein, es ist nah.', gap: 'nazdike', note: 'na = nein' },
      { t: 'tu hamin khiyâbune.', fa: 'تو همین خیابونه.', de: 'Es ist in dieser Straße.', gap: 'khiyâbune', note: 'hamin = genau dieser' },
      { t: 'panj daghighe piyâde.', fa: 'پنج دقیقه پیاده.', de: 'Fünf Minuten zu Fuß.', gap: 'piyâde', note: 'daghighe = Minute, piyâde = zu Fuß' },
    ],
    tips: [
      { after: 2, title: 'Höfliche Aufforderungen', text: 'Aufforderungen beginnen meist mit „be-“: berin (gehen Sie), bedin (geben Sie), befarmâyin (bitte schön). Mit „-in“ am Ende ist es höflich; ohne Endung (boro, bede) duzt man.' },
      { after: 6, title: 'Ein herzliches Danke', text: 'Unter Iranern hörst du oft „ghorbunet beram“ – wörtlich „ich will mich für dich opfern“. Klingt dramatisch, heißt aber einfach „tausend Dank, du Lieber“.' },
    ],
    dialog: {
      title: 'Auf der Straße', voices: { A: 'f', B: 'm' }, names: { A: 'Passantin', B: 'Du' }, learner: 'B',
      lines: [
        { s: 'B', t: 'bebakhshid khânum, metro kojâst?', fa: 'ببخشید خانم، مترو کجاست؟', de: 'Entschuldigung, wo ist die U-Bahn?' },
        { s: 'A', t: 'metro? mostaghim berin, ba’d dast-e chap.', fa: 'مترو؟ مستقیم برین، بعد دست چپ.', de: 'Die U-Bahn? Gehen Sie geradeaus, dann links.' },
        { s: 'B', t: 'kheyli dure?', fa: 'خیلی دوره؟', de: 'Ist es sehr weit?' },
        { s: 'A', t: 'na, nazdike. panj daghighe piyâde.', fa: 'نه، نزدیکه. پنج دقیقه پیاده.', de: 'Nein, es ist nah. Fünf Minuten zu Fuß.' },
        { s: 'B', t: 'kheyli mamnun!', fa: 'خیلی ممنون!', de: 'Vielen Dank!' },
        { s: 'A', t: 'khâhesh mikonam.', fa: 'خواهش می‌کنم.', de: 'Gern geschehen.' },
      ],
    },
  },

  // ───────────────────────────── Lektion 10
  {
    id: 'l10', unit: 'u2',
    title: 'Injâ vâysin!', subtitle: 'Taxi fahren',
    intro: 'Du nimmst ein Taxi zum Azadi-Platz und sagst dem Fahrer, wo er halten soll.',
    words: [
      { t: 'meydun', fa: 'میدون', de: 'Platz', formal: 'meydân' },
      { t: 'mirin?', fa: 'می‌رین؟', de: 'Fahren Sie (dorthin)?', formal: 'miravid?' },
      { t: 'berim', fa: 'بریم', de: 'Lass uns fahren / gehen', formal: 'beravim' },
      { t: 'ajale dâram', fa: 'عجله دارم', de: 'Ich hab’s eilig' },
      { t: 'yavâsh', fa: 'یواش', de: 'langsam' },
      { t: 'vâysin', fa: 'وایسین', de: 'Halten Sie an', formal: 'bâyestid', fnote: 'Im Buch „bâyestid“ oder „tavaghof konid“ – im Taxi sagt das niemand.' },
      { t: 'piyâde misham', fa: 'پیاده می‌شم', de: 'Ich steige aus', formal: 'piyâde mishavam' },
      { t: 'kerâye', fa: 'کرایه', de: 'Fahrpreis' },
    ],
    sentences: [
      { t: 'meydun-e Âzâdi mirin?', fa: 'میدون آزادی می‌رین؟', de: 'Fahren Sie zum Azadi-Platz?', gap: 'mirin' },
      { t: 'ajale dâram, lotfan.', fa: 'عجله دارم، لطفاً.', de: 'Ich hab’s eilig, bitte.', gap: 'ajale' },
      { t: 'lotfan yavâshtar!', fa: 'لطفاً یواش‌تر!', de: 'Bitte langsamer!', gap: 'yavâshtar' },
      { t: 'injâ vâysin, lotfan.', fa: 'اینجا وایسین، لطفاً.', de: 'Halten Sie bitte hier.', gap: 'vâysin' },
      { t: 'injâ piyâde misham.', fa: 'اینجا پیاده می‌شم.', de: 'Ich steige hier aus.', gap: 'injâ' },
      { t: 'kerâye chand shod?', fa: 'کرایه چند شد؟', de: 'Was macht die Fahrt?', gap: 'kerâye', note: 'Wörtlich: „Wie viel wurde der Fahrpreis?“' },
    ],
    tips: [
      { after: 'words', title: 'Taxi in Teheran', text: 'Neben normalen Taxis nutzt man in Teheran Apps wie Snapp. Ein „dar baste“ ist ein Taxi nur für dich – im Sammeltaxi teilst du den Wagen mit anderen.' },
      { after: 6, title: 'Die Verb-Endungen', text: 'Am Verb hörst du, wer etwas tut: mi-ram (ich gehe), mi-ri (du gehst), mi-re (er/sie geht), mi-rim (wir gehen), mi-rin (Sie/ihr geht), mi-ran (sie gehen).' },
    ],
    dialog: {
      title: 'Im Taxi', voices: { A: 'm', B: 'f' }, names: { A: 'Fahrer', B: 'Du' }, learner: 'B',
      lines: [
        { s: 'B', t: 'salâm âghâ, meydun-e Âzâdi mirin?', fa: 'سلام آقا، میدون آزادی می‌رین؟', de: 'Hallo, fahren Sie zum Azadi-Platz?' },
        { s: 'A', t: 'âre, befarmâ bâlâ.', fa: 'آره، بفرما بالا.', de: 'Ja, steigen Sie ein.', note: 'Wörtlich: „Bitte nach oben.“' },
        { s: 'B', t: 'ajale dâram, lotfan.', fa: 'عجله دارم، لطفاً.', de: 'Ich hab’s eilig, bitte.' },
        { s: 'A', t: 'chashm, negarân nabâshin.', fa: 'چشم، نگران نباشین.', de: 'Gern, keine Sorge.' },
        { s: 'B', t: 'injâ vâysin, lotfan. kerâye chand shod?', fa: 'اینجا وایسین، لطفاً. کرایه چند شد؟', de: 'Halten Sie bitte hier. Was macht die Fahrt?' },
        { s: 'A', t: 'ghâbel nadâre.', fa: 'قابل نداره.', de: 'Nicht der Rede wert.' },
        { s: 'B', t: 'khâhesh mikonam, befarmâyin.', fa: 'خواهش می‌کنم، بفرمایین.', de: 'Ich bitte Sie – hier, bitte.' },
        { s: 'A', t: 'merci, khodâfez!', fa: 'مرسی، خدافظ!', de: 'Danke, tschüss!' },
      ],
    },
  },

  // ───────────────────────────── Lektion 11
  {
    id: 'l11', unit: 'u3',
    title: 'Khâhar-o barâdar dâri?', subtitle: 'Über die Familie sprechen',
    intro: 'Beim Tee fragt dich Shirin nach deiner Familie – ein Lieblingsthema in Iran.',
    words: [
      { t: 'khânevâde', fa: 'خانواده', de: 'Familie' },
      { t: 'mâmân', fa: 'مامان', de: 'Mama' },
      { t: 'bâbâ', fa: 'بابا', de: 'Papa' },
      { t: 'khâhar', fa: 'خواهر', de: 'Schwester' },
      { t: 'barâdar', fa: 'برادر', de: 'Bruder' },
      { t: 'bache', fa: 'بچه', de: 'Kind' },
      { t: 'dâri?', fa: 'داری؟', de: 'Hast du …?' },
      { t: 'nadâram', fa: 'ندارم', de: 'ich habe nicht / kein' },
      { t: 'hame', fa: 'همه', de: 'alle' },
    ],
    sentences: [
      { t: 'khânevâdat chetoran?', fa: 'خانواده‌ت چطورن؟', de: 'Wie geht’s deiner Familie?', gap: 'chetoran', note: 'chetor-an = wie sind sie? „-an“ steht für „sie“ (Mehrzahl).' },
      { t: 'merci, hame khuban.', fa: 'مرسی، همه خوبن.', de: 'Danke, allen geht’s gut.', gap: 'hame' },
      { t: 'khâhar-o barâdar dâri?', fa: 'خواهر و برادر داری؟', de: 'Hast du Geschwister?', gap: 'dâri', note: 'Wörtlich: „Hast du Schwester und Bruder?“', formal: 'khâhar va barâdar', fnote: '„va“ (und) ist Schriftsprache. Gesprochen hängt man einfach „-o“ an.' },
      { t: 'ye khâhar dâram.', fa: 'یه خواهر دارم.', de: 'Ich habe eine Schwester.', gap: 'khâhar' },
      { t: 'barâdar nadâram.', fa: 'برادر ندارم.', de: 'Ich habe keinen Bruder.', gap: 'nadâram' },
      { t: 'mâmân-o bâbâm tu Hamburg zendegi mikonan.', fa: 'مامان و بابام تو هامبورگ زندگی می‌کنن.', de: 'Meine Eltern wohnen in Hamburg.', gap: 'zendegi', note: 'bâbâ-m = mein Papa; das „-m“ gilt hier für beide.' },
    ],
    tips: [
      { after: 3, title: 'Familie ist Smalltalk', text: 'In Iran fragt man früh nach Familie, Ehe und Kindern. Das ist nicht aufdringlich gemeint, sondern freundliches Interesse.' },
      { after: 6, title: 'Verneinen mit „na-“', text: 'Verneint wird vorne am Verb: dâram (ich habe) → nadâram (ich habe nicht). Bei „mi-“-Verben wird daraus „nemi-“: mikhâm → nemikhâm (ich will nicht).' },
    ],
    dialog: {
      title: 'Beim Tee', voices: { A: 'f', B: 'm' }, names: { A: 'Shirin', B: 'Du' }, learner: 'B',
      lines: [
        { s: 'A', t: 'khânevâdat chetoran?', fa: 'خانواده‌ت چطورن؟', de: 'Wie geht’s deiner Familie?' },
        { s: 'B', t: 'merci, hame khuban.', fa: 'مرسی، همه خوبن.', de: 'Danke, allen geht’s gut.' },
        { s: 'A', t: 'khâhar-o barâdar dâri?', fa: 'خواهر و برادر داری؟', de: 'Hast du Geschwister?' },
        { s: 'B', t: 'ye barâdar dâram. tu Hamburg zendegi mikone.', fa: 'یه برادر دارم. تو هامبورگ زندگی می‌کنه.', de: 'Ich habe einen Bruder. Er wohnt in Hamburg.' },
        { s: 'A', t: 'to ezdevâj kardi?', fa: 'تو ازدواج کردی؟', de: 'Und du, bist du verheiratet?' },
        { s: 'B', t: 'na, hanuz na.', fa: 'نه، هنوز نه.', de: 'Nein, noch nicht.' },
        { s: 'A', t: 'ishâllâ!', fa: 'ایشالا!', de: 'So Gott will! (Hoffentlich bald!)', note: 'Gesprochene Form von „inshâ’allâh“ – hörst du dutzendfach am Tag.' },
      ],
    },
  },

  // ───────────────────────────── Lektion 12
  {
    id: 'l12', unit: 'u3',
    title: 'Fardâ vaght dâri?', subtitle: 'Sich verabreden',
    intro: 'Du willst dich mit Shirin auf einen Kaffee verabreden.',
    words: [
      { t: 'emruz', fa: 'امروز', de: 'heute' },
      { t: 'fardâ', fa: 'فردا', de: 'morgen' },
      { t: 'emshab', fa: 'امشب', de: 'heute Abend' },
      { t: 'vaght', fa: 'وقت', de: 'Zeit' },
      { t: 'sâ’at', fa: 'ساعت', de: 'Uhr, Stunde' },
      { t: 'âzâd', fa: 'آزاد', de: 'frei' },
      { t: 'hatman', fa: 'حتماً', de: 'auf jeden Fall' },
      { t: 'mibinamet', fa: 'می‌بینمت', de: 'Wir sehen uns', note: 'mi-bin-am-et = ich sehe dich' },
    ],
    sentences: [
      { t: 'fardâ vaght dâri?', fa: 'فردا وقت داری؟', de: 'Hast du morgen Zeit?', gap: 'vaght' },
      { t: 'emshab âzâdi?', fa: 'امشب آزادی؟', de: 'Bist du heute Abend frei?', gap: 'âzâdi' },
      { t: 'berim kâfe?', fa: 'بریم کافه؟', de: 'Gehen wir ins Café?', gap: 'berim', note: 'berim = lass uns gehen – kennst du schon aus dem Taxi.' },
      { t: 'sâ’at chand?', fa: 'ساعت چند؟', de: 'Um wie viel Uhr?', gap: 'chand' },
      { t: 'sâ’at-e panj khube?', fa: 'ساعت پنج خوبه؟', de: 'Ist fünf Uhr gut?', gap: 'panj', note: 'Wörtlich: „Ist Stunde fünf gut?“' },
      { t: 'âre, hatman!', fa: 'آره، حتماً!', de: 'Ja, auf jeden Fall!', gap: 'hatman', note: 'âre = ja (locker)', formal: 'bale', fnote: '„bale“ ist das höfliche Ja – zu Fremden und Älteren.' },
    ],
    tips: [
      { after: 3, title: 'Ja heißt nicht immer „ja“', text: 'Unter Freunden sagst du „âre“, höflich „bale“. Und Achtung: „na“ heißt nein – auch wenn es nach „na klar“ klingt!' },
      { after: 6, title: 'Bis morgen', text: '„tâ fardâ“ heißt „bis morgen“. Vorsicht: „pas-fardâ“ ist übermorgen.' },
    ],
    dialog: {
      title: 'Verabredung', voices: { A: 'f', B: 'm' }, names: { A: 'Shirin', B: 'Du' }, learner: 'B',
      lines: [
        { s: 'A', t: 'salâm! fardâ vaght dâri?', fa: 'سلام! فردا وقت داری؟', de: 'Hallo! Hast du morgen Zeit?' },
        { s: 'B', t: 'âre, chetor mage?', fa: 'آره، چطور مگه؟', de: 'Ja, wieso?' },
        { s: 'A', t: 'berim kâfe?', fa: 'بریم کافه؟', de: 'Gehen wir ins Café?' },
        { s: 'B', t: 'hatman! sâ’at chand?', fa: 'حتماً! ساعت چند؟', de: 'Auf jeden Fall! Um wie viel Uhr?' },
        { s: 'A', t: 'sâ’at-e panj khube?', fa: 'ساعت پنج خوبه؟', de: 'Ist fünf Uhr gut?' },
        { s: 'B', t: 'âre, âliye. tâ fardâ!', fa: 'آره، عالیه. تا فردا!', de: 'Ja, super. Bis morgen!' },
        { s: 'A', t: 'bâshe, mibinamet!', fa: 'باشه، می‌بینمت!', de: 'Okay, wir sehen uns!' },
      ],
    },
  },
];

// Ausspracheführer: Beispiele verweisen auf Wörter aus dem Kurs (für Audio).
export const sounds = [
  { sym: 'â', de: 'Langes, dunkles a – fast wie „o“ in „Sonne“, aber mit offenem Mund.', ex: ['âb', 'salâm'] },
  { sym: 'a', de: 'Kurzes, helles a – zwischen „a“ in „Katze“ und „ä“.', ex: ['bad nistam', 'haft'] },
  { sym: 'e', de: 'Kurzes e wie in „Bett“.', ex: ['merci', 'se'] },
  { sym: 'o', de: 'Kurzes o wie in „Sonne“.', ex: ['do', 'to'] },
  { sym: 'i', de: 'Langes i wie in „Liebe“.', ex: ['chi', 'injâ'] },
  { sym: 'u', de: 'Langes u wie in „gut“.', ex: ['dur', 'nun'] },
  { sym: 'ey', de: 'Wie „ej“ in „hey“.', ex: ['kheyli', 'sobh bekheyr'] },
  { sym: 'kh', de: 'Rauer Laut hinten im Hals wie „ch“ in „Bach“.', ex: ['khubam', 'khodâfez'] },
  { sym: 'gh', de: 'Tiefes, weiches Gurgel-r – ähnlich dem deutschen Zäpfchen-r.', ex: ['ghahve', 'ghâbel nadâre'] },
  { sym: 'r', de: 'Gerolltes Zungen-r, wie im Italienischen.', ex: ['barâdar', 'merci'] },
  { sym: 'sh', de: 'Wie „sch“ in „Schule“.', ex: ['shab bekheyr', 'shish'] },
  { sym: 'ch', de: 'Wie „tsch“ in „Tschüss“.', ex: ['chây', 'chetori?'] },
  { sym: 'j', de: 'Wie „dsch“ in „Dschungel“ (englisches j).', ex: ['nush-e jân', 'injâ'] },
  { sym: 'y', de: 'Wie deutsches „j“ in „ja“.', ex: ['yavâsh', 'ye kam'] },
  { sym: 'z', de: 'Stimmhaftes s wie in „Sonne“.', ex: ['âzâd', 'emruz'] },
  { sym: 's', de: 'Stimmloses s wie in „Wasser“.', ex: ['salâm', 'se'] },
  { sym: 'v', de: 'Wie deutsches „w“.', ex: ['vaght', 'vâysin'] },
  { sym: 'h', de: 'Immer hörbar, auch am Wortende.', ex: ['hesâb', 'noh'] },
  { sym: '’', de: 'Kurzer Stopp in der Stimme, wie zwischen „be“ und „enden“ in „beenden“.', ex: ['sâ’at', 'ta’ârof'] },
];
