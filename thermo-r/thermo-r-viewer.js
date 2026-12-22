import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
    CHASSIS_REF,
    SPEC_ORIGIN,
    PART_BY_ID,
} from "./thermo-r-data.js";

/**
 * Convert CAD Z-up millimetres (x, y, z) -> Three.js Y-up coordinates (x, z, -y).
 * Robot wheels and skids rest cleanly on ground plane Y = 0.
 */
function cadToThree(x, y, z) {
    return new THREE.Vector3(x, z, -y);
}

function boxFromCadBounds(x0, x1, y0, y1, z0, z1, material) {
    const geo = new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.copy(cadToThree((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

function hollowTrayFromCad(x0, x1, y0, y1, z0, z1, wall, mat, hasRoof = false) {
    const grp = new THREE.Group();
    const floorZ1 = z0 + wall;
    grp.add(boxFromCadBounds(x0, x1, y0, y1, z0, floorZ1, mat));
    if (hasRoof) {
        grp.add(boxFromCadBounds(x0, x1, y0, y1, z1 - wall, z1, mat));
    }
    const wallTop = hasRoof ? z1 - wall : z1;
    grp.add(boxFromCadBounds(x0, x1, y0, y0 + wall, floorZ1, wallTop, mat));
    grp.add(boxFromCadBounds(x0, x1, y1 - wall, y1, floorZ1, wallTop, mat));
    grp.add(boxFromCadBounds(x0, x0 + wall, y0 + wall, y1 - wall, floorZ1, wallTop, mat));
    grp.add(boxFromCadBounds(x1 - wall, x1, y0 + wall, y1 - wall, floorZ1, wallTop, mat));
    return grp;
}

function makeMat(color, metalness = 0.25, roughness = 0.5, opts = {}) {
    return new THREE.MeshStandardMaterial({ color, metalness, roughness, ...opts });
}

function tagGroup(group, partId) {
    group.name = partId;
    group.userData.partId = partId;
    group.traverse((child) => {
        if (child.isMesh) {
            child.userData.partId = partId;
            child.castShadow = true;
            child.receiveShadow = true;
        }
    });
    return group;
}

/**
 * Zero-download exact-mm procedural assembly matching the external STEP reference bounds.
 */
function buildProceduralBaseParts() {
    const map = new Map();

    // Slightly lifted dark tones so silhouettes & machined edges read cleanly against dark canvas
    const mChassis = makeMat(0x3a4356, 0.5, 0.42);
    const mTire = makeMat(0x1f222a, 0.1, 0.85);
    const mRim = makeMat(0xe02314, 0.42, 0.35);
    const mMotor = makeMat(0x96a1b3, 0.72, 0.34);
    const mSkid = makeMat(0x636e82, 0.62, 0.32);
    const mBattery = makeMat(0x285282, 0.22, 0.46);
    const mDriverPcb = makeMat(0xa42824, 0.2, 0.5);
    const mBrass = makeMat(0xd4ac52, 0.8, 0.28);
    const mHeatsink = makeMat(0xc4cddb, 0.82, 0.24);
    const mModuleBase = makeMat(0x2d3647, 0.42, 0.46);
    const mTray = makeMat(0x475064, 0.25, 0.54);

    // 1. ROBOT_01_Chassis_Plate (175 x 116 x 3 mm)
    {
        const g = new THREE.Group();
        g.add(
            boxFromCadBounds(
                CHASSIS_REF.minX, CHASSIS_REF.maxX,
                CHASSIS_REF.minY, CHASSIS_REF.maxY,
                CHASSIS_REF.minZ, CHASSIS_REF.maxZ,
                mChassis
            )
        );
        g.add(boxFromCadBounds(-85, 90, -58, -56.4, 12.6, 13.15, makeMat(0xff1801, 0.3, 0.4)));
        g.add(boxFromCadBounds(-85, 90, 56.4, 58, 12.6, 13.15, makeMat(0xff1801, 0.3, 0.4)));
        map.set("ROBOT_01_Chassis_Plate", tagGroup(g, "ROBOT_01_Chassis_Plate"));
    }

    // 2. Drive Wheels (Ø50 x 16 mm, centered at X=0, Z=25)
    function makeWheel(yCenter, id) {
        const g = new THREE.Group();
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(25, 25, 16, 40), mTire);
        tire.rotation.x = Math.PI / 2;
        tire.position.copy(cadToThree(0, yCenter, 25));
        g.add(tire);

        const rim = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 16.6, 24), mRim);
        rim.rotation.x = Math.PI / 2;
        rim.position.copy(cadToThree(0, yCenter, 25));
        g.add(rim);

        const hub = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 17.6, 16), makeMat(0x14171f, 0.6, 0.3));
        hub.rotation.x = Math.PI / 2;
        hub.position.copy(cadToThree(0, yCenter, 25));
        g.add(hub);
        return tagGroup(g, id);
    }
    map.set("ROBOT_02_Wheel_R", makeWheel(66, "ROBOT_02_Wheel_R"));
    map.set("ROBOT_02_Wheel_L", makeWheel(-66, "ROBOT_02_Wheel_L"));

    // 3. Drive Motors (Ø24 x 36 mm)
    function makeMotor(yCenter, id) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, 36, 28), mMotor);
        body.rotation.x = Math.PI / 2;
        body.position.copy(cadToThree(0, yCenter, 25));
        g.add(body);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 4, 24), makeMat(0x2a3140, 0.5, 0.48));
        cap.rotation.x = Math.PI / 2;
        cap.position.copy(cadToThree(0, yCenter < 0 ? yCenter + 19 : yCenter - 19, 25));
        g.add(cap);
        return tagGroup(g, id);
    }
    map.set("ROBOT_03_Motor_R_Placeholder", makeMotor(40, "ROBOT_03_Motor_R_Placeholder"));
    map.set("ROBOT_03_Motor_L_Placeholder", makeMotor(-40, "ROBOT_03_Motor_L_Placeholder"));

    // 4. Skids (Ø12 x 10 mm)
    function makeSkid(xPos, id) {
        const g = new THREE.Group();
        const post = new THREE.Mesh(new THREE.CylinderGeometry(6, 5.2, 10, 20), mSkid);
        post.position.copy(cadToThree(xPos, 0, 5));
        g.add(post);
        return tagGroup(g, id);
    }
    map.set("ROBOT_04_Skid_Rear", makeSkid(-75, "ROBOT_04_Skid_Rear"));
    map.set("ROBOT_04_Skid_Front", makeSkid(80, "ROBOT_04_Skid_Front"));

    // 5. Battery Placeholder (45 x 35 x 20 mm)
    {
        const g = new THREE.Group();
        g.add(boxFromCadBounds(-82, -37, -17.5, 17.5, 13, 33, mBattery));
        g.add(boxFromCadBounds(-78, -41, -15, 15, 33, 33.6, makeMat(0x1b3759, 0.2, 0.5)));
        g.add(boxFromCadBounds(-45, -39, -12, -6, 33, 35.5, makeMat(0xff1801, 0.2, 0.48)));
        g.add(boxFromCadBounds(-45, -39, 6, 12, 33, 35.5, makeMat(0x1c1f26, 0.2, 0.55)));
        map.set("ROBOT_05_Battery_Placeholder", tagGroup(g, "ROBOT_05_Battery_Placeholder"));
    }

    // 6. Driver Standoffs (4x Ø6 x 8 mm)
    [
        ["ROBOT_07_Driver_Standoff_1", -26, -16],
        ["ROBOT_07_Driver_Standoff_2", -26, 16],
        ["ROBOT_07_Driver_Standoff_3", 6, -16],
        ["ROBOT_07_Driver_Standoff_4", 6, 16],
    ].forEach(([id, sx, sy]) => {
        const g = new THREE.Group();
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 8, 12), mBrass);
        cyl.position.copy(cadToThree(sx, sy, 17));
        g.add(cyl);
        map.set(id, tagGroup(g, id));
    });

    // 7. Motor Driver Board (40 x 40 x 1.6 mm)
    {
        const g = new THREE.Group();
        g.add(boxFromCadBounds(-30, 10, -20, 20, 21, 22.6, mDriverPcb));
        g.add(boxFromCadBounds(-28, -21, -14, 14, 22.6, 28, makeMat(0x2867b2, 0.15, 0.58)));
        g.add(boxFromCadBounds(1, 8, -14, 14, 22.6, 28, makeMat(0x2867b2, 0.15, 0.58)));
        map.set("ROBOT_06_Motor_Driver_Board_Placeholder", tagGroup(g, "ROBOT_06_Motor_Driver_Board_Placeholder"));
    }

    // 8. Driver Heatsink (20 x 20 x 8 mm extruded fins)
    {
        const g = new THREE.Group();
        g.add(boxFromCadBounds(-20, 0, -10, 10, 22.6, 24.4, mHeatsink));
        const fins = 6;
        for (let i = 0; i < fins; i++) {
            const fy = -9.2 + (i * 18.4) / (fins - 1);
            g.add(boxFromCadBounds(-20, 0, fy - 0.7, fy + 0.7, 24.4, 30.6, mHeatsink));
        }
        map.set("ROBOT_08_Driver_Heatsink_Placeholder", tagGroup(g, "ROBOT_08_Driver_Heatsink_Placeholder"));
    }

    // 9. THERMO_R_01_Module_Base_Plate (76 x 116 x 3 mm)
    {
        const g = new THREE.Group();
        g.add(boxFromCadBounds(12, 88, -58, 58, 13, 16, mModuleBase));
        map.set("THERMO_R_01_Module_Base_Plate", tagGroup(g, "THERMO_R_01_Module_Base_Plate"));
    }

    // 10. THERMO_R_02_Tray_Shell_L / R (66 x 35 x 16 mm hollow trays)
    map.set("THERMO_R_02_Tray_Shell_L", tagGroup(hollowTrayFromCad(17, 83, -58, -23, 16, 32, 2.2, mTray, false), "THERMO_R_02_Tray_Shell_L"));
    map.set("THERMO_R_02_Tray_Shell_R", tagGroup(hollowTrayFromCad(17, 83, 23, 58, 16, 32, 2.2, mTray, false), "THERMO_R_02_Tray_Shell_R"));

    return map;
}

/**
 * Spec-placed electronics & thermal sub-assemblies relative to ROBOT_01_Chassis_Plate.
 */
function buildSpecPlacedParts(basePartMap) {
    const map = new Map();
    let fanBladeGroup = null;
    let statusLedRed = null;
    let statusLedGreen = null;

    const baseZ = SPEC_ORIGIN.z;
    const trayFloorZ = 18.2;
    const rowY = SPEC_ORIGIN.rowY;

    const heatsinkKey = basePartMap.has("ROBOT_08_Driver_Heatsink")
        ? "ROBOT_08_Driver_Heatsink"
        : basePartMap.has("ROBOT_08_Driver_Heatsink_Placeholder")
        ? "ROBOT_08_Driver_Heatsink_Placeholder"
        : null;

    // 01_Battery_Voltage_Monitor (25 x 36 x 1.6 mm)
    {
        const g = new THREE.Group();
        const x0 = -36;
        const y0 = rowY - 4;
        const z0 = baseZ;
        g.add(boxFromCadBounds(x0, x0 + 25, y0, y0 + 36, z0, z0 + 1.6, makeMat(0x168052, 0.18, 0.52)));
        const resMat = makeMat(0x3b76b8, 0.25, 0.45);
        g.add(boxFromCadBounds(x0 + 4, x0 + 12, y0 + 10, y0 + 12.6, z0 + 1.6, z0 + 3.8, resMat));
        g.add(boxFromCadBounds(x0 + 4, x0 + 12, y0 + 15, y0 + 17.6, z0 + 1.6, z0 + 3.8, resMat));
        g.add(boxFromCadBounds(x0 + 3, x0 + 13, y0 + 24, y0 + 33, z0 + 1.6, z0 + 9.2, makeMat(0x2884d4, 0.2, 0.48)));
        g.add(boxFromCadBounds(x0 + 18, x0 + 22, y0 + 12, y0 + 22, z0 + 1.6, z0 + 6.5, makeMat(0x1b1e26, 0.4, 0.5)));
        for (let i = 0; i < 3; i++) {
            g.add(boxFromCadBounds(x0 + 19.6, x0 + 20.4, y0 + 13.5 + i * 3, y0 + 14.3 + i * 3, z0 + 6.5, z0 + 10.5, makeMat(0xe5bf4d, 0.85, 0.22)));
        }
        map.set("01_Battery_Voltage_Monitor", tagGroup(g, "01_Battery_Voltage_Monitor"));
    }

    // 02_Motor_Current_Sensor_ACS758_Reference (25 x 36 x 1.6 mm)
    {
        const g = new THREE.Group();
        const x0 = 24;
        const y0 = 25;
        const z0 = trayFloorZ;
        g.add(boxFromCadBounds(x0, x0 + 36, y0, y0 + 25, z0, z0 + 1.6, makeMat(0x2557ad, 0.22, 0.48)));
        g.add(boxFromCadBounds(x0 + 12, x0 + 24, y0 + 7, y0 + 18, z0 + 1.6, z0 + 6.2, makeMat(0x1d2028, 0.35, 0.52)));
        g.add(boxFromCadBounds(x0 + 2, x0 + 12, y0 + 10.5, y0 + 14.5, z0 + 1.6, z0 + 4.4, makeMat(0xd98441, 0.86, 0.25)));
        g.add(boxFromCadBounds(x0 + 24, x0 + 34, y0 + 10.5, y0 + 14.5, z0 + 1.6, z0 + 4.4, makeMat(0xd98441, 0.86, 0.25)));
        const termMat = makeMat(0x3a9958, 0.2, 0.52);
        g.add(boxFromCadBounds(x0 + 1, x0 + 7, y0 + 3, y0 + 9, z0 + 1.6, z0 + 10.2, termMat));
        g.add(boxFromCadBounds(x0 + 29, x0 + 35, y0 + 3, y0 + 9, z0 + 1.6, z0 + 10.2, termMat));
        map.set("02_Motor_Current_Sensor_ACS758_Reference", tagGroup(g, "02_Motor_Current_Sensor_ACS758_Reference"));
    }

    // 03_ESP32_Controller_Reference (28 x 55 x 1.6 mm)
    {
        const g = new THREE.Group();
        const x0 = 22.5;
        const y0 = -54.5;
        const z0 = trayFloorZ;
        g.add(boxFromCadBounds(x0, x0 + 55, y0, y0 + 28, z0, z0 + 1.6, makeMat(0x232833, 0.3, 0.5)));
        g.add(boxFromCadBounds(x0 + 8, x0 + 26, y0 + 6, y0 + 22, z0 + 1.6, z0 + 5.2, makeMat(0xd5dde8, 0.85, 0.22)));
        g.add(boxFromCadBounds(x0 + 1, x0 + 8, y0 + 6, y0 + 22, z0 + 1.6, z0 + 2.1, makeMat(0x4b5363, 0.3, 0.65)));
        g.add(boxFromCadBounds(x0 + 48, x0 + 55.6, y0 + 10, y0 + 18, z0 + 1.6, z0 + 5.6, makeMat(0xcdd5e0, 0.85, 0.25)));
        g.add(boxFromCadBounds(x0 + 9, x0 + 47, y0 + 1, y0 + 3.6, z0 + 1.6, z0 + 6.8, makeMat(0x1b1e26, 0.3, 0.55)));
        g.add(boxFromCadBounds(x0 + 9, x0 + 47, y0 + 24.4, y0 + 27, z0 + 1.6, z0 + 6.8, makeMat(0x1b1e26, 0.3, 0.55)));
        map.set("03_ESP32_Controller_Reference", tagGroup(g, "03_ESP32_Controller_Reference"));
    }

    // 04_Temperature_Sensors (motor + heatsink probes + leads)
    {
        const g = new THREE.Group();
        const probeMat = makeMat(0xd0d8e4, 0.84, 0.24);
        const capMat = makeMat(0xff1801, 0.25, 0.42);
        const pHeat = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 5, 18), probeMat);
        pHeat.position.copy(cadToThree(-10, 6, 33.1));
        g.add(pHeat);
        const cHeat = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 1.2, 18), capMat);
        cHeat.position.copy(cadToThree(-10, 6, 35.6));
        g.add(cHeat);

        const pMotor = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 5, 18), probeMat);
        pMotor.position.copy(cadToThree(0, 40, 39.5));
        g.add(pMotor);
        const cMotor = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 1.2, 18), capMat);
        cMotor.position.copy(cadToThree(0, 40, 42));
        g.add(cMotor);

        const leadMat = makeMat(0x454f61, 0.18, 0.65);
        const curve1 = new THREE.CatmullRomCurve3([
            cadToThree(-10, 6, 35.6),
            cadToThree(4, -6, 37),
            cadToThree(20, -24, 30),
            cadToThree(30, -34, 24),
        ]);
        g.add(new THREE.Mesh(new THREE.TubeGeometry(curve1, 20, 0.9, 8, false), leadMat));

        const curve2 = new THREE.CatmullRomCurve3([
            cadToThree(0, 40, 42),
            cadToThree(14, 26, 40),
            cadToThree(22, -4, 33),
            cadToThree(32, -32, 24),
        ]);
        g.add(new THREE.Mesh(new THREE.TubeGeometry(curve2, 24, 0.9, 8, false), leadMat));
        map.set("04_Temperature_Sensors", tagGroup(g, "04_Temperature_Sensors"));
    }

    const anchorX = heatsinkKey ? 62 : 45;
    const anchorY = 0;

    // 05_40mm_Fan_Reference (40 x 40 x 10 mm)
    {
        const g = new THREE.Group();
        const fx0 = anchorX;
        const fx1 = anchorX + 10;
        const fy0 = anchorY - 20;
        const fy1 = anchorY + 20;
        const fz0 = 16;
        const fz1 = 56;
        const fanMat = makeMat(0x282d39, 0.25, 0.5);

        g.add(boxFromCadBounds(fx0, fx1, fy0, fy1, fz0, fz0 + 3.2, fanMat));
        g.add(boxFromCadBounds(fx0, fx1, fy0, fy1, fz1 - 3.2, fz1, fanMat));
        g.add(boxFromCadBounds(fx0, fx1, fy0, fy0 + 3.2, fz0 + 3.2, fz1 - 3.2, fanMat));
        g.add(boxFromCadBounds(fx0, fx1, fy1 - 3.2, fy1, fz0 + 3.2, fz1 - 3.2, fanMat));

        const markerMat = makeMat(0xd4ac52, 0.85, 0.28);
        for (const my of [fy0 + 4, fy1 - 4]) {
            for (const mz of [fz0 + 4, fz1 - 4]) {
                const mk = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 10.6, 12), markerMat);
                mk.rotation.z = Math.PI / 2;
                mk.position.copy(cadToThree(fx0 + 5, my, mz));
                g.add(mk);
            }
        }

        fanBladeGroup = new THREE.Group();
        fanBladeGroup.position.copy(cadToThree(fx0 + 5, anchorY, (fz0 + fz1) / 2));
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 7.6, 20), makeMat(0x3a4354, 0.4, 0.42));
        hub.rotation.z = Math.PI / 2;
        fanBladeGroup.add(hub);
        const bladeMat = makeMat(0x525e75, 0.35, 0.45);
        for (let i = 0; i < 7; i++) {
            const blade = new THREE.Mesh(new THREE.BoxGeometry(2.8, 12.5, 4.2), bladeMat);
            const ang = (i / 7) * Math.PI * 2;
            blade.position.set(0, Math.cos(ang) * 11.2, Math.sin(ang) * 11.2);
            blade.rotation.x = ang;
            blade.rotation.y = 0.42;
            fanBladeGroup.add(blade);
        }
        g.add(fanBladeGroup);
        map.set("05_40mm_Fan_Reference", tagGroup(g, "05_40mm_Fan_Reference"));
    }

    // 06_Custom_Cooling_Duct_Reference (48 x 28 x 14 mm)
    {
        const g = hollowTrayFromCad(
            anchorX - 48, anchorX,
            anchorY - 14, anchorY + 14,
            24, 38,
            1.8,
            makeMat(0x394b63, 0.28, 0.48, { transparent: true, opacity: 0.74 }),
            true
        );
        g.add(boxFromCadBounds(anchorX - 1.5, anchorX, anchorY - 14.5, anchorY + 14.5, 23.5, 38.5, makeMat(0x60a5fa, 0.4, 0.35)));
        map.set("06_Custom_Cooling_Duct_Reference", tagGroup(g, "06_Custom_Cooling_Duct_Reference"));
    }

    // 07_Hot_Air_Exhaust_Outlet (18 x 28 x 12 mm)
    {
        const ex1 = anchorX - 48;
        const ex0 = ex1 - 18;
        const g = hollowTrayFromCad(ex0, ex1, anchorY - 14, anchorY + 14, 24, 36, 1.5, makeMat(0x3f4a5e, 0.4, 0.45), true);
        const vaneMat = makeMat(0xff1801, 0.3, 0.42);
        for (let i = 0; i < 4; i++) {
            const vy = -9 + i * 6;
            g.add(boxFromCadBounds(ex0 + 2, ex0 + 4.5, vy - 0.6, vy + 0.6, 25.5, 34.5, vaneMat));
        }
        map.set("07_Hot_Air_Exhaust_Outlet", tagGroup(g, "07_Hot_Air_Exhaust_Outlet"));
    }

    // 08_Status_Indicators_and_Buzzer (12 mm buzzer, green LED, red LED)
    {
        const g = new THREE.Group();
        const buzzer = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 9, 24), makeMat(0x232630, 0.25, 0.55));
        buzzer.position.copy(cadToThree(72, 44, trayFloorZ + 4.5));
        g.add(buzzer);
        const bzRing = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 9.4, 16), makeMat(0xa8b2c4, 0.8, 0.25));
        bzRing.position.copy(cadToThree(72, 44, trayFloorZ + 4.5));
        g.add(bzRing);

        const gMat = makeMat(0x00ff66, 0.1, 0.25, { emissive: 0x00ff66, emissiveIntensity: 1.1 });
        statusLedGreen = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 14), gMat);
        statusLedGreen.position.copy(cadToThree(68, 30, trayFloorZ + 6));
        g.add(statusLedGreen);
        const gLeg = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 5, 16), gMat);
        gLeg.position.copy(cadToThree(68, 30, trayFloorZ + 3));
        g.add(gLeg);

        const rMat = makeMat(0xff1801, 0.1, 0.25, { emissive: 0xff1801, emissiveIntensity: 0.9 });
        statusLedRed = new THREE.Mesh(new THREE.SphereGeometry(2.6, 16, 14), rMat);
        statusLedRed.position.copy(cadToThree(77, 30, trayFloorZ + 6));
        g.add(statusLedRed);
        const rLeg = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 5, 16), rMat);
        rLeg.position.copy(cadToThree(77, 30, trayFloorZ + 3));
        g.add(rLeg);

        map.set("08_Status_Indicators_and_Buzzer", tagGroup(g, "08_Status_Indicators_and_Buzzer"));
    }

    return { map, fanBladeGroup, statusLedRed, statusLedGreen };
}

function initThermoRShowcase() {
    const section = document.getElementById("thermo-r");
    const canvasWrap = document.getElementById("thermo-canvas-wrap");
    const calloutSvg = document.getElementById("thermo-callout-layer");
    const errorBanner = document.getElementById("thermo-error-banner");
    if (!section || !canvasWrap) return;

    const explodeHud = document.getElementById("thermo-hud-explode");
    const explodeSlider = document.getElementById("thermo-explode-slider");
    const explodeVal = document.getElementById("thermo-explode-val");
    const btnCallouts = document.getElementById("thermo-btn-callouts");
    const btnResetView = document.getElementById("thermo-btn-reset");

    // Lazy-init WebGL only when #thermo-r approaches the viewport
    let webglMounted = false;
    function bootWebGL() {
        if (webglMounted) return;
        webglMounted = true;
        mountWebGLViewer();
    }

    if (typeof IntersectionObserver === "function") {
        const lazyObserver = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    lazyObserver.disconnect();
                    bootWebGL();
                }
            },
            { rootMargin: "200px 0px", threshold: 0.01 }
        );
        lazyObserver.observe(section);
    } else {
        bootWebGL();
    }

    function mountWebGLViewer() {
        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "default" });
        } catch (err) {
            if (errorBanner) errorBanner.hidden = false;
            console.error("[THERMO-R] WebGL initialization failed:", err);
            return;
        }

        // Low RAM / GPU footprint: cap pixel ratio at 1.5
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.32;
        canvasWrap.insertBefore(renderer.domElement, canvasWrap.firstChild);

        const scene = new THREE.Scene();

        // Pulled back slightly so the entire robot + THERMO-R sits cleanly centered with breathing room
        const camera = new THREE.PerspectiveCamera(34, 1, 2, 2000);
        const DEFAULT_CAM_POS = new THREE.Vector3(212, 168, 268);
        const DEFAULT_TARGET = new THREE.Vector3(2, 22, 0);
        camera.position.copy(DEFAULT_CAM_POS);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.065;
        controls.target.copy(DEFAULT_TARGET);
        controls.minDistance = 135;
        controls.maxDistance = 540;
        controls.maxPolarAngle = Math.PI * 0.49;

        // Ground telemetry grid + soft contact shadow floor
        const grid = new THREE.GridHelper(420, 21, 0x455069, 0x202636);
        grid.position.y = 0;
        scene.add(grid);

        const floor = new THREE.Mesh(
            new THREE.CircleGeometry(230, 48),
            new THREE.ShadowMaterial({ opacity: 0.36 })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -0.05;
        floor.receiveShadow = true;
        scene.add(floor);

        // Balanced, bright studio lighting so dark mechanical solids & electronics pop cleanly
        scene.add(new THREE.AmbientLight(0xdce6f5, 0.48));
        scene.add(new THREE.HemisphereLight(0xf0f5ff, 0x2b3347, 1.05));

        const keyLight = new THREE.DirectionalLight(0xffffff, 2.15);
        keyLight.position.set(160, 260, 190);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 60;
        keyLight.shadow.camera.far = 700;
        const d = 165;
        keyLight.shadow.camera.left = -d;
        keyLight.shadow.camera.right = d;
        keyLight.shadow.camera.top = d;
        keyLight.shadow.camera.bottom = -d;
        keyLight.shadow.bias = -0.0005;
        scene.add(keyLight);

        const fillLight = new THREE.DirectionalLight(0xa3c4ff, 1.15);
        fillLight.position.set(-200, 145, -160);
        scene.add(fillLight);

        const rimBack = new THREE.DirectionalLight(0xe2e8f0, 0.55);
        rimBack.position.set(0, 110, -240);
        scene.add(rimBack);

        const rimRed = new THREE.PointLight(0xff1801, 14, 290, 1.6);
        rimRed.position.set(-130, 75, 110);
        scene.add(rimRed);

        // Assembly container & state (starts CLEAN with NO aggressive default highlight!)
        const assemblyRoot = new THREE.Group();
        scene.add(assemblyRoot);

        const partObjects = new Map();
        let fanBladeGroup = null;
        let statusLedRed = null;
        let statusLedGreen = null;

        let targetExplode = 0;
        let currentExplode = 0;
        let showCallouts = true;
        let selectedId = null;
        let hoveredId = null;
        let manualOverrideUntil = 0;

        // Zoom-to-explode calibration with comfortable dead-zones around default distance (~380)
        // Wait: default distance of (212,168,268) from (2,22,0) is ~370 mm!
        // Let's calibrate so assembled = <= 372, zooming OUT expands up to 100% at >= 505,
        // and zooming IN stays cleanly assembled for tight inspection!
        const DEFAULT_DIST = DEFAULT_CAM_POS.distanceTo(DEFAULT_TARGET);
        const ZOOM_ASSEMBLED_DIST = DEFAULT_DIST + 8;   // dead-zone around initial load -> starts cleanly at 0%
        const ZOOM_EXPLODED_DIST = Math.min(520, DEFAULT_DIST + 145);

        function registerPart(id, obj) {
            const meta = PART_BY_ID[id];
            if (!meta) return;
            const origMaterials = [];
            obj.traverse((child) => {
                if (child.isMesh && child.material) {
                    child.material = child.material.clone();
                    child.userData.partId = id;
                    origMaterials.push({
                        mesh: child,
                        emissive: child.material.emissive ? child.material.emissive.clone() : new THREE.Color(0x000000),
                        emissiveIntensity: child.material.emissiveIntensity || 0,
                        opacity: child.material.opacity !== undefined ? child.material.opacity : 1,
                        transparent: Boolean(child.material.transparent),
                    });
                }
            });

            const box = new THREE.Box3().setFromObject(obj);
            const worldCenter = new THREE.Vector3();
            box.getCenter(worldCenter);
            const anchorLocal = worldCenter.clone().sub(obj.position);
            const [ex, ey, ez] = meta.explode || [0, 0, 0];

            partObjects.set(id, {
                id,
                meta,
                object: obj,
                homePos: obj.position.clone(),
                explodeVec: cadToThree(ex, ey, ez),
                anchorLocal,
                origMaterials,
            });
        }

        // Subtle, refined highlight nudge only on active hover/click — zero tint on load
        function applyHighlightState() {
            partObjects.forEach((entry, id) => {
                const isSelected = id === selectedId;
                const isHovered = id === hoveredId;
                entry.origMaterials.forEach((m) => {
                    const mat = m.mesh.material;
                    if (!mat) return;
                    if (isSelected) {
                        mat.emissive.setHex(0xff3a24);
                        mat.emissiveIntensity = Math.max(m.emissiveIntensity, 0.22);
                        mat.transparent = m.transparent;
                        mat.opacity = m.opacity;
                    } else if (isHovered) {
                        mat.emissive.setHex(0x60a5fa);
                        mat.emissiveIntensity = Math.max(m.emissiveIntensity, 0.16);
                        mat.transparent = m.transparent;
                        mat.opacity = m.opacity;
                    } else if (selectedId) {
                        mat.emissive.copy(m.emissive);
                        mat.emissiveIntensity = m.emissiveIntensity;
                        mat.transparent = true;
                        mat.opacity = Math.min(m.opacity, 0.78);
                    } else {
                        mat.emissive.copy(m.emissive);
                        mat.emissiveIntensity = m.emissiveIntensity;
                        mat.transparent = m.transparent;
                        mat.opacity = m.opacity;
                    }
                });
            });
        }

        function hydrateAssembly(baseMap) {
            const specBundle = buildSpecPlacedParts(baseMap);
            fanBladeGroup = specBundle.fanBladeGroup;
            statusLedRed = specBundle.statusLedRed;
            statusLedGreen = specBundle.statusLedGreen;

            baseMap.forEach((obj, id) => {
                assemblyRoot.add(obj);
                registerPart(id, obj);
            });
            specBundle.map.forEach((obj, id) => {
                assemblyRoot.add(obj);
                registerPart(id, obj);
            });
        }

        // Zero-download default: procedural exact-mm assembly (only load GLB if data-glb-url is set)
        const glbUrl = (section.dataset.glbUrl || "").trim();
        if (glbUrl) {
            const loader = new GLTFLoader();
            loader.load(
                glbUrl,
                (gltf) => {
                    const baseMap = new Map();
                    gltf.scene.traverse((child) => {
                        if (PART_BY_ID[child.name] && !baseMap.has(child.name)) {
                            baseMap.set(child.name, child);
                        }
                    });
                    if (baseMap.size >= 4) {
                        const proc = buildProceduralBaseParts();
                        proc.forEach((obj, id) => {
                            if (!baseMap.has(id)) baseMap.set(id, obj);
                        });
                        hydrateAssembly(baseMap);
                    } else {
                        hydrateAssembly(buildProceduralBaseParts());
                    }
                },
                undefined,
                () => hydrateAssembly(buildProceduralBaseParts())
            );
        } else {
            hydrateAssembly(buildProceduralBaseParts());
        }

        function setExplodeTarget(val, fromUser = false) {
            const clamped = Math.max(0, Math.min(1, val));
            targetExplode = clamped;
            if (fromUser) {
                manualOverrideUntil = performance.now() + 900;
            }
            const pct = Math.round(clamped * 100);
            if (explodeSlider) explodeSlider.value = String(pct);
            if (explodeVal) explodeVal.textContent = `${pct}%`;
            if (explodeHud) explodeHud.textContent = `${pct}%`;
        }

        if (explodeSlider) {
            explodeSlider.addEventListener("input", () => {
                setExplodeTarget(Number(explodeSlider.value) / 100, true);
            });
        }

        if (btnCallouts) {
            btnCallouts.addEventListener("click", () => {
                showCallouts = !showCallouts;
                btnCallouts.setAttribute("aria-pressed", String(showCallouts));
                btnCallouts.textContent = showCallouts ? "Callouts: ON" : "Callouts: OFF";
            });
        }

        if (btnResetView) {
            btnResetView.addEventListener("click", () => {
                camera.position.copy(DEFAULT_CAM_POS);
                controls.target.copy(DEFAULT_TARGET);
                controls.update();
                selectedId = null;
                applyHighlightState();
                setExplodeTarget(0, true);
            });
        }

        // Subtle hover/click picking (click empty canvas to clear highlight)
        const raycaster = new THREE.Raycaster();
        const pointerNdc = new THREE.Vector2();
        let pointerDownPos = { x: 0, y: 0 };

        function pickPart(event) {
            const rect = renderer.domElement.getBoundingClientRect();
            pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(pointerNdc, camera);
            const hits = raycaster.intersectObjects(assemblyRoot.children, true);
            for (const hit of hits) {
                if (hit.object.userData && hit.object.userData.partId) {
                    return hit.object.userData.partId;
                }
            }
            return null;
        }

        renderer.domElement.addEventListener("pointermove", (e) => {
            const id = pickPart(e);
            if (id !== hoveredId) {
                hoveredId = id;
                renderer.domElement.style.cursor = id ? "pointer" : "grab";
                applyHighlightState();
            }
        });

        renderer.domElement.addEventListener("pointerdown", (e) => {
            pointerDownPos = { x: e.clientX, y: e.clientY };
        });

        renderer.domElement.addEventListener("pointerup", (e) => {
            if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 6) return;
            const id = pickPart(e);
            selectedId = id === selectedId ? null : id;
            applyHighlightState();
        });

        renderer.domElement.addEventListener("pointerleave", () => {
            hoveredId = null;
            applyHighlightState();
        });

        // Smooth zoom-in / zoom-out disassembly mapping with dead-zones
        controls.addEventListener("change", () => {
            if (performance.now() < manualOverrideUntil) return;
            const dist = camera.position.distanceTo(controls.target);
            if (dist <= ZOOM_ASSEMBLED_DIST) {
                if (targetExplode !== 0) setExplodeTarget(0, false);
            } else if (dist >= ZOOM_EXPLODED_DIST) {
                if (targetExplode !== 1) setExplodeTarget(1, false);
            } else {
                setExplodeTarget(
                    (dist - ZOOM_ASSEMBLED_DIST) / (ZOOM_EXPLODED_DIST - ZOOM_ASSEMBLED_DIST),
                    false
                );
            }
        });

        // Crisp resize handling
        let vpWidth = 1;
        let vpHeight = 1;
        function resize() {
            vpWidth = Math.max(1, canvasWrap.clientWidth);
            vpHeight = Math.max(1, canvasWrap.clientHeight);
            camera.aspect = vpWidth / vpHeight;
            camera.updateProjectionMatrix();
            renderer.setSize(vpWidth, vpHeight, false);
            if (calloutSvg) {
                calloutSvg.setAttribute("viewBox", `0 0 ${vpWidth} ${vpHeight}`);
            }
        }
        resize();
        if (typeof ResizeObserver === "function") {
            new ResizeObserver(resize).observe(canvasWrap);
        } else {
            window.addEventListener("resize", resize);
        }

        // Clean SVG leader lines (shown when exploded or when a part is hovered/clicked)
        const CALLOUT_IDS = [
            "03_ESP32_Controller_Reference",
            "05_40mm_Fan_Reference",
            "06_Custom_Cooling_Duct_Reference",
            "ROBOT_08_Driver_Heatsink_Placeholder",
            "02_Motor_Current_Sensor_ACS758_Reference",
            "01_Battery_Voltage_Monitor",
            "08_Status_Indicators_and_Buzzer",
        ];
        const tmpVec = new THREE.Vector3();

        function renderCallouts() {
            if (!calloutSvg) return;
            if (!showCallouts) {
                calloutSvg.innerHTML = "";
                return;
            }

            const idsToDraw = new Set();
            if (selectedId) idsToDraw.add(selectedId);
            if (hoveredId) idsToDraw.add(hoveredId);
            if (currentExplode > 0.2) {
                CALLOUT_IDS.forEach((id) => idsToDraw.add(id));
            }

            let markup = "";
            idsToDraw.forEach((id) => {
                const entry = partObjects.get(id);
                if (!entry) return;
                tmpVec.copy(entry.object.position).add(entry.anchorLocal);
                tmpVec.project(camera);
                if (tmpVec.z < -1 || tmpVec.z > 1) return;

                const sx = (tmpVec.x * 0.5 + 0.5) * vpWidth;
                const sy = (-tmpVec.y * 0.5 + 0.5) * vpHeight;
                if (sx < 10 || sx > vpWidth - 10 || sy < 10 || sy > vpHeight - 10) return;

                const isSel = id === selectedId || id === hoveredId;
                const dx = sx < vpWidth * 0.5 ? -40 : 40;
                const dy = sy < vpHeight * 0.45 ? -22 : 22;
                const lx = Math.max(60, Math.min(vpWidth - 60, sx + dx));
                const ly = Math.max(40, Math.min(vpHeight - 28, sy + dy));
                const stroke = isSel ? "#ff3a24" : "rgba(186, 198, 218, 0.55)";
                const textAnchor = dx < 0 ? "end" : "start";
                const tx = dx < 0 ? lx - 6 : lx + 6;

                markup += `
                    <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${isSel ? 3.5 : 2.4}" fill="${isSel ? "#ff3a24" : "#f8fafc"}" />
                    <polyline points="${sx.toFixed(1)},${sy.toFixed(1)} ${lx.toFixed(1)},${ly.toFixed(1)}" fill="none" stroke="${stroke}" stroke-width="${isSel ? 1.4 : 1}" />
                    <text x="${tx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" text-anchor="${textAnchor}"
                        fill="${isSel ? "#ffffff" : "#d4dde9"}" font-size="10.5" font-weight="700"
                        style="paint-order: stroke; stroke: rgba(11,13,19,0.92); stroke-width: 3px;">
                        ${entry.meta.short}
                    </text>
                `;
            });

            calloutSvg.innerHTML = markup;
        }

        // Visibility-gated animation loop (pauses rAF offscreen & on hidden tabs)
        const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const clock = new THREE.Clock();
        let isInView = true;
        let rafId = null;

        function renderFrame(dt, elapsed) {
            const ease = prefersReducedMotion ? 1 : 1 - Math.exp(-dt * 9.5);
            currentExplode += (targetExplode - currentExplode) * ease;

            partObjects.forEach((entry) => {
                entry.object.position
                    .copy(entry.homePos)
                    .addScaledVector(entry.explodeVec, currentExplode);
            });

            if (!prefersReducedMotion) {
                if (fanBladeGroup) {
                    fanBladeGroup.rotation.x += dt * 7.5;
                }
                if (statusLedGreen && statusLedGreen.material) {
                    statusLedGreen.material.emissiveIntensity = 0.75 + Math.sin(elapsed * 2.4) * 0.4;
                }
                if (statusLedRed && statusLedRed.material) {
                    statusLedRed.material.emissiveIntensity = 0.5 + Math.max(0, Math.sin(elapsed * 4.2)) * 0.6;
                }
            }

            controls.update();
            renderCallouts();
            renderer.render(scene, camera);
        }

        function animate() {
            rafId = null;
            if (!isInView || document.hidden) return;
            renderFrame(Math.min(0.05, clock.getDelta()), clock.elapsedTime);
            rafId = window.requestAnimationFrame(animate);
        }

        function startLoop() {
            if (!isInView || document.hidden || rafId !== null) return;
            clock.getDelta();
            rafId = window.requestAnimationFrame(animate);
        }

        function stopLoop() {
            if (rafId !== null) {
                window.cancelAnimationFrame(rafId);
                rafId = null;
            }
        }

        if (typeof IntersectionObserver === "function") {
            const visObserver = new IntersectionObserver(
                (entries) => {
                    isInView = entries.some((entry) => entry.isIntersecting);
                    if (isInView) startLoop();
                    else stopLoop();
                },
                { rootMargin: "80px 0px", threshold: 0.01 }
            );
            visObserver.observe(section);
        }

        document.addEventListener("visibilitychange", () => {
            if (document.hidden) stopLoop();
            else startLoop();
        });

        renderFrame(0.016, 0);
        startLoop();
    }
}

initThermoRShowcase();
