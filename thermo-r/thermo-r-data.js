/**
 * THERMO-R Authoritative Component Registry & CAD Audit Data
 *
 * Units: millimetres (mm) in CAD Z-up coordinate frame (X length, Y width, Z height).
 * The viewer maps CAD (x, y, z) -> Three.js Y-up (x, z, -y) so the robot grounds on Y = 0.
 *
 * Raw STEP files are intentionally NOT stored in this repository.
 * Base dimensions below are derived from the external CAD reference:
 *   THERMO_R_V1_Robot_Module_Assembly_Default_CAD_Appearance (2).step
 *   (naming convention matched to THERMO_R_Final_Health_Monitoring_Assembly_No_Colors.step).
 */

export const CHASSIS_REF = {
    minX: -85.0,
    maxX: 90.0,
    minY: -58.0,
    maxY: 58.0,
    minZ: 10.0,
    maxZ: 13.0,
    topZ: 13.0,
    margin: 5.0,
    zOffset: 0.8,
};

// Derived strictly from specification:
// z = topz + 0.8 mm, margin = 5.0 mm, row_y = min(maxy - margin - 28.0, y0 + 8.0)
const y0 = CHASSIS_REF.minY;
export const SPEC_ORIGIN = {
    z: CHASSIS_REF.topZ + CHASSIS_REF.zOffset, // 13.8 mm
    margin: CHASSIS_REF.margin,                // 5.0 mm
    rowY: Math.min(CHASSIS_REF.maxY - CHASSIS_REF.margin - 28.0, y0 + 8.0), // -50.0 mm
};

export const STATUS_META = {
    "STEP-confirmed": {
        label: "STEP-confirmed",
        short: "STEP",
        className: "status-step",
        description: "Geometry and placement derived from external STEP reference naming/bounds (hydrated via GLB or exact-mm fallback).",
    },
    "Spec-placed": {
        label: "Spec-placed",
        short: "SPEC",
        className: "status-spec",
        description: "Procedural mesh placed from THERMO-R spec offsets relative to ROBOT_01_Chassis_Plate.",
    },
    "Unverified / Reference": {
        label: "Unverified / Reference",
        short: "REF",
        className: "status-ref",
        description: "Envelope/reference representation only — not manufacturer-verified CAD, drilled holes, or airflow-validated.",
    },
};

/**
 * Full assembly manifest: 17 STEP-referenced base parts + 8 spec-placed/reference sub-assemblies.
 * Explode vectors are expressed in CAD Z-up millimetres [dx, dy, dz].
 */
export const PARTS = [
    // ===== BASE STEP / GLB SOLIDS (ROBOT_*) =====
    {
        id: "ROBOT_01_Chassis_Plate",
        label: "Chassis Plate",
        short: "Chassis",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "175 × 116 × 3.0 mm",
        role: "Primary structural deck supporting drive motors, battery, driver stack, and THERMO-R module.",
        notes: "Reference plane for all spec-placed electronics (topZ = 13.0 mm, margin = 5.0 mm). Mounting holes are conceptual only.",
        explode: [0, 0, 0],
    },
    {
        id: "ROBOT_02_Wheel_R",
        label: "Drive Wheel (Right)",
        short: "Wheel R",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "Ø50 × 16 mm (bore Ø4 mm)",
        role: "Right differential-drive traction wheel resting on ground plane Z = 0.",
        notes: "Radius 25 mm centered at X = 0, Z = 25 mm, Y = [58, 74] mm.",
        explode: [0, 48, -6],
    },
    {
        id: "ROBOT_02_Wheel_L",
        label: "Drive Wheel (Left)",
        short: "Wheel L",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "Ø50 × 16 mm (bore Ø4 mm)",
        role: "Left differential-drive traction wheel resting on ground plane Z = 0.",
        notes: "Radius 25 mm centered at X = 0, Z = 25 mm, Y = [-74, -58] mm.",
        explode: [0, -48, -6],
    },
    {
        id: "ROBOT_03_Motor_R_Placeholder",
        label: "Drive Motor R (Placeholder)",
        short: "Motor R",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "Ø24 × 36 mm",
        role: "Placeholder envelope for right geared DC drive motor.",
        notes: "Cylinder radius 12 mm along Y = [22, 58] mm. Thermal probe target surface.",
        explode: [0, 26, 4],
    },
    {
        id: "ROBOT_03_Motor_L_Placeholder",
        label: "Drive Motor L (Placeholder)",
        short: "Motor L",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "Ø24 × 36 mm",
        role: "Placeholder envelope for left geared DC drive motor.",
        notes: "Cylinder radius 12 mm along Y = [-58, -22] mm.",
        explode: [0, -26, 4],
    },
    {
        id: "ROBOT_04_Skid_Rear",
        label: "Rear Skid Support",
        short: "Skid Rear",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "Ø12 × 10 mm",
        role: "Rear passive contact skid keeping chassis plate level at Z = 10 mm.",
        notes: "Positioned at X = -75 mm, Y = 0 mm, Z = [0, 10] mm.",
        explode: [-28, 0, -22],
    },
    {
        id: "ROBOT_04_Skid_Front",
        label: "Front Skid Support",
        short: "Skid Front",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "Ø12 × 10 mm",
        role: "Front passive contact skid keeping chassis plate level at Z = 10 mm.",
        notes: "Positioned at X = 80 mm, Y = 0 mm, Z = [0, 10] mm.",
        explode: [28, 0, -22],
    },
    {
        id: "ROBOT_05_Battery_Placeholder",
        label: "Battery Pack (Placeholder)",
        short: "Battery",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "45 × 35 × 20 mm",
        role: "Placeholder pack representing onboard traction/logic battery supply.",
        notes: "Seated at X = [-82, -37] mm, Y = [-17.5, 17.5] mm, Z = [13, 33] mm. Exact cell chemistry/pack dimensions unverified.",
        explode: [-52, 0, 26],
    },
    {
        id: "ROBOT_06_Motor_Driver_Board_Placeholder",
        label: "Motor Driver PCB (Placeholder)",
        short: "Driver PCB",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "40 × 40 × 1.6 mm",
        role: "Dual H-bridge motor driver board elevated on 4 standoffs above chassis.",
        notes: "Seated at X = [-30, 10] mm, Y = [-20, 20] mm, Z = [21, 22.6] mm.",
        explode: [-10, 0, 34],
    },
    {
        id: "ROBOT_07_Driver_Standoff_1",
        label: "Driver Standoff 1",
        short: "Standoff 1",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "Ø6 × 8 mm (bore Ø3.2 mm)",
        role: "Rear-left M3-class spacer supporting motor driver PCB.",
        notes: "Located at X = -26, Y = -16, Z = [13, 21] mm.",
        explode: [-14, -10, 16],
    },
    {
        id: "ROBOT_07_Driver_Standoff_2",
        label: "Driver Standoff 2",
        short: "Standoff 2",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "Ø6 × 8 mm (bore Ø3.2 mm)",
        role: "Rear-right M3-class spacer supporting motor driver PCB.",
        notes: "Located at X = -26, Y = 16, Z = [13, 21] mm.",
        explode: [-14, 10, 16],
    },
    {
        id: "ROBOT_07_Driver_Standoff_3",
        label: "Driver Standoff 3",
        short: "Standoff 3",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "Ø6 × 8 mm (bore Ø3.2 mm)",
        role: "Front-left M3-class spacer supporting motor driver PCB.",
        notes: "Located at X = 6, Y = -16, Z = [13, 21] mm.",
        explode: [-6, -10, 16],
    },
    {
        id: "ROBOT_07_Driver_Standoff_4",
        label: "Driver Standoff 4",
        short: "Standoff 4",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "Ø6 × 8 mm (bore Ø3.2 mm)",
        role: "Front-right M3-class spacer supporting motor driver PCB.",
        notes: "Located at X = 6, Y = 16, Z = [13, 21] mm.",
        explode: [-6, 10, 16],
    },
    {
        id: "ROBOT_08_Driver_Heatsink_Placeholder",
        label: "Driver Heatsink (Placeholder)",
        short: "Heatsink",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "20 × 20 × 8 mm",
        role: "Extruded aluminum heatsink mounted atop motor driver IC — primary active cooling target.",
        notes: "STEP names this `ROBOT_08_Driver_Heatsink_Placeholder` (spec omits `_Placeholder`). Fin geometry is visual reference only.",
        explode: [-10, 0, 56],
    },
    {
        id: "THERMO_R_01_Module_Base_Plate",
        label: "THERMO-R Module Base Plate",
        short: "Module Base",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "76 × 116 × 3.0 mm",
        role: "Detachable carrier plate seating the THERMO-R electronics trays above the front chassis deck.",
        notes: "X = [12, 88] mm, Y = [-58, 58] mm, Z = [13, 16] mm.",
        explode: [24, 0, 16],
    },
    {
        id: "THERMO_R_02_Tray_Shell_L",
        label: "THERMO-R Tray Shell (Left)",
        short: "Tray L",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "66 × 35 × 16 mm",
        role: "Left protective enclosure tray housing controller/sensing electronics.",
        notes: "X = [17, 83] mm, Y = [-58, -23] mm, Z = [16, 32] mm. Fastener holes not verified.",
        explode: [30, -40, 32],
    },
    {
        id: "THERMO_R_02_Tray_Shell_R",
        label: "THERMO-R Tray Shell (Right)",
        short: "Tray R",
        group: "base",
        status: "STEP-confirmed",
        dimensions: "66 × 35 × 16 mm",
        role: "Right protective enclosure tray housing power/current sensing sub-modules.",
        notes: "X = [17, 83] mm, Y = [23, 58] mm, Z = [16, 32] mm. Fastener holes not verified.",
        explode: [30, 40, 32],
    },

    // ===== PROCEDURAL / SPEC-PLACED & REFERENCE SUB-ASSEMBLIES =====
    {
        id: "01_Battery_Voltage_Monitor",
        label: "Battery Voltage Monitor PCB",
        short: "V-Monitor",
        group: "module",
        status: "Spec-placed",
        dimensions: "25 × 36 × 1.6 mm",
        role: "Resistor voltage divider stepping traction battery voltage down into safe ESP32 ADC range.",
        notes: "Includes divider resistors, screw battery terminal, and 3-pin ADC header. Placed at z = topZ + 0.8 mm relative to chassis plate.",
        explode: [-26, -54, 48],
    },
    {
        id: "02_Motor_Current_Sensor_ACS758_Reference",
        label: "ACS758 Current Sensor (Ref)",
        short: "ACS758",
        group: "module",
        status: "Unverified / Reference",
        dimensions: "25 × 36 × 1.6 mm",
        role: "Hall-effect current sensor monitoring motor stall/overload draw with isolated copper busbar.",
        notes: "Reference envelope with conductor bar and A/B terminals; exact breakout board footprint unverified.",
        explode: [28, 56, 52],
    },
    {
        id: "03_ESP32_Controller_Reference",
        label: "ESP32 Controller Board (Ref)",
        short: "ESP32",
        group: "module",
        status: "Unverified / Reference",
        dimensions: "28 × 55 × 1.6 mm",
        role: "Core microcontroller running thermal telemetry sampling, anomaly logic, PWM fan control, and alerts.",
        notes: "Reference DevKit-class envelope with RF shield, micro/USB-C connector, and dual GPIO header rows. Pinouts unverified.",
        explode: [32, -60, 56],
    },
    {
        id: "04_Temperature_Sensors",
        label: "Temperature Sensor Probes",
        short: "Temp Probes",
        group: "module",
        status: "Spec-placed",
        dimensions: "2× Ø6 × 5 mm probes + leads",
        role: "Contact NTC/digital temperature probes monitoring right motor housing and driver heatsink.",
        notes: "Motor probe (r = 3, h = 5 mm) + heatsink probe (r = 3, h = 5 mm) with conceptual braided lead routing. Thermal interface paste/mounting unverified.",
        explode: [-12, 22, 74],
    },
    {
        id: "05_40mm_Fan_Reference",
        label: "40 mm Cooling Fan (Ref)",
        short: "40mm Fan",
        group: "module",
        status: "Unverified / Reference",
        dimensions: "40 × 40 × 10 mm",
        role: "Active axial cooling fan driving air across the motor driver heatsink via the custom duct.",
        notes: "Conditionally placed adjacent to ROBOT_08_Driver_Heatsink_Placeholder (see CAD Audit). Includes hub, animated blades, and 4 mount markers. No CFD validation.",
        explode: [58, 0, 62],
    },
    {
        id: "06_Custom_Cooling_Duct_Reference",
        label: "Custom Cooling Duct (Ref)",
        short: "Air Duct",
        group: "module",
        status: "Spec-placed",
        dimensions: "48 × 28 × 14 mm",
        role: "Enclosed airflow shroud directing fan intake stream across driver heatsink fins.",
        notes: "Hollow enclosure walls/floor/roof adjacent to 40 mm fan. Conceptual envelope — airflow/pressure drop not CFD-validated.",
        explode: [38, 0, 74],
    },
    {
        id: "07_Hot_Air_Exhaust_Outlet",
        label: "Hot Air Exhaust Outlet",
        short: "Exhaust",
        group: "module",
        status: "Spec-placed",
        dimensions: "18 × 28 × 12 mm",
        role: "Downstream louvered outlet channeling warmed air clear of the electronics trays.",
        notes: "Positioned downstream of the custom cooling duct. No thermal plume validation.",
        explode: [-28, 0, 82],
    },
    {
        id: "08_Status_Indicators_and_Buzzer",
        label: "Status LEDs & Piezo Buzzer",
        short: "LEDs / Buzzer",
        group: "module",
        status: "Spec-placed",
        dimensions: "Ø12 × 9 mm buzzer + 2× Ø5 mm LEDs",
        role: "Onboard visual/audible health annunciators: green nominal LED, red thermal warning LED, 12 mm buzzer.",
        notes: "Placed forward along module edge for clear visibility during bench tests.",
        explode: [62, 40, 44],
    },
];

export const PART_BY_ID = Object.fromEntries(PARTS.map((p) => [p.id, p]));

/**
 * Compact CAD Audit log — surfaces honest STEP vs. spec discrepancies
 * instead of cluttering the resume.
 */
export const CAD_AUDIT_ITEMS = [
    {
        severity: "mismatch",
        title: "Heatsink Name Mismatch",
        detail: "STEP defines `ROBOT_08_Driver_Heatsink_Placeholder`, whereas the placement spec references `ROBOT_08_Driver_Heatsink`. Conditional fan anchor matches both prefixes cleanly.",
    },
    {
        severity: "source",
        title: "External Reference Only",
        detail: "No raw `.step` file is committed to Git. Web viewer checks `public/models/thermo-r-base.glb` and falls back seamlessly to exact-mm procedural solids derived from the reference STEP bounds.",
    },
    {
        severity: "mismatch",
        title: "STEP Filename Variance",
        detail: "Spec cites `THERMO_R_Final_Health_Monitoring_Assembly_No_Colors.step`; local reference inspected for bounds is `THERMO_R_V1_Robot_Module_Assembly_Default_CAD_Appearance (2).step`.",
    },
    {
        severity: "note",
        title: "Envelope / Placeholder Geometry",
        detail: "ESP32, ACS758, 40 mm fan, voltage monitor, probes, and driver standoffs use reference envelopes. Fastener threads, drilled hole tolerances, and wiring harnesses are excluded.",
    },
    {
        severity: "note",
        title: "No Airflow / CFD Validation",
        detail: "Cooling duct (`48×28×14 mm`) and exhaust outlet (`18×28×12 mm`) demonstrate conceptual placement only. Fan CFM, static pressure, and delta-T reduction are not validated.",
    },
];
