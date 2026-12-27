#pragma once

#include <Arduino.h>
#include <Preferences.h>
#include <WiFi.h>

#include <cstddef>
#include <cstdint>

constexpr char DeviceName[] = "TestRig_ssfs";
constexpr char EAP_SSID[] = "eduroam";

constexpr uint8_t GPIO0 = 0;
constexpr uint8_t GPIO2 = 2;
constexpr uint8_t GPIO4 = 4;
constexpr uint8_t GPIO5 = 5;
constexpr uint8_t GPIO12 = 12;
constexpr uint8_t GPIO13 = 13;
constexpr uint8_t GPIO14 = 14;
constexpr uint8_t GPIO15 = 15;
constexpr uint8_t GPIO16 = 16;
constexpr uint8_t GPIO17 = 17;
constexpr uint8_t GPIO18 = 18;
constexpr uint8_t GPIO19 = 19;
constexpr uint8_t GPIO21 = 21;
constexpr uint8_t GPIO22 = 22;
constexpr uint8_t GPIO23 = 23;
constexpr uint8_t GPIO25 = 25;
constexpr uint8_t GPIO26 = 26;
constexpr uint8_t GPIO27 = 27;
constexpr uint8_t ADC_AUDIO = 32;
constexpr uint8_t GPIO33 = 33;
constexpr uint8_t ADC_LIGHT = 34;
constexpr uint8_t ADC_VIBRATION = 35;

constexpr uint16_t TCP_PORT = 8080;
constexpr char RELAY_HOST[] = "192.168.43.69"; // might need to set up a mdns for the relay otherwise change based on the relay
constexpr uint16_t RELAY_PORT = 8084; // might want to make this dynamic but can change as need be
constexpr unsigned long WAN_RETRY_INTERVAL_MS = 5000UL;

constexpr int samplesize = 10;
constexpr size_t RAM_BUFFER_SIZE = 1008;

// Light sensor calibration (70k LDR and 1k pull-down)
constexpr float LDR_VCC_MV = 3300.0f;
constexpr float LDR_R_PULLDOWN = 1000.0f;
constexpr float LDR_LUX_AT_10K = 10.0f;
constexpr float LDR_GAMMA = 0.7f;
constexpr float SHIELD_APERTURE_M2 = 0.0005f;

// Audio sensor calibration
constexpr unsigned long AUDIO_SAMPLE_WINDOW_MS = 50;
constexpr float AUDIO_VREF_MV = 10.0f;
constexpr float AUDIO_CAL_OFFSET_DB = 45.0f;
constexpr float AUDIO_NOISE_FLOOR_MV = 2.0f;

// Vibration sensor calibration
constexpr unsigned long VIB_SAMPLE_WINDOW_MS = 50;
constexpr float VIB_NOISE_FLOOR_MV = 15.0f;
constexpr float VIB_MV_TO_MMS = 0.015f;

struct TelemetryRecord {
  unsigned long ts;
  float lightLm;
  float audioDb;
  float vibMms;
};

extern WiFiServer tcpServer;
extern WiFiClient activeClient;
extern WiFiClient wanClient;
extern Preferences ssfsPreferences;

extern bool preferencesReady;
extern unsigned long lastWiFiAttemptMs;
extern unsigned long lastWanAttemptMs;
extern bool wifiWasConnected;
extern unsigned long lastTelemetryMs;
extern unsigned long lastHistoryMs;
extern unsigned long statusLedToggleMs;
extern unsigned long ramIndicatorOffMs;
extern unsigned long minuteIndicatorOffMs;
extern bool statusLedOn;
extern int sampleRateHz;

extern String lanRxLine;
extern String wanRxLine;
extern String netMode;
extern String streamMode;

extern float AudioMinute[samplesize];
extern float LightMinute[samplesize];
extern float VibrationMinute[samplesize];
extern int tracker;

extern float lightLm;
extern float audioDb;
extern float vibMms;
extern unsigned long lastMinuteMs;
extern bool firstConnection;

extern TelemetryRecord ramBuffer[RAM_BUFFER_SIZE];
extern size_t ramWriteIdx;
extern size_t ramCount;
