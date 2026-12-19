/** Kulissen der Kiezkollektionen als eigene SVG-Dateien (Tag/Nacht). */
import FRUEH_TAG from "./kulissen/fruehschicht-tag.svg?url";
import FRUEH_NACHT from "./kulissen/fruehschicht-nacht.svg?url";
import REGEN_TAG from "./kulissen/regenlinie-tag.svg?url";
import REGEN_NACHT from "./kulissen/regenlinie-nacht.svg?url";
import KANAL_TAG from "./kulissen/kanallichter-tag.svg?url";
import KANAL_NACHT from "./kulissen/kanallichter-nacht.svg?url";
import OSTER_TAG from "./kulissen/osterfahrt-tag.svg?url";
import OSTER_NACHT from "./kulissen/osterfahrt-nacht.svg?url";
import SEE_TAG from "./kulissen/seebrise-tag.svg?url";
import SEE_NACHT from "./kulissen/seebrise-nacht.svg?url";
import GEIST_TAG from "./kulissen/geisterbahn-tag.svg?url";
import GEIST_NACHT from "./kulissen/geisterbahn-nacht.svg?url";
import WINTER_TAG from "./kulissen/winterdorf-tag.svg?url";
import WINTER_NACHT from "./kulissen/winterdorf-nacht.svg?url";

/** Kulisse je Kollektion (Tag, Nacht). Nachtzug nutzt die vorhandenen Kanallichter. */
export const KULISSE: Record<string, { tag: string; nacht: string }> = {
  fruehschicht: { tag: FRUEH_TAG, nacht: FRUEH_NACHT }, regenlinie: { tag: REGEN_TAG, nacht: REGEN_NACHT },
  nachtzug: { tag: KANAL_TAG, nacht: KANAL_NACHT }, osterfahrt: { tag: OSTER_TAG, nacht: OSTER_NACHT },
  seebrise: { tag: SEE_TAG, nacht: SEE_NACHT }, geisterbahn: { tag: GEIST_TAG, nacht: GEIST_NACHT }, winterdorf: { tag: WINTER_TAG, nacht: WINTER_NACHT },
};
export const istNacht = (d = new Date()) => d.getHours() < 6 || d.getHours() >= 20;
