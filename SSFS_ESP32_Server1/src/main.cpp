#include <Arduino.h>
#include <WiFi.h>
#include <math.h>
#include <ESPmDNS.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <string.h>
#include <time.h>
#include "esp_eap_client.h"

#define EAP_SSID "eduroam"
#define EAP_IDENTITY ""
#define EAP_USERNAME "mnkste007@wf.uct.ac.za"
#define EAP_PASSWORD "16Charectorsistoolong@:/"

#define DeviceName "TestRig_ssfs"

const uint8_t GPIO0 = 0; // --
const uint8_t GPIO2 = 2;
const uint8_t GPIO4 = 4; //--
const uint8_t GPIO5 = 5;
const uint8_t GPIO12 = 12; //
const uint8_t GPIO13 = 13;
const uint8_t GPIO14 = 14; //
const uint8_t GPIO15 = 15;
const uint8_t GPIO16 = 16;
const uint8_t GPIO17 = 17;
const uint8_t GPIO18 = 18;
const uint8_t GPIO19 = 19;
const uint8_t GPIO21 = 21;
const uint8_t GPIO22 = 22;
const uint8_t GPIO23 = 23;
const uint8_t GPIO25 = 25;
const uint8_t GPIO26 = 26;
const uint8_t GPIO27 = 27;
const uint8_t ADC_AUDIO = 32;
const uint8_t GPIO33 = 33;
const uint8_t ADC_LIGHT = 34;
const uint8_t ADC_VIBRATION = 35;

const uint16_t TCP_PORT = 8080;

// Outbound TCP Relay (ESP32 -> Relay)
const char* RELAY_HOST = "192.168.43.69";
const uint16_t RELAY_PORT = 8084;
constexpr unsigned long WAN_RETRY_INTERVAL_MS = 5000UL;

WiFiServer tcpServer(TCP_PORT);
WiFiClient activeClient;
WiFiClient wanClient;

Preferences ssfsPreferences;
bool preferencesReady = false;
unsigned long lastWiFiAttemptMs = 0;
unsigned long lastWanAttemptMs = 0;
bool wifiWasConnected = false;
unsigned long lastTelemetryMs = 0;
unsigned long lastHistoryMs = 0;
unsigned long statusLedToggleMs = 0;
unsigned long ramIndicatorOffMs = 0;
unsigned long minuteIndicatorOffMs = 0;
bool statusLedOn = false;
int sampleRateHz = 2;

String lanRxLine = "";
String wanRxLine = "";
String netMode = "WAN";
String streamMode = "live"; // "memory" or "live"

constexpr int ADC_MAX = 4095;
constexpr float V_REF = 3.3f;

constexpr int samplesize = 10;
float AudioMinute[samplesize];
float LightMinute[samplesize];
float VibrationMinute[samplesize];
int tracker = 0;

float lightLm = 0.0f;
float audioDb = 0.0f;
float vibMms = 0.0f;
unsigned long lastMinuteMs = 0;
bool firstConnection = false;


// Light sensor (70k LDR top, 1k pull-down bottom, 3.3V Vcc)
constexpr float LDR_VCC_MV = 3300.0f;
constexpr float LDR_R_PULLDOWN = 1000.0f;   // 1k ohm pull-down resistor
constexpr float LDR_LUX_AT_10K = 10.0f;     // Typical calibration baseline (adjust once tested)
constexpr float LDR_GAMMA = 0.7f;           // Typical LDR log-log slope (0.6 - 0.8)
constexpr float SHIELD_APERTURE_M2 = 0.0005f; // Example: 2.2cm x 2.2cm shield opening in m^2


// Audio sensor (Olimex BB-MIC-MAX4466 powered at 3.3V -> GPIO 32)
constexpr unsigned long AUDIO_SAMPLE_WINDOW_MS = 50; // 50 ms = captures down to 20 Hz
constexpr float AUDIO_VREF_MV = 10.0f;               // Reference mVrms (tune during calibration)
constexpr float AUDIO_CAL_OFFSET_DB = 45.0f;         // Baseline dB offset (tune with phone SPL app)
constexpr float AUDIO_NOISE_FLOOR_MV = 2.0f;         // Suppress tiny ADC jitter in quiet rooms

// Vibration sensor (Piezo disc with 1M bleed + 1k series resistor -> GPIO 35)
constexpr unsigned long VIB_SAMPLE_WINDOW_MS = 50; // 50 ms sampling window
constexpr float VIB_NOISE_FLOOR_MV = 15.0f;        // Ignore tiny resting ADC noise
constexpr float VIB_MV_TO_MMS = 0.015f;            // Calibration scale (tune on floor)

//---------------------------------------------
struct TelemetryRecord {
  unsigned long ts;
  float lightLm;
  float audioDb;
  float vibMms;
};

constexpr size_t RAM_BUFFER_SIZE = 1008;
TelemetryRecord ramBuffer[RAM_BUFFER_SIZE];
size_t ramWriteIdx = 0;
size_t ramCount = 0;
//------------------------------------------------

void mDNSSet();
void connectToWiFi();
void ensureRelayConnected(unsigned long nowMs);
bool hasActiveTelemetryTarget();
void sendLineToTarget(const String& line);
void updateIndicatorPins(unsigned long nowMs);
void handleCommand(const String& payload);
void pollClientStream(WiFiClient& client, String& rxBuffer, const char* sourceTag);
void testReciepts();
void resetModes();
void configureEduroam();
void recordTelemetryToRam(float lightLm, float audioDb, float vibMms);
const TelemetryRecord& getRamRecordAt(size_t i);
void sendRamHistoryToClient();
void addToArray(float light_lm, float audio, float vibrate);
void AverageTen();
void SendIDdata();
float readlightLms();
float readAudioDbs();
float readVibration();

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
      //ensureRelayConnected(nowMs);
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

void testReciepts() {
  if (streamMode == "live") {
    digitalWrite(GPIO0, HIGH);
    digitalWrite(GPIO4, LOW);
  } else {
    digitalWrite(GPIO4, HIGH);
    digitalWrite(GPIO0, LOW);
  }

  if (netMode == "LAN") {
    digitalWrite(GPIO12, HIGH);
    digitalWrite(GPIO14, LOW);
  } else {
    digitalWrite(GPIO14, HIGH);
    digitalWrite(GPIO12, LOW);
  }
}

void updateIndicatorPins(unsigned long nowMs) {
  if (ramIndicatorOffMs != 0 &&
      static_cast<int32_t>(nowMs - ramIndicatorOffMs) >= 0) {
    digitalWrite(GPIO5, LOW);
    ramIndicatorOffMs = 0;
  }
  if (minuteIndicatorOffMs != 0 &&
      static_cast<int32_t>(nowMs - minuteIndicatorOffMs) >= 0) {
    digitalWrite(GPIO16, LOW);
    minuteIndicatorOffMs = 0;
  }
}

void resetModes() {
  netMode = "WAN";
  streamMode = "live";
}

void recordTelemetryToRam(float lightLmVal, float audioDbVal, float vibMmsVal) {
  TelemetryRecord& rec = ramBuffer[ramWriteIdx];
  rec.ts = time(nullptr);
  rec.lightLm = lightLmVal;
  rec.audioDb = audioDbVal;
  rec.vibMms = vibMmsVal;

  ramWriteIdx = (ramWriteIdx + 1) % RAM_BUFFER_SIZE;
  if (ramCount < RAM_BUFFER_SIZE) {
    ramCount++;
  }
  digitalWrite(GPIO5, HIGH);
  ramIndicatorOffMs = millis() + 1000UL;
}

const TelemetryRecord& getRamRecordAt(size_t i) {
  size_t start = (ramCount < RAM_BUFFER_SIZE) ? 0 : ramWriteIdx;
  size_t actualIdx = (start + i) % RAM_BUFFER_SIZE;
  return ramBuffer[actualIdx];
}

void sendRamHistoryToClient() {
  if (!hasActiveTelemetryTarget()) {
    return;
  }

  for (size_t i = 0; i < ramCount; i++) {
    const TelemetryRecord& rec = getRamRecordAt(i);

    char line[220];
    snprintf(
        line,
        sizeof(line),
        "{\"ts\":%lu,\"light_lm\":%.1f,\"audio_db\":%.1f,\"vib_mm\":%.2f,\"room_state\":\"unknown\",\"net_mode\":\"%s\"}",
        rec.ts,
        rec.lightLm,
        rec.audioDb,
        rec.vibMms,
        netMode.c_str());

    sendLineToTarget(String(line));
  }

  sendLineToTarget("HISTORY_COMPLETE");
}

void addToArray(float light_lm, float audio, float vibrate) {
  AudioMinute[tracker] = audio;
  LightMinute[tracker] = light_lm;
  VibrationMinute[tracker] = vibrate;

  tracker++;
  if (tracker >= samplesize) {
    AverageTen();
    tracker = 0;
  }

  digitalWrite(GPIO16, HIGH);
  minuteIndicatorOffMs = millis() + 1000UL;
}

void AverageTen() {
  float AudioSum = 0.0f;
  float LightSum = 0.0f;
  float VibrationSum = 0.0f;
  for (int i = 0; i < samplesize; i++) {
    AudioSum += AudioMinute[i];
    LightSum += LightMinute[i];
    VibrationSum += VibrationMinute[i];
  }
  recordTelemetryToRam(LightSum / samplesize, AudioSum / samplesize, VibrationSum / samplesize);
}

void SendIDdata(){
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


float readlightLms(){
  // Average a few samples to smooth ADC noise
  uint32_t sumMv = 0;
  constexpr int SAMPLES = 8;
  for (int i = 0; i < SAMPLES; i++) {
    sumMv += analogReadMilliVolts(ADC_LIGHT);
  }
  float vMv = sumMv / (float)SAMPLES;

  // Guard against divide-by-zero in pitch dark / deadband
  if (vMv <= 10.0f) {
    return 0.0f;
  }
  if (vMv >= LDR_VCC_MV - 10.0f) {
    vMv = LDR_VCC_MV - 10.0f;
  }

  // 1. Calculate LDR resistance
  float rLdr = LDR_R_PULLDOWN * ((LDR_VCC_MV - vMv) / vMv);

  // 2. Estimate Lux using standard power-law model: Lux = 10 * (10k / R_ldr)^(1/gamma)
  float lux = LDR_LUX_AT_10K * powf(10000.0f / rLdr, 1.0f / LDR_GAMMA);

  // 3. Convert Lux (lm/m^2) to Lumens using your directional shield aperture area
  float lumens = lux * SHIELD_APERTURE_M2;
  return lumens;
}

float readAudioDbs(){
unsigned long startMs = millis();

  // First pass: collect samples over the 50 ms window
  constexpr int MAX_SAMPLES = 256;
  static float samplesMv[MAX_SAMPLES];
  int count = 0;
  float sumMv = 0.0f;

  while ((millis() - startMs < AUDIO_SAMPLE_WINDOW_MS) && (count < MAX_SAMPLES)) {
    float vMv = (float)analogReadMilliVolts(ADC_AUDIO);
    samplesMv[count++] = vMv;
    sumMv += vMv;
  }

  if (count == 0) {
    return 0.0f;
  }

  // Dynamic DC bias (~1650 mV at 3.3V VCC)
  float meanMv = sumMv / count;

  // Second pass: compute AC RMS voltage in mV
  float sumSq = 0.0f;
  for (int i = 0; i < count; i++) {
    float acMv = samplesMv[i] - meanMv;
    sumSq += acMv * acMv;
  }
  float vRmsMv = sqrtf(sumSq / count);

  // Clamp very quiet noise floor to avoid log10(0)
  if (vRmsMv < AUDIO_NOISE_FLOOR_MV) {
    return AUDIO_CAL_OFFSET_DB;
  }

  // Convert RMS voltage to approximate dB SPL
  float db = AUDIO_CAL_OFFSET_DB + 20.0f * log10f(vRmsMv / AUDIO_VREF_MV);

  // Keep output within a sensible lecture-theatre range
  if (db < 0.0f) db = 0.0f;
  if (db > 120.0f) db = 120.0f;
  return db;
}

float readVibration(){
unsigned long startMs = millis();
  constexpr int MAX_SAMPLES = 256;
  int count = 0;
  float sumSq = 0.0f;

  while ((millis() - startMs < VIB_SAMPLE_WINDOW_MS) && (count < MAX_SAMPLES)) {
    float vMv = (float)analogReadMilliVolts(ADC_VIBRATION);
    if (vMv > VIB_NOISE_FLOOR_MV) {
      sumSq += vMv * vMv;
    }
    count++;
  }

  if (count == 0) {
    return 0.0f;
  }

  float vRmsMv = sqrtf(sumSq / count);
  float vibMms = vRmsMv * VIB_MV_TO_MMS;
  return vibMms;
}