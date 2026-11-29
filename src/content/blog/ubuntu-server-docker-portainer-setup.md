---
title: "Ubuntu Server, Docker & Portainer: Das perfekte Fundament für dein Homelab"
description: "Praxisnaher Schritt-für-Schritt-Guide: Ubuntu Server 24.04 LTS installieren, ohne Selbst-Aussperrung per SSH absichern, UFW & automatische Updates einrichten, Docker-Compose-Stacks nutzen und Portainer CE aufsetzen."
pubDate: 2026-11-29T14:30:00
heroImage: "/images/ubuntu-server-docker-portainer-setup.webp"
category: "Linux & OS"
tags: ["Ubuntu", "Docker", "Portainer", "Homelab", "Self-Hosting", "Security", "Webmin"]
---

Wenn du dein eigenes Homelab aufbauen willst, kommst du an einem soliden Fundament nicht vorbei: Linux, Docker und ein übersichtliches Management-Interface. Die Kombination aus **Ubuntu Server 24.04 LTS**, der offiziellen **Docker Engine** und **Portainer CE** liefert genau die Mischung aus Stabilität, Performance und Wartbarkeit, die im Dauerbetrieb zählt – im reinen lokalen Betrieb oder abgesichert über dein eigenes Router-VPN.

Damit du bei der Ersteinrichtung weder über unnötige Sicherheitsfallen stolperst noch dich versehentlich selbst per SSH aussperrst, gehen wir den gesamten Aufbau in der exakten Reihenfolge aus der Praxis durch.

---

## 1. Realistischer Ablauf: Erstinstallation am Tisch, Betrieb im Serverschrank

In der Praxis läuft das Aufsetzen eines Headless-Servers in zwei klaren Phasen ab:

1. **Grundinstallation mit Monitor & Tastatur:** Schließe vorübergehend Monitor und Tastatur an den Server an, stecke den USB-Stick mit dem **Ubuntu Server 24.04 LTS ISO** ein und führe den Installer durch:
   - **Minimale Installation** wählen (keine vorinstallierten Snap-Serverpakete).
   - **Normalen Benutzer** mit `sudo`-Rechten anlegen (unter Ubuntu ist der `root`-Account standardmäßig ohnehin gesperrt).
   - **OpenSSH-Server installieren** aktivieren.
   - Installation komplett durchlaufen lassen, neu starten und warten, bis der **Login-Prompt** erscheint.
2. **Umzug in den Serverschrank & Remote-Zugriff:** Sobald der Login-Prompt steht, ziehst du Monitor und Tastatur ab, stellst den Rechner an seinen festen Platz im Serverschrank (oder Regal), vergibst im Router eine **feste IP-Adresse (DHCP-Reservierung)** und verbindest dich ab sofort bequem vom Arbeitsplatz per SSH:
   `ssh dein-user@<DEINE-SERVER-IP>`

---

## 2. Basis-Konfiguration & Sicherheit (ohne Selbst-Aussperrung)

### Sicherheits-Grundregel: VPN-only & kein Port-Forwarding
Dein Homelab gehört **nicht** direkt ins Internet. Richte am Router **keine Portweiterleitungen** auf Port 22, 80 oder 443 ein. Der Zugriff von unterwegs erfolgt ausschließlich über ein eigenes **VPN** (z. B. WireGuard auf der FRITZ!Box oder OPNsense):

![Server-Hardening und VPN-Only-Architektur](/images/ubuntu-server-docker-portainer-setup-2.webp)

### SSH absichern: Erst Key testen, dann Passwort abschalten
Ein häufiger Anfängerfehler: `PasswordAuthentication no` in die SSH-Konfiguration schreiben, bevor ein SSH-Key hinterlegt und getestet wurde – danach stehst du vor verschlossener Tür und musst wieder Monitor und Tastatur anschließen.

**So machst du es in der richtigen Reihenfolge:**

1. **Auf deinem Arbeitsplatz-PC** (Linux, macOS oder Windows PowerShell) deinen öffentlichen SSH-Key auf den Server kopieren:
   `ssh-copy-id dein-user@<DEINE-SERVER-IP>`
2. **Wichtig – Zweites Terminal öffnen!** Lass deine bestehende SSH-Sitzung offen, öffne ein **zweites Terminalfenster** und prüfe, ob `ssh dein-user@<DEINE-SERVER-IP>` **ohne Passwortabfrage** funktioniert.
3. Erst wenn der Login in der zweiten Sitzung geklappt hat, schaltest du den Passwort-Login ab:

```bash
sudo tee /etc/ssh/sshd_config.d/99-custom.conf > /dev/null << 'EOF'
PasswordAuthentication no
PermitRootLogin no
PubkeyAuthentication yes
EOF

sudo systemctl restart ssh
```

> **Darf man im geschützten LAN auch beim Passwort bleiben?** Solange dein Server wirklich nur im lokalen Heimnetz bzw. hinter einem WireGuard-VPN steht, `PermitRootLogin no` gesetzt ist und du ein starkes Passwort für deinen normalen Benutzer verwendest, ist Passwort-Login im privaten LAN pragmatisch vertretbar. SSH-Keys sind dennoch der sauberere Standard – besonders sobald automatisierte Backup- oder Deploy-Skripte ins Spiel kommen.

### Basis-Firewall (UFW) aktivieren
Auch im Heimnetz sorgt **UFW (Uncomplicated Firewall)** für klare Verhältnisse, welche Dienste auf dem Host erreichbar sein dürfen:

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp comment 'SSH'
sudo ufw allow 9443/tcp comment 'Portainer HTTPS'
sudo ufw enable
```

*(Wichtiger Praxis-Hinweis zu Docker: Docker manipuliert eigene `iptables`-Regeln und umgeht Standard-UFW-Regeln für gemappte Container-Ports. Da dein Server hinter einem Router ohne Portweiterleitung steht, ist das im LAN unkritisch – exposen solltest du Ports in Compose-Dateien trotzdem nur gezielt.)*

### Automatische Sicherheitsupdates & saubere System-Basics
Damit dein Ubuntu-Host ohne manuelle Pflege aktuelle Sicherheitspatches erhält und Logs sowie Cronjobs stimmen, gehören drei Dinge zur Grundausstattung:

1. **Zeitzone setzen:** `sudo timedatectl set-timezone Europe/Berlin`
2. **Automatische Sicherheitsupdates aktivieren:**

```bash
sudo apt update && sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades
```

3. **Stabile Laufwerks-Mounts per UUID:** Wenn du zusätzliche SSDs oder USB-Festplatten für Daten und Backups anschließt, binde sie immer über ihre **UUID** in `/etc/fstab` ein (statt `/dev/sdb1`), damit sich Laufwerksbuchstaben nach einem Neustart nie verschieben.

---

## 3. Docker Engine & das Compose-Stack-Prinzip

Installiere Docker direkt aus dem offiziellen Docker-Repository (nicht über Snap) und lege sofort eine saubere Verzeichnisstruktur unter `/opt/stacks/` an:

```bash
# Docker-Repository & Engine installieren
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

*(Einmal `exit` ausführen und neu per SSH verbinden, damit die Gruppenmitgliedschaft `docker` aktiv wird.)*

### Grundregel für alle folgenden Dienste: Immer Stacks, keine Einzel-Container!

Starte im Homelab **niemals** einzelne Dienste über lange `docker run ...`-Befehle. Alle weiteren Anleitungen und Skripte auf diesem Blog setzen konsequent auf **Docker Compose Stacks**:
- Jeder Dienst bekommt seinen eigenen Ordner unter `/opt/stacks/<dienst>/` mit einer reproduzierbaren `docker-compose.yml` und lokalen Datenordnern (`./data`, `./config`).
- Ein Stack kann einen einzelnen Dienst oder mehrere gekoppelte Container (z. B. App + Datenbank + Redis) als geschlossene Einheit definieren:

![Docker und Portainer Stack-Architektur](/images/ubuntu-server-docker-portainer-setup-3.webp)

**Beispiel – So sieht ein vollständiger Stack aus (`/opt/stacks/whoami/docker-compose.yml`):**

```yaml
services:
  whoami:
    image: traefik/whoami:latest
    container_name: whoami-test
    restart: unless-stopped
    ports:
      - "8088:80"
```

Gestartet wird der gesamte Stack immer mit `docker compose up -d` (oder direkt im Browser über Portainer unter **Stacks → + Add stack**). So bleiben alle Einstellungen dauerhaft dokumentiert und lassen sich jederzeit sichern oder auf einen neuen Server umziehen.

---

## 4. Portainer CE (LTS) & optionale System-Tools (Webmin)

### Portainer CE (LTS) als Stack starten
Für den produktiven Homelab-Betrieb empfiehlt sich das stabile **LTS-Image** (`portainer/portainer-ce:lts`):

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

Rufe im Browser `https://<DEINE-SERVER-IP>:9443` auf (Zertifikatswarnung bestätigen), vergib dein Admin-Passwort und wähle **Get Started**.

### Optionaler Tipp für die Grundausstattung: Webmin
Während Portainer deine Docker-Stacks verwaltet, kümmert sich **Webmin** um das darunterliegende Ubuntu-System selbst. Wer Systemdienste (`systemd`), Paket-Updates, Festplattenbelegung, Cronjobs oder System-Logs lieber übersichtlich im Browser unter `https://<DEINE-SERVER-IP>:10000` prüft, statt alles auf der Konsole nachzuschlagen, kann Webmin über das offizielle Repository ergänzen (in UFW dann `sudo ufw allow 10000/tcp` freigeben).

---

## 5. Wie geht es weiter?

Dein Fundament steht! Jetzt kannst du direkt in die nächsten Ausbaustufen einsteigen:
- **Docker-Manager vergleichen:** Neben Portainer lohnen sich auch leichtgewichtige Alternativen – siehe [Docker-Manager im Homelab-Test: Portainer, Dockge und Komodo](/blog/docker-manager-vergleich-portainer-dockge-komodo).
- **Server-Monitoring & Backups:** Richte dir eine lückenlose Überwachung und verschlüsselte 3-2-1-Backups ein – mit [Linux-Server-Monitoring (Beszel, Netdata & Prometheus)](/blog/linux-server-monitoring-beszel-netdata-prometheus) und [Linux-Backup-Lösungen im Vergleich (Restic, BorgBackup, Kopia & Backrest)](/blog/linux-backup-loesungen-vergleich-restic-borg-kopia).
- **Lokale KI & Smart Home:** Verbinde deinen Host mit [MCP im Homelab: Lokale KI sicher mit Home Assistant & Linux verbinden](/blog/model-context-protocol-mcp-homelab-home-assistant-linux).

---

## Schlüsselfertiger One-Liner für das komplette Grund-Setup

Nachdem dein SSH-Key getestet ist, richtet dieser Block Zeitzone, UFW-Basisregeln, `unattended-upgrades`, die Docker Engine, die `/opt/stacks`-Struktur und **Portainer CE (LTS)** in einem Durchgang ein:

```bash
# 1. System aktualisieren, Zeitzone & automatische Sicherheitsupdates einrichten
sudo timedatectl set-timezone Europe/Berlin
sudo apt update && sudo apt upgrade -y
sudo apt install -y ca-certificates curl gnupg ufw unattended-upgrades

# 2. Basis-Firewall aktivieren
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp comment 'SSH'
sudo ufw allow 9443/tcp comment 'Portainer HTTPS'
sudo ufw --force enable

# 3. Offizielles Docker-Repository & Engine installieren
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update && sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER

# 4. Stack-Ordner & Portainer CE (LTS) anlegen und starten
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
echo "=== Setup abgeschlossen! Portainer erreichst du unter: https://$(hostname -I | awk '{print $1}'):9443 ==="
```