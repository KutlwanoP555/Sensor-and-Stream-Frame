#include "SSFSConfig.h"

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
String streamMode = "live";

float AudioMinute[samplesize];
float LightMinute[samplesize];
float VibrationMinute[samplesize];
int tracker = 0;

float lightLm = 0.0f;
float audioDb = 0.0f;
float vibMms = 0.0f;
unsigned long lastMinuteMs = 0;
bool firstConnection = false;

TelemetryRecord ramBuffer[RAM_BUFFER_SIZE];
size_t ramWriteIdx = 0;
size_t ramCount = 0;
