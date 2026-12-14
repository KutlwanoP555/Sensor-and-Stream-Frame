/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App, { parseTelemetryPayload } from '../App';

test('renders correctly', async () => {
  await ReactTestRenderer.act(() => {
    ReactTestRenderer.create(<App />);
  });
});

test('parses telemetry JSON', () => {
  expect(
    parseTelemetryPayload(
      '{"ts":1730000000,"audio":52.5,"light_lm":410.1,"vibrate":0.18}',
    ),
  ).toEqual({
    ts: 1730000000,
    audio: 52.5,
    light_lm: 410.1,
    vibrate: 0.18,
    source: 'live',
  });
});

test('identifies stored telemetry payloads', () => {
  expect(
    parseTelemetryPayload(
      '{"source":"memory","ts":1730000000,"audio":52.5,"light_lm":410.1,"vibrate":0.18}',
    ).source,
  ).toBe('memory');
});

test('rejects unknown telemetry sources', () => {
  expect(() =>
    parseTelemetryPayload(
      '{"source":"other","ts":1730000000,"audio":52.5,"light_lm":410.1,"vibrate":0.18}',
    ),
  ).toThrow('Telemetry payload has an invalid source');
});

test('rejects malformed telemetry JSON', () => {
  expect(() => parseTelemetryPayload('{"audio":')).toThrow();
  expect(() =>
    parseTelemetryPayload('{"audio":"not-a-number","light_lm":1,"vibrate":1}'),
  ).toThrow();
});
