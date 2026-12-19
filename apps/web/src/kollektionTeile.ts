/**
 * Kopfbedeckungen der Kiezkollektionen 2027: je Familie Vorder-, Profil- und Rückansicht im Figurenraster
 * (gleicher Ursprung wie der Körper, überstehende Spitzen bis y = −7). Lokale, vertrauenswürdige Vorlagen.
 */
import RV from "./kleidung/hut-regenlinie-vorne.svg?raw";
import RR from "./kleidung/hut-regenlinie-rechts.svg?raw";
import RH from "./kleidung/hut-regenlinie-hinten.svg?raw";
import NV from "./kleidung/hut-nachtzug-vorne.svg?raw";
import NR from "./kleidung/hut-nachtzug-rechts.svg?raw";
import NH from "./kleidung/hut-nachtzug-hinten.svg?raw";
import SV from "./kleidung/hut-seebrise-vorne.svg?raw";
import SR from "./kleidung/hut-seebrise-rechts.svg?raw";
import SH from "./kleidung/hut-seebrise-hinten.svg?raw";
import GV from "./kleidung/hut-geisterbahn-vorne.svg?raw";
import GR from "./kleidung/hut-geisterbahn-rechts.svg?raw";
import GH from "./kleidung/hut-geisterbahn-hinten.svg?raw";
import WV from "./kleidung/hut-winterdorf-vorne.svg?raw";
import WR from "./kleidung/hut-winterdorf-rechts.svg?raw";
import WH from "./kleidung/hut-winterdorf-hinten.svg?raw";
import BV from "./kleidung/hut-bluetenband-vorne.svg?raw";
import BR from "./kleidung/hut-bluetenband-rechts.svg?raw";
import BH from "./kleidung/hut-bluetenband-hinten.svg?raw";

const innen = (s: string) => s.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").trim();
export interface KollektionHut { id: string; name: string; kollektion: string; vorne: string; profil: string; hinten: string; offen?: boolean }
const hut = (id: string, name: string, kollektion: string, v: string, r: string, h: string, offen = false): KollektionHut =>
  ({ id, name, kollektion, vorne: innen(v), profil: innen(r), hinten: innen(h), ...(offen ? { offen } : {}) });

export const KOLLEKTION_HUETE: KollektionHut[] = [
  hut("hut.regenkappe", "Regenkappe", "regenlinie", RV, RR, RH),
  hut("hut.schirmmuetze", "Schirmmütze", "nachtzug", NV, NR, NH),
  hut("hut.bluetenband", "Blütenband", "osterfahrt", BV, BR, BH, true),
  hut("hut.seebrise", "Strohhut Seebrise", "seebrise", SV, SR, SH),
  hut("hut.geisterbahn", "Hexenhut Geisterbahn", "geisterbahn", GV, GR, GH),
  hut("hut.zipfelmuetze", "Zipfelmütze", "winterdorf", WV, WR, WH),
];
