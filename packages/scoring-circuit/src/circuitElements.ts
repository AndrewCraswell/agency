/** Intrinsic tags for the circuit renderer. Preserve JSX prop inference without treating them as HTML. */
export const Board = "board"

export const Capacitor = "capacitor"

export const Chip = "chip"

export const CopperPour = "copperpour"

export const CourtyardRect = "courtyardrect"

export const Footprint = "footprint"

export const Group = "group"

export const Hole = "hole"

export const PinHeader = "pinheader"

export const PlatedHole = "platedhole"

export const Resistor = "resistor"

export const SilkscreenCircle = "silkscreencircle"

export const SilkscreenLine = "silkscreenline"

export const SilkscreenRect = "silkscreenrect"

export const SilkscreenText = "silkscreentext"

export const Trace = "trace"

export const rectangularPad = { shape: "circular_hole_with_rect_pad" } as const

export const circularPad = { shape: "circle" } as const
