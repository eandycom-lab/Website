---
title: "PV, Wärmepumpe & Pufferspeicher in Home Assistant: Von der Bestandsaufnahme zum eigenen Energie-Dashboard"
seoTitle: "Home Assistant Energie-Dashboard: PV, Wärmepumpe & Puffer"
description: "Realistischer Einsteiger-Leitfaden aus der Praxis: Wie du bestehende PV-, Heizungs- und Speichertechnik (ohne direkten Wechselrichter-Zugriff) über Zähler und Modbus TCP in Home Assistant auswertest – in 4 klaren Schritten."
pubDate: 2026-11-24T20:20:00
updatedDate: 2026-11-29T15:30:00
heroImage: "/images/pv-waermepumpe-home-assistant-energy-dashboard.webp"
category: "Home Automation"
tags: ["Home Assistant", "Photovoltaik", "Wärmepumpe", "Modbus", "Pufferspeicher", "Energy Dashboard"]
---

Viele Home-Assistant-Anleitungen zum Thema Energie und Heizung starten unter Laborbedingungen: Alle Geräte sind nagelneu, hängen in derselben Cloud oder sprechen sofort ein einheitliches Protokoll – und nach fünf Minuten regelt Home Assistant angeblich das ganze Haus.

In der Praxis sieht eine gewachsene Bestandsanlage ganz anders aus: Wechselrichter, Wärmepumpe, Pufferspeicher, Frischwasserstation und Anlagensteuerung stammen von unterschiedlichen Herstellern. Oft übernimmt bereits eine eigene Speicher- oder Heizungssteuerung das PV-Überschuss-Management – und trotzdem bleibt die Auswertung im Alltag unübersichtlich.

Genau hier spielt **Home Assistant** seine größte Stärke aus: nicht als riskanter Eingriff in eine funktionierende Heizungsregelung, sondern als **zentrale, lokale Auswertungs- und Visualisierungsplattform**. Damit du dich als Einsteiger nicht in unvollständigen Sensoren verzettelst, gehen wir den Aufbau in **vier praxiserprobten Schritten** durch – anhand einer echten Bestandsanlage.

---

## Schritt 1: Ehrliche Bestandsaufnahme der eigenen Hardware & Rollen

Bevor du in Home Assistant auch nur eine einzige Zeile YAML schreibst, brauchst du Klarheit darüber, **welche Komponenten wirklich im Keller hängen**, **wer was regelt** und **welche Daten überhaupt benötigt werden**.

In unserem Praxis-Setup besteht die Anlage aus fünf Bausteinen:

| Komponente | Hardware im Praxis-Setup | Aufgabe & Rolle im System |
| :--- | :--- | :--- |
| **PV-Anlage** | 6 kWp Modulfeld + **Fronius Symo** Wechselrichter | Liefert Solarstrom; der Wechselrichter ist **nicht** direkt in Home Assistant eingebunden. |
| **Zentrale Anlagensteuerung** | **ReWaTech / Reisenbauer Solutions** (SPS) | Steuert Heizkreis, Warmwasser und verwertet PV-Überschuss automatisch im Pufferspeicher. |
| **Wärmepumpe** | **Mitsubishi Zubadan** | Erzeugt Heiz- und Warmwasserenergie (im Betrieb z. B. ~4–5 kW thermisch bei ~1,2–2,7 kW elektrisch). |
| **Pufferspeicher & FriWa** | **Jenni Swiss Solartank** (2.900 Liter) + **PAW Frischwasserstation** | Speichert Wärme über 6 Temperaturschichten; die FriWa bereitet Warmwasser hygienisch im Durchlauf. |
| **Stromzähler-Auslesung** | **poweropti** am Hauptstromzähler | Liefert Netzbezug, Netzeinspeisung und aktuelle Wirkleistung (`W` / `kWh`) an Home Assistant. |

### Die wichtigste Erkenntnis für Einsteiger

Du musst **nicht jedes einzelne Gerät direkt in Home Assistant einbinden** und auch **nicht die Heizungsregelung ersetzen**:
1. Die zentrale SPS-Steuerung übernimmt bereits zuverlässig die **PV-Vorrang-Logik**, die Heizkurve und den Kompressorschutz. Ein schreibender Eingriff durch Home Assistant würde hier eher schaden als nutzen.
2. Obwohl der **Fronius-Wechselrichter** gar nicht direkt in Home Assistant integriert ist, lässt sich die Energiebilanz über den **poweropti** am Hauptzähler und die Messwerte der Anlagensteuerung vollständig abbilden.

![Schaltschrank und zentrale SPS-Steuerung einer gewachsenen PV- und Wärmepumpenanlage](/images/pv-waermepumpe-home-assistant-hardware.webp)

---

## Schritt 2: Schnittstellen & Integrationswege prüfen

Steht die Hardware-Liste, prüfst du für jedes Teilsystem, **wie die Daten lokal ausgelesen werden können**. Dabei helfen drei typische Wege in Home Assistant:

1. **Hauptstromzähler (Netzbezug & Einspeisung):** Optische Leseköpfe wie *poweropti*, *Tibber Pulse* oder *Tasmota-Leseköpfe* liefern sekundengenaue Watt-Werte sowie die Zählerstände für Bezug und Einspeisung. Damit ist das Fundament für das Home-Assistant-Energie-Dashboard gelegt – selbst ohne direkten Wechselrichter-Zugriff.
2. **Anlagen- und Heizungssteuerung (Modbus TCP):** Viele professionelle Heizungsregler und SPS-Steuerungen stellen ihre Messwerte (Vorlauf-/Rücklauftemperaturen, Pufferschichten, Betriebszustände) im lokalen Netzwerk über **Modbus TCP (Port 502)** bereit. Der Zugriff erfolgt rein **lesend** – an der bestehenden Regelung wird nichts verändert.
3. **Wechselrichter (optional):** Falls ein Wechselrichter wie ein *Fronius Symo* im Heimnetz hängt, lässt er sich bei Bedarf später über die lokale Solar-API ergänzen. Für die reine Hausbilanz (Bezug vs. Einspeisung) reicht der Hauptzähler jedoch völlig aus.

Die klassische Visualisierung der Hersteller-SPS zeigt zwar das Grundschema mit aktuellen Momentanwerten, stößt bei Langzeitverläufen, Schichtungsladung oder Effizienz-Kennzahlen aber schnell an ihre Grenzen:

![Klassische Visualisierung der Anlagensteuerung mit Momentanwerten für PV, Wärmepumpe und Pufferspeicher](/images/pv-waermepumpe-home-assistant-sps.webp)

---

## Schritt 3: Rohdaten einbinden & aussagekräftige Kennzahlen berechnen

Sobald Zähler (`poweropti`) und Anlagensteuerung (**Modbus TCP**) ihre Rohwerte liefern, lohnt sich ein sauberer Zwischenschritt, bevor du Dashboards baust: **Einheiten prüfen und abgeleitete Effizienz-Kennzahlen berechnen**.

### 3.1 Modbus-Sensoren der Anlagensteuerung anlegen

In der `configuration.yaml` (bequem bearbeitbar über das Add-on **File editor**) fragst du die gewünschten Register der Steuerung zyklisch ab:

```yaml
modbus:
  - name: heizungssteuerung
    type: tcp
    host: <IP-DEINER-STEUERUNG>
    port: 502
    delay: 1
    timeout: 5
    sensors:
      - name: "Puffer Oben"
        unique_id: puffer_oben
        address: 100
        input_type: input
        unit_of_measurement: "°C"
        device_class: temperature
        scale: 0.1
        precision: 1
        scan_interval: 30

      - name: "Puffer Unten"
        unique_id: puffer_unten
        address: 105
        input_type: input
        unit_of_measurement: "°C"
        device_class: temperature
        scale: 0.1
        precision: 1
        scan_interval: 30

      - name: "WP Vorlauf"
        unique_id: wp_vorlauf
        address: 110
        input_type: input
        unit_of_measurement: "°C"
        device_class: temperature
        scale: 0.1
        precision: 1
        scan_interval: 30

      - name: "WP Rücklauf"
        unique_id: wp_ruecklauf
        address: 111
        input_type: input
        unit_of_measurement: "°C"
        device_class: temperature
        scale: 0.1
        precision: 1
        scan_interval: 30
```

*(Hinweis: Register-Adressen und Skalierungsfaktoren wie `0.1` entnimmst du der Modbus-Registerliste deiner jeweiligen Steuerung.)*

### 3.2 Mehrwert durch Template-Sensoren: ΔT-Spreizung & Puffer-Ladegrad

Reine Temperaturen sagen im Alltag noch nicht alles aus. Erst durch kleine **Template-Sensoren** entstehen Kennzahlen, auf denen du sofort erkennst, wie effizient deine Anlage arbeitet:
- **Temperaturspreizung (ΔT):** Die Differenz zwischen Vorlauf und Rücklauf der Wärmepumpe (`WP Vorlauf - WP Rücklauf`) zeigt sofort, ob die Hydraulik sauber durchströmt wird (ideal meist 3–6 K).
- **Puffer-Ladegrad in Prozent:** Aus den Schichtfühlern des 2.900-Liter-Speichers lässt sich ein prozentualer Ladegrad zwischen einer definierten Basistemperatur (z. B. 28 °C) und der Zieltemperatur (z. B. 55 °C) berechnen.

```yaml
template:
  - sensor:
      - name: "WP Spreizung Delta T"
        unique_id: wp_spreizung_delta_t
        unit_of_measurement: "K"
        state_class: measurement
        state: >
          {% set vl = states('sensor.wp_vorlauf') | float(0) %}
          {% set rl = states('sensor.wp_ruecklauf') | float(0) %}
          {{ (vl - rl) | round(1) }}

      - name: "Puffer Ladegrad"
        unique_id: puffer_ladegrad_prozent
        unit_of_measurement: "%"
        state_class: measurement
        state: >
          {% set t_avg = (
            states('sensor.puffer_oben') | float(30) +
            states('sensor.puffer_unten') | float(30)
          ) / 2 %}
          {% set pct = ((t_avg - 28) / (55 - 28)) * 100 %}
          {{ [[pct, 0] | max, 100] | min | round(0) }}
```

---

## Schritt 4: Auswertungs-Dashboards & sinnvolle Automatismen aufbauen

Erst wenn die Sensoren sauber laufen, baust du dir deine Oberflächen in Home Assistant auf. Im Alltag haben sich drei Ebenen bewährt:

### 1. Live-Hydraulik & Pufferschichtung auf einen Blick

Ein eigenes SVG-Schema im Dashboard kombiniert die Zählerdaten (`poweropti`) mit den Temperaturfühlern des Pufferspeichers, der Wärmepumpe, dem Heizkreis und der PAW-Frischwasserstation. So erkennst du auf einen Blick, wie tief der Speicher gerade durchgeladen ist und ob die Schichtung stabil bleibt:

![Eigenes Home-Assistant-Hydraulikschema mit Live-Werten für PV, Stromzähler, Wärmepumpe, Pufferspeicher und Frischwasserstation](/images/pv-waermepumpe-home-assistant-svg-dashboard.webp)

### 2. Effizienz-, Taktungs- und ΔT-Analyse im 24h-Verlauf

Noch spannender als Momentanwerte ist der zeitliche Verlauf über 24 Stunden. Über kombinierte Verlaufsdiagramme (z. B. mit *ApexCharts*) siehst du sofort:
- **Kompressor-Taktung & Leistungsaufnahme:** Wie lange läuft die Wärmepumpe am Stück und wie verhält sich dabei die Netzleistung?
- **Puffer-Schichtung & Ladegrad (%):** Wann wird der Speicher durch PV-Überschuss hochgeheizt und wie schnell baut sich die Wärme über Nacht ab?
- **ΔT-Spreizungen:** Arbeiten Wärmepumpe, Heizkreis und Frischwasserstation im optimalen Temperaturfenster?

![Home-Assistant-Effizienz-Dashboard mit Puffer-Ladegrad, Taktungsanalyse und Temperaturspreizungen](/images/pv-waermepumpe-home-assistant-effizienz.webp)

### 3. Automatismen dort einsetzen, wo sie wirklich helfen

Auch wenn die zentrale SPS die Heizungsregelung übernimmt, kannst du in Home Assistant sinnvolle **Warn- und Komfort-Automatismen** ergänzen – ganz ohne Risiko für die Heizung:
- **Warnung bei ungewöhnlichem Netzbezug oder Ausfall:** Wenn die Netzleistung trotz Sonnenschein dauerhaft hoch bleibt oder Modbus-Sensoren länger als 15 Minuten `unavailable` melden, schickt Home Assistant eine Push-Nachricht ans Smartphone.
- **Zuschaltbare Haushaltsverbraucher:** Spülmaschine, Waschmaschine oder E-Bike-Ladegerät lassen sich über schaltbare Zwischenstecker (z. B. Zigbee-Plugs) gezielt dann freigeben, wenn am Zähler (`poweropti`) stabiler Überschuss anliegt.

---

## Gesamtfazit für Einsteiger

Für den Einstieg in ein eigenes Energie-Dashboard brauchst du keine perfekte „Alles-aus-einer-Hand“-Anlage:

1. **Starte mit der Bestandsaufnahme:** Kläre, welche Steuerung bereits welche Aufgabe übernimmt – und greife nicht unnötig schreibend in funktionierende Heizungsregler ein.
2. **Nutze Zähler + vorhandene Steuerung:** Schon ein optischer Zählerleser (`poweropti`) und der lesende Zugriff per **Modbus TCP** reichen aus, um Erzeugung, Verbrauch und Wärmespeicherung zusammenzuführen.
3. **Veredle Rohdaten vor dem Dashboard:** Kleine Template-Sensoren für **ΔT-Spreizung** und **Puffer-Ladegrad** liefern deutlich mehr Erkenntnis als reine Roh-Temperaturen.
