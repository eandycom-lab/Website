---
title: "Ubuntu Server, Docker & Portainer: Das perfekte Fundament für dein Homelab"
seoTitle: "Ubuntu Server, Docker & Portainer: Setup fürs Homelab"
description: "Schritt-für-Schritt-Anleitung aus der Praxis: Ubuntu Server 24.04 LTS installieren, SSH sauber einrichten, UFW-Firewall setzen, Docker-Compose-Stacks nutzen und Portainer sowie Webmin aufsetzen."
pubDate: 2026-11-22T16:00:00
updatedDate: 2026-11-29T16:45:00
heroImage: "/images/ubuntu-server-docker-portainer-setup.webp"
category: "Linux & OS"
tags: ["Ubuntu", "Docker", "Portainer", "Webmin", "Homelab", "Self-Hosting"]
---

Für ein stabiles Homelab brauchst du ein schlankes Linux-System, Docker und eine übersichtliche Oberfläche für deine Container. Die Kombination aus **Ubuntu Server 24.04 LTS**, der offiziellen **Docker Engine** und **Portainer CE** läuft zuverlässig im Dauerbetrieb – im lokalen Heimnetz oder von unterwegs über dein eigenes Router-VPN.

Hier ist der komplette Ablauf vom USB-Stick bis zum laufenden Container-Host.

---

## 1. Erstinstallation am Tisch, Betrieb im Serverschrank

Ein Server ohne eigene Grafikoberfläche wird in zwei Schritten aufgesetzt:

1. **Grundinstallation mit Monitor & Tastatur:** Schließe vorübergehend Monitor und Tastatur an den Server an, stecke den USB-Stick mit dem **Ubuntu Server 24.04 LTS ISO** ein und starte den Installer:
   - **Minimale Installation** wählen (keine vorinstallierten Snap-Pakete).
   - **Benutzer anlegen:** Der bei der Installation erstellte Benutzer bekommt unter Ubuntu automatisch `sudo`-Rechte – du musst ihn nachträglich keiner Gruppe hinzufügen. Der `root`-Account bleibt standardmäßig gesperrt.
   - **OpenSSH-Server installieren** aktivieren.
   - Installation durchlaufen lassen, neu starten und warten, bis der **Login-Prompt** erscheint.
2. **Umzug in den Serverschrank & Remote-Zugriff:** Sobald der Login-Prompt steht, ziehst du Monitor und Tastatur ab, stellst den Rechner in den Serverschrank und vergibst im Router eine **feste IP-Adresse (DHCP-Reservierung)**. Danach verbindest du dich vom PC aus per SSH:
   `ssh dein-user@<DEINE-SERVER-IP>`
   Ab jetzt brauchst du keinen Monitor mehr am Server – und kannst alle weiteren Befehle und Compose-Dateien aus diesem Beitrag bequem per **Copy & Paste** vom PC aus ins Terminal einfügen.

---

## 2. Basis-Konfiguration, SSH & UFW-Firewall

### Kein Port-Forwarding: Warum Dienste im Homelab hinter dem VPN bleiben
Dein Homelab gehört nicht ungeschützt ins Internet. Richte am Router **keine Portweiterleitungen** auf Port 22, 80 oder 443 ein. Von unterwegs kommst du über ein eigenes **VPN** (z. B. WireGuard auf der FRITZ!Box oder OPNsense) ins Netz:

![Server-Hardening und VPN-Only-Architektur](/images/ubuntu-server-docker-portainer-setup-2.webp)

Der eigentliche Vorteil dahinter ist Ruhe im Betrieb: Kritische Dienste wie **Vaultwarden**, **Home Assistant** oder ein **Reverse Proxy** (etwa Nginx Proxy Manager) sind nicht direkt aus dem Internet erreichbar. Taucht eine neue Sicherheitslücke auf, musst du nicht sofort unter Zeitdruck nachpatchen. Dazu kommt: Bei vielen Container-Updates fehlt ein klares Changelog oder du erkennst nicht auf Anhieb, ob ein Sicherheitsfix bereits enthalten ist. Ohne offene Ports nach außen bleibt dein Heimnetz trotzdem geschützt.

Wenn du doch einmal einen Webdienst öffentlich ins Internet stellen musst, dann nur in einer sauber abgesicherten Umgebung – oder noch besser direkt bei einem **Hoster deines Vertrauens**, statt dein Heimnetz zu öffnen.

### SSH-Key auf deinem PC erzeugen und testen
Wenn du dich ohne Passwort per SSH-Key anmelden willst, erzeugst du das Schlüsselpaar **lokal auf deinem eigenen PC** – also unter Windows in der **PowerShell** bzw. unter Linux oder macOS im **Terminal** (nicht auf dem Server):

```bash
ssh-keygen -t ed25519
```

Danach kopierst du den öffentlichen Schlüssel (`id_ed25519.pub`) von deinem PC auf den Server:
- **Unter Linux / macOS (im Terminal):** `ssh-copy-id dein-user@<DEINE-SERVER-IP>`
- **Unter Windows (in der PowerShell):**

```bash
type "$env:USERPROFILE\.ssh\id_ed25519.pub" | ssh dein-user@<DEINE-SERVER-IP> "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys"
```

**Wichtig:** Lass deine erste SSH-Sitzung offen, öffne auf deinem PC ein **zweites Terminal-/PowerShell-Fenster** und teste `ssh dein-user@<DEINE-SERVER-IP>`. Erst wenn der Login ohne Passwort klappt, schaltest du den Passwort-Login ab. Sperrst du dich vorher aus, musst du wieder Monitor und Tastatur anschließen.

> **Passwort-Login im eigenen LAN:** Solange der Server nur im heimischen Netz bzw. hinter einem WireGuard-VPN steht, `PermitRootLogin no` gesetzt ist und du ein starkes Passwort für deinen Benutzer nutzt, kannst du im LAN auch beim Passwort-Login bleiben. SSH-Keys sind dennoch sauberer – besonders für automatisierte Backup- und Deploy-Skripte.

Erst nach erfolgreichem Key-Test (falls gewünscht) den Passwort-Login deaktivieren:

```bash
sudo tee /etc/ssh/sshd_config.d/99-custom.conf > /dev/null << 'EOF'
PasswordAuthentication no
PermitRootLogin no
PubkeyAuthentication yes
EOF

sudo systemctl restart ssh
```

### Firewall (UFW) einrichten
Damit du nicht bei jedem neuen Docker-Stack einzelne Ports in der Firewall nachpflegen musst, beschränken wir **UFW** auf den Host-Zugang selbst:

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp comment 'SSH'
sudo ufw allow 9443/tcp comment 'Portainer HTTPS'
sudo ufw --force enable
```

*(Hinweis: Docker setzt eigene `iptables`-Regeln für gemappte Container-Ports. Im lokalen Netz ohne Portweiterleitung am Router ist das unkritisch; veröffentliche in Compose-Dateien trotzdem nur die Ports, die du wirklich brauchst.)*

### Zeitzone, automatische Updates & Ubuntu Pro (ESM)
Setze die Zeitzone auf `Europe/Berlin` und aktiviere `unattended-upgrades`, damit Sicherheitsupdates automatisch eingespielt werden:

```bash
sudo timedatectl set-timezone Europe/Berlin
sudo apt update && sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades
```

**Tipp zu Ubuntu Pro (ESM):** Regulär erhält Ubuntu 24.04 LTS fünf Jahre lang Sicherheitsupdates (bis 2029). Mit einem kostenlosen **Ubuntu-Pro-Account** (für bis zu 5 private Rechner gratis) aktivierst du über `sudo pro attach <DEIN-TOKEN>` das **Expanded Security Maintenance (ESM)** und verlängerst den Support für Kernel und Pakete auf 10 Jahre (bis 2034).

---

## 3. Docker Engine installieren & mit Compose-Stacks arbeiten

Installiere Docker direkt aus dem offiziellen Repository (nicht über Snap) und lege `/opt/stacks/` als festen Ordner für deine Compose-Dateien an:

```bash
sudo apt update && sudo apt install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt update && sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER
```

*(Einmal `exit` ausführen und neu per SSH verbinden, damit die Gruppe `docker` aktiv wird.)*

### Warum alle folgenden Dienste als Compose-Stacks laufen
In den weiteren Artikeln legen wir für jeden Dienst einen **Docker-Compose-Stack** unter `/opt/stacks/<dienst>/docker-compose.yml` an. Das hat zwei handfeste Vorteile:
1. **Alle nötigen Container in einer Datei:** Gehören zu einer Anwendung mehrere Dienste (z. B. App, Datenbank und Cache), werden sie beim Start automatisch zusammen eingerichtet.
2. **Einfache Updates im gesamten Stack:** Über den Stack-Editor in Portainer (*Update the stack* mit *Re-pull image*) oder `docker compose pull && docker compose up -d` aktualisierst du alle beteiligten Container in einem Schritt:

![Docker und Portainer Stack-Architektur](/images/ubuntu-server-docker-portainer-setup-3.webp)

**Beispiel – Kleiner Test-Stack (`/opt/stacks/whoami/docker-compose.yml`):**

```yaml
services:
  whoami:
    image: traefik/whoami:latest
    container_name: whoami-test
    restart: unless-stopped
    ports:
      - "8088:80"
```

Mit `docker compose up -d` im Ordner `/opt/stacks/whoami` startet der Stack im Hintergrund.

---

## 4. Portainer CE (LTS) & Webmin einrichten

### Portainer CE (LTS) als Stack starten
Für den Dauerbetrieb empfiehlt sich das stabile **LTS-Image** (`portainer/portainer-ce:lts`):

```bash
sudo mkdir -p /opt/stacks/portainer/data
sudo chown -R $USER:$USER /opt/stacks

cat << 'STACK' > /opt/stacks/portainer/docker-compose.yml
services:
  portainer:
    image: portainer/portainer-ce:lts
    container_name: portainer
    restart: unless-stopped
    security_opt:
      - no-new-privileges:true
    ports:
      - "9443:9443"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
      - ./data:/data
STACK

cd /opt/stacks/portainer && docker compose up -d
```

Öffne im Browser `https://<DEINE-SERVER-IP>:9443` (Zertifikatswarnung bestätigen), vergib dein Admin-Passwort und wähle **Get Started**.

### Webmin für System-Updates, Hardware-Werte & Dateiverwaltung
Während Portainer deine Docker-Stacks verwaltet, deckt **Webmin** das Ubuntu-System darunter ab:
- **Updates prüfen & installieren:** Zeigt sofort an, wie viele System-Updates anstehen, und installiert sie direkt per Klick.
- **Hardware, Speicherplatz & Temperaturen:** Zeigt CPU-Last, RAM, Füllgrad der SSDs/Festplatten und Temperaturwerte an. *(Damit Temperatur-Sensoren zuverlässig angezeigt werden, solltest du `lm-sensors` installieren und einmal `sudo sensors-detect --auto` ausführen – je nach Mainboard liefern nicht alle Sensoren Werte.)*
- **Verwaltung im Browser:** Enthält einen File-Explorer sowie Oberflächen für Cronjobs, laufende Prozesse und Systemdienste.

Installation auf Ubuntu:

```bash
curl -fsSL https://raw.githubusercontent.com/webmin/webmin/master/setup-repos.sh | sudo sh
sudo apt install -y webmin lm-sensors
```

Danach erreichst du Webmin unter `https://<DEINE-SERVER-IP>:10000` (bei aktiver UFW noch `sudo ufw allow 10000/tcp` freigeben).

---

## 5. Wie geht es weiter?

- **Docker-Manager vergleichen:** [Docker-Manager im Homelab-Test: Portainer, Dockge und Komodo](/blog/docker-manager-vergleich-portainer-dockge-komodo/)
- **Monitoring & Backups:** [Linux-Server-Monitoring (Beszel, Netdata & Prometheus)](/blog/linux-server-monitoring-beszel-netdata-prometheus/) und [Linux-Backup-Lösungen im Vergleich (Restic, BorgBackup, Kopia & Backrest)](/blog/linux-backup-loesungen-vergleich-restic-borg-kopia/)
- **Lokale KI & Smart Home:** [MCP im Homelab: Lokale KI sicher mit Home Assistant & Linux verbinden](/blog/model-context-protocol-mcp-homelab-home-assistant-linux/)

---

## Kompakt-Skript für das komplette Grund-Setup

Sobald du per SSH verbunden bist (und deinen SSH-Key getestet hast), richtet dieser Block Zeitzone, UFW-Basisregeln, `unattended-upgrades`, Docker Engine und **Portainer CE (LTS)** in einem Durchgang ein:

```bash
sudo timedatectl set-timezone Europe/Berlin
sudo apt update && sudo apt upgrade -y
sudo apt install -y ca-certificates curl gnupg ufw unattended-upgrades

sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp comment 'SSH'
sudo ufw allow 9443/tcp comment 'Portainer HTTPS'
sudo ufw --force enable

sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update && sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER

sudo mkdir -p /opt/stacks/portainer/data
sudo chown -R $USER:$USER /opt/stacks
cat << 'STACK' > /opt/stacks/portainer/docker-compose.yml
services:
  portainer:
    image: portainer/portainer-ce:lts
    container_name: portainer
    restart: unless-stopped
    security_opt:
      - no-new-privileges:true
    ports:
      - "9443:9443"
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
      - ./data:/data
STACK

cd /opt/stacks/portainer && sudo docker compose up -d
echo "=== Fertig! Portainer erreichst du unter: https://$(hostname -I | awk '{print $1}'):9443 ==="
```