#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <math.h>
#include <ESPmDNS.h>
#include <ArduinoJson.h>
#include <LittleFS.h>
#include <time.h>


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

const char* SSID = "KVX15";
const char* PASS = "Kutlwano";
const uint16_t TCP_PORT = 8080;
WiFiServer tcpServer(TCP_PORT);
WiFiClient activeClient;
unsigned long lastWiFiAttemptMs = 0;
bool wifiWasConnected = false;
unsigned long lastTelemetryMs = 0;
unsigned long lastHistoryMs = 0;
int sampleRateHz = 2;

String rxline = "";
String netMode = "LAN";
String streamMode ="live"; // memory or live


constexpr int ADC_MAX = 4095;
constexpr float V_REF = 3.3f;

constexpr int samplesize = 10;

float AudioMinute[samplesize];
float LightMinute[samplesize];
float VibrationMinute[samplesize];
int tracker = 0;

float lightLm = 0UL;
float audioDb = 0UL;
float vibMms = 0UL;
unsigned long lastMinuteMs = 0;
bool firstConnection = false;


//---------------------------------------------
struct TelemetryRecord {
  unsigned long ts;
  float lightLm;
  float audioDb;
  float vibMms;
};

constexpr size_t RAM_BUFFER_SIZE = 1008; // e.g., last 120 records in SRAM
TelemetryRecord ramBuffer[RAM_BUFFER_SIZE];
size_t ramWriteIdx = 0;
size_t ramCount = 0;
//------------------------------------------------


// put function declarations here:
void mDNSSet();
void connectToWiFi();
void handleCommand(const String& payload);
void listenToClient();
void testReciepts();
void resetModes();
void recordTelemetryToRam(float lightLm, float audioDb, float vibMms);
const TelemetryRecord& getRamRecordAt(size_t i);
void sendRamHistoryToClient();
void addToArray(float light_lm, float audio, float vibrate);
void AverageTen();


void setup() {
  // put your setup code here, to run once:
  pinMode(GPIO2,OUTPUT);  digitalWrite(GPIO2, LOW);

  pinMode(GPIO0,OUTPUT);  digitalWrite(GPIO0, LOW);
  pinMode(GPIO4,OUTPUT);  digitalWrite(GPIO4, LOW);

  pinMode(GPIO12,OUTPUT);  digitalWrite(GPIO12, LOW);
  pinMode(GPIO14,OUTPUT);  digitalWrite(GPIO14, LOW);

  pinMode(GPIO5,OUTPUT);  digitalWrite(GPIO5, LOW); // check every 10 minutes
  pinMode(GPIO16,OUTPUT);  digitalWrite(GPIO16, LOW); // check every minute

  
  Serial.begin(115200);
  delay(1000);

  connectToWiFi();

  tcpServer.begin();
  tcpServer.setNoDelay(true);
  Serial.printf("[TCP] TCP server listening on port %u\n", TCP_PORT);

  // ADC set up
  analogReadResolution(12);
  analogSetPinAttenuation(ADC_LIGHT, ADC_11db);
  analogSetPinAttenuation(ADC_AUDIO, ADC_11db);
  analogSetPinAttenuation(ADC_VIBRATION, ADC_11db);

}

void loop() {
  if (WiFi.status() == WL_CONNECTED) {
    if (!wifiWasConnected) {
      wifiWasConnected = true;
      Serial.println("\n[WIFI] Connected!");
      Serial.print("[WIFI] ESP32 IP Address: ");
      Serial.println(WiFi.localIP());
      mDNSSet();
      
    }
  } else {
    if (wifiWasConnected) {
      MDNS.end();
      wifiWasConnected = false;
    }
    if (millis() - lastWiFiAttemptMs >= 10000UL) {
      connectToWiFi();
    }
  }

  if (!activeClient || !activeClient.connected()) {
    WiFiClient incoming = tcpServer.accept();
    if (incoming) {
      activeClient = incoming;
      activeClient.setNoDelay(true);
      Serial.print("[+] Client connected: ");
      Serial.println(activeClient.remoteIP());
      if (!firstConnection) {
        firstConnection = true;
        lastMinuteMs = millis();
      }
    }
  }

  if (WiFi.status() == WL_CONNECTED && (!activeClient || !activeClient.connected())) {
    digitalWrite(GPIO2, HIGH);
    delay(500);
    digitalWrite(GPIO2, LOW);
    delay(500);
  }

  if (activeClient && activeClient.connected()) {
    listenToClient();
    firstConnection = true;
    digitalWrite(GPIO2, HIGH);
  }
  testReciepts();

  unsigned long nowMs = millis();
  

  if (streamMode == "live") {
    
    unsigned long intervalMs = 1000UL / (sampleRateHz > 0 ? sampleRateHz : 2);

    if (nowMs - lastTelemetryMs >= intervalMs) {
      lastTelemetryMs = nowMs;
      float tSec = nowMs / 1000.0f;
      lightLm = analogReadMilliVolts(ADC_LIGHT);
      audioDb = 50.0f + 14.0f * fabsf(sinf(tSec * 1.2f));
      vibMms = 0.18f + (((int)tSec % 6 == 0) ? 1.10f : 0.02f);

      char jsonLine[220];
      snprintf(
        jsonLine,
        sizeof(jsonLine),
        "{\"node\":\"Node-01\",\"ts\":%lu,\"light_lm\":%.1f,\"audio\":%.1f,\"vibrate\":%.2f,\"room_state\":\"Occupied / Quiet Study\",\"net_mode\":\"%s\"}",
        nowMs / 1000UL,
        lightLm,
        audioDb,
        vibMms,
        netMode.c_str()
      );

      if (activeClient && activeClient.connected()) {
        activeClient.println(jsonLine); // send to sell phone every half second
        Serial.print("[>] Sent: ");
        Serial.println(jsonLine);
        
      }
    }
  } else if (streamMode == "memory") {

    sendRamHistoryToClient();
    streamMode = "live";
    
  }
  
  if (firstConnection) { // will record only after the first connection
    unsigned long minutor = millis();
    if (minutor - lastMinuteMs >= 60000UL ) {
      lastMinuteMs = nowMs;
      addToArray(lightLm,audioDb,vibMms); // I  want to call this every minute
    }
 }
}



//--------------------------------------------------------------------------------------------
// put function definitions here:
void listenToClient(){
while (activeClient.available() > 0) {
      int raw = activeClient.read();
      if(raw < 0){break;}
          
      char payload = static_cast<char>(raw);
      if (payload == '\n'){
        rxline.trim();
        if (rxline.length() > 0) {
        Serial.print("[<] Received: ");
        Serial.println(rxline);
        handleCommand(rxline); //
      }

      rxline = "";
      } else if (payload !='\r'){
        rxline += payload;
      }

      }
}

void handleCommand(const String& payload){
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
      Serial.println("[OK] Updated netMode -> " + netMode);
    }
  } else if (strcmp(cmd, "STREAM_MODE") == 0 && doc["mode"].is<const char*>()) {
    String sMode = String(doc["mode"].as<const char*>());
    sMode.trim();
    sMode.toLowerCase();
    if (sMode == "live" || sMode == "memory") {
      streamMode = sMode;
      Serial.println("[OK] Updated streamMode -> " + streamMode);
    }
  }else if(strcmp(cmd, "SET_TIME")==0 && doc["ts"].is<long>()){
    struct timeval tv;
    tv.tv_sec = doc["ts"].as<long>(); // Unix epoch seconds from phone
    tv.tv_usec = 0;
    settimeofday(&tv, nullptr);
    Serial.printf("[OK] Clock synced to epoch: %lld\n", tv.tv_sec);
  }

}

void connectToWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(SSID, PASS);
  lastWiFiAttemptMs = millis();

  Serial.print("[WIFI] Connecting to ");
  Serial.print(SSID);
}

void mDNSSet(){
  if (!MDNS.begin("TestRig_ssfs")){ // each device will have its own name based on its location
    Serial.println("Error starting mDNS");
    return;
  }

  else{
    MDNS.setInstanceName("TestRig_ssfs");
    MDNS.addService("ssfs","tcp",8080);
  }

}

void testReciepts(){
    if(streamMode == "live"){
      digitalWrite(GPIO0, HIGH);
      digitalWrite(GPIO4, LOW);
    }else{
      digitalWrite(GPIO4, HIGH);
      digitalWrite(GPIO0, LOW);
    }

    if(netMode == "LAN"){
      digitalWrite(GPIO12, HIGH);
      digitalWrite(GPIO14, LOW);
    }else{
      digitalWrite(GPIO14, HIGH);
      digitalWrite(GPIO12, LOW);
    }

  }

void resetModes(){
      netMode = "LAN";
      streamMode = "live";
    }


void recordTelemetryToRam(float lightLm, float audioDb, float vibMms) {
  TelemetryRecord& rec = ramBuffer[ramWriteIdx];
  rec.ts = time(nullptr);
  rec.lightLm = lightLm;
  rec.audioDb = audioDb;
  rec.vibMms = vibMms;

  ramWriteIdx = (ramWriteIdx + 1) % RAM_BUFFER_SIZE;
  if (ramCount < RAM_BUFFER_SIZE) {
    ramCount++;
  }
  digitalWrite(GPIO5,HIGH);
  delay(1000);
  digitalWrite(GPIO5,LOW);
}

const TelemetryRecord& getRamRecordAt(size_t i) {
  size_t start = (ramCount < RAM_BUFFER_SIZE) ? 0 : ramWriteIdx;
  size_t actualIdx = (start + i) % RAM_BUFFER_SIZE;
  return ramBuffer[actualIdx];
}

void sendRamHistoryToClient() { // this erases info for some reason
  if (!activeClient || !activeClient.connected()) {
    return;
  }

  for (size_t i = 0; i < ramCount; i++) {
    const TelemetryRecord& rec = getRamRecordAt(i);

    char line[220];
    snprintf(
        line,
        sizeof(line),
        "{\"ts\":%lu,\"light_lm\":%.1f,\"audio\":%.1f,\"vibrate\":%.2f}",
        rec.ts,
        rec.lightLm,
        rec.audioDb,
        rec.vibMms);

    activeClient.println(line);
  }

  activeClient.println("HISTORY_COMPLETE");
}

void addToArray(float light_lm, float audio, float vibrate){
  // this should be call every minute
  AudioMinute[tracker] = audio;
  LightMinute[tracker] = light_lm;
  VibrationMinute[tracker] = vibrate;

  tracker++;
  if (tracker >= samplesize) {
    AverageTen();
    tracker = 0;
  }

  digitalWrite(GPIO16,HIGH);
  delay(1000);
  digitalWrite(GPIO16,LOW);
}

void AverageTen(){
  float AudioSum = 0.0f;
  float LightSum = 0.0f;
  float VibrationSum = 0.0f;
  for (int i = 0; i < samplesize; i++) {
    AudioSum += AudioMinute[i];
    LightSum += LightMinute[i];
    VibrationSum += VibrationMinute[i];
  }
  recordTelemetryToRam(LightSum/samplesize, AudioSum/samplesize, VibrationSum/samplesize);
}