---
title: 'MCP im Homelab: Lokale KI sicher mit Home Assistant & Linux verbinden'
description: Mit dem Model Context Protocol (MCP) greifen lokale LLMs in Open WebUI oder Claude Desktop kontrolliert auf Home Assistant und Linux zu – inkl. Portainer-Stack, MCP Streamable HTTP Setup und Praxisbeispielen.
pubDate: 2026-11-17
updatedDate: 2026-11-30T17:30:00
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

Ohne direkte Schnittstelle bleibt ein Sprachmodell im Homelab ein reiner Text-Berater: Du fragst nach einer Lösung, kopierst Logzeilen in den Chat und tippst jeden Befehl von Hand ab. Auf echte Zustände zu Hause – wie die Temperatur in den Pufferspeichern, den aktuellen PV-Überschuss oder ob der Backofen noch läuft – hat das Modell keinen Zugriff.

Das **Model Context Protocol (MCP)** schließt genau diese Lücke als offener Standard. Wie ein einheitlicher USB-C-Stecker verbindet MCP moderne KI-Oberflächen (*Open WebUI*, *Claude Desktop* oder *Cursor*) direkt mit **Home Assistant** und **Linux-Servern** – ohne eigene Bastel-Skripte und exakt innerhalb der von dir freigegebenen Rechte.

![MCP-Architektur im Homelab: Verbindung zwischen Claude Desktop, Open WebUI/Ollama, Home Assistant und Linux-Servern](/images/model-context-protocol-mcp-homelab-home-assistant-linux-2.webp)

---

## Was dir MCP im Homelab-Alltag konkret abnimmt

| Einsatzbereich | Typische Frage im Chat | Was im Hintergrund passiert |
| :--- | :--- | :--- |
| **Heizung & Pufferspeicher** | *„Wie sieht aktuell die Schichtung in den Pufferspeichern aus und passen Vor- und Rücklauf der Heizkreise zueinander?“* | Die KI liest die freigegebenen Temperatur-Sensoren über MCP live aus und verdichtet sie zu einer schnellen Diagnose. |
| **Energie & Verbraucher** | *„Wie stehen gerade PV-Erzeugung und Netzbezug – lohnt es sich jetzt, Spülmaschine oder Steckdosen zu schalten?“* | Die KI prüft Live-Leistungswerte und schaltet auf Wunsch freigegebene Aktoren. |
| **Klima & Status-Checks** | *„Wo ist aktuell die Luftqualität oder Temperatur auffällig, und wie steht es draußen?“* | Ein kurzer Blick über alle freigegebenen Raum- und Außensensoren, ohne erst verschiedene Dashboards zu öffnen. |
| **YAMLs & Skripte ableiten** | *„Prüfe die aktuellen Heizungs- und Puffersensoren und schreibe mir daraus eine Home-Assistant-Automation als YAML.“* | Das Modell kennt deine echten Entitäts-Namen und Messwerte aus dem Live-Kontext und erzeugt direkt passendes YAML. |

> **Wichtige Grenze bei YAMLs und Skripten:** Über den Home-Assistant-MCP-Server kann das Modell Live-Werte auslesen, Geräte schalten und dir fertige **Home-Assistant-YAMLs** oder **Bash-/Python-Skripte** im Chat schreiben – es legt aber aus Sicherheitsgründen **keine Dateien** direkt auf deinem Server oder in `/config` an.

---

## Deine lokalen Variablen im Überblick (bitte anpassen!)

Damit die folgende Anleitung auf jedem Heimnetz funktioniert, nutzen wir drei Platzhalter, die du durch die Werte deiner eigenen Umgebung ersetzt:

- **`DEINE-HA-IP`:** Die lokale IP-Adresse deines Home-Assistant-Servers im Heimnetz (z. B. `192.168.178.50`) oder deine lokale HTTPS-Domain über einen Reverse Proxy (z. B. `https://ha.deine-lokale-domain.tld`).
- **`DEIN-HA-PORT`:** Standardmäßig **`8123`** bei direktem HTTP-Zugriff (bei Nutzung eines Reverse Proxys mit HTTPS entfällt der Port).
- **`DEIN_LANGLEBIGES_TOKEN`:** Dein persönlicher API-Schlüssel aus Home Assistant (erstellst du gleich in Schritt 2).

---

## Schritt 1: Integrierten MCP-Server in Home Assistant aktivieren

Home Assistant stellt die MCP-Schnittstelle direkt über seine Weboberfläche bereit – auf der Kommandozeile musst du nichts installieren:

1. Öffne Home Assistant im Browser und gehe unten links auf **Einstellungen → Geräte & Dienste**.
2. Klicke unten rechts auf **+ Integration hinzufügen** und suche nach **Model Context Protocol Server**.
3. Bestätige die Einrichtung. Ab sofort läuft der aktuelle **MCP Streamable HTTP**-Endpunkt unter:
   `http://DEINE-HA-IP:8123/api/mcp` (bzw. `https://ha.deine-lokale-domain.tld/api/mcp` hinter einem Reverse Proxy).

### Pflichtschritt für Einsteiger: Sichtbare Geräte eingrenzen (*Expose*)
Standardmäßig soll die KI nicht deinen gesamten Haushalt sehen. Lege deshalb sofort fest, welche Entitäten freigegeben sind:
1. Gehe zu **Einstellungen → Sprachassistenten → Verfügbar machen** (*Expose*).
2. Aktiviere dort gezielt nur die Sensoren, Zähler, Thermostate oder schaltbaren Steckdosen, die du im Chat wirklich benötigst.
3. **Wichtig:** Lasse Türschlösser, Garagentore, Alarmanlagen und Hauptschalter für Server-Steckdosen konsequent deaktiviert.

> **Zwischen-Fazit (Schritt 1):** Dein Home-Assistant-MCP-Server läuft jetzt unter `/api/mcp` und zeigt nach außen nur genau die Entitäten, die du unter *Verfügbar machen* explizit freigeschaltet hast.

---

## Schritt 2: Zugangsschlüssel (Langlebiges Zugriffstoken) erstellen

Damit sich dein KI-Client sicher gegenüber Home Assistant ausweisen kann, benötigt er ein persönliches Token:

1. Klicke in Home Assistant ganz unten links auf **deinen Benutzernamen** (Profil).
2. Wechsle oben auf den Reiter **Sicherheit** und scrolle ganz nach unten zu **Langlebige Zugriffstoken**.
3. Klicke auf **Token erstellen**, vergib einen eindeutigen Namen (z. B. `MCP KI-Assistent`) und kopiere die angezeigte Zeichenkette sofort in deine Zwischenablage.

> **Stolperfalle:** Home Assistant zeigt diesen Schlüssel aus Sicherheitsgründen **nur ein einziges Mal** an. Wenn du das Fenster schließt, ohne ihn zu kopieren, musst du das Token löschen und ein neues anlegen.

---

## Schritt 3: KI-Client verbinden (Open WebUI oder Claude Desktop)

### Variante A: In Open WebUI (Docker / Portainer auf dem Homelab-Server)

Falls Open WebUI noch nicht auf deinem Linux-Server läuft, startest du es in **Portainer** als eigenen Stack (z. B. unter `/opt/stacks/open-webui`):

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

Danach bindest du Home Assistant direkt über die eingebaute MCP-Schnittstelle an:

1. Öffne **Open WebUI** im Browser und gehe in den **Admin-Bereich → Einstellungen → Integrationen → Externe Tool-Server**.
2. Klicke auf **+ Verbindung hinzufügen** und stelle oben rechts den **Typ** unbedingt von `OpenAPI` auf **`MCP Streamable HTTP`** um.
3. Vergib als Name z. B. `HA`, trage als URL `http://DEINE-HA-IP:8123/api/mcp` (oder deine lokale Reverse-Proxy-URL `https://ha.deine-lokale-domain.tld/api/mcp`) ein und wähle bei Authentifizierung **Bearer** mit deinem Home-Assistant-Token.
4. Aktiviere den Schalter neben der URL, klicke auf **Speichern** und prüfe in der Übersicht unter *Externe Tool-Server*, dass der Schalter rechts bei `HA` auf **Ein** steht.
5. **Wichtiger Pflichtschritt am Modell:** Gehe zu **Admin-Bereich → Einstellungen → Modelle**, öffne dein gewünschtes Modell (z. B. `gpt-4.1`, `gpt-4.1-mini` oder ein Tool-fähiges Ollama-Modell) über das **Stift-Symbol**, wähle unter **Werkzeuge** den Eintrag **`HA`** aus und klicke unten rechts auf **Speichern & Aktualisieren**.

> **Typische Stolperfalle in Open WebUI:** Bleibt der Verbindungstyp versehentlich auf `OpenAPI`, versucht Open WebUI `/api/mcp/openapi.json` abzurufen und scheitert. Außerdem brauchst du **kein** älteres Python-Plugin aus dem Open-WebUI-Community-Hub – die native `MCP Streamable HTTP`-Anbindung ersetzt diese Workarounds komplett.

### Variante B: In Claude Desktop (Windows / macOS / Linux)
1. Öffne in Claude Desktop das Menü **Datei → Einstellungen → Entwickler → Konfiguration bearbeiten** (*Edit Config*).
2. Öffne die Datei `claude_desktop_config.json` in einem Texteditor und trage diesen Block ein (passe `DEINE-HA-IP` und `DEIN_LANGLEBIGES_TOKEN` an):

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

## Schritt 4: Live-Test und praxisnahe Prompts für den Alltag

Starte nach der Einrichtung in Open WebUI immer einen **neuen Chat** (bestehende Chats laden nachträglich zugewiesene Modell-Werkzeuge nicht nach) und teste die Verbindung mit einer konkreten Abfrage:

- **Live-Sensoren prüfen:** *„Gib mir eine Liste der aktuellen Sensoren in meinem Home Assistant.“* – Im Chat erscheint der Tool-Aufruf (z. B. `GetLiveContext`) und listet die aktuellen Messwerte deiner freigegebenen Entitäten auf.
- **Heizung & Pufferschichtung bewerten:** *„Prüfe die aktuellen Temperaturen von Vorlauf, Rücklauf und Pufferspeichern. Wirkt irgendein Kreis unplausibel?“*
- **Energie & Lastverschiebung:** *„Wie hoch sind gerade PV-Leistung und Netzbezug – lohnt es sich aktuell, Spülmaschine oder Backofen einzuschalten?“*
- **Automation oder Skript generieren:** *„Schreibe mir auf Basis unserer echten Pufferspeicher-Entitäten eine Home-Assistant-Automation als YAML, die mich benachrichtigt, sobald Puffer oben unter 42 °C fällt.“*

---

## Schritt 5: Sicherheit & Linux-Erweiterung – drei goldene Regeln

Sobald eine KI nicht nur Text erzeugt, sondern echte Schnittstellen aufruft, gelten im Homelab drei klare Leitplanken:

![MCP-Sicherheits- und Berechtigungsmodell im Homelab: Freigegebene Sensoren vs. gesperrte kritische Geräte und Ports](/images/model-context-protocol-mcp-homelab-home-assistant-linux-3.webp)

1. **Keine ungeschützten Portfreigaben:** Der Endpunkt `/api/mcp` gehört ausschließlich ins lokale Heimnetz oder hinter deinen eigenen VPN-Tunnel (z. B. WireGuard auf der FRITZ!Box) – niemals offen ins Internet.
2. **Minimal-Prinzip bei Entitäten:** Gib unter *Verfügbar machen* wirklich nur das frei, was du im Alltag per Chat abfragen oder schalten möchtest.
3. **Lesen vor Schreiben auf Linux-Servern:** Wenn du im nächsten Schritt zusätzlich einen Linux- oder Docker-MCP-Server ergänzt, starte immer mit reinen Lese-Rechten (`docker ps`, `docker logs`, `df -h`), bevor du schreibende Aktionen wie Container-Neustarts freigibst.

---

## Gesamtfazit

Mit dem **Model Context Protocol** über `/api/mcp` wird dein Sprachmodell vom passiven Textgenerator zum echten Werkzeug im Homelab – ohne Cloud-Zwang und ohne veraltete Community-Plugins. Durch den integrierten MCP-Server in Home Assistant, die saubere Einbindung als `MCP Streamable HTTP` in Open WebUI und die gezielte Freigabe über *Verfügbar machen* behältst du jederzeit die volle Kontrolle darüber, welche Sensoren deine KI lesen und welche Schalter sie bedienen darf.
