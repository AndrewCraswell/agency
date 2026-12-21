import { Fragment, type ReactElement } from "react"
import { cadModels } from "./cad-models.js"
import * as Circuit from "./circuitElements.js"

const rj14Footprint = (
  <Circuit.Footprint name="TE_5520250_2_RJ14_6P4C" originalLayer="top">
    {[
      { name: "OUTER_A", number: 2, x: -1.905, y: 1.27 },
      { name: "DATA_A", number: 3, x: -0.635, y: -1.27 },
      { name: "DATA_B", number: 4, x: 0.635, y: 1.27 },
      { name: "OUTER_B", number: 5, x: 1.905, y: -1.27 }
    ].map(({ name, number, x, y }) => (
      <Fragment key={name}>
        <Circuit.PlatedHole
          name={name}
          {...Circuit.circularPad}
          pcbX={x}
          pcbY={y}
          holeDiameter="0.9mm"
          outerDiameter="1.4mm"
          portHints={[String(number), `pin${number}`, name]}
        />
      </Fragment>
    ))}
    <Circuit.Hole name="BOARD_LOCK_LEFT" diameter="3.25mm" pcbX={-5.08} pcbY={7.62} />
    <Circuit.Hole name="BOARD_LOCK_RIGHT" diameter="3.25mm" pcbX={5.08} pcbY={7.62} />
    <Circuit.SilkscreenRect pcbX={0} pcbY={7.747} width="15.88mm" height="20.96mm" strokeWidth="0.2mm" filled={false} />
    <Circuit.SilkscreenText text="FA-05 DATA" pcbX={0} pcbY={-1.5} fontSize="0.9mm" />
    <Circuit.CourtyardRect pcbX={0} pcbY={7.747} width="16.4mm" height="21.5mm" strokeWidth="0.05mm" />
  </Circuit.Footprint>
)

const dip6Footprint = (
  <Circuit.Footprint name="DIP_6_W7_62MM" originalLayer="top">
    {[
      { number: 1, x: -3.81, y: 2.54 },
      { number: 2, x: -3.81, y: 0 },
      { number: 3, x: -3.81, y: -2.54 },
      { number: 4, x: 3.81, y: -2.54 },
      { number: 5, x: 3.81, y: 0 },
      { number: 6, x: 3.81, y: 2.54 }
    ].map(({ number, x, y }) => (
      <Fragment key={number}>
        <Circuit.PlatedHole
          name={`PIN_${number}`}
          {...Circuit.rectangularPad}
          pcbX={x}
          pcbY={y}
          holeDiameter="0.9mm"
          rectPadWidth="1.8mm"
          rectPadHeight="1.8mm"
          rectBorderRadius={number === 1 ? "0mm" : "0.9mm"}
          portHints={[String(number), `pin${number}`]}
        />
      </Fragment>
    ))}
    <Circuit.SilkscreenRect pcbX={0} pcbY={0} width="10.2mm" height="7.4mm" strokeWidth="0.2mm" filled={false} />
    <Circuit.SilkscreenCircle pcbX={-3.2} pcbY={2.5} radius="0.5mm" strokeWidth="0.2mm" isOutline />
    <Circuit.CourtyardRect pcbX={0} pcbY={0} width="10.7mm" height="7.9mm" strokeWidth="0.05mm" />
  </Circuit.Footprint>
)

const do41Footprint = (
  <Circuit.Footprint name="DO_41_P10_16MM" originalLayer="top">
    <Circuit.PlatedHole
      name="CATHODE"
      {...Circuit.rectangularPad}
      pcbX={-5.08}
      pcbY={0}
      holeDiameter="1mm"
      rectPadWidth="2mm"
      rectPadHeight="2mm"
      rectBorderRadius="0mm"
      portHints={["1", "pin1", "CATHODE"]}
    />
    <Circuit.PlatedHole
      name="ANODE"
      {...Circuit.rectangularPad}
      pcbX={5.08}
      pcbY={0}
      holeDiameter="1mm"
      rectPadWidth="2mm"
      rectPadHeight="2mm"
      rectBorderRadius="1mm"
      portHints={["2", "pin2", "ANODE"]}
    />
    <Circuit.SilkscreenRect pcbX={0} pcbY={0} width="6mm" height="2.6mm" strokeWidth="0.2mm" filled={false} />
    <Circuit.SilkscreenLine x1={-2} y1={-1.3} x2={-2} y2={1.3} strokeWidth="0.3mm" />
    <Circuit.CourtyardRect pcbX={0} pcbY={0} width="11.16mm" height="3.2mm" strokeWidth="0.05mm" />
  </Circuit.Footprint>
)

export const faveroDataLine = {
  connectors: ["J_FAVERO_DATA_1", "J_FAVERO_DATA_2"],
  electricalInterface: "isolated 20 mA current loop",
  gpio: "GPIO43_UART_TX",
  optocoupler: "4N32M",
  pinout: {
    2: "outer loop conductor",
    3: "center data conductor",
    4: "center data conductor",
    5: "outer loop conductor"
  },
  protocol: "Favero FULL-ARM-05 DATA-LINE, 2400 baud, 8N1"
} as const

const channels = [
  { connectorX: 40, index: 1, loopX: 35, x: 48 },
  { connectorX: 60, index: 2, loopX: 59, x: 68 }
] as const

export function FaveroDataLine(): ReactElement {
  return (
    <Circuit.Group name="FAVERO_DATA_LINE" pcbX={0} pcbY={0} pcbPack={false}>
      {channels.map(({ connectorX, index, loopX, x }) => {
        const connector = `J_FAVERO_DATA_${index}`
        const optocoupler = `U_FAVERO_DATA_${index}`
        const inputResistor = `R_FAVERO_DATA_${index}_INPUT`
        const loopResistor = `R_FAVERO_DATA_${index}_LOOP`
        const baseResistor = `R_FAVERO_DATA_${index}_BASE`
        const diode = `D_FAVERO_DATA_${index}`

        return (
          <Fragment key={index}>
            <Circuit.Chip
              name={connector}
              manufacturerPartNumber="5520250-2"
              pinLabels={{ pin2: "OUTER_A", pin3: "DATA_A", pin4: "DATA_B", pin5: "OUTER_B" }}
              footprint={rj14Footprint}
              pcbX={connectorX}
              pcbY={-31.8}
              pcbRotation={180}
              cadModel={cadModels.repeaterConnectorRj14}
            />
            <Circuit.Chip
              name={optocoupler}
              manufacturerPartNumber={faveroDataLine.optocoupler}
              pinLabels={{
                pin1: "LED_ANODE",
                pin2: "LED_CATHODE",
                pin3: "NC",
                pin4: "EMITTER",
                pin5: "COLLECTOR",
                pin6: "BASE"
              }}
              footprint={dip6Footprint}
              pcbX={x}
              pcbY={-12}
              cadModel={cadModels.dip6}
            />
            <Circuit.Resistor
              name={inputResistor}
              manufacturerPartNumber="RC0805FR-0782RL"
              resistance="82ohm"
              tolerance="1%"
              footprint="0805"
              pcbX={x}
              pcbY={-6}
              cadModel={cadModels.resistor0805}
            />
            <Circuit.Resistor
              name={loopResistor}
              manufacturerPartNumber="RC0805FR-0782RL"
              resistance="82ohm"
              tolerance="1%"
              footprint="0805"
              pcbX={loopX}
              pcbY={-15}
              cadModel={cadModels.resistor0805}
            />
            <Circuit.Resistor
              name={baseResistor}
              manufacturerPartNumber="RC0805FR-07680KL"
              resistance="680kohm"
              tolerance="1%"
              footprint="0805"
              pcbX={x + 9}
              pcbY={-8}
              cadModel={cadModels.resistor0805}
            />
            <Circuit.Chip
              name={diode}
              manufacturerPartNumber="1N4004-E3/54"
              pinLabels={{ pin1: "CATHODE", pin2: "ANODE" }}
              footprint={do41Footprint}
              pcbX={x}
              pcbY={-18}
              cadModel={cadModels.diodeDo41}
            />

            <Circuit.Trace from="net.FAVERO_DATA_TX" to={`${inputResistor}.pin1`} />
            <Circuit.Trace from={`${inputResistor}.pin2`} to={`${optocoupler}.LED_ANODE`} />
            <Circuit.Trace from={`${optocoupler}.LED_CATHODE`} to="net.APP_GND" />
            <Circuit.Trace from={`${optocoupler}.COLLECTOR`} to={`${loopResistor}.pin1`} />
            <Circuit.Trace from={`${loopResistor}.pin2`} to={`${connector}.OUTER_A`} />
            <Circuit.Trace from={`${optocoupler}.EMITTER`} to={`${connector}.DATA_A`} />
            <Circuit.Trace from={`${optocoupler}.EMITTER`} to={`${connector}.DATA_B`} />
            <Circuit.Trace from={`${optocoupler}.BASE`} to={`${baseResistor}.pin1`} />
            <Circuit.Trace from={`${baseResistor}.pin2`} to={`${connector}.OUTER_B`} />
            <Circuit.Trace from={`${diode}.CATHODE`} to={`${optocoupler}.COLLECTOR`} />
            <Circuit.Trace from={`${diode}.ANODE`} to={`${optocoupler}.EMITTER`} />
          </Fragment>
        )
      })}
    </Circuit.Group>
  )
}
