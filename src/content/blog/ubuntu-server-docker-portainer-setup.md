---
title: "Ubuntu Server, Docker & Portainer: Das perfekte Fundament für dein Homelab"
description: "Praxisnaher Schritt-für-Schritt-Guide: Ubuntu Server 24.04 LTS installieren, SSH sauber einrichten, UFW pragmatisch halten, Docker-Compose-Stacks nutzen und Portainer sowie Webmin aufsetzen."
pubDate: 2026-11-22T16:00:00
updatedDate: 2026-11-29T15:30:00
heroImage: "/images/ubuntu-server-docker-portainer-setup.webp"
category: "Linux & OS"
tags: ["Ubuntu", "Docker", "Portainer", "Webmin", "Homelab", "Self-Hosting"]
---

Wenn du dein eigenes Homelab aufbauen willst, kommst du an einem soliden Fundament nicht vorbei: Linux, Docker und eine übersichtliche Verwaltung. Die Kombination aus **Ubuntu Server 24.04 LTS**, der offiziellen **Docker Engine** und **Portainer CE** liefert genau die Stabilität und Wartbarkeit, die im Dauerbetrieb zählt – im lokalen Heimnetz oder abgesichert über dein eigenes Router-VPN.

Damit du bei der Ersteinrichtung zügig vorankommst und nicht in typische Stolperfallen tappst, gehen wir den gesamten Aufbau in der exakten Reihenfolge aus der Praxis durch.

---

## 1. Realistischer Ablauf: Erstinstallation am Tisch, Betrieb im Serverschrank

In der Praxis läuft das Aufsetzen eines Headless-Servers in zwei klaren Phasen ab:

1. **Grundinstallation mit Monitor & Tastatur:** Schließe vorübergehend Monitor und Tastatur an den Server an, stecke den USB-Stick mit dem **Ubuntu Server 24.04 LTS ISO** ein und führe den Installer durch:
   - **Minimale Installation** wählen (keine unnötigen Serverpakete).
   - **Normalen Benutzer** mit `sudo`-Rechten anlegen (`root` ist unter Ubuntu standardmäßig gesperrt).
   - **OpenSSH-Server installieren** aktivieren.
   - Installation komplett durchlaufen lassen, neu starten und warten, bis der **Login-Prompt** erscheint.
2. **Umzug in den Serverschrank & Remote-Zugriff:** Sobald der Login-Prompt steht, ziehst du Monitor und Tastatur ab, stellst den Rechner an seinen festen Platz im Schrank oder Regal, vergibst im Router eine **feste IP-Adresse (DHCP-Reservierung)** und verbindest dich ab sofort per SSH:
   `ssh dein-user@<DEINE-SERVER-IP>`

---

## 2. Basis-Konfiguration, SSH & pragmatische Firewall

### Sicherheits-Grundregel: VPN-only statt Port-Forwarding
Dein Homelab gehört **nicht** direkt ins Internet. Richte am Router **keine Portweiterleitungen** auf Port 22, 80 oder 443 ein. Von unterwegs kommst du über ein eigenes **VPN** (z. B. WireGuard auf der FRITZ!Box oder OPNsense) ins Netz:

![Server-Hardening und VPN-Only-Architektur](/images/ubuntu-server-docker-portainer-setup-2.webp)

### Wie du an einen SSH-Key kommst – und wann Passwort im LAN reicht
Wenn du dich per SSH-Key anmelden möchtest, erzeugst du auf deinem Arbeitsplatz-PC einmalig ein Schlüsselpaar (falls noch keines vorhanden ist):

```bash
ssh-keygen -t ed25519
```

So bringst du den öffentlichen Schlüssel (`id_ed25519.pub`) auf den Server:
- **Unter Linux / macOS:** `ssh-copy-id dein-user@<DEINE-SERVER-IP>`
- **Unter Windows PowerShell:**

```bash
type "$env:USERPROFILE\.ssh\id_ed25519.pub" | ssh dein-user@<DEINE-SERVER-IP> "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys"
```

**Wichtig:** Öffne ein **zweites Terminalfenster** und teste `ssh dein-user@<DEINE-SERVER-IP>` ohne Passwort, **bevor** du den Passwort-Login deaktivierst. Sperrst du dich doch mal aus, hilft im Notfall nur Monitor und Tastatur direkt am Server.

> **Passwort-Login im sicheren LAN:** Solange der Server im geschützten Heimnetz bzw. hinter einem WireGuard-VPN steht, `PermitRootLogin no` gesetzt ist und du ein starkes Passwort für deinen normalen Benutzer nutzt, darf man im privaten LAN auch mit Benutzername und Passwort arbeiten. SSH-Keys sind dennoch der sauberere Standard – besonders für Skripte.

Erst nach erfolgreichem Key-Test (falls gewünscht) den Passwort-Login abschalten:

```bash
sudo tee /etc/ssh/sshd_config.d/99-custom.conf > /dev/null << 'EOF'
PasswordAuthentication no
PermitRootLogin no
PubkeyAuthentication yes
EOF

sudo systemctl restart ssh
```

### Firewall (UFW): Schlank halten, nicht bei jedem Stack neu basteln
Damit du bei jedem neuen Docker-Stack nicht erst mühsam Firewall-Regeln nachpflegen musst, halten wir **UFW** bewusst schlank – nur für den Host-Zugang selbst:

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp comment 'SSH'
sudo ufw allow 9443/tcp comment 'Portainer HTTPS'
sudo ufw --force enable
```

*(Hinweis: Docker bringt eigene `iptables`-Regeln für Container-Ports mit. Im geschützten Heimnetz ohne Portweiterleitung am Router ist das unkritisch; Ports in Compose-Dateien solltest du trotzdem nur gezielt veröffentlichen.)*

### Zeitzone & automatische Sicherheitsupdates
Setze die Zeitzone auf `Europe/Berlin` und aktiviere `unattended-upgrades`, damit wichtige Sicherheits-Patches automatisch im Hintergrund eingespielt werden:

```bash
sudo timedatectl set-timezone Europe/Berlin
sudo apt update && sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades
```

*(Themen wie feste Laufwerks-Einbindung per UUID und `/etc/fstab` behandeln wir separat in einem eigenen Storage-/Backup-Beitrag, damit dieser Guide fokussiert bleibt.)*

---

## 3. Docker Engine & Warum Compose-Stacks im Alltag so praktisch sind

Installiere Docker direkt über das offizielle Repository (nicht über Snap) und lege `/opt/stacks/` als festen Ablageort für deine Compose-Projekte an:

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

*(Einmal `exit` und neu per SSH verbinden, damit die Gruppe `docker` aktiv wird.)*

### Stacks statt Einzel-Container: Zwei klare Vorteile im Betrieb
In den weiteren Artikeln nutzen wir **Docker-Compose-Stacks** unter `/opt/stacks/<dienst>/docker-compose.yml`. Der große Praxis-Nutzen dabei:
1. **Alles Notwendige zusammen:** Gehören zu einem Dienst mehrere Container (z. B. App, Datenbank und Cache), stehen sie als geschlossene Einheit in einer Datei.
2. **Sauberes Aktualisieren:** Über den Stack-Editor (z. B. *Update the stack* in Portainer oder `docker compose pull && docker compose up -d` im Ordner) lassen sich alle Container eines Stacks gemeinsam und reproduzierbar aktualisieren.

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

Mit `docker compose up -d` im Stack-Ordner läuft der Dienst sofort im Hintergrund.

---

## 4. Portainer CE (LTS) starten & Webmin als nützliche Ergänzung

### Portainer CE (LTS) als Stack starten
Für den produktiven Betrieb empfiehlt sich das **LTS-Image** (`portainer/portainer-ce:lts`):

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

Danach im Browser `https://<DEINE-SERVER-IP>:9443` öffnen, Admin-Zugang anlegen und **Get Started** klicken.

### Webmin für System-Übersicht, Updates & Hardware-Blick
Während Portainer deine Docker-Stacks verwaltet, ist **Webmin** eine praktische Weboberfläche für das Ubuntu-Hostsystem selbst:
- **Updates im Blick:** Zeigt direkt an, wie viele Paket-Updates vorliegen, und lässt sie bequem installieren.
- **Hardware, Füllstände & Temperaturen:** Gibt Auskunft über CPU/RAM, Platten-Füllgrade und Hardware-Werte. *(Wichtig: Damit Temperatur-Sensoren auf dem Host sauber ausgelesen werden können, sollten `lm-sensors` installiert und erkannt sein – je nach Mainboard/CPU liefert nicht jeder Sensor Werte.)*
- **Alltags-Verwaltung:** File-Explorer, Cronjobs, laufende Prozesse und Systemdienste übersichtlich im Browser.

Installation auf Ubuntu:

```bash
curl -fsSL https://raw.githubusercontent.com/webmin/webmin/master/setup-repos.sh | sudo sh
sudo apt install -y webmin
```

Danach erreichst du Webmin unter `https://<DEINE-SERVER-IP>:10000` (bei aktiver UFW ggf. `sudo ufw allow 10000/tcp` freigeben).

---

## 5. Wie geht es weiter?

- **Docker-Manager vergleichen:** [Docker-Manager im Homelab-Test: Portainer, Dockge und Komodo](/blog/docker-manager-vergleich-portainer-dockge-komodo)
- **Monitoring & Backups:** [Linux-Server-Monitoring (Beszel, Netdata & Prometheus)](/blog/linux-server-monitoring-beszel-netdata-prometheus) und [Linux-Backup-Lösungen im Vergleich (Restic, BorgBackup, Kopia & Backrest)](/blog/linux-backup-loesungen-vergleich-restic-borg-kopia)
- **Lokale KI & Smart Home:** [MCP im Homelab: Lokale KI sicher mit Home Assistant & Linux verbinden](/blog/model-context-protocol-mcp-homelab-home-assistant-linux)

---

## Praxis-One-Liner für das Grund-Setup

Dieser Block setzt Zeitzone, schlanke UFW-Regeln, `unattended-upgrades`, Docker Engine und **Portainer CE (LTS)** in einem Rutsch auf:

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
