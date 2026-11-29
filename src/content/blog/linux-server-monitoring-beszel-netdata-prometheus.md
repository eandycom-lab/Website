---
title: "Linux-Server Monitoring im Vergleich: Monitorix, Beszel, Netdata und Prometheus"
description: "Welches Monitoring passt ins Homelab? Ein detaillierter Vergleich von Monitorix, Beszel, Netdata und Prometheus + Grafana aus der Praxis – inklusive Portainer-Compose-Stack."
pubDate: 2026-11-20T12:00:00
updatedDate: 2026-11-29T18:30:00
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

## 1. Monitorix: Der extrem schlanke Klassiker für Einzel-Hosts

**Monitorix** ist ein klassisches System-Monitoring in Perl, das seine Messwerte in **RRD-Datenbanken (Round Robin Database)** speichert und über einen eigenen eingebauten HTTP-Server als statische Grafiken ausliefert.

**Wie es in der Praxis läuft:**
- **Minimaler Fußabdruck:** Einmal über die Paketquellen installiert (`sudo apt install monitorix`), braucht Monitorix weder Docker noch eine externe Datenbank und belegt dauerhaft kaum Arbeitsspeicher.
- **Konstante Dateigröße:** Durch das RRD-Prinzip wachsen die Datenbankdateien auf der SSD nicht unkontrolliert an – du hast trotzdem Tages-, Wochen-, Monats- und Jahresverläufe für CPU-Last, Temperaturen (`lm-sensors`), Festplatten-I/O, Netzwerkverkehr und Systemdienste.
- **Kein Wartungsaufwand:** Es gibt keine Container-Updates mit Breaking Changes und keine komplexe Konfiguration – `/etc/monitorix/monitorix.conf` anpassen, Dienst neu starten, fertig.

**Wo die Grenzen liegen:**
Monitorix stammt aus der klassischen Linux-Welt vor dem Docker-Boom. Es zeigt dir zuverlässig, wie es dem Host geht, kennt aber keine einzelnen Docker-Container (welcher Stack zieht gerade RAM oder CPU?) und bietet kein modernes zentrales Dashboard über mehrere Server hinweg. Auch Benachrichtigungen bei Schwellwerten sind deutlich schlichter als bei neueren Tools.

---

## 2. Beszel: Schlank wie Monitorix, aber für Docker & Multi-Host gebaut

<img src="/images/logos/beszel.svg" alt="Beszel Logo" style="height: 44px; width: auto; margin-bottom: 0.75rem;" />

**Beszel** überträgt genau diese Sparsamkeit in die Docker-Welt. Die Architektur besteht aus zwei kleinen Go-Programmen: einem zentralen **Hub** (Web-Oberfläche + SQLite-Datenbank) und einem **Agenten**, der auf jedem überwachten Linux-Rechner läuft.

**Was technisch überzeugt:**
- **Sichere Kommunikation per SSH-Key:** Der Hub verbindet sich über einen eigenen SSH-Key mit den Agenten. Du musst auf den Zielservern keine ungeschützten HTTP-Dashboards ins Netz stellen.
- **Container-Metriken ohne Zusatz-Exporter:** Beszel liest über `/var/run/docker.sock` (read-only) sofort CPU-, RAM- und Netzwerkwerte jedes einzelnen Containers aus – inklusive S.M.A.R.T.-Status der SSDs/Festplatten.
- **Eingebaute Warnmeldungen:** Schwellwerte für CPU, RAM, Festplattenplatz, Temperaturen oder offline gegangene Server lassen sich direkt in der Oberfläche an E-Mail, Telegram, Discord, Gotify oder ntfy schicken.

**Wo die Grenzen liegen:**
Beszel setzt auf feste, aufgeräumte Ansichten. Wenn du eigene SQL-ähnliche Abfragen bauen oder Smart-Home- und Netzwerkgeräte mit in dieselben Graphen mischen willst, reicht Beszel nicht aus.

---

## 3. Netdata: Sekundengenaue Diagnose bis tief in den Kernel

<img src="/images/logos/netdata.svg" alt="Netdata Logo" style="height: 44px; width: auto; margin-bottom: 0.75rem;" />

**Netdata** verfolgt einen völlig anderen Ansatz: Statt alle 15 oder 60 Sekunden einen Messpunkt zu sammeln, erfasst Netdata Tausende Metriken **im Sekundentakt** und erkennt laufende Dienste (Webserver, Datenbanken, Docker, ZFS, Systemd-Units) automatisch.

**Was technisch überzeugt:**
- **Unschlagbar bei akuten Problemen:** Wenn ein Server plötzlich träge reagiert, siehst du in Netdata sofort auf die Sekunde genau, ob I/O-Wait, ein einzelner Container, Speicher-Swapping oder Netzwerk-Drops dahinterstecken.
- **Zero-Config-Erkennung:** Nach dem Start stehen ohne manuelle Dashboard-Pflege sofort Hunderte vorgefertigte Diagramme bereit.

**Wo die Grenzen liegen:**
Der Sekundentakt kostet dauerhaft spürbar mehr CPU-Zeit und RAM (oft 150–300 MB auf dem Host). Außerdem drängt Netdata bei mehreren Servern stark in Richtung *Netdata Cloud*, wenn man nicht selbst einen Parent-Child-Stream aufbaut. Für Dauer-Monitoring kleiner Mini-PCs ist das oft zu viel Last.

---

## 4. Prometheus + Grafana: Der maximale Baukasten

<img src="/images/logos/prometheus.svg" alt="Prometheus Logo" style="height: 44px; width: auto; margin-bottom: 0.75rem;" />

Die Kombination aus **Prometheus** (Zeitreihendatenbank), **Node Exporter** (Host-Metriken), **cAdvisor** (Container-Metriken) und **Grafana** (Visualisierung) ist der Standard in größeren Infrastruktur-Umgebungen.

**Was technisch überzeugt:**
- **Beliebige Datenquellen kombinieren:** Neben Linux-Hosts lassen sich auch Switches, Router (SNMP), Proxmox, Home Assistant oder eigene Skripte in gemeinsamen Dashboards auswerten.
- **Volle Kontrolle:** Eigene PromQL-Abfragen, flexible Aufbewahrungszeiten und komplexe Alert-Regeln.

**Wo die Grenzen liegen:**
Du betreibst mindestens drei bis vier Container parallel, pflegst Scrape-Configs in `prometheus.yml` und importierst oder baust Grafana-Dashboards. Für ein bis drei Homelab-Server steht der Wartungsaufwand in keinem guten Verhältnis zum Nutzen.

---

## Einordnung aus der Praxis: Wann welches Tool?

- **Bleib bei Monitorix**, wenn du einen einzelnen Linux-Server ohne viele Docker-Container betreibst, Wert auf minimale Systemlast legst und dir klassische Langzeit-Graphen direkt auf dem Host reichen.
- **Nimm Beszel**, wenn du Docker-Stacks einsetzt, Container-Verbrauch und S.M.A.R.T.-Werte sehen willst, Warnmeldungen auf dein Smartphone brauchst oder mehrere Linux-Rechner in einer Oberfläche bündeln möchtest.
- **Nutze Netdata** gezielt als Diagnose-Werkzeug auf Maschinen mit Lastproblemen.
- **Setze auf Prometheus + Grafana**, wenn du ohnehin eine zentrale Metrik-Plattform für Netzwerk, Server und weitere Systeme aufbauen willst.

---

## Beszel als Portainer-Stack aufsetzen

Beszel lässt sich als kombinierter **Docker-Compose-Stack** unter `/opt/stacks/beszel` betreiben – der Hub und der lokale Agent für denselben Server laufen dabei gemeinsam in einer Datei:

![Beszel Hub und Agent Multi-Node-Architektur](/images/linux-server-monitoring-beszel-netdata-prometheus-3.webp)

### Schritt 1: Hub in Portainer starten & Public Key kopieren

1. Öffne Portainer (`https://<DEINE-SERVER-IP>:9443`) und gehe zu **Stacks → + Add stack**.
2. Vergib als Namen **`beszel`** und füge zunächst diesen Stack ein (der Agent folgt direkt im zweiten Schritt, sobald wir den Schlüssel vom Hub haben):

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

3. Klicke auf **Deploy the stack** und öffne im Browser `http://<DEINE-SERVER-IP>:8090`.
4. Lege deinen Admin-Account an und klicke oben rechts auf **System hinzufügen** (*Add System*):
   - **Name:** z. B. `userv`
   - **Host / IP:** `127.0.0.1` (da der Agent gleich auf demselben Host läuft)
   - **Port:** `45876`
5. Kopiere den angezeigten **Public Key** (`ssh-ed25519 ...`) in die Zwischenablage.

---

### Schritt 2: Lokalen Agenten im selben Portainer-Stack ergänzen

1. Gehe in Portainer zurück zu **Stacks → beszel → Editor** und ergänze den `beszel-agent` unterhalb von `beszel` (ersetze dabei den Platzhalter hinter `KEY:` mit deinem kopierten Schlüssel):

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

2. Klicke unten auf **Update the stack**.
3. Wechsle zurück ins Beszel-Dashboard (`http://<DEINE-SERVER-IP>:8090`) und bestätige im Dialog **System hinzufügen**: Nach wenigen Sekunden wechselt der Statuspunkt neben deinem Server von Grau auf **Grün** und zeigt Host-Last, Festplatten, S.M.A.R.T.-Werte und alle laufenden Docker-Container an.

*(Weitere Linux-Server bindest du nach demselben Prinzip an: Im Hub ein neues System mit dessen IP anlegen und auf dem Zielrechner nur den `beszel-agent`-Teil als eigenen Portainer-Stack starten.)*