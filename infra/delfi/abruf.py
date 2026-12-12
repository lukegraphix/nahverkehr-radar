#!/usr/bin/env python3
"""DELFI-Abruf (0065): meldet sich mit dem Betreiberkonto bei opendata-oepnv.de an und lädt die neueste
deutschlandweite GTFS- bzw. zHV-Datei in einen Ordner. Zugangsdaten nur aus OEPNVDE_EMAIL / OEPNVDE_PASS
(Umgebung), nie auf der Kommandozeile oder im Protokoll. Nur Standardbibliothek.

  python3 -I infra/delfi/abruf.py --erkunden            # nur anmelden und Download-Links auflisten
  python3 -I infra/delfi/abruf.py gtfs /pfad/zum/ordner # neueste GTFS-ZIP laden (überspringt, wenn schon vorhanden)
"""
import html.parser, http.cookiejar, os, re, sys, urllib.parse, urllib.request

BASIS = "https://www.opendata-oepnv.de"
SEITEN = {
    "gtfs": "/ht/de/organisation/delfi/startseite?tx_vrrkit_view%5Baction%5D=details&tx_vrrkit_view%5Bcontroller%5D=View&tx_vrrkit_view%5Bdataset_name%5D=deutschlandweite-sollfahrplandaten-gtfs",
    "zhv": "/ht/de/organisation/delfi/startseite?tx_vrrkit_view%5Baction%5D=details&tx_vrrkit_view%5Bcontroller%5D=View&tx_vrrkit_view%5Bdataset_name%5D=deutschlandweite-haltestellendaten",
}
AGENT = "Nahverkehr-Radar Fahrplan-Update (woechentlich)"


class Formulare(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(); self.formulare = []; self.links = []; self._f = None
    def handle_starttag(self, tag, a):
        a = dict(a)
        if tag == "form": self._f = {"action": a.get("action", ""), "felder": {}}; self.formulare.append(self._f)
        elif tag == "input" and self._f is not None and a.get("name"): self._f["felder"][a["name"]] = a.get("value", "")
        elif tag == "a" and a.get("href"): self.links.append(a["href"])
    def handle_endtag(self, tag):
        if tag == "form": self._f = None


def oeffner():
    jar = http.cookiejar.CookieJar()
    o = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    o.addheaders = [("User-Agent", AGENT)]
    return o


def lesen(o, pfad, daten=None):
    url = pfad if pfad.startswith("http") else BASIS + pfad
    with o.open(urllib.request.Request(url, data=daten), timeout=60) as r:
        return r.read().decode("utf-8", "replace"), r.geturl()


def anmelden(o, seite):
    email, pw = os.environ.get("OEPNVDE_EMAIL"), os.environ.get("OEPNVDE_PASS")
    if not email or not pw: sys.exit("OEPNVDE_EMAIL und OEPNVDE_PASS setzen")
    text, _ = lesen(o, seite)
    p = Formulare(); p.feed(text)
    f = next((f for f in p.formulare if "felogin" in f["action"]), None)
    if not f: sys.exit("Anmeldeformular nicht gefunden")
    felder = dict(f["felder"]); felder.update({"user": email, "pass": pw, "logintype": "login"})
    text, _ = lesen(o, urllib.parse.urljoin(BASIS, html.unescape(f["action"])), urllib.parse.urlencode(felder).encode())
    if re.search(r'name="pass"', text) and not re.search(r"(?i)abmelden|logout", text): sys.exit("Anmeldung fehlgeschlagen")


def downloads(o, seite):
    text, _ = lesen(o, seite)
    p = Formulare(); p.feed(text)
    return [urllib.parse.urljoin(BASIS, html.unescape(h)) for h in p.links if re.search(r"(?i)\.zip|download|fileadmin|dump", h)]


def main():
    o = oeffner()
    if "--erkunden" in sys.argv:
        anmelden(o, SEITEN["gtfs"])
        for art, s in SEITEN.items():
            for l in downloads(o, s): print(art, re.sub(r"(token|hash|key)=[^&]+", r"\1=…", l))
        return
    art, ziel = sys.argv[1], sys.argv[2]
    anmelden(o, SEITEN[art])
    links = [l for l in downloads(o, SEITEN[art]) if re.search(r"(?i)\.zip", l)]
    if not links: sys.exit("kein Download-Link gefunden")
    url = links[0]; name = os.path.basename(urllib.parse.urlparse(url).path)
    pfad = os.path.join(ziel, name)
    if os.path.exists(pfad): print("vorhanden", name); return
    with o.open(urllib.request.Request(url), timeout=3600) as r, open(pfad + ".teil", "wb") as f:
        while True:
            b = r.read(1 << 20)
            if not b: break
            f.write(b)
    os.replace(pfad + ".teil", pfad); print("geladen", name)


if __name__ == "__main__":
    main()
