// Lektionen der Chart-Schule. Die Bilder sind gezeichnete Schemas und so beschriftet.
import { addBar, sketch, type Picture } from './schoolChart';
import { ema } from './signals';

export type LessonId = 'trend' | 'wechsel' | 'seitwaerts' | 'zonen' | 'pullback' | 'zu-spaet' | 'stop-ziel' | 'ausbruch' | 'fehlausbruch' | 'dreieck' | 'kanal' | 'us-start' | 'enger-stop' | 'tf-einstieg' | 'tf-stop' | 'tf-ausstieg' | 'tf-dranbleiben';
export type PracticeId = 'trend' | 'trade' | 'range' | TrendId;
export type TrendId = 'tf-regeln' | 'tf-serie' | 'tf-halten' | 'tf-wieder'; // Übungen zur Trendfolge
export interface Lesson { title: string; short: string; pictures: Picture[]; points: string[]; rule: string; practice?: PracticeId; course?: 'day' | 'trend' } // course: gehört zu dieser Strategie

const average = (bars: Picture['bars']) => [{ values: ema(bars.map((b) => b.c), 8), name: 20 as const }];
const P = 5;
const at = (k: number, high: boolean, text: string) => ({ i: k * P, high, text });

const dip = sketch([20, 44, 36, 66, 50], P);
export const pullbackBars = addBar(addBar(addBar(dip, 52), 50.5), 58);
const spike = sketch([30, 40, 35, 44, 92], P);
const plan = addBar(addBar(sketch([20, 46, 34, 74, 48], P), 49), 54);
const channel = sketch([22, 46, 34, 58, 46, 70, 58, 82, 70], P);

// Bilder für die Lektionen zum Training
const quiet = sketch([50, 56, 47, 55, 48, 54], 3), usBars = addBar(quiet, 63), usHigh = Math.max(...quiet.slice(8).map((b) => b.h)), usLow = Math.min(...quiet.slice(8).map((b) => b.l));
const calm = sketch([48, 62, 50, 64, 52, 62], P), high20 = addBar(calm, 72), top20 = Math.max(...calm.slice(-20).map((b) => b.h));
const calmDown = sketch([52, 38, 50, 36, 48, 38], P), down20 = addBar(calmDown, 28), bottom20 = Math.min(...calmDown.slice(-20).map((b) => b.l));
const ride = addBar(sketch([40, 54, 50, 72, 66, 88, 76], P), 62);

export const LESSONS: Record<LessonId, Lesson> = {
  trend: {
    title: 'Trend', short: 'Höhere Hochs und höhere Tiefs', practice: 'trend',
    pictures: [
      { bars: sketch([20, 50, 38, 68, 54, 86, 74], P), label: 'Aufwärtstrend mit höheren Hochs und höheren Tiefs', points: [at(1, true, 'Hoch'), at(3, true, 'höheres Hoch'), at(5, true, 'höheres Hoch'), at(2, false, 'Tief'), at(4, false, 'höheres Tief')] },
      { bars: sketch([86, 54, 68, 38, 50, 20, 32], P), label: 'Abwärtstrend mit tieferen Hochs und tieferen Tiefs', points: [at(1, false, 'Tief'), at(3, false, 'tieferes Tief'), at(5, false, 'tieferes Tief'), at(2, true, 'Hoch'), at(4, true, 'tieferes Hoch')] },
    ],
    points: ['Aufwärts: Jedes Hoch und jedes Tief liegt höher als das davor.', 'Abwärts: Jedes Hoch und jedes Tief liegt tiefer als das davor.', 'Einzelne Gegenkerzen beenden keinen Trend.'],
    rule: 'Schau im 4-Stunden-Chart. Der Kurs muss dazu über der EMA 50 liegen, bei Short darunter.',
  },
  wechsel: {
    title: 'Trendwechsel', short: 'Wenn das letzte Tief bricht', practice: 'trend',
    pictures: [{ bars: sketch([20, 50, 38, 78, 58, 70, 42, 52, 30], P), label: 'Ein Aufwärtstrend endet mit dem Bruch des letzten Tiefs', levels: [{ y: 57, text: '', tone: 'down', from: 20 }], points: [at(3, true, 'letztes Hoch'), at(4, false, 'letztes Tief'), at(5, true, 'tieferes Hoch'), { i: 28, high: false, text: 'Bruch' }] }],
    points: ['Warnzeichen: Der Kurs schafft kein neues Hoch mehr.', 'Schließt eine Kerze unter dem letzten Tief, ist der Aufwärtstrend fraglich.', 'Erst tiefere Hochs und tiefere Tiefs ergeben einen Abwärtstrend. Dazwischen ist die Lage unklar.'],
    rule: 'Trend fraglich heißt: kein Trade, bis die Lage wieder klar ist.',
  },
  seitwaerts: {
    title: 'Seitwärts', short: 'Der Kurs pendelt zwischen zwei Rändern', practice: 'range',
    pictures: [{ bars: sketch([52, 74, 36, 75, 35, 74, 36, 56], P), label: 'Seitwärtsphase mit oberem und unterem Rand', levels: [{ y: 77, text: 'oberer Rand', tone: 'down' }, { y: 33, text: 'unterer Rand', tone: 'up' }] }],
    points: ['Oben und unten dreht der Kurs an fast derselben Stelle.', 'EMA 20 und EMA 50 laufen flach.', 'In der Mitte ist der Weg zu beiden Rändern kurz. Dort lohnt sich ein Trade nicht.'],
    rule: 'Mindestens 2 Berührungen oben und unten. Einstieg nur am Rand und mit Bestätigungskerze. Stop knapp außerhalb, Ziel am anderen Rand.',
  },
  zonen: {
    title: 'Unterstützung und Widerstand', short: 'Stellen, an denen der Kurs oft dreht', practice: 'range',
    pictures: [{ bars: sketch([64, 46, 63, 45, 64, 47, 84, 67, 90], P), label: 'Unterstützung unten, Widerstand oben, nach dem Durchbruch wird er zur Unterstützung', levels: [{ y: 66, text: 'Widerstand', tone: 'down' }, { y: 43, text: 'Unterstützung', tone: 'up' }], points: [at(7, false, 'jetzt Unterstützung')] }],
    points: ['Unterstützung: Hier hat der Kurs mehrmals nach oben gedreht.', 'Widerstand: Hier hat er mehrmals nach unten gedreht.', 'Es sind Zonen und keine genauen Linien. Kurze Dochte darüber hinaus sind normal.', 'Ein durchbrochener Widerstand kann zur Unterstützung werden.'],
    rule: 'Das letzte Hoch darf deinem Ziel nicht im Weg liegen. Bei Short das letzte Tief.',
  },
  pullback: {
    title: 'Pullback und Bestätigungskerze', short: 'Der Einstieg im Trend', practice: 'trade',
    pictures: [{ bars: pullbackBars, label: 'Rücklauf an die EMA 20, dann schließt eine Kerze über dem Hoch der Kerze davor', averages: average(pullbackBars), band: { i: pullbackBars.length - 1, tone: 'up' }, levels: [{ y: pullbackBars.at(-2)!.h, text: '', from: pullbackBars.length - 2 }], points: [at(4, false, 'Pullback'), { i: pullbackBars.length - 1, high: true, text: 'Bestätigung' }] }],
    points: ['Pullback: Der Kurs läuft im Trend ein Stück zurück, bis an die EMA 20 (blau).', 'Bestätigung bei Long: Eine 1-Stunden-Kerze schließt über dem Hoch der Kerze davor. Bei Short unter dem Tief.', 'Der Docht zählt nicht, nur der Schlusskurs.', 'Die Kerze muss nicht groß sein.'],
    rule: 'Warte immer, bis die Kerze geschlossen ist. Vorher kann sie noch drehen.',
  },
  'zu-spaet': {
    title: '„Zu spät“', short: 'Wenn der Kurs schon weggelaufen ist', practice: 'trade',
    pictures: [{ bars: spike, label: 'Der Kurs ist weit über die EMA 20 gelaufen', averages: average(spike), points: [{ i: spike.length - 1, high: true, text: 'zu spät' }] }],
    points: ['Nach einem starken Lauf ist der Abstand zur EMA 20 groß.', 'Ein sinnvoller Stop liegt dann weit weg. Damit wird auch das nötige Ziel sehr weit.', 'Der Kurs kann danach ein Stück zurücklaufen, muss aber nicht.'],
    rule: 'Wenn du „zu spät“ denkst, ist es zu spät. Warte auf den nächsten Pullback.',
  },
  'stop-ziel': {
    title: 'Stop und Ziel', short: 'Erst der Stop, dann das Ziel', practice: 'trade',
    pictures: [{ bars: plan, label: 'Einstieg, Stop unter dem letzten Tief, Ziel vor dem letzten Hoch', levels: [{ y: 54, text: 'Einstieg', from: 11 }, { y: 46, text: 'Stop', tone: 'down', from: 11 }, { y: 71, text: 'Ziel', tone: 'up', from: 16 }], points: [at(3, true, 'letztes Hoch'), at(4, false, 'letztes Tief')] }],
    points: ['Der Stop kommt knapp hinter das letzte Tief. Bei Short hinter das letzte Hoch.', 'Aus dem Abstand zum Stop ergibt sich das Ziel: Es muss nach Gebühren doppelt so viel bringen, wie der Stop kostet.', 'Liegt das letzte Hoch vor diesem Ziel, fehlt der Platz.'],
    rule: 'Mindestens 1 : 2 nach Gebühren. Den Stop nie weiter wegschieben.',
  },
  ausbruch: {
    title: 'Ausbruch und Retest', short: 'Raus aus der Range und Test von oben',
    pictures: [{ bars: sketch([50, 62, 40, 63, 41, 80, 66, 92], P), label: 'Ausbruch über den oberen Rand, Rücklauf an den Rand, dann weiter', levels: [{ y: 65, text: 'oberer Rand' }], points: [at(5, true, 'Ausbruch'), at(6, false, 'Retest')] }],
    points: ['Ausbruch: Eine Kerze schließt klar außerhalb der Range.', 'Retest: Der Kurs kommt an den alten Rand zurück und dreht dort.', 'Hält der Rand, ist der Ausbruch glaubwürdiger. Eine Garantie ist das nicht.'],
    rule: 'Der Ausbruch allein ist noch kein Einstieg. Warte auf einen klaren Trend und einen Pullback.',
  },
  fehlausbruch: {
    title: 'Fehlausbruch', short: 'Kurz draußen, dann zurück',
    pictures: [{ bars: sketch([50, 63, 40, 63, 42, 74, 52, 38], P), label: 'Der Kurs bricht nach oben aus und fällt in die Range zurück', levels: [{ y: 65, text: 'oberer Rand' }, { y: 38, text: 'unterer Rand' }], points: [at(5, true, 'Fehlausbruch')] }],
    points: ['Der Kurs geht kurz über den Rand und schließt danach wieder in der Range.', 'Wer sofort beim Ausbruch einsteigt, kann dabei ausgestoppt werden.', 'Ein Docht über dem Rand ist noch kein Ausbruch. Der Schlusskurs zählt.'],
    rule: 'Nie einer schnellen Kerze hinterherlaufen..',
  },
  dreieck: {
    title: 'Dreieck', short: 'Der Kurs wird immer enger', practice: 'trend',
    pictures: [{ bars: sketch([30, 84, 38, 76, 46, 69, 52, 63, 57], P), label: 'Dreieck mit fallenden Hochs und steigenden Tiefs', lines: [[5, 87, 40, 60], [10, 35, 40, 57]], points: [at(3, true, 'tieferes Hoch'), at(4, false, 'höheres Tief')] }],
    points: ['Die Hochs fallen, die Tiefs steigen.', 'Käufer und Verkäufer sind gleich stark. Die Richtung ist offen.', 'Der Ausbruch kann nach oben oder nach unten kommen.'],
    rule: 'Dreieck heißt: Marktphase unklar, kein Trade.',
  },
  kanal: {
    title: 'Kanal', short: 'Ein Trend zwischen zwei schrägen Linien', practice: 'trend',
    pictures: [{ bars: channel, label: 'Aufwärtskanal zwischen zwei parallelen Linien', lines: [[5, 49, 40, 91], [10, 31, 40, 67]], points: [at(3, true, 'obere Linie'), at(6, false, 'untere Linie')] }],
    points: ['Hochs und Tiefs liegen auf zwei Linien, die gleich steil laufen.', 'Steigt der Kanal, ist es ein Aufwärtstrend. Fällt er, ein Abwärtstrend.', 'An der unteren Linie endet oft der Pullback, an der oberen Linie wird der Platz knapp.'],
    rule: 'Handle einen Kanal wie einen Trend: nur in seine Richtung, nach Pullback und Bestätigungskerze.',
  },
  'us-start': {
    title: 'Ausbruch zum US-Start', short: 'Spanne merken, Schluss abwarten', course: 'day',
    pictures: [{ bars: usBars, label: 'Eine Stunde Spanne, danach schließt eine Kerze darüber', levels: [{ y: usHigh, text: 'US-Hoch', from: 8 }, { y: usLow, text: 'US-Tief', from: 8 }], band: { i: usBars.length - 1, tone: 'up' }, points: [{ i: usBars.length - 1, high: true, text: 'Schluss darüber' }] }],
    points: ['Spanne: höchster und tiefster Kurs zwischen 14:30 und 15:30 Uhr. Im Sommer ist es 15:30 bis 16:30 Uhr.', 'Long: Danach schließt eine 15-Minuten-Kerze zum ersten Mal am Tag über der Spanne.', 'Short: Sie schließt zum ersten Mal darunter.', 'Stop: 3 übliche Kerzenlängen (ATR) entfernt. Ziel: 1:2 nach Gebühren.', 'Spätestens nach 24 Stunden ist Schluss.'],
    rule: 'Der Docht zählt nicht, nur der Schlusskurs. Den zweiten Ausbruch in dieselbe Richtung lässt du aus.',
  },
  'enger-stop': {
    title: 'Enger Stop, hohe Gebühren', short: 'Warum der Abstand zählt', course: 'day',
    pictures: [{ bars: plan, label: 'Zwei Stops, einer nah am Einstieg und einer weit weg', levels: [{ y: 54, text: 'Einstieg' }, { y: 51, text: 'enger Stop', tone: 'down' }, { y: 42, text: 'weiter Stop', tone: 'down' }] }],
    points: ['Ein- und Ausstieg kosten bei K-Perps zusammen etwa 0,1 % vom Kurs, egal wie weit der Stop liegt.', 'Stop 0,3 % entfernt: Von jedem Verlust ist rund ein Viertel Gebühr.', 'Stop 1,5 % entfernt: Es ist nur noch etwa ein Sechzehntel.'],
    rule: 'Das Training zeigt vor jedem Trade, wie viel deines Risikos die Gebühren ausmachen.',
  },
  'tf-einstieg': {
    title: 'Regel 1: Der Einstieg', short: 'Zwei Bedingungen zum Tagesschluss', course: 'trend', practice: 'tf-regeln',
    pictures: [
      { bars: high20, label: 'Long: Eine Tageskerze schließt über dem höchsten Hoch der 20 Tage davor und über der EMA200', levels: [{ y: top20, text: '20-Tage-Hoch', from: 16 }], averages: [{ values: high20.map((_, i) => 44 + i * 0.12), name: 200 }], band: { i: high20.length - 1, tone: 'up' } },
      { bars: down20, label: 'Short: Eine Tageskerze schließt unter dem tiefsten Tief der 20 Tage davor und unter der EMA200', levels: [{ y: bottom20, text: '20-Tage-Tief', tone: 'down', from: 16 }], averages: [{ values: down20.map((_, i) => 56 - i * 0.12), name: 200 }], band: { i: down20.length - 1, tone: 'down' } },
    ],
    points: ['Long: Der Tag schließt über dem höchsten Hoch der 20 Tage davor und über der EMA200.', 'Short: Er schließt unter dem tiefsten Tief der 20 Tage davor und unter der EMA200.', 'Beides muss stimmen. Der Tag selbst zählt nicht zu den 20 Tagen.', 'Der Tag endet bei Kraken um 1 Uhr nachts, im Sommer um 2 Uhr.', 'Je Coin läuft nur ein Trade. Endet er am Stop und schließt derselbe Tag mit 2/2, beginnt sofort der nächste.'],
    rule: 'Es zählt nur der Tagesschluss. Während des Tages gibt es keinen Einstieg.',
  },
  'tf-stop': {
    title: 'Regel 2: Der Stop', short: '2 × ATR(20) vom Schlusskurs', course: 'trend', practice: 'tf-regeln',
    pictures: [{ bars: high20, label: 'Der Stop liegt zwei übliche Tagesspannen unter dem Einstieg', levels: [{ y: high20.at(-1)!.c, text: 'Einstieg' }, { y: high20.at(-1)!.c - 14, text: 'Stop', tone: 'down' }] }],
    points: ['ATR(20) ist die übliche Tagesspanne der letzten 20 Tage.', 'Long: Schlusskurs minus 2 × ATR. Short: Schlusskurs plus 2 × ATR.', 'Er gilt, sobald der Kurs ihn berührt, auch während des Tages.'],
    rule: 'Der Stop bleibt, wo er ist.',
  },
  'tf-ausstieg': {
    title: 'Regel 3: Der Ausstieg', short: '10-Tage-Tief oder 10-Tage-Hoch', course: 'trend', practice: 'tf-regeln',
    pictures: [{ bars: ride, label: 'Der Trade endet, wenn ein Tag unter dem tiefsten Tief der 10 Tage davor schließt', averages: [{ values: ride.map((_, i) => (i < 10 ? NaN : Math.min(...ride.slice(i - 10, i).map((b) => b.l)))), name: 10 }], band: { i: ride.length - 1, tone: 'down' } }],
    points: ['Long endet, wenn ein Tag unter dem tiefsten Tief der 10 Tage davor schließt.', 'Short endet, wenn ein Tag über dem höchsten Hoch der 10 Tage davor schließt.', 'Die Marke läuft mit dem Kurs mit. Ein festes Ziel gibt es nicht.', 'Berührt der Kurs vorher den Stop, ist der Trade dort zu Ende.'],
    rule: 'Raus nur am Stop oder nach dieser Regel.',
  },
  'tf-dranbleiben': {
    title: 'Regel 4: Dranbleiben', short: 'Verlustserien und offene Gewinne', course: 'trend', practice: 'tf-serie',
    pictures: [{ bars: ride, label: 'Vom höchsten Stand bis zum Ausstieg geht ein Teil des Gewinns verloren', points: [{ i: 25, high: true, text: 'höchster Stand' }, { i: ride.length - 1, high: false, text: 'Ausstieg' }] }],
    points: ['Mehrere Verluste hintereinander gehören dazu. Auch nach fünf Verlusten kann der sechste folgen.', 'Wer Einstiege auslässt oder früher aussteigt, handelt eine andere Strategie.', 'Bis zum Ausstieg gibt ein Trade immer einen Teil des Gewinns wieder ab.'],
    rule: 'Jeden Einstieg gleich behandeln, egal wie der letzte Trade ausging.',
  },
};
