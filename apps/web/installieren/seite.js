import { abonnieren, aktuelleLage, installationBeobachten, installieren } from "../src/appInstallation.ts";

installationBeobachten();
const find = (selector) => document.querySelector(selector);
const link = new URL("/installieren/", location.origin).href;
const start = find(".install");
const native = find("#native");
const message = find("#state");
const device = aktuelleLage().plattform;
const embedded = /Instagram|FBAN|FBAV|Line\/|TikTok|MicroMessenger|; wv\)/i.test(navigator.userAgent);
find("#embedded").hidden = !embedded;
let selected = device;
let feedback = "";

function refresh() {
  const { alsApp, installiert, direkt } = aktuelleLage();
  const canPrompt = direkt && !alsApp && !embedded && device !== "ios";
  native.hidden = !canPrompt || selected !== device;
  find(".install span").textContent = alsApp
    ? "Zur Karte"
    : canPrompt
      ? "Jetzt installieren"
      : "Kostenlos installieren";
  start.href = alsApp ? "/" : "#installation";
  message.textContent =
    selected !== device
      ? ""
      : feedback ||
        (alsApp
          ? "Du nutzt Radar bereits als App."
          : installiert && !direkt
            ? "Schon installiert? Öffne Radar über das App-Symbol."
            : "");
}

function select(os) {
  selected = os;
  for (const button of document.querySelectorAll("[data-os]")) {
    const active = button.dataset.os === os;
    button.setAttribute("aria-pressed", String(active));
    document.getElementById(button.dataset.os).hidden = !active;
  }
  refresh();
}
for (const button of document.querySelectorAll("[data-os]")) {
  button.onclick = () => select(button.dataset.os);
}
select(device);
abonnieren(refresh);

async function promptUser() {
  feedback = "";
  const result = await installieren();
  feedback =
    result === "installiert"
      ? "Bestätigt! Öffne Radar nach der Installation über das neue Symbol."
      : result === "abgelehnt"
        ? "Du kannst die Installation später über das Browsermenü starten."
        : "Nutze die Schritte im Browsermenü.";
  refresh();
  find("#installation").focus();
}
start.onclick = (event) => {
  select(device);
  if (!native.hidden) {
    event.preventDefault();
    void promptUser();
  }
};
native.onclick = promptUser;
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {
    console.warn("Service Worker derzeit nicht verfügbar.");
  });
}

if (device === "desktop") {
  import("qrcode-generator")
    .then(({ default: makeCode }) => {
      const qr = makeCode(0, "M");
      qr.addData(link);
      qr.make();
      const canvas = find(".qr canvas");
      const count = qr.getModuleCount();
      canvas.width = canvas.height = (count + 8) * 6;
      const context = canvas.getContext("2d");
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "#09182e";
      for (let y = 0; y < count; y++) {
        for (let x = 0; x < count; x++) {
          if (qr.isDark(y, x)) context.fillRect((x + 4) * 6, (y + 4) * 6, 6, 6);
        }
      }
      find(".qr").hidden = false;
    })
    .catch(() => {
      find(".qr").hidden = true;
    });
}
find(".copy").onclick = async function () {
  try {
    await navigator.clipboard.writeText(link);
    this.textContent = "Link kopiert ✓";
  } catch {
    const input = find(".setup input");
    input.hidden = false;
    input.value = link;
    input.select();
    this.textContent = "Link markieren und kopieren";
  }
};

const video = find("video");
const clips = {
  naehe: "In der Nähe",
  route: "Route planen",
  begleiten: "Fahrtbegleitung",
  melden: "Meldung abgeben",
};
for (const button of document.querySelectorAll("[data-clip]")) {
  button.onclick = () => {
    const clip = button.dataset.clip;
    for (const item of document.querySelectorAll("[data-clip]")) {
      item.setAttribute("aria-pressed", String(item === button));
    }
    video.poster = "/anleitung/" + clip + ".jpg";
    video.src = "/anleitung/" + clip + (video.canPlayType("video/webm") ? ".webm" : ".mp4");
    video.setAttribute("aria-label", "App-Aufnahme · " + clips[clip]);
    find("#caption").textContent = "App-Aufnahme · " + clips[clip];
    video.play().catch(() => {
      /* Bedienelemente bleiben verfügbar. */
    });
    if (matchMedia("(max-width: 760px)").matches)
      find(".demo").scrollIntoView({ block: "center", behavior: "instant" });
  };
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) video.pause();
});
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) video.pause();
}).observe(video);

fetch("/api/instanz")
  .then((response) => response.json())
  .then((config) => {
    for (const key of ["impressum", "datenschutz", "quellcode", "spenden"]) {
      if (!config[key]?.startsWith("https://")) continue;
      const anchor = document.getElementById(key);
      anchor.href = config[key];
      if (key === "spenden" && new URL(anchor.href).hostname !== "ko-fi.com")
        anchor.textContent = "Projekt unterstützen ↗";
      anchor.hidden = false;
    }
  })
  .catch(() => {
    /* Ohne API bleibt „Quellen“ sichtbar – dort steht auch der Link zum Quellcode. */
  });
