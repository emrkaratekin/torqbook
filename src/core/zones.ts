/**
 * Clickable zones of the 3D vehicles and the jobs offered for each of them.
 * Names live in the locale files under "zones" and "jobs". To offer a new job, add its
 * id to a zone here and its name to every locale; a test checks that none is missing.
 */
import type { VehicleKind, WorkAction } from './types';

export type Layer = 'mechanical' | 'body';
export interface Zone {
  layer: Layer;
  jobs: string[];
}
const mech = (jobs: string): Zone => ({ layer: 'mechanical', jobs: jobs.split(' ') });
/** "panel" is the body part itself and is shown with the name of its zone. */
const body = (jobs = ''): Zone => ({ layer: 'body', jobs: `panel ${jobs}`.trim().split(' ') });

export const ZONES: Record<VehicleKind, Record<string, Zone>> = {
  car: {
    engine: mech(
      'engineOil oilFilter timingBelt waterPump auxBelt sparkPlugs ignitionCoil injector headGasket valveAdjust engineMount crankSeal turbo engineRebuild',
    ),
    intake: mech('airFilter throttleBody airflowSensor'),
    cooling: mech('coolant radiator thermostat fan coolantHose acGas acCompressor'),
    gearbox: mech('gearOil clutchKit flywheel shiftCable gearboxMount gearboxRebuild'),
    driveshaft: mech('cvJoint cvBoot driveshaft'),
    electrics: mech('battery alternator starter fuses wiring diagnostics'),
    steering: mech('steeringRack tieRodEnd innerTieRod steeringPump alignment'),
    frontSuspension: mech('shocks springs controlArm ballJoint stabLink wheelBearing'),
    rearSuspension: mech('shocks springs axleBushing wheelBearing'),
    frontBrake: mech('pads disc caliper brakeFluid brakeHose'),
    rearBrake: mech('pads disc drum caliper handbrake'),
    exhaust: mech('muffler catalytic exhaustPipe oxygenSensor exhaustHanger dpf'),
    fuelSystem: mech('fuelFilter fuelPump fuelTank lpgService'),
    interior: mech('cabinFilter upholstery seatMechanism seatBelt blower instrumentCluster'),
    chassis: mech('frameStraighten sill pillar floorPan rustProtection'),
    frontWheel: mech('tyre rim balancing puncture'),
    rearWheel: mech('tyre rim balancing puncture'),
    frontBumper: body('grille plateHolder'),
    hood: body('hoodStrut lock'),
    frontLeftFender: body('wheelLiner'),
    frontRightFender: body('wheelLiner'),
    frontLeftDoor: body('windowRegulator lock'),
    frontRightDoor: body('windowRegulator lock'),
    rearLeftDoor: body('windowRegulator lock'),
    rearRightDoor: body('windowRegulator lock'),
    rearLeftFender: body(),
    rearRightFender: body(),
    roof: body('sunroof'),
    trunk: body('trunkStrut lock'),
    rearBumper: body('parkingSensor'),
    glass: { layer: 'body', jobs: ['windshield', 'rearWindow', 'sideWindow', 'windowTint', 'wipers'] },
    headlights: body('bulb headlightAim headlightPolish'),
    tailLights: body('bulb'),
    mirrors: body('mirrorGlass mirrorMotor'),
  },
  motorcycle: {
    engine: mech('engineOil oilFilter oilStrainer sparkPlugs valveAdjust crankSeal camChain pistonKit carburetor injector'),
    intake: mech('airFilter airbox'),
    cooling: mech('coolant radiator fan thermostat'),
    clutch: mech('clutchAdjust clutchPlates cvtBelt variatorRollers cvtClutch gearOil gearboxSeal'),
    drive: mech('chain chainKit chainAdjust cushDrive'),
    electrics: mech('battery regulator stator starter wiring diagnostics'),
    fork: mech('forkOil forkSeals steeringBearing forkStraighten'),
    rearShock: mech('shocks swingarmBushing'),
    frontBrake: mech('pads disc brakeFluid caliper brakeCable'),
    rearBrake: mech('pads disc caliper brakeCable'),
    exhaust: mech('exhaustPipe exhaustGasket oxygenSensor'),
    handlebar: mech('throttleCable clutchCable handlebar grips switches instrumentCluster'),
    chassis: mech('frameStraighten centerStand sideStand footpegs'),
    frontWheel: mech('tyre rim wheelBearing balancing'),
    rearWheel: mech('tyre rim wheelBearing balancing'),
    tank: body('fuelFilter fuelTap fuelPump'),
    seat: body('seatCover lock'),
    fairing: body('sidePanel tailPanel'),
    frontFender: body(),
    rearFender: body('plateHolder'),
    headlights: body('bulb turnSignal'),
    tailLights: body('bulb turnSignal'),
    mirrors: body(),
  },
};

export const ACTION_COLOR: Record<WorkAction, string> = {
  replaced: '#e4481f',
  repaired: '#2f6fd6',
  painted: '#a23fb5',
  checked: '#1f9460',
};
const WEIGHT: WorkAction[] = ['checked', 'painted', 'repaired', 'replaced'];
/** When a zone had several jobs, the heaviest one gives it its colour. */
export const heavier = (a: WorkAction | undefined, b: WorkAction): WorkAction => (!a || WEIGHT.indexOf(b) > WEIGHT.indexOf(a) ? b : a);
