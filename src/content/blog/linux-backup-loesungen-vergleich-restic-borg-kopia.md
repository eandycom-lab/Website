---
title: "Linux-Backup-Lösungen im Vergleich: Restic, BorgBackup, Kopia & Backrest im Praxistest"
seoTitle: "Linux-Backup im Vergleich: Restic, Borg, Kopia & Backrest"
description: "Welches Open-Source-Backup-Tool passt auf den Linux-Host? Wir vergleichen Restic, BorgBackup, Kopia, Backrest und UrBackup – inklusive Compose-Stack und Portainer-Setup für Backrest."
pubDate: 2026-11-24T19:30:00
updatedDate: 2026-11-29T17:00:00
heroImage: "/images/linux-backup-loesungen-vergleich-restic-borg-kopia.webp"
category: "Linux & OS"
tags: ["Linux", "Backup", "Restic", "BorgBackup", "Kopia", "Backrest", "Portainer", "Docker Compose"]
---

Ein RAID schützt vor dem Ausfall einer Platte, ersetzt aber kein Backup – nicht bei versehentlichem Löschen, kaputten Updates oder Ransomware. Wer einen Linux-Server mit Docker betreibt, braucht eine **3-2-1-Backup-Strategie** (3 Kopien, 2 unterschiedliche Medien, 1 externe/Offsite-Kopie) mit clientseitiger Verschlüsselung und Deduplizierung.

Hier vergleichen wir fünf gängige Open-Source-Backup-Lösungen für Linux und Docker-Hosts – und zeigen anschließend, wie du den Favoriten als Compose-Stack über Portainer oder die Shell einrichtest.

---

## Die 5 Kandidaten im Überblick

| Tool | Web-UI | Cloud / S3 nativ | Passend für |
| :--- | :--- | :--- | :--- |
| **Restic** | Nein (nur CLI) | Ja (S3, B2, SFTP, Rclone) | Skripte, Cronjobs & Offsite-Backups |
| **Backrest** | Ja (modern, Go) | Ja (über Restic / Rclone) | Docker-Hosts mit Weboberfläche |
| **BorgBackup** | Nein (nur CLI / Vorta) | Nein (lokal / SSH) | Linux-zu-Linux & SSH-/Storage-Box-Ziele |
| **Kopia** | Ja (Web & Desktop) | Ja (S3, B2, WebDAV, SFTP) | Gemischte Clients (Linux, Windows, macOS) |
| **UrBackup** | Ja (klassisch) | Nein (lokaler Server) | Viele Clients im lokalen Netz |

---

## 3-2-1-Strategie: Deduplizierung & clientseitige Verschlüsselung

Unabhängig vom Tool braucht ein verlässliches Backup Block-Deduplizierung, clientseitige Verschlüsselung und getrennte Speicherziele:

![3-2-1 Backup-Strategie und clientseitige Verschlüsselung](/images/linux-backup-loesungen-vergleich-restic-borg-kopia-2.webp)

---

## 1. Restic: Statische Binary mit breiter Ziel-Unterstützung

<img src="/images/logos/restic.svg" alt="Restic Logo" style="height: 44px; width: auto; margin-bottom: 0.75rem;" />

**Restic** arbeitet als einzelne Go-Binary ohne externe Abhängigkeiten, zerlegt Daten in Blöcke, dedupliziert über Snapshots hinweg und verschlüsselt Repositories clientseitig.

- **Vorteile:** Ausgereift, plattformübergreifend und unterstützt viele Ziele – darunter lokale Laufwerke, SFTP/Storage-Boxen, S3 sowie über `rclone` weitere Speicheranbieter. Snapshots lassen sich per `restic mount` einhängen.
- **Nachteile:** Nur Kommandozeile. Zeitpläne, Aufbewahrungsregeln (`forget --prune`) und Benachrichtigungen musst du selbst über Systemd-Timer, Cron oder Skripte bauen.

**Einordnung:** Zuverlässiger Unterbau, wenn du lieber skriptest als eine Weboberfläche zu nutzen.

---

## 2. Backrest: Web-Oberfläche auf Basis von Restic

<img src="/images/logos/backrest.svg" alt="Backrest Logo" style="height: 44px; width: auto; margin-bottom: 0.75rem;" />

**Backrest** bringt eine schlanke Web-Oberfläche für Restic mit und nutzt das reguläre Restic-Repository-Format.

- **Vorteile:** Behält das offene Restic-Format bei und ergänzt Zeitpläne, Retention-Regeln, Integritätsprüfungen (`check`), Hooks und Webhooks direkt im Browser. Snapshots und einzelne Dateien lassen sich dort durchsuchen und wiederherstellen.
- **Nachteile:** Wie bei Restic selbst kann `prune` bei sehr großen Repositories mit vielen Kleindateien spürbar Arbeitsspeicher beanspruchen.

**Einordnung:** Passt gut zu einem Docker-Host mit Portainer, weil du den gesamten Stack als `docker-compose.yml` verwaltest und über die Weboberfläche konfigurierst.

---

## 3. BorgBackup: Hohe Kompression & Append-Only über SSH

<img src="/images/logos/borg.svg" alt="BorgBackup Logo" style="height: 44px; width: auto; margin-bottom: 0.75rem;" />

**BorgBackup** (Borg) setzt ebenfalls auf Block-Deduplizierung und Verschlüsselung und erzielt mit Zstandard (`zstd`) oft kompakte Archive.

- **Vorteile:** Schnelle inkrementelle Läufe, gute Kompression und `borg serve --append-only` auf dem Zielserver: Neue Backups lassen sich anhängen, bestehende Archive aber nicht nachträglich überschreiben oder löschen.
- **Nachteile:** Unterstützt nativ nur lokale Pfade und SSH (kein direktes S3 ohne Zusatztools) und bringt kein eigenes Server-Web-UI mit.

**Einordnung:** Stark für Linux-Hosts mit SSH-Zielspeicher, weniger flexibel bei S3- oder Cloud-Zielen.

---

## 4. Kopia: Schnelle Verarbeitung & zentraler Server-Modus

<img src="/images/logos/kopia.svg" alt="Kopia Logo" style="height: 44px; width: auto; margin-bottom: 0.75rem;" />

**Kopia** bietet CLI, Desktop-App und Web-Oberfläche und kann als zentraler Repository-Server für mehrere Clients laufen.

- **Vorteile:** Parallele Verarbeitung, wählbare Verschlüsselungs- und Kompressionsverfahren sowie zentraler Serverbetrieb, bei dem Clients nicht direkt die Zugangsdaten zum eigentlichen Speicherziel kennen müssen.
- **Nachteile:** Kleinere Verbreitung und weniger eingespielte Recovery-Routinen als Restic oder Borg.

**Einordnung:** Sinnvoll, wenn du mehrere unterschiedliche Clients (Linux, Windows, macOS) zentral anbinden willst.

---

## 5. UrBackup: Zentrale Sicherung für Client-Rechner im LAN

<img src="/images/logos/urbackup.png" alt="UrBackup Logo" style="height: 44px; width: auto; margin-bottom: 0.75rem;" />

**UrBackup** arbeitet mit einem zentralen Server und Agenten auf den zu sichernden Rechnern.

- **Vorteile:** Clientübergreifende Deduplizierung und Unterstützung für System-Images zusätzlich zu Datei-Backups.
- **Nachteile:** Auf lokale Netzwerke und direkte Server-Laufwerke ausgelegt; keine native S3-Unterstützung und keine clientseitige Verschlüsselung wie bei Restic oder Borg.

**Einordnung:** Eher für Client-Rechner und VMs im lokalen Netz als für einzelne Docker-Server.

---

## Empfehlung für den Docker-Host: Backrest als Compose-Stack

Auf einem Linux-Host mit [Ubuntu Server, Docker & Portainer](/blog/ubuntu-server-docker-portainer-setup/) lässt sich **Backrest** direkt als Compose-Stack unter `/opt/stacks/backrest` betreiben:

1. **Kein Lock-in:** Gesichert wird in ein Standard-Restic-Repository – du kannst Stände jederzeit auch direkt mit `restic` wiederherstellen.
2. **Compose- und Portainer-fähig:** Die `docker-compose.yml` liegt sauber im Stack-Ordner, lässt sich in Portainer unter **Stacks** pflegen und über *Update the stack* (mit *Re-pull image*) bzw. `docker compose pull && docker compose up -d` aktualisieren.
3. **Gezielte Host-Mounts:** Über read-only Bind-Mounts (`:ro`) sicherst du deine Stack-Verzeichnisse und Konfigurationsdateien, ohne schreibend in die Quellordner einzugreifen:

![Backrest und Restic Docker-Architektur](/images/linux-backup-loesungen-vergleich-restic-borg-kopia-3.webp)

*(Kombiniere deine Backups mit deinem [Linux-Server-Monitoring](/blog/linux-server-monitoring-beszel-netdata-prometheus/), damit fehlgeschlagene Jobs oder voller Speicher auffallen.)*

---

## Backrest mit Docker Compose und Portainer einrichten

### Schritt 1: Stack-Ordner anlegen & Compose-Stack starten

Lege das Ziel fest:
- **Lokales Laufwerk / NAS:** Mounte das Ziel auf dem Host (z. B. `/mnt/backup`) und entferne in der `docker-compose.yml` das `#` vor `- /mnt/backup:/repos`.
- **SFTP / Storage Box / S3:** Dann brauchst du keinen lokalen Mount und trägst die Zugangsdaten direkt in der Weboberfläche ein.

Du kannst den Stack per SSH anlegen oder den `services:`-Teil direkt in **Portainer unter Stacks → + Add stack** einfügen:

```bash
sudo mkdir -p /opt/stacks/backrest/{data,config,cache}
sudo chown -R $USER:$USER /opt/stacks/backrest

cat << 'STACK' > /opt/stacks/backrest/docker-compose.yml
services:
  backrest:
    image: garethgeorge/backrest:latest
    container_name: backrest
    hostname: linux-host
    restart: unless-stopped
    security_opt:
      - no-new-privileges:true
    ports:
      - "9898:9898"
    volumes:
      - /opt/stacks/backrest/data:/data
      - /opt/stacks/backrest/config:/config
      - /opt/stacks/backrest/cache:/cache
      - /opt/stacks:/host/stacks:ro
      - /etc:/host/etc:ro
      # Optional für lokales Laufwerk / NAS:
      # - /mnt/backup:/repos
    environment:
      - BACKREST_DATA=/data
      - BACKREST_CONFIG=/config/config.json
      - XDG_CACHE_HOME=/cache
      - TZ=Europe/Berlin
STACK

cd /opt/stacks/backrest && docker compose up -d
echo "=== Backrest erreichbar unter: http://$(hostname -I | awk '{print $1}'):9898 ==="
```

*(Wenn du den Stack über Portainer angelegt hast, laufen Updates künftig einfach über **Stacks → backrest → Editor → Update the stack** mit aktivierter Option zum Neu-Ziehen des Images.)*

---

### Schritt 2: Repository in der Weboberfläche anlegen

1. Rufe `http://<DEINE-SERVER-IP>:9898` auf und lege Benutzername sowie Passwort für die Weboberfläche fest.
2. Klicke auf **Add Repo**:
   - **Name:** z. B. `lokales-backup` oder `storagebox`
   - **Repository URI:** z. B. `/repos` (lokal/NAS) oder `sftp:<USER>@<USER>.your-storagebox.de:/home/backup`
   - **Password:** Vergib ein starkes Verschlüsselungs-Passwort und bewahre es sicher auf (ohne Passwort keine Wiederherstellung).
3. Klicke auf **Test Configuration** und danach auf **Submit**.

---

### Schritt 3: Backup-Plan anlegen und testen

1. Klicke auf **Add Plan** und wähle dein Repository aus.
2. Trage unter **Paths** die gewünschten Pfade ein, z. B. `/host/stacks` und `/host/etc`.
3. Lege unter **Schedule** den Zeitplan fest (z. B. täglich nachts) und definiere unter **Retention Policy** deine Aufbewahrungsregeln (z. B. 7 tägliche, 4 wöchentliche, 6 monatliche Snapshots).
4. Speichere den Plan und starte mit **Backup Now** den ersten Durchlauf.