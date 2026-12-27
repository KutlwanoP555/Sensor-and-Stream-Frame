#pragma once

#include "SSFSConfig.h"

void testReciepts();
void updateIndicatorPins(unsigned long nowMs);
void resetModes();
void recordTelemetryToRam(float lightLm, float audioDb, float vibMms);
const TelemetryRecord& getRamRecordAt(size_t i);
void sendRamHistoryToClient();
void addToArray(float light_lm, float audio, float vibrate);
void AverageTen();
