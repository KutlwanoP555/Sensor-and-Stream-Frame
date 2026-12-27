#include "SSFSNetwork.h"

#include <ArduinoJson.h>
#include <ESPmDNS.h>
#include <string.h>
#include <sys/time.h>

void ensureRelayConnected(unsigned long nowMs) {
  if (WiFi.status() != WL_CONNECTED) {
    Serial.printf("[WAN] Skip: WiFi status=%d\n", WiFi.status());
    return;
  }
  if (wanClient && wanClient.connected()) {
    return;
  }
  if (nowMs - lastWanAttemptMs < WAN_RETRY_INTERVAL_MS) {
    return;
  }

  lastWanAttemptMs = nowMs;
  wanClient.stop();

  Serial.printf("[WAN] mode=%s IP=%s GW=%s -> %s:%u\n",
                netMode.c_str(),
                WiFi.localIP().toString().c_str(),
                WiFi.gatewayIP().toString().c_str(),
                RELAY_HOST,
                RELAY_PORT);

  if (wanClient.connect(RELAY_HOST, RELAY_PORT, 3000)) {
    wanClient.setNoDelay(true);
    Serial.println("[WAN] Relay connected.");
    SendIDdata();
    if (!firstConnection) {
      firstConnection = true;
      lastMinuteMs = nowMs;
    }
  } else {
    Serial.println("[WAN] Relay connect failed.");
  }
}

bool hasActiveTelemetryTarget() {
  if (netMode == "WAN") {
    return wanClient && wanClient.connected();
  }
  return activeClient && activeClient.connected();
}

void sendLineToTarget(const String& line) {
  if (netMode == "WAN") {
    if (wanClient && wanClient.connected()) {
      wanClient.println(line);
    }
  } else {
    if (activeClient && activeClient.connected()) {
      activeClient.println(line);
    }
  }
}

void pollClientStream(WiFiClient& client, String& rxBuffer, const char* sourceTag) {
  constexpr size_t MAX_RX_LEN = 512;
  while (client.available() > 0) {
    int raw = client.read();
    if (raw < 0) {
      break;
    }

    char ch = static_cast<char>(raw);
    if (ch == '\n') {
      rxBuffer.trim();
      if (rxBuffer.length() > 0) {
        Serial.printf("[<] (%s) Received: %s\n", sourceTag, rxBuffer.c_str());
        handleCommand(rxBuffer);
      }
      rxBuffer = "";
    } else if (ch != '\r') {
      if (rxBuffer.length() < MAX_RX_LEN) {
        rxBuffer += ch;
      } else {
        rxBuffer = "";
      }
    }
  }
}

void handleCommand(const String& payload) {
  JsonDocument doc;
  DeserializationError error = deserializeJson(doc, payload);

  if (error) {
    Serial.print("[!] Invalid JSON packet: ");
    Serial.print(payload);
    Serial.print(" | Reason: ");
    Serial.println(error.c_str());
    return;
  }

  const char* cmd = doc["cmd"] | "";
  Serial.printf("[<] Parsed cmd=\"%s\"\n", cmd);

  if (strcmp(cmd, "SET_MODE") == 0 && doc["mode"].is<const char*>()) {
    String mode = String(doc["mode"].as<const char*>());
    mode.trim();
    mode.toUpperCase();
    if (mode == "LAN" || mode == "WAN") {
      netMode = mode;
      if (mode == "WAN") {
        lastWanAttemptMs = millis() - WAN_RETRY_INTERVAL_MS;
        ensureRelayConnected(millis());
      } else if (wanClient && wanClient.connected()) {
        wanClient.stop();
        wanRxLine = "";
        Serial.println("[LAN] Mode command received; closed relay socket.");
      }
      if (preferencesReady && ssfsPreferences.putString("net_mode", netMode) > 0) {
        Serial.println("[OK] Updated and saved netMode -> " + netMode);
      } else {
        Serial.println("[WARN] Updated netMode but could not save it to NVS.");
      }
    }
  } else if ((strcmp(cmd, "STREAM") == 0 || strcmp(cmd, "STREAM_MODE") == 0) &&
             doc["mode"].is<const char*>()) {
    String sMode = String(doc["mode"].as<const char*>());
    sMode.trim();
    sMode.toLowerCase();
    if (sMode == "live" || sMode == "memory") {
      streamMode = sMode;
      Serial.println("[OK] Updated streamMode -> " + streamMode);
    }
  } else if (strcmp(cmd, "SET_TIME") == 0 && doc["ts"].is<long>()) {
    struct timeval tv;
    tv.tv_sec = doc["ts"].as<long>();
    tv.tv_usec = 0;
    settimeofday(&tv, nullptr);
    Serial.printf("[OK] Clock synced to epoch: %lld\n", (long long)tv.tv_sec);
  }
}

void connectToWiFi() {
  WiFi.mode(WIFI_STA);
  lastWiFiAttemptMs = millis();

  /* WiFi.begin(EAP_SSID); */
  WiFi.begin("KVX15", "Kutlwano");
  Serial.printf("[WIFI] Connecting to %s with enterprise authentication.\n", EAP_SSID);
}

void mDNSSet() {
  if (!MDNS.begin(DeviceName)) {
    Serial.println("Error starting mDNS");
    return;
  }
  MDNS.setInstanceName(DeviceName);
  MDNS.addService("ssfs", "tcp", TCP_PORT);
}

void SendIDdata() {
  /* This sends the name, IP and port of the server device as a JSON packet to the WAN relay for storage
  and advertisement  */
  if (WiFi.status() != WL_CONNECTED || !wanClient.connected()) {
    Serial.println("[ID] Cannot send: Wi-Fi or WAN relay is disconnected.");
    return;
  }

  char ID[128];
  String ip = WiFi.localIP().toString();
  int written = snprintf(
      ID,
      sizeof(ID),
      "{\"name\":\"%s\",\"LANip\":\"%s\",\"LANport\":%u}",
      DeviceName,
      ip.c_str(),
      static_cast<unsigned>(TCP_PORT)
  );

  if (written < 0 || written >= sizeof(ID)) {
    Serial.println("[ID] JSON did not fit in the buffer.");
    return;
  }

  wanClient.println(ID);
  Serial.println("[ID] Details sent to Realy server");
}
