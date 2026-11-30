---
title: 'MCP im Homelab: Lokale KI sicher mit Home Assistant & Linux verbinden'
description: Mit dem Model Context Protocol (MCP) greifen lokale LLMs in Open WebUI oder Claude Desktop kontrolliert auf Home Assistant und Linux zu ? inkl. Portainer-Stack, MCP Streamable HTTP Setup und Praxisbeispielen.
pubDate: 2026-11-17
updatedDate: 2026-11-30T17:15:00
heroImage: "/images/mcp-homelab-home-assistant-linux.webp"
category: Local AI
tags:
- MCP
- Local AI
- Home Assistant
- Open WebUI
- Linux
- Docker
---

Ohne direkte Schnittstelle bleibt ein Sprachmodell im Homelab ein reiner Text-Berater: Du fragst nach einer L?sung, kopierst Logzeilen in den Chat und tippst jeden Befehl von Hand ab. Auf echte Zust?nde zu Hause ? wie die Temperatur in den Pufferspeichern, den aktuellen PV-?berschuss oder ob der Backofen noch l?uft ? hat das Modell keinen Zugriff.

Das **Model Context Protocol (MCP)** schlie?t genau diese L?cke als offener Standard. Wie ein einheitlicher USB-C-Stecker verbindet MCP moderne KI-Oberfl?chen (*Open WebUI*, *Claude Desktop* oder *Cursor*) direkt mit **Home Assistant** und **Linux-Servern** ? ohne eigene Bastel-Skripte und exakt innerhalb der von dir freigegebenen Rechte.

![MCP-Architektur im Homelab: Verbindung zwischen Claude Desktop, Open WebUI/Ollama, Home Assistant und Linux-Servern](/images/model-context-protocol-mcp-homelab-home-assistant-linux-2.webp)

---

## Was dir MCP im Homelab-Alltag konkret abnimmt

| Einsatzbereich | Typische Frage im Chat | Was im Hintergrund passiert |
| :--- | :--- | :--- |
| **Heizung & Pufferspeicher** | *?Wie sieht aktuell die Schichtung in den Pufferspeichern aus und passen Vor- und R?cklauf der Heizkreise zueinander??* | Die KI liest die freigegebenen Temperatur-Sensoren ?ber MCP live aus und verdichtet sie zu einer schnellen Diagnose. |
| **Energie & Verbraucher** | *?Wie stehen gerade PV-Erzeugung und Netzbezug ? lohnt es sich jetzt, Sp?lmaschine oder Steckdosen zu schalten??* | Die KI pr?ft Live-Leistungswerte und schaltet auf Wunsch freigegebene Aktoren. |
| **Klima & Status-Checks** | *?Wo ist aktuell die Luftqualit?t oder Temperatur auff?llig, und wie steht es drau?en??* | Ein kurzer Blick ?ber alle freigegebenen Raum- und Au?ensensoren, ohne erst verschiedene Dashboards zu ?ffnen. |
| **YAMLs & Skripte ableiten** | *?Pr?fe die aktuellen Heizungs- und Puffersensoren und schreibe mir daraus eine Home-Assistant-Automation als YAML.?* | Das Modell kennt deine echten Entit?ts-Namen und Messwerte aus dem Live-Kontext und erzeugt direkt passendes YAML. |

> **Wichtige Grenze bei YAMLs und Skripten:** ?ber den Home-Assistant-MCP-Server kann das Modell Live-Werte auslesen, Ger?te schalten und dir fertige **Home-Assistant-YAMLs** oder **Bash-/Python-Skripte** im Chat schreiben ? es legt aber aus Sicherheitsgr?nden **keine Dateien** direkt auf deinem Server oder in `/config` an.

---

## Deine lokalen Variablen im ?berblick (bitte anpassen!)

Damit die folgende Anleitung auf jedem Heimnetz funktioniert, nutzen wir drei Platzhalter, die du durch die Werte deiner eigenen Umgebung ersetzt:

- **`DEINE-HA-IP`:** Die lokale IP-Adresse deines Home-Assistant-Servers im Heimnetz (z. B. `192.168.178.50`) oder deine lokale HTTPS-Domain ?ber einen Reverse Proxy (z. B. `https://ha.deine-lokale-domain.tld`).
- **`DEIN-HA-PORT`:** Standardm??ig **`8123`** bei direktem HTTP-Zugriff (bei Nutzung eines Reverse Proxys mit HTTPS entf?llt der Port).
- **`DEIN_LANGLEBIGES_TOKEN`:** Dein pers?nlicher API-Schl?ssel aus Home Assistant (erstellst du gleich in Schritt 2).

---

## Schritt 1: Integrierten MCP-Server in Home Assistant aktivieren

Home Assistant stellt die MCP-Schnittstelle direkt ?ber seine Weboberfl?che bereit ? auf der Kommandozeile musst du nichts installieren:

1. ?ffne Home Assistant im Browser und gehe unten links auf **Einstellungen ? Ger?te & Dienste**.
2. Klicke unten rechts auf **+ Integration hinzuf?gen** und suche nach **Model Context Protocol Server**.
3. Best?tige die Einrichtung. Ab sofort l?uft der aktuelle **MCP Streamable HTTP**-Endpunkt unter:
   `http://DEINE-HA-IP:8123/api/mcp` (bzw. `https://ha.deine-lokale-domain.tld/api/mcp` hinter einem Reverse Proxy).

### Pflichtschritt f?r Einsteiger: Sichtbare Ger?te eingrenzen (*Expose*)
Standardm??ig soll die KI nicht deinen gesamten Haushalt sehen. Lege deshalb sofort fest, welche Entit?ten freigegeben sind:
1. Gehe zu **Einstellungen ? Sprachassistenten ? Verf?gbar machen** (*Expose*).
2. Aktiviere dort gezielt nur die Sensoren, Z?hler, Thermostate oder schaltbaren Steckdosen, die du im Chat wirklich ben?tigst.
3. **Wichtig:** Lasse T?rschl?sser, Garagentore, Alarmanlagen und Hauptschalter f?r Server-Steckdosen konsequent deaktiviert.

> **Zwischen-Fazit (Schritt 1):** Dein Home-Assistant-MCP-Server l?uft jetzt unter `/api/mcp` und zeigt nach au?en nur genau die Entit?ten, die du unter *Verf?gbar machen* explizit freigeschaltet hast.

---

## Schritt 2: Zugangsschl?ssel (Langlebiges Zugriffstoken) erstellen

Damit sich dein KI-Client sicher gegen?ber Home Assistant ausweisen kann, ben?tigt er ein pers?nliches Token:

1. Klicke in Home Assistant ganz unten links auf **deinen Benutzernamen** (Profil).
2. Wechsle oben auf den Reiter **Sicherheit** und scrolle ganz nach unten zu **Langlebige Zugriffstoken**.
3. Klicke auf **Token erstellen**, vergib einen eindeutigen Namen (z. B. `MCP KI-Assistent`) und kopiere die angezeigte Zeichenkette sofort in deine Zwischenablage.

> **Stolperfalle:** Home Assistant zeigt diesen Schl?ssel aus Sicherheitsgr?nden **nur ein einziges Mal** an. Wenn du das Fenster schlie?t, ohne ihn zu kopieren, musst du das Token l?schen und ein neues anlegen.

---

## Schritt 3: KI-Client verbinden (Open WebUI oder Claude Desktop)

### Variante A: In Open WebUI (Docker / Portainer auf dem Homelab-Server)

Falls Open WebUI noch nicht auf deinem Linux-Server l?uft, startest du es in **Portainer** als eigenen Stack (z. B. unter `/opt/stacks/open-webui`):

```yaml
services:
  open-webui:
    image: ghcr.io/open-webui/open-webui:main
    container_name: open-webui
    restart: unless-stopped
    ports:
      - "3000:8080"
    volumes:
      - /opt/stacks/open-webui/data:/app/backend/data
    environment:
      - WEBUI_AUTH=True
      # Optional: Falls du OpenAI-Modelle statt lokalem Ollama nutzt
      # - OPENAI_API_KEY=sk-...
```

Danach bindest du Home Assistant direkt ?ber die eingebaute MCP-Schnittstelle an:

1. ?ffne **Open WebUI** im Browser und gehe in den **Admin-Bereich ? Einstellungen ? Integrationen ? Externe Tool-Server**.
2. Klicke auf **+ Verbindung hinzuf?gen** und stelle oben rechts den **Typ** unbedingt von `OpenAPI` auf **`MCP Streamable HTTP`** um.
3. Vergib als Name z. B. `HA`, trage als URL `http://DEINE-HA-IP:8123/api/mcp` (oder deine lokale Reverse-Proxy-URL `https://ha.deine-lokale-domain.tld/api/mcp`) ein und w?hle bei Authentifizierung **Bearer** mit deinem Home-Assistant-Token.
4. Aktiviere den Schalter neben der URL, klicke auf **Speichern** und pr?fe in der ?bersicht unter *Externe Tool-Server*, dass der Schalter rechts bei `HA` auf **Ein** steht.
5. **Wichtiger Pflichtschritt am Modell:** Gehe zu **Admin-Bereich ? Einstellungen ? Modelle**, ?ffne dein gew?nschtes Modell (z. B. `gpt-4.1`, `gpt-4.1-mini` oder ein Tool-f?higes Ollama-Modell) ?ber das **Stift-Symbol**, w?hle unter **Werkzeuge** den Eintrag **`HA`** aus und klicke unten rechts auf **Speichern & Aktualisieren**.

> **Typische Stolperfalle in Open WebUI:** Bleibt der Verbindungstyp versehentlich auf `OpenAPI`, versucht Open WebUI `/api/mcp/openapi.json` abzurufen und scheitert. Au?erdem brauchst du **kein** ?lteres Python-Plugin aus dem Open-WebUI-Community-Hub ? die native `MCP Streamable HTTP`-Anbindung ersetzt diese Workarounds komplett.

### Variante B: In Claude Desktop (Windows / macOS / Linux)
1. ?ffne in Claude Desktop das Men? **Datei ? Einstellungen ? Entwickler ? Konfiguration bearbeiten** (*Edit Config*).
2. ?ffne die Datei `claude_desktop_config.json` in einem Texteditor und trage diesen Block ein (passe `DEINE-HA-IP` und `DEIN_LANGLEBIGES_TOKEN` an):

```json
{
  "mcpServers": {
    "home-assistant": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "http://DEINE-HA-IP:8123/api/mcp",
        "--header",
        "Authorization: Bearer DEIN_LANGLEBIGES_TOKEN"
      ]
    }
  }
}
```

3. Speichere die Datei und starte Claude Desktop **komplett** neu (unter Windows auch unten rechts im Infobereich beenden).

---

## Schritt 4: Live-Test und praxisnahe Prompts f?r den Alltag

Starte nach der Einrichtung in Open WebUI immer einen **neuen Chat** (bestehende Chats laden nachtr?glich zugewiesene Modell-Werkzeuge nicht nach) und teste die Verbindung mit einer konkreten Abfrage:

- **Live-Sensoren pr?fen:** *?Gib mir eine Liste der aktuellen Sensoren in meinem Home Assistant.?* ? Im Chat erscheint der Tool-Aufruf (z. B. `GetLiveContext`) und listet die aktuellen Messwerte deiner freigegebenen Entit?ten auf.
- **Heizung & Pufferschichtung bewerten:** *?Pr?fe die aktuellen Temperaturen von Vorlauf, R?cklauf und Pufferspeichern. Wirkt irgendein Kreis unplausibel??*
- **Energie & Lastverschiebung:** *?Wie hoch sind gerade PV-Leistung und Netzbezug ? lohnt es sich aktuell, Sp?lmaschine oder Backofen einzuschalten??*
- **Automation oder Skript generieren:** *?Schreibe mir auf Basis unserer echten Pufferspeicher-Entit?ten eine Home-Assistant-Automation als YAML, die mich benachrichtigt, sobald Puffer oben unter 42 ?C f?llt.?*

---

## Schritt 5: Sicherheit & Linux-Erweiterung ? drei goldene Regeln

Sobald eine KI nicht nur Text erzeugt, sondern echte Schnittstellen aufruft, gelten im Homelab drei klare Leitplanken:

![MCP-Sicherheits- und Berechtigungsmodell im Homelab: Freigegebene Sensoren vs. gesperrte kritische Ger?te und Ports](/images/model-context-protocol-mcp-homelab-home-assistant-linux-3.webp)

1. **Keine ungesch?tzten Portfreigaben:** Der Endpunkt `/api/mcp` geh?rt ausschlie?lich ins lokale Heimnetz oder hinter deinen eigenen VPN-Tunnel (z. B. WireGuard auf der FRITZ!Box) ? niemals offen ins Internet.
2. **Minimal-Prinzip bei Entit?ten:** Gib unter *Verf?gbar machen* wirklich nur das frei, was du im Alltag per Chat abfragen oder schalten m?chtest.
3. **Lesen vor Schreiben auf Linux-Servern:** Wenn du im n?chsten Schritt zus?tzlich einen Linux- oder Docker-MCP-Server erg?nzt, starte immer mit reinen Lese-Rechten (`docker ps`, `docker logs`, `df -h`), bevor du schreibende Aktionen wie Container-Neustarts freigibst.

---

## Gesamtfazit

Mit dem **Model Context Protocol** ?ber `/api/mcp` wird dein Sprachmodell vom passiven Textgenerator zum echten Werkzeug im Homelab ? ohne Cloud-Zwang und ohne veraltete Community-Plugins. Durch den integrierten MCP-Server in Home Assistant, die saubere Einbindung als `MCP Streamable HTTP` in Open WebUI und die gezielte Freigabe ?ber *Verf?gbar machen* beh?ltst du jederzeit die volle Kontrolle dar?ber, welche Sensoren deine KI lesen und welche Schalter sie bedienen darf.
