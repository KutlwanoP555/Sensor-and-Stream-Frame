#include <Arduino.h>
#include <Wifi.h>
#include <WebServer.h>
#include <math.h>
#include <ESPmDNS.h>


const uint8_t GPIO0 = 0;
const uint8_t GPIO2 = 2;
const uint8_t GPIO4 = 4;
const uint8_t GPIO5 = 5;
const uint8_t GPIO12 = 12;
const uint8_t GPIO13 = 13;
const uint8_t GPIO14 = 14;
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
const uint8_t GPIO32 = 32;
const uint8_t GPIO33 = 33;
const uint8_t GPIO34 = 34;
const uint8_t GPIO35 = 35;

const char* SSID = "KVX15";
const char* PASS = "Kutlwano";
const uint16_t TCP_PORT = 8080;
WiFiServer tcpServer(TCP_PORT);
WiFiClient activeClient;
unsigned long lastTelemetryMs = 0;
int sampleRateHz = 2;

// put function declarations here:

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

void setup() {
  // put your setup code here, to run once:
  pinMode(GPIO2,OUTPUT);
  digitalWrite(GPIO2, LOW);
  Serial.begin(115200);
  delay(1000);

  connectToWiFi();
  mDNSSet();

  tcpServer.begin();
  tcpServer.setNoDelay(true);
  Serial.printf("[TCP] TCP server listening on port %u\n", 8080);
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
  }

  if (activeClient && activeClient.connected()) {
    digitalWrite(GPIO2, HIGH);
    unsigned long nowMs = millis();
    unsigned long intervalMs = 1000UL / (sampleRateHz > 0 ? sampleRateHz : 2);
    if (nowMs - lastTelemetryMs >= intervalMs) {
      lastTelemetryMs = nowMs;
      float tSec = nowMs / 1000.0f;

      float lightLm = 410.0f + 45.0f * sinf(tSec * 0.4f);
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
  }
}

// put function definitions here:
