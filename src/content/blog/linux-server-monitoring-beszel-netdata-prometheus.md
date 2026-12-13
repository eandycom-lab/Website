---
title: "Linux-Server Monitoring im Vergleich: Monitorix, Beszel, Netdata und Prometheus"
seoTitle: "Linux-Server Monitoring: Beszel, Netdata, Prometheus & Co."
description: "Welches Monitoring passt ins Homelab? Ein detaillierter Vergleich von Monitorix, Beszel, Netdata und Prometheus + Grafana aus der Praxis – inklusive Portainer-Compose-Stack."
pubDate: 2026-11-20T12:00:00
updatedDate: 2026-11-29T19:30:00
heroImage: "/images/linux-server-monitoring-beszel-netdata-prometheus.webp"
category: "Self-Hosting"
tags: ["Linux", "Docker", "Monitoring", "Monitorix", "Beszel", "Netdata", "Prometheus", "Portainer"]
---

Auf einem Linux-Server fallen Probleme oft schleichend auf: Ein Container schreibt heimlich das Log-Volume voll, ein Prozess hängt auf einem Kern fest oder die SSD-Temperaturen steigen im Serverschrank langsam an. Ohne Monitoring merkst du das meist erst, wenn ein Dienst nicht mehr reagiert.

Ich nutze auf meinem eigenen Linux-Host seit Langem **Monitorix** – weil es extrem schlank ist und ohne Ballast läuft. Sobald aber mehrere Docker-Container oder ein zweiter Server dazukommen, stößt ein reines Host-Tool an Grenzen. Deshalb lohnt sich ein genauer Blick auf vier unterschiedliche Ansätze: **Monitorix**, **Beszel**, **Netdata** und **Prometheus + Grafana**.

---

## Die 4 Lösungen im direkten Vergleich

| Kriterium | Monitorix | Beszel | Netdata | Prometheus + Grafana |
| :--- | :--- | :--- | :--- | :--- |
| **Architektur** | Perl-Daemon + RRDtool + eigener Mini-Webserver | Go-Hub (Web-UI + SQLite) + schlanker Go-Agent | C-Daemon mit integriertem Web-Server | Pull-Zeitreihendatenbank + Exporter + Grafana |
| **RAM-Bedarf** | **~15–30 MB** | **~15–25 MB** (Agent) | ~150–300 MB | ~300–500 MB (Gesamt-Stack) |
| **Docker-Container-Stats** | Nur indirekt über Host-Last | **Ja, nativ pro Container** | **Ja, sehr detailliert** | Ja, über cAdvisor |
| **Multi-Server-Übersicht** | Nur rudimentär (Multihost-Links) | **Ja, zentral im Hub** | Ja (lokal einzeln oder Netdata Cloud) | Ja, zentral über Scrape-Targets |
| **Datenhaltung** | Feste RRD-Dateien (kein Wachstum) | SQLite im Hub | Ringbuffer / DBEngine | TSDB auf der Platte |
| **Setup & Pflege** | Sehr gering (`apt install`) | Sehr gering (Compose-Stack) | Gering bis mittel | Hoch (`prometheus.yml`, Dashboards) |
| **Passend für** | Einzelne Linux-Hosts ohne Container-Fokus | Docker-Hosts & 1–10 Server | Echtzeit-Fehlersuche im Sekundentakt | Große Setups & eigene Dashboards |

---

## 1. Monitorix: Schlanker Klassiker für Einzel-Hosts

**Monitorix** ist ein klassisches System-Monitoring in Perl, das Messwerte in **RRD-Datenbanken (Round Robin Database)** speichert und über einen eigenen eingebauten HTTP-Server als Grafiken ausliefert.

**Praxis-Eindrücke:**
- **Geringer Fußabdruck:** Über die Paketquellen installiert (`sudo apt install monitorix`), läuft Monitorix ohne Docker und ohne externe Datenbank und verbraucht kaum Arbeitsspeicher.
- **Konstante Dateigröße:** Durch RRD wachsen die Datenbankdateien auf der SSD nicht unbegrenzt an – Tages-, Wochen-, Monats- und Jahresverläufe für CPU-Last, Temperaturen (`lm-sensors`), Festplatten-I/O, Netzwerk und Dienste bleiben erhalten.
- **Wenig Wartung:** Keine Container-Updates mit Breaking Changes und keine komplexe Konfiguration – `/etc/monitorix/monitorix.conf` anpassen, Dienst neu starten, fertig.

**Grenzen:**
Monitorix kennt keine einzelnen Docker-Container (welcher Stack verbraucht gerade RAM oder CPU?) und bietet kein zentrales Dashboard über mehrere Server hinweg. Auch Benachrichtigungen bei Schwellwerten sind schlichter als bei neueren Tools.

---

## 2. Beszel: Schlank wie Monitorix, aber für Docker & Multi-Host gebaut

<img src="/images/logos/beszel.svg" alt="Beszel Logo" style="height: 44px; width: auto; margin-bottom: 0.75rem;" />

**Beszel** kombiniert einen geringen Ressourcenbedarf mit Docker- und Multi-Host-Funktionen: Ein **Hub** (Web-UI + SQLite) sammelt über einen kleinen **Agenten** die Daten der überwachten Linux-Server ein.

**Stärken:**
- **Verbindung per SSH-Key:** Der Hub verbindet sich über einen eigenen Schlüssel mit den Agenten. Du musst auf den Zielservern keine ungeschützten HTTP-Dashboards öffnen.
- **Container-Metriken ohne Zusatz-Exporter:** Über `/var/run/docker.sock` (read-only) zeigt Beszel CPU-, RAM- und Netzwerkwerte jedes einzelnen Containers sowie S.M.A.R.T.-Daten der Laufwerke an.
- **Warnmeldungen:** Schwellwerte für CPU, RAM, Speicherplatz, Temperaturen oder Ausfälle lassen sich an E-Mail, Telegram, Discord, Gotify oder ntfy schicken.

**Grenzen:**
Beszel bietet feste, übersichtliche Ansichten statt frei zusammenklickbarer SQL-Abfragen oder gemischter Smart-Home-/Netzwerk-Dashboards.

---

## 3. Netdata: Sekundengenaue Diagnose bis in den Kernel

<img src="/images/logos/netdata.svg" alt="Netdata Logo" style="height: 44px; width: auto; margin-bottom: 0.75rem;" />

**Netdata** erfasst Metriken im Sekundentakt und erkennt laufende Dienste automatisch.

**Stärken:**
- **Fehlersuche im Sekundentakt:** Bei akuten Hängern oder Lastspitzen zeigt Netdata sofort, ob I/O-Wait, ein Container, Swapping oder Netzwerkprobleme die Ursache sind.
- **Sofort einsatzbereit:** Viele Diagramme stehen direkt nach dem Start ohne manuelle Pflege zur Verfügung.

**Grenzen:**
Der Sekundentakt benötigt dauerhaft mehr CPU und RAM (oft 150–300 MB). Für Multi-Server-Ansichten wird häufig *Netdata Cloud* genutzt, wenn kein eigener Stream eingerichtet ist.

---

## 4. Prometheus + Grafana: Flexibler Baukasten für größere Setups

<img src="/images/logos/prometheus.svg" alt="Prometheus Logo" style="height: 44px; width: auto; margin-bottom: 0.75rem;" />

Der Stack aus **Prometheus**, **Node Exporter**, **cAdvisor** und **Grafana** passt vor allem dann, wenn viele verschiedene Quellen zusammenlaufen sollen.

**Stärken:**
- **Viele Quellen kombinierbar:** Neben Linux-Hosts lassen sich auch Netzwerkgeräte, VMs, Smart-Home-Systeme oder eigene Exporter abfragen.
- **Volle Kontrolle:** Eigene PromQL-Queries, angepasste Retention und eigene Dashboards.

**Grenzen:**
Mehrere Container, Scrape-Konfigurationen in `prometheus.yml` und Dashboard-Pflege bedeuten spürbar mehr Aufwand als bei Beszel oder Monitorix.

---

## Wann passt welches Tool?

- **Monitorix:** Für einzelne Linux-Server ohne viele Docker-Container, wenn minimale Systemlast und klassische Langzeit-Graphen direkt auf dem Host im Vordergrund stehen.
- **Beszel:** Für Docker-Hosts und 1–10 Server, wenn du Container-Werte, S.M.A.R.T.-Status, Alerts und mehrere Hosts in einer Oberfläche bündeln willst.
- **Netdata:** Gezielt zur Live-Diagnose bei Performance-Problemen.
- **Prometheus + Grafana:** Wenn du eine zentrale Metrik-Plattform für viele unterschiedliche Systeme aufbauen willst.

---

## Beszel als Portainer-Stack aufsetzen

In Portainer legst du den **Beszel-Hub** (Weboberfläche) und den **Beszel-Agent** (Datensammler) als Stack unter `/opt/stacks/beszel` an:

![Beszel Detailansicht mit Host- und Docker-Metriken](/images/linux-server-monitoring-beszel-netdata-prometheus-2.webp)

### Port ändern, falls 8090 schon belegt ist

Falls Port `8090` auf deinem Server bereits durch einen anderen Dienst genutzt wird, änderst du in der `docker-compose.yml` einfach das Port-Mapping vor dem Doppelpunkt – zum Beispiel auf `"8091:8090"` (oder in Portainer unter **Stacks → beszel → Editor** anpassen und auf **Update the stack** klicken). Beszel erreichst du dann unter `http://<DEINE-SERVER-IP>:8091`.

---

### Schritt 1: Hub in Portainer starten & Public Key kopieren

1. Öffne Portainer (`https://<DEINE-SERVER-IP>:9443`) und gehe zu **Stacks → + Add stack**.
2. Vergib als Stack-Namen **`beszel`** und füge zunächst nur den Hub ein:

```yaml
services:
  beszel:
    image: henrygd/beszel:latest
    container_name: beszel-hub
    restart: unless-stopped
    ports:
      - "8090:8090"
    volumes:
      - /opt/stacks/beszel/data:/beszel_data
```

3. Klicke auf **Deploy the stack** und öffne `http://<DEINE-SERVER-IP>:8090` im Browser.
4. Lege deinen Admin-Account an und klicke oben rechts auf **System hinzufügen** (*Add System*):
   - **Name:** z. B. `linux-server-1`
   - **Host / IP:** Trage hier die echte LAN-IP deines Servers ein (z. B. `192.168.178.123`). *Wichtig:* `127.0.0.1` funktioniert im Docker-Bridge-Netzwerk des Hubs oft nicht, weil `127.0.0.1` aus Sicht des Hub-Containers auf sich selbst zeigt statt auf den Host.
   - **Port:** `45876`
5. Kopiere den angezeigten **Public Key** (`ssh-ed25519 ...`).

---

### Schritt 2: Lokalen Agenten im selben Portainer-Stack ergänzen

1. Gehe in Portainer zu **Stacks → beszel → Editor** und **ersetze** den gesamten Inhalt durch diese vollständige Compose-Konfiguration (trage deinen kopierten Public Key hinter `KEY:` ein – achte darauf, dass `beszel-agent:` nicht doppelt vorkommt, sonst meldet Docker Compose `YAMLSemanticError: Map keys must be unique`):

```yaml
services:
  beszel:
    image: henrygd/beszel:latest
    container_name: beszel-hub
    restart: unless-stopped
    ports:
      - "8090:8090"
    volumes:
      - /opt/stacks/beszel/data:/beszel_data

  beszel-agent:
    image: henrygd/beszel-agent:latest
    container_name: beszel-agent
    restart: unless-stopped
    network_mode: host
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
    environment:
      PORT: 45876
      KEY: "ssh-ed25519 HIER_DEINEN_KOPIERTEN_SCHLUESSEL_EINFUEGEN"
```

2. Klicke auf **Update the stack**.
3. Bestätige im Beszel-Dashboard den Eintrag: Nach wenigen Sekunden wechselt der Status auf **Grün**, und CPU, RAM, Festplatten, Temperaturen und Docker-Container erscheinen im Dashboard.

---

### Schritt 3: Weitere Linux-Server anbinden

Einen zweiten oder dritten Linux-Host fügst du **nicht** in den Stack auf dem ersten Server ein, sondern startest den Agenten direkt auf dem jeweiligen Zielrechner:

1. Klicke im Beszel-Hub oben rechts erneut auf **System hinzufügen** (*Add System*), vergib den Namen (z. B. `linux-server-2`), trage die **LAN-IP des zweiten Servers** ein, lasse den Port auf `45876` und kopiere den angezeigten **Public Key**.
2. Öffne **Portainer auf dem zweiten Server** → **Stacks → + Add stack**, vergib den Namen **`beszel-agent`** und starte dort nur den Agenten mit dem kopierten Schlüssel:

```yaml
services:
  beszel-agent:
    image: henrygd/beszel-agent:latest
    container_name: beszel-agent
    restart: unless-stopped
    network_mode: host
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock:ro
    environment:
      PORT: 45876
      KEY: "ssh-ed25519 HIER_DEN_KEY_FUER_DEN_ZWEITEN_SERVER_EINFUEGEN"
```

3. Klicke auf **Deploy the stack** und bestätige im Hub das neue System – kurz darauf erscheint auch der zweite Host mit grünem Status im Dashboard.