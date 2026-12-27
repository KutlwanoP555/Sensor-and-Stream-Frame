#pragma once

#include "SSFSConfig.h"

void ensureRelayConnected(unsigned long nowMs);
bool hasActiveTelemetryTarget();
void sendLineToTarget(const String& line);
void pollClientStream(WiFiClient& client, String& rxBuffer, const char* sourceTag);
void handleCommand(const String& payload);
void connectToWiFi();
void mDNSSet();
void SendIDdata();
