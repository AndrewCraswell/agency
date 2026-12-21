import { Fragment, type ReactElement } from "react"
import { cadModels } from "./cad-models.js"
import * as Circuit from "./circuitElements.js"

const pdMountingHoles = [
  { x: -7.747, y: 9.2075 },
  { x: 7.493, y: 9.2075 }
] as const

const regulatorPins = [
  { name: "VOUT_1", x: -10.16, y: 6.35 },
  { name: "VOUT_2", x: -7.62, y: 6.35 },
  { name: "GND_OUT_1", x: -10.16, y: 3.81 },
  { name: "GND_OUT_2", x: -7.62, y: 3.81 },
  { name: "GND_IN_1", x: -10.16, y: 1.27 },
  { name: "GND_IN_2", x: -7.62, y: 1.27 },
  { name: "VIN_1", x: -10.16, y: -1.27 },
  { name: "VIN_2", x: -7.62, y: -1.27 }
] as const

const regulatorMountingHoles = [
  { x: -10.541, y: 10.541 },
  { x: -10.541, y: -10.541 },
  { x: 10.541, y: 10.541 }
] as const

const pdModuleFootprint = (
  <Circuit.Footprint name="ADAFRUIT_5807_DIRECT_SOLDER_CARRIER" originalLayer="top">
    <Circuit.SilkscreenRect pcbX={0} pcbY={0} width="20.32mm" height="23.495mm" strokeWidth="0.2mm" filled={false} />
    <Circuit.SilkscreenText text="USB-C" pcbX={0} pcbY={9.8} fontSize="1.2mm" />
    {pdMountingHoles.map(({ x, y }, index) => (
      <Fragment key={index}>
        <Circuit.Hole diameter="2.5mm" pcbX={x} pcbY={y} />
      </Fragment>
    ))}
    <Circuit.PlatedHole
      name="PD_VOUT"
      {...Circuit.rectangularPad}
      pcbX={-2.54}
      pcbY={-9.2075}
      holeDiameter="1mm"
      rectPadWidth="1.8mm"
      rectPadHeight="1.8mm"
      rectBorderRadius="0mm"
      portHints={["1", "pin1", "PD_VOUT"]}
    />
    <Circuit.PlatedHole
      name="APP_GND"
      {...Circuit.rectangularPad}
      pcbX={2.54}
      pcbY={-9.2075}
      holeDiameter="1mm"
      rectPadWidth="1.8mm"
      rectPadHeight="1.8mm"
      rectBorderRadius="0.9mm"
      portHints={["2", "pin2", "APP_GND"]}
    />
    <Circuit.SilkscreenText text="20V FIXED" pcbX={0} pcbY={-7} fontSize="0.9mm" />
    <Circuit.CourtyardRect pcbX={0} pcbY={0} width="21mm" height="24.2mm" strokeWidth="0.05mm" />
  </Circuit.Footprint>
)

const regulatorFootprint = (
  <Circuit.Footprint name="POLOLU_D36V50F5_CARRIER" originalLayer="top">
    <Circuit.SilkscreenRect pcbX={1.27} pcbY={0} width="25.4mm" height="25.4mm" strokeWidth="0.2mm" filled={false} />
    {regulatorPins.map(({ name, x, y }, index) => (
      <Fragment key={name}>
        <Circuit.PlatedHole
          name={name}
          {...Circuit.rectangularPad}
          pcbX={x}
          pcbY={y}
          holeDiameter="1mm"
          rectPadWidth="1.8mm"
          rectPadHeight="1.8mm"
          rectBorderRadius={index === 0 ? "0mm" : "0.9mm"}
          portHints={[String(index + 1), `pin${index + 1}`, name]}
        />
      </Fragment>
    ))}
    {regulatorMountingHoles.map(({ x, y }, index) => (
      <Fragment key={index}>
        <Circuit.Hole diameter="2.18mm" pcbX={x} pcbY={y} />
      </Fragment>
    ))}
    <Circuit.SilkscreenText text="5V REG" pcbX={4.77} pcbY={0} fontSize="1mm" />
    <Circuit.CourtyardRect pcbX={1.27} pcbY={0} width="27mm" height="27mm" strokeWidth="0.05mm" />
  </Circuit.Footprint>
)

const pdPinLabels = { pin1: "PD_VOUT", pin2: "APP_GND" } as const
const regulatorPinLabels = Object.fromEntries(regulatorPins.map(({ name }, index) => [`pin${index + 1}`, name]))

export const usbCPowerAssembly = {
  directMount: "VOUT and GND pins soldered through the carrier PCB; terminal block not populated",
  pdModule: "Adafruit 5807 HUSB238 USB-C PD breakout",
  pdSetting: "20V",
  regulatorModule: "Pololu D36V50F5 5V step-down regulator",
  solderConfiguration: "Open the factory 5V bridge and close the 20V bridge before assembly"
} as const

export function UsbCPower(): ReactElement {
  return (
    <Circuit.Group name="USB_C_POWER">
      <Circuit.Chip
        name="U_USB_C_PD"
        manufacturerPartNumber="5807"
        pinLabels={pdPinLabels}
        footprint={pdModuleFootprint}
        pcbX={-62}
        pcbY={34.5}
        pcbPositionMode="relative_to_board_anchor"
        cadModel={cadModels.usbCPdModule}
      />
      <Circuit.Chip
        name="U_V5_REGULATOR"
        manufacturerPartNumber="D36V50F5"
        pinLabels={regulatorPinLabels}
        footprint={regulatorFootprint}
        pcbX={-34}
        pcbY={34}
        pcbPositionMode="relative_to_board_anchor"
        cadModel={cadModels.v5RegulatorModule}
      />

      <Circuit.Trace from="U_USB_C_PD.PD_VOUT" to="U_V5_REGULATOR.VIN_1" width="1mm" />
      <Circuit.Trace from="U_USB_C_PD.PD_VOUT" to="U_V5_REGULATOR.VIN_2" width="1mm" />
      <Circuit.Trace from="U_USB_C_PD.APP_GND" to="U_V5_REGULATOR.GND_IN_1" width="1mm" />
      <Circuit.Trace from="U_USB_C_PD.APP_GND" to="U_V5_REGULATOR.GND_IN_2" width="1mm" />
      <Circuit.Trace from="U_V5_REGULATOR.VOUT_1" to="net.V5" width="1mm" />
      <Circuit.Trace from="U_V5_REGULATOR.VOUT_2" to="net.V5" width="1mm" />
      <Circuit.Trace from="U_V5_REGULATOR.GND_OUT_1" to="net.APP_GND" width="1mm" />
      <Circuit.Trace from="U_V5_REGULATOR.GND_OUT_2" to="net.APP_GND" width="1mm" />
    </Circuit.Group>
  )
}
