"""Chromium E2E for the actual editor, account routes, and shared SVG renderer."""
import json
import os
from pathlib import Path
import uuid
from concurrent.futures import ThreadPoolExecutor

from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:4300"
API = BASE + "/api/konto/outfits"
MAIL = "http://127.0.0.1:4310/__test/mail/"
RESULTS = Path(os.environ.get("RADAR_FIGUR_TEST_OUTPUT", "../figur-test-output"))
RESULTS.mkdir(parents=True, exist_ok=True)
report = {}
errors = []


def login(context, playwright, email):
    response = context.request.post(BASE + "/api/auth/link", data={"email": email})
    assert response.status == 202
    mail = playwright.request.new_context()
    response = mail.get(MAIL + email)
    token = response.json()["token"]
    mail.dispose()
    response = context.request.post(BASE + "/api/auth/einloesen", data={"token": token})
    assert response.ok, response.text()


def setup(context):
    context.add_init_script('localStorage.setItem("radar.einfuehrung", "1"); localStorage.setItem("radar.app.spaeter", String(Date.now())); sessionStorage.setItem("radar.app.gefragt", "1")')
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE, wait_until="domcontentloaded")
    # Angemeldet baut die Kontosynchronisierung die Oberfläche nach dem Laden einmal neu auf – erst danach bedienen
    page.wait_for_load_state("networkidle")
    return page


def open_editor(page):
    page.locator(".nav-tab").filter(has_text="Mein Radar").click()
    page.get_by_role("button", name="Figur gestalten", exact=True).click()


def open_outfits(page):
    page.get_by_role("button", name="Outfits", exact=True).click()
    dialog = page.get_by_role("dialog", name="Outfits")
    expect(dialog).to_be_visible()
    return dialog


def flow(browser, playwright):
    first = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    second = browser.new_context(viewport={"width": 1280, "height": 900}, reduced_motion="reduce")
    other = browser.new_context(viewport={"width": 414, "height": 896}, reduced_motion="reduce")
    guest = browser.new_context()
    admin = browser.new_context()
    login(first, playwright, "a@example.org")
    login(second, playwright, "a@example.org")
    login(other, playwright, "b@example.org")
    login(admin, playwright, "admin@example.org")
    page = setup(first)
    open_editor(page)
    photo = page.get_by_role("img", name="Deine Figur", exact=False)
    rotate = page.get_by_role("button", name="Figur nach rechts drehen", exact=True)
    for i, (direction, css) in enumerate([("Vorderansicht", "f-vorne"), ("Profil rechts", "f-seite"), ("Rückenansicht", "f-hinten"), ("Profil links", "f-seite"), ("Vorderansicht", "f-vorne")]):
        expect(photo).to_have_attribute("aria-label", "Deine Figur · " + direction)
        expect(photo.locator("svg." + css)).to_have_count(1)
        if direction == "Profil links":
            assert photo.locator("svg").evaluate("(el) => getComputedStyle(el).transform === 'matrix(-1, 0, 0, 1, 0, 0)'")
        if i < 4:
            rotate.click()

    page.get_by_role("radio", name="Flechtzopf", exact=True).click()
    rotate.click()
    expect(photo.locator(".f-zopf-bewegt")).to_have_count(1)
    page.get_by_role("button", name="Laufprobe").click()
    expect(photo).to_have_class("figur ed-figur fz-laufen")
    assert photo.locator(".f-zopf-bewegt").evaluate("(el) => el.getAnimations().some(a => a.animationName === 'f-zopf-pendeln')")
    page.get_by_role("button", name="Laufprobe").click()
    page.get_by_label("Spitzname").fill("Tramtester")
    page.get_by_role("tab", name="Kleidung", exact=False).click()
    page.get_by_role("radio", name="Cap", exact=True).click()
    page.get_by_role("switch", name="Brille", exact=False).click()
    page.get_by_role("tab", name="Aussehen", exact=False).click()
    expect(page.get_by_role("radio", name="Flechtzopf", exact=True)).to_have_attribute("aria-checked", "true")
    page.locator(".ed-vorschau").screenshot(path=RESULTS / "Editor-Profil.png", animations="disabled")

    dialog = open_outfits(page)
    expect(dialog.get_by_text("Hier erscheinen deine gespeicherten Outfits.")).to_be_visible()
    dialog.get_by_role("button", name="Neues Outfit", exact=False).click()
    expect(dialog.get_by_role("button", name="Speichern")).to_be_disabled()
    dialog.get_by_label("Name").fill("Linie 7 · Nacht")
    dialog.get_by_role("button", name="Speichern").click()
    expect(dialog.get_by_role("button", name="„Linie 7 · Nacht“ anziehen")).to_be_visible()
    entry = first.request.get(API).json()["outfits"][0]
    assert entry["aussehen"]["frisur"] == "flechtzopf" and "spitzname" not in entry["aussehen"]
    dialog.screenshot(path=RESULTS / "Outfits-Mobil.png", animations="disabled")
    page.keyboard.press("Escape")
    expect(dialog).not_to_be_visible()
    expect(page.get_by_role("button", name="Outfits", exact=True)).to_be_focused()

    page2 = setup(second)
    open_editor(page2)
    expect(page2.get_by_role("button", name="Laufprobe")).not_to_be_visible()
    page2.get_by_label("Spitzname").fill("Pendeltest")
    page2.get_by_role("radio", name="Pixie", exact=True).click()
    d2 = open_outfits(page2)
    d2.get_by_role("button", name="„Linie 7 · Nacht“ anziehen").click()
    # Seit der Sicherungsfrage: Ist das aktuelle Aussehen nicht gespeichert, fragt der Dialog vorher nach
    ohne = d2.get_by_role("button", name="Ohne Speichern", exact=True)
    if ohne.is_visible():
        ohne.click()
    expect(d2.get_by_role("status")).to_have_text("„Linie 7 · Nacht“ angezogen.")
    page2.keyboard.press("Escape")
    expect(page2.get_by_role("radio", name="Flechtzopf", exact=True)).to_have_attribute("aria-checked", "true")
    expect(page2.get_by_label("Spitzname")).to_have_value("Pendeltest")
    page2.reload(wait_until="domcontentloaded")
    open_editor(page2)
    d2 = open_outfits(page2)
    expect(d2.get_by_role("button", name="„Linie 7 · Nacht“ anziehen")).to_be_visible()

    page3 = setup(other)
    open_editor(page3)
    d3 = open_outfits(page3)
    expect(d3.get_by_text("Hier erscheinen deine gespeicherten Outfits.")).to_be_visible()
    assert guest.request.get(API).status == 401
    guest_page = setup(guest)
    open_editor(guest_page)
    expect(open_outfits(guest_page).get_by_text("Melde dich an", exact=False)).to_be_visible()
    assert other.request.delete(f"{API}/{entry['id']}").ok
    assert len(first.request.get(API).json()["outfits"]) == 1

    # Cancel, then simulate a temporary failure. The row survives until verified deletion.
    d2.get_by_role("button", name="„Linie 7 · Nacht“ löschen").click()
    expect(d2.get_by_role("heading", name="„Linie 7 · Nacht“ löschen?")).to_be_visible()
    d2.screenshot(path=RESULTS / "Outfit-Loeschbestaetigung.png", animations="disabled")
    page2.keyboard.press("Escape")
    expect(d2.get_by_role("button", name="„Linie 7 · Nacht“ anziehen")).to_be_visible()
    d2.get_by_role("button", name="„Linie 7 · Nacht“ löschen").click()
    page2.route("**/api/konto/outfits/*", lambda route: route.abort())
    d2.get_by_role("button", name="Outfit löschen", exact=True).click()
    expect(d2.get_by_role("alert")).to_contain_text("Keine Verbindung")
    page2.unroute("**/api/konto/outfits/*")
    d2.get_by_role("button", name="Outfit löschen", exact=True).click()
    expect(d2.get_by_text("Hier erscheinen deine gespeicherten Outfits.")).to_be_visible()
    assert first.request.get(API).json()["outfits"] == []
    page2.keyboard.press("Escape")
    expect(page2.get_by_role("radio", name="Flechtzopf", exact=True)).to_have_attribute("aria-checked", "true")

    listing = first.request.get(API)
    assert listing.headers["cache-control"] == "private, no-store"
    assert first.request.post(API, data={**entry, "aussehen": {**entry["aussehen"], "spitzname": "Privat"}}).status == 400
    assert first.request.post(API, data={**entry, "id": "kein-uuid"}).status == 400
    assert first.request.post(API, data=entry, headers={"Origin": "https://example.org"}).status == 403
    assert first.request.post(API, data=entry).status == 201
    assert first.request.post(API, data=entry).status == 201
    assert len(first.request.get(API).json()["outfits"]) == 1
    # Distinct credentials and isolated mode do not use the same private listing.
    admin.add_init_script('localStorage.setItem("radar.testmodus","1")')
    admin_page = setup(admin)
    open_editor(admin_page)
    # Seit dem Testmodus mit eigener Garderobe: Outfits liegen dort nur auf dem Gerät, nie im Konto – keine fremden Einträge
    admin_page.get_by_role("button", name="Outfits", exact=True).click()
    admin_dialog = admin_page.get_by_role("dialog", name="Outfits")
    expect(admin_dialog).to_be_visible()
    expect(admin_dialog.get_by_text(entry["name"], exact=False)).to_have_count(0)
    admin_page.keyboard.press("Escape")
    # Parallel writes at the limit exercise the real PostgreSQL transaction.
    cookie = first.cookies()[0]["value"]
    requests = [{
        **entry, "id": str(uuid.uuid4()), "name": f"Test {i:02d}"
    } for i in range(12)]
    from urllib.request import Request, urlopen
    from urllib.error import HTTPError

    def send(payload):
        req = Request(API, data=json.dumps(payload).encode(),
                      headers={"Content-Type": "application/json", "Cookie": f"radar_sitzung={cookie}"})
        try:
            with urlopen(req, timeout=10) as response:
                return response.status
        except HTTPError as exc:
            return exc.code

    with ThreadPoolExecutor(max_workers=10) as pool:
        statuses = list(pool.map(send, requests))
    # 1 vorhandenes Outfit + 9 parallele Anlagen = Grenze 10 (OUTFIT_LIMIT); die übrigen 3 lehnt der Server ab
    assert statuses.count(201) == 9 and statuses.count(409) == 3, statuses
    assert len(first.request.get(API).json()["outfits"]) == 10
    assert first.request.delete(BASE + "/api/konto").ok
    assert second.request.get(API).status == 401
    for context in (first, second, other, guest, admin):
        context.close()
    report["konto"] = "Drehzyklus, Vorschau, Speicherung, zweiter Browser-Kontext, Kontotrennung, Gast, Admin-Testmodus, Fehler/erneuter Versuch, Bestätigung, idempotenter POST, 10er-Limit mit konkurrierenden Anfragen und Kontolöschung"


def huete_im_editor(browser):
    context = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, reduced_motion="reduce")
    context.add_init_script("""localStorage.setItem("radar.spiel", JSON.stringify({
        gekauft: {"hut.hasenohren": {um: 1, preis: 0}, "hut.cowboy": {um: 1, preis: 0}, "umhang.rot": {um: 1, preis: 0}, "kiez.funkturm": {um: 1, preis: 0}},
        auszeichnungen: {nacht: 1, partner30: 1}
    }))""")
    page = setup(context)
    open_editor(page)
    page.get_by_role("tab", name="Garderobe", exact=False).click()
    drehen = page.get_by_role("button", name="Figur nach rechts drehen", exact=True)
    figur = page.locator(".ed-figur")
    eule = page.locator(".hut-karte").filter(has_text="Nachteulen-Mütze")
    eule.get_by_role("button", name="Aufsetzen", exact=True).click()
    expect(figur.locator(".f-vorne .f-hut .hv circle")).to_have_count(4)
    drehen.click()
    expect(figur.locator(".f-seite .f-hut-gesicht ellipse")).to_have_count(1)
    page.locator(".ed-vorschau").screenshot(path=RESULTS / "Editor-Nachteule-Rechts.png", animations="disabled")
    drehen.click()
    expect(figur.locator(".f-hinten .f-hut .hv")).not_to_be_visible()
    drehen.click()
    expect(figur.locator(".f-seite .f-hut-gesicht ellipse")).to_have_count(1)
    expect(figur).to_have_class("figur ed-figur f-blick-links")
    hase = page.locator(".hut-karte").filter(has_text="Hasenohren")
    hase.get_by_role("button", name="Aufsetzen", exact=True).click()
    expect(figur.locator(".f-hut-ohr")).to_have_count(2)
    expect(figur.locator(".f-hut-gesicht")).to_have_count(0)
    page.locator(".ed-vorschau").screenshot(path=RESULTS / "Editor-Hasenohren-Links.png", animations="disabled")
    cowboy = page.locator(".hut-karte").filter(has_text="Cowboyhut")
    cowboy.get_by_role("button", name="Aufsetzen", exact=True).click()
    drehen.click()
    expect(figur.locator('.f-vorne .f-hut path[fill="#94601d"]')).to_have_count(1)
    page.locator(".ed-vorschau").screenshot(path=RESULTS / "Editor-Cowboyhut-Vorne.png", animations="disabled")
    page.get_by_role("tab", name="Umhänge", exact=False).click()
    page.locator(".hut-karte").filter(has_text="Roter Umhang").get_by_role("button", name="Anziehen", exact=True).click()
    page.get_by_role("tab", name="Begleiter", exact=False).click()
    page.locator(".hut-karte").filter(has_text="Herzballon").get_by_role("button", name="Mitnehmen", exact=True).click()
    drehen.click()
    expect(figur.locator(".f-seite .f-cape-geschlossen")).to_be_visible()  # Umhänge V5: eine geschlossene Fläche
    expect(figur.locator(".f-seite .f-rucksack rect").first).to_be_visible()
    expect(figur.locator(".f-seite .f-antennenhalter")).to_be_visible()
    expect(figur.locator(".f-seite .f-ballon-herz-seite")).to_be_visible()  # mit Umhang ohne sichtbaren Arm (V5)
    expect(figur.locator(".f-seite .f-schal-hals")).to_be_visible()
    page.locator(".ed-vorschau").screenshot(path=RESULTS / "Editor-Accessoires-Profil.png", animations="disabled")
    context.close()
    report["accessoires_editor"] = "Cape und Herzballon im mobilen Inventar angelegt. Schal, Rucksack, Antennenhalter und seitliches Herz im Editor geprüft."
    report["hut_editor"] = "Nachteulen-Mütze und Hasenohren im mobilen Inventar aufgesetzt und in beiden Profilrichtungen geprüft. Cowboyhut im Editor aufgesetzt und von vorn geprüft."


def katalog(browser):
    context = browser.new_context(reduced_motion="reduce", viewport={"width": 1250, "height": 1000})
    page = context.new_page()
    page.route("**/figur-sichtprobe*", lambda route: route.fulfill(
        content_type="text/html", body='<!DOCTYPE html><meta charset="utf-8"><title>Radar-Figuren</title>'
    ))
    page.goto("http://127.0.0.1:4302/figur-sichtprobe" + ("?" + "&".join(key for key, env in (
        ("baseline", "RADAR_FIGUR_BASELINE"), ("hut-baseline", "RADAR_HUT_BASELINE"), ("cowboy-baseline", "RADAR_COWBOY_BASELINE")
    ) if os.environ.get(env))))
    data = page.evaluate("""async () => {
      await import('/src/styles.css');
      const f = await import('/src/figur.ts');
      const h = await import('/src/hute.ts');
      const p = await import('/src/figur-hutprofil.ts');
      const pair = (a, v) => f.figurSvg(f.bereinigen(a), 65, v, 3);
      const haar = [...f.FRISUREN, ...Object.keys(f.SPEZIAL_FRISUREN)];
      const kopf = [...f.KOPF.map((kopf) => ({kopf})), ...h.HUETE.map(({id: hut}) => ({hut, kopf: 'keins'}))];
      const richtungen = ['vorne', 'seite', 'hinten', 'seite'];
      const parse = new DOMParser();
      const fehler = [];
      let geometrie = 0;
      const test = (a, richtung) => {
        const node = parse.parseFromString(pair(a, richtung), 'text/html');
        const svg = node.querySelector('svg');
        if (!svg || svg.querySelectorAll('.f-kopf').length !== 1 || /NaN|undefined/.test(svg.outerHTML)) fehler.push(a);
        for (const attr of svg.querySelectorAll('[fill],[clip-path]')) {
          for (const k of ['fill','clip-path']) {
            const id = /^url\\(#(.+)\\)$/.exec(attr.getAttribute(k) || '')?.[1];
            if (id && !node.getElementById(id)) fehler.push(id);
          }
        }
        geometrie++;
      };
      for (const frisur of haar) for (const option of kopf) for (const blick of richtungen) {
        test({ ...option, frisur, brille: true, schal: true, ohrringe: true, spitzen: '#ef8354' }, blick);
      }
      let hutDrehungen = 0;
      for (const {id, svg: front} of h.HUETE) {
        if (!p.HUT_PROFILE[id]) fehler.push('Profilzeichnung fehlt: ' + id);
        const figur = f.figurErzeugen('mensch', 'Testfigur', { aussehen: f.bereinigen({ hut: id, kopf: 'keins', frisur: 'lang' }) });
        document.body.append(figur.el);
        for (const blick of ['rechts', 'links']) {
          figur.blick(blick);
          const hut = figur.el.querySelector('.f-seite .f-kopf .f-hut-seite');
          const bild = figur.el.querySelector('.f-seite');
          if (!hut || hut.hasAttribute('transform') || hut.innerHTML === front || hut.querySelector('.hv'))
            fehler.push('Frontalgrafik im Hutprofil: ' + id + '/' + blick);
          else {
            const box = hut.getBBox();
            if (box.x < 3 || box.x + box.width > 45 || box.y < -15 || box.y + box.height > 21 ||
              getComputedStyle(bild).transform !== (blick === 'links' ? 'matrix(-1, 0, 0, 1, 0, 0)' : 'none'))
              fehler.push('Profil außerhalb des Figurenrasters: ' + id + '/' + blick);
            if (id === 'hut.nachteule' || id === 'hut.kuerbis') {
              const augen = hut.querySelector('.f-hut-gesicht');
              const sicht = augen.getBBox();
              if (sicht.x < 31.7 || sicht.width > 5 || (id === 'hut.nachteule' && (augen.querySelectorAll('ellipse').length !== 1 ||
                Number(augen.querySelector('ellipse').getAttribute('rx')) >= Number(augen.querySelector('ellipse').getAttribute('ry')))))
                fehler.push('Frontales Tiergesicht oder Kürbisgesicht: ' + id);
            }
            if (id === 'hut.hasenohren') {
              const nah = hut.querySelector('.f-hut-ohr-nah').getBBox();
              const fern = hut.querySelector('.f-hut-ohr-fern').getBBox();
              const ueberlappung = Math.min(nah.x + nah.width, fern.x + fern.width) - Math.max(nah.x, fern.x);
              if (ueberlappung < 1.6 || nah.width > 5.4 || fern.width > 5.4) fehler.push(['Hasenohren stehen nebeneinander', ueberlappung, nah.width, fern.width]);
            }
            if (hut.querySelector('.f-hut-schirm')) {
              const schirm = hut.querySelector('.f-hut-schirm').getBBox();
              if (schirm.x < 29 || schirm.x + schirm.width < 40) fehler.push('Schirm zeigt nicht nach vorn: ' + id);
            }
          }
          hutDrehungen++;
        }
        figur.stoppen();
        figur.el.remove();
        for (const blick of richtungen) test({hut: id, kopf: 'kopftuch', frisur: 'lang'}, blick);
      }
      for (const art of ['umhang', 'begleiter']) for (const {id} of h.AUSSTATTUNG[art]) for (const blick of richtungen) {
        test({ [art]: id, frisur: 'lang', kopf: 'keins' }, blick);
      }
      for (const unten of f.UNTEN) for (const bart of f.BART) for (const anstecker of f.ANSTECKER) for (const blick of richtungen) {
        test({ unten, bart, anstecker, schal: true, schalMuster: 'fan' }, blick);
      }

      const pixels = (svg, bereich = [0, 0, 480, 620]) => new Promise((resolve, reject) => {
        const image = new Image();
        const canvas = document.createElement('canvas');
        canvas.width = 480; canvas.height = 620;
        image.onload = () => {
          const ctx = canvas.getContext('2d');
          ctx.drawImage(image, 0, 0, 480, 620);
          resolve(ctx.getImageData(...bereich));
        };
        image.onerror = reject;
        const body = svg.replace(/^<svg[^>]*>/, '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="620" viewBox="0 0 48 62">');
        image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(body);
      });
      const hautProbe = { haut: '#ff2aa8', haar: '#1a5d7c' };
      const nacken = (bild) => {
        let pink = 0;
        for (let x = 137; x <= 148; x++) for (let y = 176; y <= 202; y++) {
          const i = (480 * y + x) * 4;
          const [r, g, b] = bild.data.subarray(i, i + 3);
          if (r > 190 && g < 95 && b > 115) pink++;
        }
        return pink;
      };
      const frei = ['kurz', 'lang', 'zopf', 'dutt', 'locken', 'seitenscheitel', 'frisur-bob', 'frisur-barock', 'frisur-surfer', 'wellen', 'flechtzopf', 'microbob'];
      const pixelProben = [];
      for (const frisur of frei) for (const option of [{kopf:'keins'}, {kopf:'muetze'}, {kopf:'cap'}, {kopf:'kopftuch'}, ...h.HUETE.map(({id: hut}) => ({hut, kopf:'keins'}))]) {
        const a = { ...option, frisur, eigene: hautProbe };
        pixelProben.push(pixels(pair(a, 'seite')).then(bild => ({ name: frisur + '/' + (option.hut || option.kopf), pink: nacken(bild) })));
      }
      const nackenProben = await Promise.all(pixelProben);
      for (const {name, pink} of nackenProben) if (pink > 8) fehler.push('Sichtbare Kopfhaut im Nacken ' + name + ': ' + pink);
      let vergleich = null;
      if (new URL(location.href).searchParams.has('baseline')) {
        const vorher = await import('/src/figur-baseline.tmp.ts');
        const beispiele = ['kurz', 'glatze', 'seitenscheitel', 'undercut'];
        const gleich = await Promise.all(beispiele.flatMap(frisur => ['vorne', 'hinten'].map(async blick => {
          const a = { frisur, kopf: 'keins', schal: false, eigene: hautProbe };
          const [alt, neu] = await Promise.all([pixels(vorher.figurSvg(vorher.bereinigen(a), 65, blick, 0)), pixels(f.figurSvg(f.bereinigen(a), 65, blick, 0))]);
          if (alt.data.some((v, i) => v !== neu.data[i])) fehler.push('Unveränderte Ansicht weicht ab: ' + frisur + '/' + blick);
          return 1;
        })));
        const a = { frisur: 'kurz', kopf: 'muetze', eigene: hautProbe };
        const alt = nacken(await pixels(vorher.figurSvg(vorher.bereinigen(a), 65, 'seite', 3)));
        const neu = nacken(await pixels(pair(a, 'seite')));
        if (alt <= neu || neu > 8) fehler.push('Regression im Mützenprofil');
        vergleich = { unveraenderteAnsichten: gleich.length, sichtbareHautpixelMuetzeVorher: alt, sichtbareHautpixelMuetzeNachher: neu };
      }
      const laengen = { lang: 33, wellen: 38, "frisur-bob": 27, "frisur-barock": 32, "frisur-surfer": 31, zopf: 31, flechtzopf: 38 };
      let laengenProben = 0;
      for (const [frisur, minimum] of Object.entries(laengen)) for (const option of [{kopf:'keins'}, {kopf:'muetze'}, {kopf:'cap'}, ...h.HUETE.map(({id: hut}) => ({hut, kopf:'keins'}))]) {
        const node = parse.parseFromString(pair({ ...option, frisur }, 'seite'), 'text/html');
        const svg = document.adoptNode(node.querySelector('svg'));
        document.body.append(svg);
        const skizze = svg.querySelector('.f-profil-haar')?.getBBox();
        if (!skizze || skizze.y + skizze.height < minimum) fehler.push('Haar endet zu früh: ' + frisur + '/' + (option.hut || option.kopf));
        svg.remove();
        laengenProben++;
      }
      const figur = f.figurErzeugen('mensch', 'Testfigur', { aussehen: f.bereinigen({ frisur: 'flechtzopf', umhang: 'umhang.regenbogen' }) });
      document.body.append(figur.el);
      for (const [zustand, klasse] of [['laufen', '.f-seite'], ['warten', '.f-bank'], ['fahrt', '.f-fahrzeug-svg'], ['ankunft', '.f-vorne']]) {
        figur.blick(zustand === 'laufen' ? 'rechts' : 'vorne');
        figur.zustand(zustand);
        const p = figur.el.querySelector(klasse);
        if (!p || getComputedStyle(p).display === 'none') fehler.push('Pose fehlt: ' + zustand);
      }
      figur.stoppen();
      figur.el.remove();
      let hutVergleich = null;
      if (new URL(location.href).searchParams.has('hut-baseline')) {
        const vorher = await import('/src/figur-hut-baseline.tmp.ts');
        let pixelgleich = 0, neueProfile = 0, neueVorderansichten = 0;
        for (const { id } of h.HUETE) {
          const a = { hut: id, kopf: 'keins', frisur: 'lang', schal: false };
          for (const blick of ['vorne', 'seite', 'hinten']) {
            const alt = await pixels(vorher.figurSvg(vorher.bereinigen(a), 65, blick, 0));
            const neu = await pixels(f.figurSvg(f.bereinigen(a), 65, blick, 0));
            const gleich = !alt.data.some((v, i) => v !== neu.data[i]);
            if (blick === 'seite' && !gleich) neueProfile++;
            else if (blick !== 'seite' && gleich) pixelgleich++;
            else if (blick === 'vorne' && id === 'hut.cowboy' && !gleich) neueVorderansichten++;
            else fehler.push('Unerwarteter Bildvergleich: ' + id + '/' + blick);
          }
        }
        hutVergleich = { pixelgleich, neueProfile, neueVorderansichten };
      }
      const cowboy = { hut: 'hut.cowboy', kopf: 'keins' };
      const spalt = [179, 97, 122, 15];
      const gleich = (a, b) => !a.data.some((v, i) => v !== b.data[i]);
      const referenz = await pixels(pair(cowboy, 'vorne'), spalt);
      let cowboyProben = 0;
      for (const frisur of haar) for (const kopf of ['keins', 'kopftuch']) {
        for (const haut of f.HAUT.keys()) {
          const a = { ...cowboy, kopf, frisur, haut, eigene: { haar: '#17f0bb', kopf: '#c084fc' } };
          if (!gleich(await pixels(pair(a, 'vorne'), spalt), referenz)) fehler.push('Cowboyhut: Hintergrund im Spalt ' + frisur + '/' + haut + '/' + kopf);
          cowboyProben++;
        }
      }
      let cowboyVergleich = null;
      if (new URL(location.href).searchParams.has('cowboy-baseline')) {
        const vorher = await import('/src/figur-cowboy-baseline.tmp.ts');
        const a = { ...cowboy, frisur: 'lang', schal: false, eigene: hautProbe };
        const hautPixel = (bild) => {
          let count = 0;
          for (let i = 0; i < bild.data.length; i += 4) {
            const [r, g, b] = bild.data.subarray(i, i + 3);
            if (r > 190 && g < 95 && b > 115) count++;
          }
          return count;
        };
        const alt = hautPixel(await pixels(vorher.figurSvg(vorher.bereinigen(a), 65, 'vorne', 3), spalt));
        const neu = hautPixel(await pixels(pair(a, 'vorne'), spalt));
        let andereAnsichten = 0;
        for (const blick of ['seite', 'hinten']) {
          if (gleich(await pixels(vorher.figurSvg(vorher.bereinigen(a), 65, blick, 0)), await pixels(f.figurSvg(f.bereinigen(a), 65, blick, 0)))) andereAnsichten++;
          else fehler.push('Cowboyhut hat sich außerhalb der Vorderansicht verändert: ' + blick);
        }
        if (alt === 0 || neu !== 0) fehler.push('Cowboyhut: Hautpixel ' + alt + '/' + neu);
        cowboyVergleich = { sichtbareHautpixelVorher: alt, sichtbareHautpixelNachher: neu, andereAnsichten };
      }
      const rows = [
        ...haar.map(frisur => [frisur, {frisur, kopf: 'keins'}]),
        ...h.HUETE.map(x => [x.name, {hut: x.id, kopf: 'keins', frisur: 'lang'}]),
        ...h.UMHAENGE.map(x => [x.name, {umhang: x.id, kopf: 'keins', frisur: 'flechtzopf'}]),
        ...h.BEGLEITER.map(x => [x.name, {begleiter: x.id, kopf: 'keins', frisur: 'pixie'}]),
      ];
      const figuren = rows.map(([name, a]) => ({ name, svgs: richtungen.map(r => pair(a, r)) }));
      const katalog = document.createElement('main');
      katalog.id = 'sichtprobe';
      katalog.style.cssText = 'background:#f1f5f9;color:#0f172a;width:1250px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;padding:12px';
      for (const {name, svgs} of figuren) {
        const card = document.createElement('section');
        card.style.cssText = 'background:#fff;min-height:120px;padding:9px 5px 3px;border-radius:10px;text-align:center';
        const title = document.createElement('div');
        title.textContent = name;
        card.append(title);
        const box = document.createElement('div');
        box.style.cssText = 'display:flex;justify-content:center;gap:3px;padding-top:23px';
        svgs.forEach((svg, i) => {
          const slot = document.createElement('div');
          slot.className = 'figur' + (i === 3 ? ' f-blick-links' : '');
          slot.style.cssText = 'width:65px;height:87px;flex-shrink:0';
          slot.innerHTML = svg;
          box.append(slot);
        });
        card.append(box);
        katalog.append(card);
      }
      document.body.append(katalog);
      const hutKatalog = document.createElement('main');
      hutKatalog.id = 'hut-sichtprobe';
      hutKatalog.style.cssText = 'background:#f1f5f9;color:#0f172a;width:1250px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;padding:12px';
      for (const {name, svgs} of figuren.slice(haar.length, haar.length + h.HUETE.length)) {
        const card = document.createElement('section');
        card.style.cssText = 'background:#fff;text-align:center;border-radius:10px;padding:9px 5px 6px';
        const title = document.createElement('strong');
        title.textContent = name;
        card.append(title);
        const slots = document.createElement('div');
        slots.style.cssText = 'display:flex;justify-content:center;gap:4px';
        svgs.forEach((svg, i) => {
          const slot = document.createElement('div');
          slot.style.cssText = 'width:96px;font-size:12px;color:#475569';
          const render = document.createElement('div');
          render.className = 'figur' + (i === 3 ? ' f-blick-links' : '');
          render.style.cssText = 'width:96px;height:93px;overflow:hidden';
          render.innerHTML = svg.replace(/^<svg[^>]*>/, '<svg viewBox="1 -15 46 45" width="96" height="93" class="f-svg" style="overflow:hidden">');
          slot.append(render, ['Vorne', 'Rechts', 'Hinten', 'Links'][i]);
          slots.append(slot);
        });
        card.append(slots);
        hutKatalog.append(card);
      }
      document.body.append(hutKatalog);
      const ids = [...katalog.querySelectorAll('[id]')].map(e => e.id);
      if (new Set(ids).size !== ids.length) fehler.push('Doppelte SVG-Kennungen');
      return { haar: haar.length, huete: h.HUETE.length, umhaenge: h.UMHAENGE.length, begleiter: h.BEGLEITER.length, geometrie, hutDrehungen, hutVergleich, cowboyProben, cowboyVergleich, nackenProben: nackenProben.length, laengenProben, zustandsproben: 4, vergleich, fehler, figuren };
    }""")
    assert not data["fehler"], data["fehler"][:10]
    page.locator("#sichtprobe").screenshot(path=RESULTS / "Figuren-Katalog.png", animations="disabled", timeout=20000)
    page.locator("#hut-sichtprobe").screenshot(path=RESULTS / "Hut-Profile.png", animations="disabled", timeout=20000)
    (RESULTS / "svg-daten.json").write_text(json.dumps(data.pop("figuren"), ensure_ascii=False), encoding="utf-8")
    report["katalog"] = data
    context.close()


def accessoires(browser):
    context = browser.new_context(viewport={"width": 1060, "height": 930}, reduced_motion="no-preference")
    page = context.new_page()
    page.route("**/figur-accessoires-test", lambda route: route.fulfill(
        content_type="text/html", body='<!DOCTYPE html><meta charset="utf-8"><title>Radar-Figurenaccessoires</title>'
    ))
    page.goto("http://127.0.0.1:4302/figur-accessoires-test")
    data = page.evaluate("""async () => {
      await import('/src/styles.css');
      const f = await import('/src/figur.ts');
      const h = await import('/src/hute.ts');
      const fehler = [];
      const blicke = ['vorne', 'seite', 'hinten', 'seite'];
      let kleidung = 0;
      const zeichne = (a, blick, stufe) => {
        const node = document.createElement('div');
        node.className = 'figur';
        node.innerHTML = f.figurSvg(f.bereinigen(a), 96, blick, stufe);
        document.body.append(node);
        return node;
      };
      for (const blick of blicke) for (const stufe of [0, 1, 6]) for (const {id: umhang} of h.UMHAENGE) for (const schalMuster of ['uni', 'fan']) {
        const node = zeichne({ frisur: 'lang', kopf: 'keins', umhang, schal: true, schalMuster }, blick, stufe);
        const ring = node.querySelector('.f-schal-hals');
        const sleeve = node.querySelector('.f-arm');
        const box = ring.getBBox();
        if (box.y > 29 || box.y + box.height > 34.3 || (sleeve && !(sleeve.compareDocumentPosition(ring) & Node.DOCUMENT_POSITION_FOLLOWING)))
          fehler.push('Schal sitzt unter den Schultern: ' + blick);
        // Umhänge V5: genau eine geschlossene Stofffläche je Figur, über Schal und Armen, unter dem Kopf;
        // Rucksack im Profil sichtbar, von hinten auf dem Stoff
        const capes = node.querySelectorAll('.f-cape-geschlossen');
        const cape = capes[0];
        if (capes.length !== 1) fehler.push('Umhang nicht genau eine Fläche: ' + umhang + '/' + blick);
        else {
          if (!(ring.compareDocumentPosition(cape) & Node.DOCUMENT_POSITION_FOLLOWING)) fehler.push('Schal liegt über dem Umhang: ' + umhang + '/' + blick);
          if (node.querySelector('.f-arm, .f-handflaeche')) fehler.push('Arm oder Hand sichtbar trotz Umhang: ' + umhang + '/' + blick); // V5: verdeckt
          const kopf = node.querySelector('.f-kopf');
          if (kopf && !(cape.compareDocumentPosition(kopf) & Node.DOCUMENT_POSITION_FOLLOWING)) fehler.push('Umhang liegt über dem Kopf: ' + umhang + '/' + blick);
          const sack = node.querySelector('.f-rucksack');
          if (stufe && blick === 'seite' && !sack) fehler.push('Rucksack im Profil nicht sichtbar: ' + umhang);
          if (stufe && blick === 'hinten' && !(sack && cape.compareDocumentPosition(sack) & Node.DOCUMENT_POSITION_FOLLOWING)) fehler.push('Rucksack liegt hinten unter dem Umhang: ' + umhang);
        }
        const antenne = node.querySelector('.f-antennenhalter');
        if (stufe) {
          const stab = node.querySelector('.f-antennenstab');
          const start = stab.getPointAtLength(0);
          const halter = new DOMPoint(antenne.cx.baseVal.value, antenne.cy.baseVal.value);
          const pack = node.querySelector('.f-rucksack rect');
          const gurt = node.querySelector('.f-rucksack-gurt');
          if (Math.hypot(start.x - halter.x, start.y - halter.y) > .05 ||
              !(pack?.isPointInFill(halter) || gurt?.isPointInStroke(halter)))
            fehler.push('Antenne sitzt neben der Halterung: ' + blick);
        } else if (antenne) fehler.push('Antenne vor dem Ausbau sichtbar');
        node.remove();
        kleidung++;
      }

      f.auraSetzen(3);
      let ankerMessungen = 0;
      let seitenBreite;
      let vorderBreite;
      const figur = f.figurErzeugen('mensch', 'Ballon-Figur');
      figur.pausieren(true);
      f.aussehenSetzen({ begleiter: 'begleiter.herzballon', umhang: 'umhang.rot', frisur: 'kurz', kopf: 'keins', schal: true });
      document.body.append(figur.el);
      for (const blick of ['vorne', 'rechts', 'links', 'hinten']) {
        figur.blick(blick);
        for (const [zustand, aktion, dauer] of [
          ['frei', null, 0], ['laufen', null, 600], ['warten', 'uhr', 2000], ['ankunft', null, 1800],
          ['frei', 'winken', 1800], ['frei', 'strecken', 1500], ['frei', 'hampelmann', 2400],
          ['frei', 'kniebeuge', 2400], ['frei', 'joggen', 2800], ['frei', 'seil', 2400], ['frei', 'ball', 2400], ['frei', 'yoga', 3200],
        ]) {
          for (const klasse of [...figur.el.classList].filter(x => x.startsWith('fa-'))) figur.el.classList.remove(klasse);
          figur.zustand(zustand);
          if (aktion) figur.aktion(aktion);
          const schnur = figur.el.querySelector('.f-svg .f-ballon-schnur');
          const herz = figur.el.querySelector('.f-svg .f-ballon-herz');
          // Ohne Umhang hält die Hand den Ballon; mit Umhang (V5) liegt nur der Griff am Handpunkt unter dem Stoff
          const handflaeche = schnur.closest('.f-arm')?.querySelector('.f-handflaeche');
          const griff = schnur.closest('.f-ballongriff');
          if (blick === 'vorne') vorderBreite = herz.getBBox().width;
          if (blick === 'rechts') seitenBreite = herz.getBBox().width;
          const animationen = figur.el.getAnimations({subtree:true});
          for (const animation of animationen) animation.pause();
          for (const t of [0, dauer*.17, dauer*.28, dauer*.46, dauer*.71]) {
            for (const animation of animationen) animation.currentTime = t;
            const g = handflaeche
              ? new DOMPoint(handflaeche.cx.baseVal.value, handflaeche.cy.baseVal.value).matrixTransform(handflaeche.getScreenCTM())
              : new DOMPoint(0, 0).matrixTransform(griff.getScreenCTM());
            const start = schnur.getPointAtLength(0).matrixTransform(schnur.getScreenCTM());
            const ende = schnur.getPointAtLength(schnur.getTotalLength()).matrixTransform(schnur.getScreenCTM());
            if (Math.hypot(g.x - start.x, g.y - start.y) > .08 || ende.y > start.y - 5)
              fehler.push('Ballonschnur gelöst/umgekippt ' + blick + '/' + zustand + '/' + aktion + '/' + t);
            ankerMessungen++;
          }
        }
      }
      if (!(seitenBreite < vorderBreite - 2)) fehler.push('Herz ist im Profil nicht schmaler');
      figur.zustand('fahrt');
      if (figur.el.querySelector('.f-fahrzeug-svg .f-ballon-herz')) fehler.push('Ballon im Fahrzeugfenster');
      figur.stoppen();
      figur.el.remove();

      const gross = document.createElement('main');
      gross.id = 'accessoires-katalog';
      gross.style.cssText = 'background:#f1f5f9;padding:16px;display:grid;grid-template-columns:repeat(4,240px);gap:10px';
      for (const {id: umhang, name} of h.UMHAENGE) for (let i=0; i<4; i++) {
        const card = document.createElement('section');
        card.style.cssText = 'text-align:center;background:white;border-radius:12px;padding:8px;display:grid;justify-items:center;gap:12px';
        card.append(name + ' · ' + ['Vorne', 'Rechts', 'Hinten', 'Links'][i]);
        const node = zeichne({ frisur: 'kurz', kopf: 'keins', umhang, begleiter: 'begleiter.herzballon', schal: true, schalMuster: 'fan' }, blicke[i], 4);
        node.style.cssText = 'width:140px;height:176px';
        node.querySelector('svg').setAttribute('width', '140');
        node.querySelector('svg').setAttribute('height', '180');
        if (i===3) node.classList.add('f-blick-links');
        card.append(node);
        gross.append(card);
      }
      document.body.append(gross);
      return { kleidung, ankerMessungen, seitenBreite, vorderBreite, fehler };
    }""")
    assert not data["fehler"], data["fehler"][:12]
    page.locator("#accessoires-katalog").screenshot(path=RESULTS / "Schal-Umhang-Antenne-Herzballon.png", animations="disabled")
    context.close()
    report["accessoires"] = data


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.environ.get("RADAR_CHROMIUM"),
        args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    )
    report["chromium"] = browser.version
    # Beim ersten Besuch übernimmt der Service Worker die Seite und lädt sie einmal neu; dieser Test prüft die Figur,
    # nicht den Service Worker – deshalb ist er in allen Kontexten dieses Tests gesperrt.
    neuer_kontext = browser.new_context
    browser.new_context = lambda **optionen: neuer_kontext(**{"service_workers": "block", **optionen})
    flow(browser, playwright)
    huete_im_editor(browser)
    katalog(browser)
    accessoires(browser)
    assert not errors, errors
    (RESULTS / "Ergebnis.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False))
