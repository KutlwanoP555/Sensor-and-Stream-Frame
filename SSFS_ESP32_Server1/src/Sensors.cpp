#include "Sensors.h"

#include <math.h>

float readlightLms() {
  // Average samples to smooth ADC noise.
  uint32_t sumMv = 0;
  constexpr int SAMPLES = 8;
  for (int i = 0; i < SAMPLES; i++) {
    sumMv += analogReadMilliVolts(ADC_LIGHT);
  }
  float vMv = sumMv / (float)SAMPLES;

  // Guard against divide-by-zero in darkness and clamp near the supply voltage.
  if (vMv <= 10.0f) {
    return 0.0f;
  }
  if (vMv >= LDR_VCC_MV - 10.0f) {
    vMv = LDR_VCC_MV - 10.0f;
  }

  // Convert the divider voltage to LDR resistance, then estimate lux.
  float rLdr = LDR_R_PULLDOWN * ((LDR_VCC_MV - vMv) / vMv);
  float lux = LDR_LUX_AT_10K * powf(10000.0f / rLdr, 1.0f / LDR_GAMMA);
  // Convert lux (lumens per square metre) using the shield aperture.
  float lumens = lux * SHIELD_APERTURE_M2;
  return lumens;
}

float readAudioDbs() {
  unsigned long startMs = millis();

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

  // Remove the microphone's DC bias before calculating its AC RMS level.
  float meanMv = sumMv / count;

  float sumSq = 0.0f;
  for (int i = 0; i < count; i++) {
    float acMv = samplesMv[i] - meanMv;
    sumSq += acMv * acMv;
  }
  float vRmsMv = sqrtf(sumSq / count);

  // Avoid log10(0) and suppress quiet-room ADC jitter.
  if (vRmsMv < AUDIO_NOISE_FLOOR_MV) {
    return AUDIO_CAL_OFFSET_DB;
  }

  // Convert RMS voltage to approximate sound pressure level.
  float db = AUDIO_CAL_OFFSET_DB + 20.0f * log10f(vRmsMv / AUDIO_VREF_MV);

  if (db < 0.0f) db = 0.0f;
  if (db > 120.0f) db = 120.0f;
  return db;
}

float readVibration() {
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
