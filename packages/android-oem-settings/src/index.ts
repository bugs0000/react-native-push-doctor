/**
 * android-oem-settings: versioned dataset of Android OEM settings screens
 * (autostart, battery, background activity, app launch, sleeping apps...)
 * with ordered candidate intents and real-device verification records.
 *
 * Code: MIT. Data: CC-BY-4.0.
 */
import datasetJson from '../data/dataset.json';
import type { OemDataset } from './types';

export * from './types';
export * from './rom';
export * from './select';
export * from './canonical';
// dataset API (additive): candidate query, guidance, zero-dep validation
export * from './candidates';
export * from './guidance';
export * from './validate';

/** The bundled, pinned dataset shipped with this package version. */
export const dataset: OemDataset = datasetJson as unknown as OemDataset;
export default dataset;
