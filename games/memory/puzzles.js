/*
 * Memory & associations — built-in puzzle collection (no external files).
 * Each puzzle: { id, name, pairs: [{ id, a: {kind, label}, b: {kind, label}, why }] }
 * kind: 'emoji' | 'word' | 'country' | 'capital'
 * Rule enforced by _coretest.html: all labels inside one puzzle are unique,
 * so every card has exactly one associated partner.
 */
window.MemoryPuzzles = {
  easy: [
    {
      id: 'e1',
      name: 'Животни',
      pairs: [
        { id: 1, a: { kind: 'emoji', label: '🐶' }, b: { kind: 'word', label: 'куче' }, why: 'Кучето е домашен любимец; емоджито го изобразява.' },
        { id: 2, a: { kind: 'emoji', label: '🐱' }, b: { kind: 'word', label: 'котка' }, why: 'Котката е познат домашен любимец.' },
        { id: 3, a: { kind: 'emoji', label: '🐸' }, b: { kind: 'word', label: 'жаба' }, why: 'Жабата е земноводно животно.' },
        { id: 4, a: { kind: 'emoji', label: '🦊' }, b: { kind: 'word', label: 'лисица' }, why: 'Лисицата е позната с червената си козина.' },
        { id: 5, a: { kind: 'emoji', label: '🐝' }, b: { kind: 'word', label: 'пчела' }, why: 'Пчелата произвежда мед.' },
        { id: 6, a: { kind: 'emoji', label: '🐢' }, b: { kind: 'word', label: 'костенурка' }, why: 'Костенурката се движи бавно с черупка.' }
      ]
    },
    {
      id: 'e2',
      name: 'Природа',
      pairs: [
        { id: 1, a: { kind: 'emoji', label: '☀️' }, b: { kind: 'word', label: 'слънце' }, why: 'Слънцето дава светлина и топлина.' },
        { id: 2, a: { kind: 'emoji', label: '🌈' }, b: { kind: 'word', label: 'дъга' }, why: 'Дъгата се появява между дъжд и слънце.' },
        { id: 3, a: { kind: 'emoji', label: '🌊' }, b: { kind: 'word', label: 'вълна' }, why: 'Вълната е движение на морската вода.' },
        { id: 4, a: { kind: 'emoji', label: '❄️' }, b: { kind: 'word', label: 'сняг' }, why: 'Снягът е замръзнала водна пара.' },
        { id: 5, a: { kind: 'emoji', label: '⚡' }, b: { kind: 'word', label: 'мълния' }, why: 'Мълнията е електрически разряд при буря.' },
        { id: 6, a: { kind: 'emoji', label: '🌙' }, b: { kind: 'word', label: 'луна' }, why: 'Луната свети през нощта.' }
      ]
    },
    {
      id: 'e3',
      name: 'Храна',
      pairs: [
        { id: 1, a: { kind: 'emoji', label: '🍕' }, b: { kind: 'word', label: 'пица' }, why: 'Пицата е класическо италианско ястие.' },
        { id: 2, a: { kind: 'emoji', label: '🍓' }, b: { kind: 'word', label: 'ягода' }, why: 'Емоджи ягодата изобразява ягодата.' },
        { id: 3, a: { kind: 'emoji', label: '🧀' }, b: { kind: 'word', label: 'сирене' }, why: 'Сиренето се произвежда от мляко.' },
        { id: 4, a: { kind: 'emoji', label: '🍇' }, b: { kind: 'word', label: 'грозде' }, why: 'Гроздето расте на лозе.' },
        { id: 5, a: { kind: 'emoji', label: '🍉' }, b: { kind: 'word', label: 'диня' }, why: 'Емоджи динята изобразява динята.' },
        { id: 6, a: { kind: 'emoji', label: '🥕' }, b: { kind: 'word', label: 'морков' }, why: 'Морковът е оранжев коренов плод.' }
      ]
    },
    {
      id: 'e4',
      name: 'Държави и столици',
      pairs: [
        { id: 1, a: { kind: 'country', label: 'България' }, b: { kind: 'capital', label: 'София' }, why: 'Столицата на България е София.' },
        { id: 2, a: { kind: 'country', label: 'Франция' }, b: { kind: 'capital', label: 'Париз' }, why: 'Столицата на Франция е Париз.' },
        { id: 3, a: { kind: 'country', label: 'Япония' }, b: { kind: 'capital', label: 'Токио' }, why: 'Столицата на Япония е Токио.' },
        { id: 4, a: { kind: 'country', label: 'Италия' }, b: { kind: 'capital', label: 'Рим' }, why: 'Столицата на Италия е Рим.' },
        { id: 5, a: { kind: 'country', label: 'Германия' }, b: { kind: 'capital', label: 'Берлин' }, why: 'Столицата на Германия е Берлин.' },
        { id: 6, a: { kind: 'country', label: 'Испания' }, b: { kind: 'capital', label: 'Мадрид' }, why: 'Столицата на Испания е Мадрид.' }
      ]
    }
  ],

  medium: [
    {
      id: 'm1',
      name: 'Асоциации',
      pairs: [
        { id: 1, a: { kind: 'word', label: 'пчела' }, b: { kind: 'word', label: 'мед' }, why: 'Пчелите произвеждат мед.' },
        { id: 2, a: { kind: 'word', label: 'крава' }, b: { kind: 'word', label: 'мляко' }, why: 'Кравите дават мляко.' },
        { id: 3, a: { kind: 'word', label: 'учител' }, b: { kind: 'word', label: 'школа' }, why: 'Учителите работят в училище.' },
        { id: 4, a: { kind: 'word', label: 'лекар' }, b: { kind: 'word', label: 'болница' }, why: 'Лекарите работят в болница.' },
        { id: 5, a: { kind: 'word', label: 'море' }, b: { kind: 'word', label: 'плаж' }, why: 'Плажът е край морето.' },
        { id: 6, a: { kind: 'word', label: 'сняг' }, b: { kind: 'word', label: 'зима' }, why: 'Сняг вали през зимата.' },
        { id: 7, a: { kind: 'word', label: 'дъжд' }, b: { kind: 'word', label: 'чадър' }, why: 'Чадърът пази от дъжда.' },
        { id: 8, a: { kind: 'word', label: 'огън' }, b: { kind: 'word', label: 'топлина' }, why: 'Огънът дава топлина.' },
        { id: 9, a: { kind: 'word', label: 'сърце' }, b: { kind: 'word', label: 'любов' }, why: 'Сърцето е символ на любовта.' },
        { id: 10, a: { kind: 'word', label: 'нощ' }, b: { kind: 'word', label: 'сън' }, why: 'През нощта спим.' }
      ]
    },
    {
      id: 'm2',
      name: 'Синоними',
      pairs: [
        { id: 1, a: { kind: 'word', label: 'радост' }, b: { kind: 'word', label: 'щастие' }, why: 'Двете думи имат едно и също значение.' },
        { id: 2, a: { kind: 'word', label: 'изтощен' }, b: { kind: 'word', label: 'уморен' }, why: 'Двете думи имат едно и също значение.' },
        { id: 3, a: { kind: 'word', label: 'красив' }, b: { kind: 'word', label: 'хубав' }, why: 'Двете думи имат едно и също значение.' },
        { id: 4, a: { kind: 'word', label: 'умен' }, b: { kind: 'word', label: 'интелигентен' }, why: 'Двете думи имат едно и също значение.' },
        { id: 5, a: { kind: 'word', label: 'тих' }, b: { kind: 'word', label: 'спокоен' }, why: 'Двете думи имат едно и също значение.' },
        { id: 6, a: { kind: 'word', label: 'голям' }, b: { kind: 'word', label: 'огромнен' }, why: 'Двете думи имат едно и също значение.' },
        { id: 7, a: { kind: 'word', label: 'беден' }, b: { kind: 'word', label: 'мизерен' }, why: 'Двете думи имат едно и също значение.' },
        { id: 8, a: { kind: 'word', label: 'смел' }, b: { kind: 'word', label: 'храбър' }, why: 'Двете думи имат едно и също значение.' },
        { id: 9, a: { kind: 'word', label: 'тъжен' }, b: { kind: 'word', label: 'печален' }, why: 'Двете думи имат едно и също значение.' },
        { id: 10, a: { kind: 'word', label: 'гладен' }, b: { kind: 'word', label: 'гладуващ' }, why: 'Двете думи имат едно и също значение.' }
      ]
    },
    {
      id: 'm3',
      name: 'Столици II',
      pairs: [
        { id: 1, a: { kind: 'country', label: 'Гърция' }, b: { kind: 'capital', label: 'Атина' }, why: 'Столицата на Гърция е Атина.' },
        { id: 2, a: { kind: 'country', label: 'Канада' }, b: { kind: 'capital', label: 'Отава' }, why: 'Столицата на Канада е Отава.' },
        { id: 3, a: { kind: 'country', label: 'Австрия' }, b: { kind: 'capital', label: 'Виена' }, why: 'Столицата на Австрия е Виена.' },
        { id: 4, a: { kind: 'country', label: 'Швейцария' }, b: { kind: 'capital', label: 'Берн' }, why: 'Столицата на Швейцария е Берн.' },
        { id: 5, a: { kind: 'country', label: 'Мексико' }, b: { kind: 'capital', label: 'Мексико Сити' }, why: 'Столицата на Мексико е Мексико Сити.' },
        { id: 6, a: { kind: 'country', label: 'Египет' }, b: { kind: 'capital', label: 'Каиро' }, why: 'Столицата на Египет е Каиро.' },
        { id: 7, a: { kind: 'country', label: 'Русия' }, b: { kind: 'capital', label: 'Москва' }, why: 'Столицата на Русия е Москва.' },
        { id: 8, a: { kind: 'country', label: 'Турция' }, b: { kind: 'capital', label: 'Анкара' }, why: 'Столицата на Турция е Анкара.' },
        { id: 9, a: { kind: 'country', label: 'Полша' }, b: { kind: 'capital', label: 'Варшава' }, why: 'Столицата на Полша е Варшава.' },
        { id: 10, a: { kind: 'country', label: 'Чехия' }, b: { kind: 'capital', label: 'Прага' }, why: 'Столицата на Чехия е Прага.' }
      ]
    },
    {
      id: 'm4',
      name: 'Емоджи и значения',
      pairs: [
        { id: 1, a: { kind: 'emoji', label: '❤️' }, b: { kind: 'word', label: 'любов' }, why: 'Сердцето е символ на любовта.' },
        { id: 2, a: { kind: 'emoji', label: '🕊️' }, b: { kind: 'word', label: 'мир' }, why: 'Гълъбът е символ на мира.' },
        { id: 3, a: { kind: 'emoji', label: '💡' }, b: { kind: 'word', label: 'идея' }, why: 'Светещата лампа е символ на идеята.' },
        { id: 4, a: { kind: 'emoji', label: '🎯' }, b: { kind: 'word', label: 'цел' }, why: 'Метката е символ на целта.' },
        { id: 5, a: { kind: 'emoji', label: '⏰' }, b: { kind: 'word', label: 'време' }, why: 'Часовникът измерва времето.' },
        { id: 6, a: { kind: 'emoji', label: '📚' }, b: { kind: 'word', label: 'знание' }, why: 'Книгите са източник на знание.' },
        { id: 7, a: { kind: 'emoji', label: '🤝' }, b: { kind: 'word', label: 'сътрудничество' }, why: 'Стиснатите ръце символизират сътрудничество.' },
        { id: 8, a: { kind: 'emoji', label: '🌍' }, b: { kind: 'word', label: 'свят' }, why: 'Земното топче изобразява света.' },
        { id: 9, a: { kind: 'emoji', label: '🔒' }, b: { kind: 'word', label: 'тайна' }, why: 'Заключалката пази тайна.' },
        { id: 10, a: { kind: 'emoji', label: '⚖️' }, b: { kind: 'word', label: 'справедливост' }, why: 'Везните символизират справедливостта.' }
      ]
    }
  ],

  hard: [
    {
      id: 'h1',
      name: 'Животни и среди',
      pairs: [
        { id: 1, a: { kind: 'word', label: 'кит' }, b: { kind: 'word', label: 'океан' }, why: 'Китът живее в океана.' },
        { id: 2, a: { kind: 'word', label: 'камила' }, b: { kind: 'word', label: 'пустиня' }, why: 'Камилата е позната като кораб на пустинята.' },
        { id: 3, a: { kind: 'word', label: 'пингвин' }, b: { kind: 'word', label: 'Антарктида' }, why: 'Пингвините живеят в Антарктида.' },
        { id: 4, a: { kind: 'word', label: 'мечка' }, b: { kind: 'word', label: 'гора' }, why: 'Мечката живее в гората.' },
        { id: 5, a: { kind: 'word', label: 'орел' }, b: { kind: 'word', label: 'скала' }, why: 'Орлите гняздят на скали.' },
        { id: 6, a: { kind: 'word', label: 'лъв' }, b: { kind: 'word', label: 'савана' }, why: 'Лъвовете живеят в саваната.' },
        { id: 7, a: { kind: 'word', label: 'жаба' }, b: { kind: 'word', label: 'блато' }, why: 'Жабите живеят край блато.' },
        { id: 8, a: { kind: 'word', label: 'сойка' }, b: { kind: 'word', label: 'орех' }, why: 'Сойката събира орехи за зима.' },
        { id: 9, a: { kind: 'word', label: 'риба' }, b: { kind: 'word', label: 'река' }, why: 'Рибите живеят в реката.' },
        { id: 10, a: { kind: 'word', label: 'пчела' }, b: { kind: 'word', label: 'улей' }, why: 'Пчелите живеят в улей.' },
        { id: 11, a: { kind: 'word', label: 'крава' }, b: { kind: 'word', label: 'лъка' }, why: 'Кравите пасат на лъка.' },
        { id: 12, a: { kind: 'word', label: 'овца' }, b: { kind: 'word', label: 'стадо' }, why: 'Овцете живеят на стадо.' },
        { id: 13, a: { kind: 'word', label: 'петел' }, b: { kind: 'word', label: 'зора' }, why: 'Петелът пее в зора.' },
        { id: 14, a: { kind: 'word', label: 'море' }, b: { kind: 'word', label: 'съл' }, why: 'Морската вода е солена.' }
      ]
    },
    {
      id: 'h2',
      name: 'Ястия и страни',
      pairs: [
        { id: 1, a: { kind: 'word', label: 'пица' }, b: { kind: 'country', label: 'Италия' }, why: 'Пицата е традиционна за Италия.' },
        { id: 2, a: { kind: 'word', label: 'суши' }, b: { kind: 'country', label: 'Япония' }, why: 'Сушито е традиционно за Япония.' },
        { id: 3, a: { kind: 'word', label: 'кроасан' }, b: { kind: 'country', label: 'Франция' }, why: 'Кроасанът е традиционен за Франция.' },
        { id: 4, a: { kind: 'word', label: 'сарми' }, b: { kind: 'country', label: 'България' }, why: 'Сармите са традиционни за България.' },
        { id: 5, a: { kind: 'word', label: 'паеля' }, b: { kind: 'country', label: 'Испания' }, why: 'Паелята е традиционна за Испания.' },
        { id: 6, a: { kind: 'word', label: 'претцел' }, b: { kind: 'country', label: 'Германия' }, why: 'Претцелът е традиционен за Германия.' },
        { id: 7, a: { kind: 'word', label: 'фондю' }, b: { kind: 'country', label: 'Швейцария' }, why: 'Фондюто е швейцарско ястие.' },
        { id: 8, a: { kind: 'word', label: 'кимчи' }, b: { kind: 'country', label: 'Корея' }, why: 'Кимчито е традиционно за Корея.' },
        { id: 9, a: { kind: 'word', label: 'такоси' }, b: { kind: 'country', label: 'Мексико' }, why: 'Такосите са традиционни за Мексико.' },
        { id: 10, a: { kind: 'word', label: 'дим сам' }, b: { kind: 'country', label: 'Китай' }, why: 'Дим самът е традиционен за Китай.' },
        { id: 11, a: { kind: 'word', label: 'борч' }, b: { kind: 'country', label: 'Украйна' }, why: 'Борчът е традиционен за Украйна.' },
        { id: 12, a: { kind: 'word', label: 'путин' }, b: { kind: 'country', label: 'Канада' }, why: 'Путинът е традиционен за Канада.' },
        { id: 13, a: { kind: 'word', label: 'кускус' }, b: { kind: 'country', label: 'Мароко' }, why: 'Кускусът е традиционен за Мароко.' },
        { id: 14, a: { kind: 'word', label: 'инджера' }, b: { kind: 'country', label: 'Етиопия' }, why: 'Инджера е традиционна за Етиопия.' }
      ]
    },
    {
      id: 'h3',
      name: 'Космос',
      pairs: [
        { id: 1, a: { kind: 'word', label: 'слънце' }, b: { kind: 'word', label: 'звезда' }, why: 'Слънцето е звезда в Слънчевата система.' },
        { id: 2, a: { kind: 'word', label: 'земля' }, b: { kind: 'word', label: 'трета планета' }, why: 'Земля е третата планета от Слънцето.' },
        { id: 3, a: { kind: 'word', label: 'луна' }, b: { kind: 'word', label: 'сателит' }, why: 'Луната е естествен сателит на Земля.' },
        { id: 4, a: { kind: 'word', label: 'комета' }, b: { kind: 'word', label: 'опашка' }, why: 'Кометата получава опашка близо до Слънцето.' },
        { id: 5, a: { kind: 'word', label: 'марс' }, b: { kind: 'word', label: 'червена планета' }, why: 'Марс е червен поради желязния оксид.' },
        { id: 6, a: { kind: 'word', label: 'венера' }, b: { kind: 'word', label: 'сутрешна звезда' }, why: 'Венера се вижда като сутрешна звезда.' },
        { id: 7, a: { kind: 'word', label: 'сатурн' }, b: { kind: 'word', label: 'пръстени' }, why: 'Сатурн има ледени пръстени.' },
        { id: 8, a: { kind: 'word', label: 'юпитер' }, b: { kind: 'word', label: 'най-голяма планета' }, why: 'Юпитер е най-голямата планета.' },
        { id: 9, a: { kind: 'word', label: 'метеор' }, b: { kind: 'word', label: 'падна звезда' }, why: 'Метеорите се виждат като падащи звезди.' },
        { id: 10, a: { kind: 'word', label: 'астроном' }, b: { kind: 'word', label: 'телескоп' }, why: 'Астрономите наблюдават с телескоп.' },
        { id: 11, a: { kind: 'word', label: 'ракета' }, b: { kind: 'word', label: 'космос' }, why: 'Ракетите достигат космоса.' },
        { id: 12, a: { kind: 'word', label: 'планета' }, b: { kind: 'word', label: 'орбита' }, why: 'Планетите се движат по орбита.' },
        { id: 13, a: { kind: 'word', label: 'астероид' }, b: { kind: 'word', label: 'пояс' }, why: 'Астероидите са в пояса между Марс и Юпитер.' },
        { id: 14, a: { kind: 'word', label: 'галактика' }, b: { kind: 'word', label: 'млечен път' }, why: 'Нашата галактика се нарича Млечен път.' }
      ]
    },
    {
      id: 'h4',
      name: 'Емоджи и емоции',
      pairs: [
        { id: 1, a: { kind: 'emoji', label: '😊' }, b: { kind: 'word', label: 'радост' }, why: 'Усмихнатото лице изразява радост.' },
        { id: 2, a: { kind: 'emoji', label: '😢' }, b: { kind: 'word', label: 'тъга' }, why: 'Сълзата изразява тъга.' },
        { id: 3, a: { kind: 'emoji', label: '😡' }, b: { kind: 'word', label: 'гняв' }, why: 'Червеното лице изразява гняв.' },
        { id: 4, a: { kind: 'emoji', label: '😱' }, b: { kind: 'word', label: 'изненада' }, why: 'Изопрената уста изразява изненада.' },
        { id: 5, a: { kind: 'emoji', label: '😴' }, b: { kind: 'word', label: 'умора' }, why: 'Затворените очи изразяват умора.' },
        { id: 6, a: { kind: 'emoji', label: '🤔' }, b: { kind: 'word', label: 'размишление' }, why: 'Ръката на брадичката изразява размисъл.' },
        { id: 7, a: { kind: 'emoji', label: '😳' }, b: { kind: 'word', label: 'срамежливость' }, why: 'Червените бузи изразяват срамежливость.' },
        { id: 8, a: { kind: 'emoji', label: '🥰' }, b: { kind: 'word', label: 'нежност' }, why: 'Сърдечцата изразяват нежност.' },
        { id: 9, a: { kind: 'emoji', label: '😎' }, b: { kind: 'word', label: 'увереност' }, why: 'Очилата изразяват увереност.' },
        { id: 10, a: { kind: 'emoji', label: '🤯' }, b: { kind: 'word', label: 'шок' }, why: 'Избухналата глава изразява шок.' },
        { id: 11, a: { kind: 'emoji', label: '😂' }, b: { kind: 'word', label: 'смех' }, why: 'Сълзите от смях изразяват смех.' },
        { id: 12, a: { kind: 'emoji', label: '🙄' }, b: { kind: 'word', label: 'раздразнение' }, why: 'Завъртяните очи изразяват раздразнение.' },
        { id: 13, a: { kind: 'emoji', label: '😰' }, b: { kind: 'word', label: 'тревога' }, why: 'Студената сълза изразява тревога.' },
        { id: 14, a: { kind: 'emoji', label: '🤗' }, b: { kind: 'word', label: 'обятия' }, why: 'Отворените ръце канят на обятия.' }
      ]
    }
  ]
};