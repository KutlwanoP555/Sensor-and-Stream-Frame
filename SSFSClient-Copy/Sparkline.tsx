/* Gemini generated */

import React from 'react';
import { View } from 'react-native';
import Svg, { Path, Line, Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

interface SparklineProps {
  data: number[];
  width?: number;
  height?: number;
  strokeColor?: string;
  fillTopColor?: string;
  fillBottomColor?: string;
  activeIndex?: number;
}

export const Sparkline: React.FC<SparklineProps> = ({
  data,
  width = 240,
  height = 100,
  strokeColor = '#059391',
  fillTopColor = '#b5fdfb',
  fillBottomColor = '#ede9fe',
  activeIndex,
}) => {
  if (!data || data.length < 2) {
    return <View style={{ width, height }} />;
  }

  const minVal = Math.min(...data);
  const maxVal = Math.max(...data);
  const span = maxVal - minVal || 1;

  const padX = 8;
  const padTop = 20;
  const padBottom = 4;
  const usableW = Math.max(width - padX * 2, 1);
  const usableH = Math.max(height - padTop - padBottom, 1);
  const baselineY = padTop + usableH;

  const coords = data.map((val, idx) => {
    const x = padX + (idx / (data.length - 1)) * usableW;
    const normalized = (val - minVal) / span;
    const y = padTop + usableH - normalized * usableH;
    return { x, y };
  });

  const linePath = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`;


  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={fillTopColor} stopOpacity="0.65" />
          <Stop offset="100%" stopColor={fillBottomColor} stopOpacity="0.15" />
        </LinearGradient>
      </Defs>

      <Path d={areaPath} fill="url(#sparkFill)" />

      
      <Path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
};