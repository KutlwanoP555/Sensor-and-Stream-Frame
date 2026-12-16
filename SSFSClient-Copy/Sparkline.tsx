/* Gemini generated mostly*/

import React from 'react';
import { View,Text } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import { LineChart, type lineDataItem  } from 'react-native-gifted-charts';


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

type SensorDataPoint = lineDataItem & {
  value: number;
  date?: string;
};

interface SensorGiftedChartProps {
  data?: number[],
      height?:number,
      color?: string,
      thickness?: number,
      startFillColor?: string,
      endFillColor?: string
      startOpacity?: number,
      endOpacity?: number,
      values: SensorDataPoint[];
}




export function SensorGiftedChart({
  values,
  color = '#00ff83',
  startFillColor = '#075200',
  endFillColor="rgba(20,85,81,0.01)"

  
}: SensorGiftedChartProps) {
  

  if (values.length < 2) {
    return <View style={{ height: 120 }} />;
  }



  return (
   <View
      style={{
        paddingVertical: 40,
        paddingLeft: 10,
        backgroundColor: '#1C1C1C',
      }}>
          <LineChart
          areaChart
          data={values}
          showScrollIndicator={true}
          disableScroll={false}
          nestedScrollEnabled={true}
          rotateLabel
          width={270}
          height={200}
          hideDataPoints
          dataPointsColor="yellow"
          dataPointsRadius={5}
          spacing={5}
          color={color}
          thickness={2}
          startFillColor={startFillColor}
          endFillColor={endFillColor}
          startOpacity={0.9}
          endOpacity={0.2}
          initialSpacing={0}
          endSpacing={0}
          noOfSections={10}
          yAxisColor="white"
          yAxisThickness={0}
          rulesType="solid"
          rulesColor="gray"
          yAxisTextStyle={{color: 'gray'}}
          xAxisColor="lightgray"
           pointerConfig={{
            pointerStripHeight: 160,
            pointerStripColor: 'lightgray',
            pointerStripWidth: 2,
            pointerColor: 'lightgray',
            radius: 6,
            pointerLabelWidth: 100,
            pointerLabelHeight: 90,
            activatePointersOnLongPress: true,
            autoAdjustPointerLabelPosition: false,
            pointerLabelComponent: (items: { value: number; date?: string }[]) => {
              return (
                <View
                  style={{
                    height: 50,
                    width: 100,
                    justifyContent: 'center',
                    marginTop: 10,
                    marginLeft: -40,
                  }}>
                  <Text style={{color: 'white', fontSize: 14, marginBottom:6,textAlign:'center'}}>
                    {items[0].date}
                  </Text>
  
                  <View style={{paddingHorizontal:14,paddingVertical:6, borderRadius:16, backgroundColor:'white'}}>
                    <Text style={{fontWeight: 'bold',textAlign:'center'}}>
                      { items[0].value + '.0'}
                    </Text>
                  </View>
                </View>
              )
            },
          
          }} 
        />
      </View>  
  );
}