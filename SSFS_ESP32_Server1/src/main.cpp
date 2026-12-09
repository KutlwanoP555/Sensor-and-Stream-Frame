#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <math.h>
#include <ESPmDNS.h>
#include <ArduinoJson.h>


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
unsigned long lastTelemetryMs = 0;
int sampleRateHz = 2;

String rxline = "";
String netMode = "LAN";
String streamMode ="live"; // memory or live


constexpr int ADC_MAX = 4095;
constexpr float V_REF = 3.3f;

// put function declarations here:
void mDNSSet();
void connectToWiFi();
void handleCommand(const String& payload);
void listenToClient();
void testReciepts();
void resetModes();

void setup() {
  // put your setup code here, to run once:
  pinMode(GPIO2,OUTPUT);  digitalWrite(GPIO2, LOW);

  pinMode(GPIO0,OUTPUT);  digitalWrite(GPIO0, LOW);
  pinMode(GPIO4,OUTPUT);  digitalWrite(GPIO4, LOW);

  pinMode(GPIO12,OUTPUT);  digitalWrite(GPIO12, LOW);
  pinMode(GPIO14,OUTPUT);  digitalWrite(GPIO14, LOW);

  
  Serial.begin(115200);
  delay(1000);

  connectToWiFi();
  mDNSSet();

  tcpServer.begin();
  tcpServer.setNoDelay(true);
  Serial.printf("[TCP] TCP server listening on port %u\n", TCP_PORT);

  // ADC set up
  analogReadResolution(12);
  analogSetPinAttenuation(ADC_LIGHT, ADC_11db);
}

void loop() {
  // put your main code here, to run repeatedl
  if (WiFi.status() != WL_CONNECTED) {
    connectToWiFi();
  }

  if (!activeClient || !activeClient.connected()) {
    WiFiClient incoming = tcpServer.accept();
    
    if (incoming) {
      activeClient = incoming;
      activeClient.setNoDelay(true);
      Serial.print("[+] Client connected: ");
      Serial.println(activeClient.remoteIP());
    }
    
  }

  if (WiFi.status() == WL_CONNECTED && (!activeClient || !activeClient.connected())) {
    digitalWrite(GPIO2, HIGH);
    delay(500);
    digitalWrite(GPIO2, LOW);
    delay(500);
    resetModes();// Reset all modes to default LAN and live
  }

  if (activeClient && activeClient.connected()) {
    digitalWrite(GPIO2, HIGH);
    unsigned long nowMs = millis();
    unsigned long intervalMs = 1000UL / (sampleRateHz > 0 ? sampleRateHz : 2);
    if (nowMs - lastTelemetryMs >= intervalMs) {
      lastTelemetryMs = nowMs;
      float tSec = nowMs / 1000.0f;

      float lightLm = analogReadMilliVolts(ADC_LIGHT);
      float audioDb = 50.0f + 14.0f * fabsf(sinf(tSec * 1.2f));
      float vibMms  = 0.18f + (((int)tSec % 6 == 0) ? 1.10f : 0.02f);

      char jsonLine[220];
      snprintf(
        jsonLine,
        sizeof(jsonLine),
        "{\"node\":\"Node-01\",\"ts\":%lu,\"light_lm\":%.1f,\"audio\":%.1f,\"vibrate\":%.2f,\"room_state\":\"Occupied / Quiet Study\",\"net_mode\":\"LAN\"}",
        nowMs / 1000UL,
        lightLm,
        audioDb,
        vibMms
      );

      // println() appends '\n' so the client splits packets on newline boundaries
      activeClient.println(jsonLine);
      Serial.print("[>] Sent: ");
      Serial.println(jsonLine);
      
    }
    listenToClient();
    testReciepts();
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
  }else if (strcmp(cmd, "STREAM_MODE") == 0 && doc["mode"].is<const char*>()) {
    String sMode = String(doc["mode"].as<const char*>());
    sMode.trim();
    if (sMode.length() > 0) {
      streamMode = sMode;
      Serial.println("[OK] Updated streamMode -> " + streamMode);
    }
  }

}

void connectToWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(SSID, PASS);

  Serial.print("[WIFI] Connecting to ");
  Serial.print(SSID);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }

  Serial.println("\n[WIFI] Connected!");
  Serial.print("[WIFI] ESP32 IP Address: ");
  Serial.println(WiFi.localIP());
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
