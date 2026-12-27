#include <Arduino.h>
#include <ESPmDNS.h>
#include <string.h>
#include "esp_eap_client.h"

#include "SSFSNetwork.h"
#include "Sensors.h"
#include "SSFSConfig.h"
#include "Telemetry.h"

#define EAP_IDENTITY ""
#define EAP_USERNAME "mnkste007@wf.uct.ac.za"
#define EAP_PASSWORD "16Charectorsistoolong@:/"

void configureEduroam() {
  /* WiFi.disconnect(true);
  WiFi.mode(WIFI_STA);

  const char* identity = EAP_IDENTITY[0] == '\0' ? EAP_USERNAME : EAP_IDENTITY;
  esp_eap_client_set_identity(
    reinterpret_cast<const unsigned char*>(identity),
    static_cast<int>(strlen(identity))
  );
  esp_eap_client_set_username(
    reinterpret_cast<const unsigned char*>(EAP_USERNAME),
    static_cast<int>(strlen(EAP_USERNAME))
  );
  esp_eap_client_set_password(
    reinterpret_cast<const unsigned char*>(EAP_PASSWORD),
    static_cast<int>(strlen(EAP_PASSWORD))
  );
  esp_wifi_sta_enterprise_enable(); */
}

void setup() {
  pinMode(GPIO2, OUTPUT);  digitalWrite(GPIO2, LOW);
  pinMode(GPIO0, OUTPUT);  digitalWrite(GPIO0, LOW);
  pinMode(GPIO4, OUTPUT);  digitalWrite(GPIO4, LOW);
  pinMode(GPIO12, OUTPUT); digitalWrite(GPIO12, LOW);
  pinMode(GPIO14, OUTPUT); digitalWrite(GPIO14, LOW);
  pinMode(GPIO5, OUTPUT);  digitalWrite(GPIO5, LOW);
  pinMode(GPIO16, OUTPUT); digitalWrite(GPIO16, LOW);
  netMode = "WAN";
  Serial.begin(115200);
  delay(1000);

  preferencesReady = ssfsPreferences.begin("ssfs", false);
  if (preferencesReady) {
    String savedMode = ssfsPreferences.getString("net_mode", "WAN");
    if (savedMode == "WAN") {
      netMode = "WAN";
    } else if (savedMode == "LAN") {
      Serial.println("[INFO] Ignoring saved LAN mode; using preferred WAN mode.");
    } else {
      Serial.println("[WARN] Invalid saved network mode; using WAN.");
    }
  } else {
    Serial.println("[WARN] Could not open NVS preferences; network mode will not persist.");
  }
  configureEduroam();
  connectToWiFi();

  tcpServer.begin();
  tcpServer.setNoDelay(true);
  Serial.printf("[TCP] TCP server listening on port %u\n", TCP_PORT);

  analogReadResolution(12);
  analogSetPinAttenuation(ADC_LIGHT, ADC_11db);
  analogSetPinAttenuation(ADC_AUDIO, ADC_11db);
  analogSetPinAttenuation(ADC_VIBRATION, ADC_11db);
}

void loop() {
  unsigned long nowMs = millis();

  if (WiFi.status() == WL_CONNECTED) {
    if (!wifiWasConnected) {
      wifiWasConnected = true;
      Serial.println("\n[WIFI] Connected!");
      Serial.print("[WIFI] ESP32 IP Address: ");
      Serial.println(WiFi.localIP());
      Serial.println(netMode);
      mDNSSet();
      resetModes();
    }
  } else {
    if (wifiWasConnected) {
      MDNS.end();
      wifiWasConnected = false;
    }
    if (wanClient.connected()) {
      wanClient.stop();
    }
    if (nowMs - lastWiFiAttemptMs >= 10000UL) {
      connectToWiFi();
    }
  }

  // LAN inbound client
  if (!activeClient || !activeClient.connected()) {
    WiFiClient incoming = tcpServer.accept();
    if (incoming) {
      activeClient = incoming;
      activeClient.setNoDelay(true);
      Serial.print("[+] LAN client connected: ");
      Serial.println(activeClient.remoteIP());
      if (!firstConnection) {
        firstConnection = true;
        lastMinuteMs = nowMs;
      }
    }
  }

  if (activeClient && activeClient.connected()) {
    pollClientStream(activeClient, lanRxLine, "LAN");
  }

  // WAN outbound relay client
  if (netMode == "WAN") {
    ensureRelayConnected(nowMs);
    if (wanClient && wanClient.connected()) {
      pollClientStream(wanClient, wanRxLine, "WAN");
    }
  } else if (wanClient && wanClient.connected()) {
    wanClient.stop();
    Serial.println("[WAN] Switched to LAN; closed relay socket.");
  }

  const bool hasTarget = hasActiveTelemetryTarget();
  if (WiFi.status() == WL_CONNECTED && !hasTarget) {
    if (nowMs - statusLedToggleMs >= 500UL) {
      statusLedToggleMs = nowMs;
      statusLedOn = !statusLedOn;
      digitalWrite(GPIO2, statusLedOn ? HIGH : LOW);
    }
  } else {
    statusLedOn = hasTarget;
    digitalWrite(GPIO2, statusLedOn ? HIGH : LOW);
  }

  testReciepts();
  updateIndicatorPins(nowMs);

  if (streamMode == "live") {
    unsigned long intervalMs = 1000UL / (sampleRateHz > 0 ? sampleRateHz : 2);

    if (nowMs - lastTelemetryMs >= intervalMs) {
      lastTelemetryMs = nowMs;
      lightLm = readlightLms();
      audioDb = readAudioDbs();
      vibMms = readVibration();

      char jsonLine[220];
      snprintf(
        jsonLine,
        sizeof(jsonLine),
        "{\"ts\":%lu,\"light_lm\":%.1f,\"audio_db\":%.1f,\"vib_mm\":%.2f,\"room_state\":\"unknown\"}",
        nowMs / 1000UL,
        lightLm,
        audioDb,
        vibMms
      );

      if (hasTarget) {
        sendLineToTarget(String(jsonLine));
        Serial.print("[>] Sent: ");
        Serial.println(jsonLine);
      }
    }
  } else if (streamMode == "memory") {
    sendRamHistoryToClient();
    streamMode = "live";
  }

  if (firstConnection) {
    if (nowMs - lastMinuteMs >= 60000UL) {
      lastMinuteMs = nowMs;
      addToArray(lightLm, audioDb, vibMms);
    }
  }
}
