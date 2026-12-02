import type { Locale } from "../seo";
import type { SiteLinks } from "../site-defaults";

/**
 * The legal text as it stood in the code before the CMS, as Lexical JSON –
 * what the “Imprint & privacy” global is seeded with at the first start
 * (legal/seed.ts), and what the page shows without a database.
 *
 * Written with a few small helpers instead of raw JSON: the nodes are the
 * ones the admin's editor writes itself (globals/legal.ts).
 */

type Node = Record<string, unknown>;

const text = (value: string): Node => ({
  type: "text",
  text: value,
  format: 0,
  style: "",
  mode: "normal",
  detail: 0,
  version: 1,
});

const element = (type: string, children: Node[], extra: Node = {}): Node => ({
  type,
  children,
  direction: "ltr",
  format: "",
  indent: 0,
  version: 1,
  ...extra,
});

const h2 = (value: string) => element("heading", [text(value)], { tag: "h2" });
const h3 = (value: string) => element("heading", [text(value)], { tag: "h3" });

/** A paragraph; strings are text, nodes (a site link) go in as they are. */
const p = (...parts: (string | Node)[]) =>
  element(
    "paragraph",
    parts.map((part) => (typeof part === "string" ? text(part) : part)),
    { textFormat: 0, textStyle: "" }
  );

let counter = 0;
/** Block ids as Payload makes them – 24 hex digits, stable for one seed. */
const id = () => (counter++).toString(16).padStart(24, "0");

const block = (blockType: string): Node => ({
  type: "block",
  format: "",
  version: 2,
  fields: { id: id(), blockName: "", blockType },
});

const siteLink = (link: keyof SiteLinks, label: string): Node => ({
  type: "inlineBlock",
  version: 1,
  fields: { id: id(), blockName: "", blockType: "siteLink", link, label },
});

const root = (children: Node[]) => ({
  root: element("root", children),
});

const german = () =>
  root([
    h2("Impressum"),
    h3("Angaben gemäß § 5 DDG"),
    block("address"),
    h3("Kontakt"),
    block("contactForm"),
    h3("Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV"),
    block("address"),

    h2("Datenschutz"),
    h3("Verantwortlicher"),
    p("Maximilian Weber, Anschrift siehe oben."),
    h3("Verarbeitung im Browser"),
    p(
      "Zeichnungen, hochgeladene SVGs und die erzeugten 3D-Modelle werden in deinem Browser verarbeitet und nicht an den Server übertragen – es sei denn, du stellst einen Keks online (siehe „Online-Kekse und Kurzlinks“). Ein geteilter Link enthält die Form im Teil hinter dem „#“; dieser Teil wird vom Browser nicht an den Server gesendet. Das gilt auch für Grußkarten samt Namen und Nachricht."
    ),
    p(
      "Sprache und Maßeinheit werden im lokalen Speicher deines Browsers abgelegt, damit sie beim nächsten Besuch erhalten bleiben – ebenso die Kreationen, die du als Keks speicherst (Link, Name, Größe und Umriss). Solange du sie nicht online stellst, verlassen sie deinen Browser nicht; „Aufessen“ löscht einen Keks. Ohne Konto setzt die Seite keine Cookies (nur gebackene), mit Konto nur das Anmelde-Cookie. Analyse- oder Tracking-Dienste Dritter kommen nicht zum Einsatz."
    ),
    p(
      "Die Schriftart „Pally“ (Indian Type Foundry, über Fontshare) wird vom eigenen Server geladen. Beim Aufruf werden dafür keine Daten an Dritte übertragen."
    ),
    h3("Online-Kekse und Kurzlinks"),
    p(
      "Einen Keks kannst du online stellen. Dann liegt er in deinem Konto – Link samt Zeichnung, Name, Größe und Umriss – und ist auf allen Geräten da, auf denen du angemeldet bist. Hast du noch kein Konto, entsteht es dabei. Es hat weder Namen noch E-Mail-Adresse: Der Server erzeugt eine Passphrase aus drei Wörtern, manche mit einer Zahl, und zeigt sie dir ein einziges Mal; gespeichert wird nur ein daraus abgeleiteter Schlüssel, aus dem sich die Passphrase nicht zurückgewinnen lässt, und wann das Konto angelegt, zuletzt besucht und zuletzt mit der Passphrase angemeldet wurde."
    ),
    p(
      "Außerdem merkt sich das Konto, auf welcher Art von Gerät du es anlegst, dich anmeldest oder es benutzt – so grob wie die Statistik: Geräteklasse, Betriebssystem und Browser mit Hauptversion (etwa Smartphone, iOS 18, Safari 18) und den Tag, an dem es dort zuletzt benutzt wurde, für höchstens zehn solcher Geräteprofile. Keine IP-Adresse, keine Gerätekennung – ein solches Profil teilen sich viele Geräte. So sehe ich, auf welchen Arten von Geräten die Konten benutzt werden. In der Verwaltung der Seite trägt jedes Konto außerdem einen internen Namen, den nur ich sehe – anfangs zwei ausgedachte Wörter, die ich ändern kann. Beides wird mit dem Konto gelöscht. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO."
    ),
    p(
      "Ein Online-Keks hat einen Kurzlink. Der speichert nur die Form des Ausstechers: Im Link steht statt der Form ein Code, mit dem die Seite sie vom Server holt; Name, Größe, Empfänger, Absender und Nachricht bleiben im Link und erreichen den Server so nicht. Wer einen Kurzlink hat, kann die Form dahinter abrufen. Damit ich Kurzlinks in der Verwaltung der Seite auseinanderhalten kann, erzeugt mein Server aus der ohnehin gespeicherten Form ein Vorschaubild des Ausstechers. Es liegt auf dem Server, ist nur in der Verwaltung zu sehen und nie öffentlich und wird mit dem Kurzlink gelöscht – ebenso, wenn du den Kurzlink auf eine neue Version umstellst."
    ),
    p(
      "Angemeldet bleibst du über ein Cookie („ccm-account“), das nur die Kennung deines Kontos trägt, signiert ist und nach 180 Tagen ohne Besuch abläuft – jeder Besuch verlängert es; Abmelden löscht es. Deine Passphrase merkt sich der Browser, in dem du das Konto angelegt oder dich angemeldet hast (lokaler Speicher), damit du sie im Konto nachsehen kannst; sie verlässt ihn dafür nicht, und Abmelden löscht sie dort. Gegen Missbrauch hält der Server beim Anlegen, Anmelden, Online-Stellen und Öffnen von Kurzlinks deine IP-Adresse höchstens eine Stunde im Arbeitsspeicher."
    ),
    p(
      "Einen Keks kannst du jederzeit wieder offline nehmen oder aufessen – dann ist er aus dem Konto verschwunden, und sein Kurzlink funktioniert nicht mehr. Das ganze Konto löschst du im Konto; deine Kekse bleiben dann nur in deinem Browser. Ohne Besuch wird ein Konto nach 180 Tagen mit allem gelöscht, eines, in dem nichts online liegt, schon nach 30 Tagen ohne Besuch. Ausgenommen sind nur einzelne Konten, die ich ausdrücklich dauerhaft stelle, etwa meine eigenen; nur für solche kann ich auch eine neue Passphrase vergeben und hinterlegen. Ich kann ein Konto niemandem zuordnen – dafür gibt es nur die Passphrase. Geht sie verloren, kann ich sie nicht wiederherstellen, und Auskunft, Löschung oder Herausgabe einzelner Konten auf Anfrage ist mir ohne sie nicht möglich (Art. 11 DSGVO); das Konto wird dann wie jedes unbesuchte nach 180 Tagen gelöscht. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO; das Anmelde-Cookie ist für das Konto unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG)."
    ),
    h3("Hosting und Server-Logfiles"),
    p(
      "Die Website wird bei der Hetzner Online GmbH, Industriestr. 25, 91710 Gunzenhausen, Deutschland, gehostet; es besteht ein Vertrag zur Auftragsverarbeitung. Beim Aufruf werden technisch notwendige Daten (IP-Adresse, Datum und Uhrzeit, aufgerufene Datei, Browsertyp und Betriebssystem) in Server-Logfiles verarbeitet, um die Website bereitzustellen und ihre Sicherheit zu gewährleisten. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO."
    ),
    h3("Statistik"),
    p(
      "Damit ich sehe, ob und wie der Cookie Cutter Maker genutzt wird, meldet die Seite beim Aufruf und bei einzelnen Aktionen (etwa Download, Teilen oder Karte erstellen) eine kurze Nachricht an meinen Server. Gespeichert werden dazu nur grobe Angaben: aufgerufene Seite, grobe Herkunft (etwa „Google“ oder „direkt“, nie die vollständige Adresse), Geräteklasse, Betriebssystem und Browser mit Hauptversion, die bevorzugte Sprache deines Browsers, das Land und der Zeitpunkt. Hast du beim Anlegen deines Kontos oder beim Anmelden zugestimmt und bist angemeldet, wird ein Aufruf außerdem deinem Konto zugeordnet; dafür liest der Server die Kennung des Kontos aus dem Anmelde-Cookie. So sehe ich, welche Aufrufe – auch über mehrere Besuche hinweg – von demselben Konto stammen. Das Konto selbst hat keinen Namen und keine E-Mail-Adresse. Rechtsgrundlage dafür ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO, § 25 Abs. 1 TDDDG), die du jederzeit widerrufen kannst: Abmelden beendet die Zuordnung, Löschen des Kontos hebt sie auf – seine Aufrufe verlieren sie dann. Zeichnungen, Namen und Nachrichten werden nie übertragen. Öffnest, speicherst, lädst oder teilst du einen Ausstecher, zähle ich nur einen kurzen, nicht umkehrbaren Fingerabdruck seiner Form und woher er kam (etwa Link, Kurzlink oder Vorlage). Daraus lässt sich die Zeichnung nicht wiederherstellen, Name, Maße und eingeprägte Texte gehören nicht dazu."
    ),
    p(
      "Das Land ermittelt mein Server aus deiner IP-Adresse mit einer Datenbank auf dem Server selbst. Die IP-Adresse wird dafür nur in diesem Moment verwendet und nie gespeichert; es gehen keine Daten an Dritte."
    ),
    p(
      "Damit ich sehe, wie man sich durch die Seite bewegt, werden die Aufrufe und Aktionen eines Besuchs über eine Zufallszahl verknüpft, die nur im Arbeitsspeicher deines Browsers existiert, solange der Tab offen ist. Sie wird nicht auf deinem Gerät gespeichert (kein Cookie, kein lokaler Speicher), ist nach einem Neuladen oder Schließen vergessen und erkennt dich bei einem späteren Besuch nicht wieder – nur deine Anmeldung verbindet Besuche, solange du angemeldet bist (siehe oben). Einem Menschen lässt sich ein Eintrag nicht zuordnen."
    ),
    p(
      "Die Einträge werden nach 90 Tagen gelöscht; nur die Seitenaufrufe bewahre ich anonym auf – ohne Bezug zu Besuch oder Konto, auf die Stunde gerundet. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO. Sendet dein Browser das Signal „Global Privacy Control“, wird nichts gezählt. Länderdaten: IP Geolocation by DB-IP (db-ip.com), CC BY 4.0."
    ),
    h3("Kontaktformular"),
    p(
      "Wenn du mir über das Formular schreibst, gehen Name, E-Mail-Adresse und Nachricht per E-Mail an mich – verschickt über den Versanddienst Resend (Resend, Inc., USA). Gespeichert wird auf dem Server nichts. Ich nutze die Angaben nur, um dir zu antworten, und lösche die Mail, wenn die Sache erledigt ist (Art. 6 Abs. 1 lit. b und f DSGVO). Gegen Missbrauch hält der Server deine IP-Adresse höchstens zehn Minuten im Arbeitsspeicher."
    ),
    h3("Kekse spendieren über PayPal"),
    p(
      "Der Link „Spendier mir ’nen Keks“ führt zu PayPal (PayPal (Europe) S.à r.l. et Cie, S.C.A., 22–24 Boulevard Royal, L-2449 Luxemburg). Daten gehen erst an PayPal, wenn du ihn anklickst; dort gelten die Datenschutzhinweise von PayPal. Schickst du etwas, erhalte ich von PayPal deinen Namen, deine E-Mail-Adresse und den Betrag und nutze sie nur für die Abwicklung und meine Buchhaltung (Art. 6 Abs. 1 lit. b und c DSGVO)."
    ),
    h3("Deine Rechte"),
    p(
      "Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18) und Widerspruch (Art. 21 DSGVO) sowie ein Beschwerderecht bei einer Datenschutzaufsichtsbehörde."
    ),

    h2("Rechte"),
    p(
      "Software, Gestaltung und die Beispiel-Ausstecher sind von mir – alle Rechte vorbehalten. Du darfst sie für dich ausdrucken und benutzen, aber nicht als eigene Modelle auf Plattformen wie MakerWorld, Printables oder Thingiverse hochladen oder verkaufen. Was du selbst zeichnest, gehört dir."
    ),

    h2("Projekt"),
    p(
      "Der Quellcode ist auf ",
      siteLink("source", "GitHub"),
      " einsehbar – alle Rechte vorbehalten: Selbst hosten, kopieren oder weiterverwenden ist ohne meine Erlaubnis nicht gestattet. Wenn dir der Cookie Cutter Maker gefällt, kannst du mir über ",
      siteLink("donate", "PayPal"),
      " einen Keks spendieren."
    ),
  ]);

const english = () =>
  root([
    h2("Legal notice"),
    h3("Information pursuant to § 5 DDG (German Digital Services Act)"),
    block("address"),
    h3("Contact"),
    block("contactForm"),
    h3("Responsible for content pursuant to § 18 (2) MStV"),
    block("address"),

    h2("Privacy"),
    h3("Controller"),
    p("Maximilian Weber, address see above."),
    h3("Processing in your browser"),
    p(
      "Drawings, uploaded SVGs and the generated 3D models are processed in your browser and are not sent to the server – unless you put a cookie online (see “Online cookies and short links”). A shared link carries the shape in the part after the “#”, which browsers do not send to the server. The same goes for greeting cards with their names and message."
    ),
    p(
      "Your language and unit are kept in your browser’s local storage so they persist between visits – and so are the creations you save as cookies (link, name, size and outline). Unless you put them online, they never leave your browser; eating a cookie deletes it. Without an account the site sets no cookies (only baked ones), with one only the login cookie. No third-party analytics or tracking services are used."
    ),
    p(
      "The typeface “Pally” (Indian Type Foundry, via Fontshare) is served from our own server, so no data is sent to third parties to load it."
    ),
    h3("Online cookies and short links"),
    p(
      "You can put a cookie online. It is then kept in your account – its link with the drawing, name, size and outline – and is there on every device you are logged in on. If you have no account yet, one is made for it. It has neither a name nor an email address: the server makes a passphrase of three words, some with a number, and shows it to you once; only a key derived from it is stored, from which the passphrase cannot be recovered, and when the account was created, last visited and last logged into with the passphrase."
    ),
    p(
      "The account also notes what kind of device you create it, log in or use it on – as coarsely as the statistics: device class, operating system and browser with its major version (such as smartphone, iOS 18, Safari 18) and the day it was last used there, for at most ten such device profiles. No IP address, no device identifier – many devices share such a profile. This shows me what kinds of devices the accounts are used on. In the site’s admin each account also carries an internal name only I can see – at first two made-up words, which I can change. Both are deleted with the account. Legal basis: Art. 6 (1) (f) GDPR."
    ),
    p(
      "An online cookie has a short link. It stores only the shape of the cookie cutter: instead of the shape the link carries a code the page uses to fetch it from the server; name, size, recipient, sender and message stay in the link and do not reach the server that way. Anyone with a short link can fetch the shape behind it. So that I can tell short links apart in the site’s admin, my server makes a preview picture of the cookie cutter from the shape stored anyway. It is kept on the server, can only be seen in the admin, is never public and is deleted with the short link – and when you point the short link to a new version."
    ),
    p(
      "You stay logged in through a cookie (“ccm-account”) that carries only your account’s identifier, is signed and expires after 180 days without a visit – every visit renews it; logging out deletes it. The browser in which you created the account or logged in keeps your passphrase (local storage) so you can look it up in the account; it does not leave the browser for that, and logging out deletes it there. Against abuse the server keeps your IP address in memory for at most an hour when you create an account, log in, put a cookie online or open a short link."
    ),
    p(
      "You can take a cookie offline again or eat it at any time – it is then gone from the account and its short link no longer works. You delete the whole account in the account; your cookies then stay only in your browser. An account nobody visits is deleted with everything in it after 180 days – one with nothing online after 30 days without a visit. Exempt are only single accounts I deliberately keep, such as my own; only for those can I also set and keep a new passphrase. I cannot link an account to anyone – only the passphrase can. If it is lost, I cannot restore it, and without it I cannot give access to, delete or hand over a single account on request (Art. 11 GDPR); like every account nobody visits, it is then deleted after 180 days. Legal basis: Art. 6 (1) (b) GDPR; the login cookie is strictly necessary for the account (§ 25 (2) no. 2 TDDDG)."
    ),
    h3("Hosting and server logs"),
    p(
      "The site is hosted by Hetzner Online GmbH, Industriestr. 25, 91710 Gunzenhausen, Germany, under a data processing agreement. When you visit, technically necessary data (IP address, date and time, requested file, browser type and operating system) is processed in server logs to deliver the site and keep it secure. Legal basis: Art. 6 (1) (f) GDPR."
    ),
    h3("Statistics"),
    p(
      "So I can see whether and how Cookie Cutter Maker is used, the site sends a short note to my server when a page is opened and for some actions (such as downloading, sharing or creating a card). Only coarse details are stored: the page, a coarse source (such as “Google” or “direct”, never the full address), device class, operating system and browser with its major version, your browser’s preferred language, the country and the time. If you agreed when creating your account or logging in and are logged in, a page view is also linked to your account; for this the server reads the account’s identifier from the login cookie. This shows me which page views – across visits too – come from the same account. The account itself has no name and no email address. The legal basis is your consent (Art. 6 (1) (a) GDPR, § 25 (1) TDDDG), which you can withdraw at any time: logging out ends the linking, deleting the account removes it – its page views then lose the link. Drawings, names and messages are never sent. When you open, save, download or share a cutter, I count only a short, one-way fingerprint of its shape and where it came from (such as a link, short link or template). The drawing cannot be recovered from it; its name, dimensions and embossed words are not part of it."
    ),
    p(
      "My server determines the country from your IP address using a database on the server itself. The IP address is used for this moment only and never stored; no data goes to third parties."
    ),
    p(
      "To see how people move through the site, the page views and actions of one visit are linked by a random number that exists only in your browser’s memory while the tab is open. It is not stored on your device (no cookie, no local storage), is forgotten when you reload or close the tab, and cannot recognize you on a later visit – only your login links visits, while you are logged in (see above). No entry can be traced to a person."
    ),
    p(
      "Entries are deleted after 90 days; only the page views I keep anonymously – without any link to a visit or account, rounded to the hour. Legal basis: Art. 6 (1) (f) GDPR. If your browser sends the “Global Privacy Control” signal, nothing is counted. Country data: IP Geolocation by DB-IP (db-ip.com), CC BY 4.0."
    ),
    h3("Contact form"),
    p(
      "When you write to me with the form, your name, email address and message reach me by email – sent through the mail service Resend (Resend, Inc., USA). Nothing is stored on the server. I use the details only to answer you and delete the mail once the matter is settled (Art. 6 (1) (b) and (f) GDPR). Against abuse the server keeps your IP address in memory for at most ten minutes."
    ),
    h3("Buying me a cookie via PayPal"),
    p(
      "The “Buy me a cookie” link leads to PayPal (PayPal (Europe) S.à r.l. et Cie, S.C.A., 22–24 Boulevard Royal, L-2449 Luxembourg). No data goes to PayPal until you click it; PayPal’s privacy notice applies there. If you send something, PayPal passes me your name, email address and the amount, which I use only to process it and for my bookkeeping (Art. 6 (1) (b) and (c) GDPR)."
    ),
    h3("Your rights"),
    p(
      "You have the right of access (Art. 15 GDPR), rectification (Art. 16), erasure (Art. 17), restriction of processing (Art. 18) and objection (Art. 21 GDPR), and the right to lodge a complaint with a supervisory authority."
    ),

    h2("Rights"),
    p(
      "The software, the design and the example cookie cutters are mine – all rights reserved. You may print and use them for yourself, but not upload them as your own models to platforms like MakerWorld, Printables or Thingiverse, or sell them. What you draw yourself is yours."
    ),

    h2("Project"),
    p(
      "The source code can be read on ",
      siteLink("source", "GitHub"),
      " – all rights reserved: hosting, copying or reusing it needs my permission. If you like Cookie Cutter Maker, you can buy me a cookie via ",
      siteLink("donate", "PayPal"),
      "."
    ),
  ]);

/** The legal text in a language, as Lexical JSON. */
export const legalSeed = (locale: Locale) =>
  locale === "de" ? german() : english();
