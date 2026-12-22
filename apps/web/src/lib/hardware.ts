const rules = [
  ["Image processor", /imageprocess|visionprocess|isp$|videoprocess/],
  ["Camera", /camera|imagecapture|imagesensor|captureimage|cmos|videocapture|optics/],
  ["Power regulator", /power|pmic|regulator|converter|charger|battery/],
  ["USB connector", /usb/],
  ["Radio module", /communication|wireless|bluetooth|wifi|radio|transceiver|antenna|network/],
  ["Memory", /ram|memory|flash|storage|cache|buffer/],
  ["Oscillator", /clock|oscillator|crystal|timing/],
  ["Microphone", /microphone|audioinput|soundcapture|mic$/],
  ["Sensor", /sensor|imu|gyro|accelerometer|temperature/],
  ["Pin header", /gpio|i²c|i2c|uart|spi|interface|serial|pio$|pwm|interconnect/],
  ["Accelerator", /gpu|npu|accelerat|inference|detect|neural|tensor/],
  ["Processor", /cpu|processor|controller|compute|processing|mcu/],
  ["Integrated circuit", /.*/]
] as const;
export type Hardware = typeof rules[number][0];
export const choices = rules.map(([name])=>name);
export function identify(name:string):Hardware {
  const key=name.toLowerCase().replace(/[^a-z0-9²]/g,"");
  return rules.find(([,pattern])=>pattern.test(key))?.[0] ?? "Integrated circuit";
}
