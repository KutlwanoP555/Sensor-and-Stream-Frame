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
      '{"audio":52.5,"light_lm":410.1,"vibrate":0.18}',
    ),
  ).toEqual({
    audio: 52.5,
    light_lm: 410.1,
    vibrate: 0.18,
  });
});

test('rejects malformed telemetry JSON', () => {
  expect(() => parseTelemetryPayload('{"audio":')).toThrow();
  expect(() =>
    parseTelemetryPayload('{"audio":"not-a-number","light_lm":1,"vibrate":1}'),
  ).toThrow();
});
