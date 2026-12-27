#include "Telemetry.h"

#include <time.h>

#include "SSFSNetwork.h"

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
