// ABOUTME: Color constants and theme maps for toolpath visualization.
// ABOUTME: Ported from gSender's Visualizer/constants.js (GPL-3.0, Sienci Labs).

export const CAMERA_MODE_PAN = 'pan';
export const CAMERA_MODE_ROTATE = 'rotate';

export const PRIMARY_COLOR = '#3E85C7';
export const BORDER_COLOR = '#9CA3AF';
export const SECONDARY_COLOR = '#6F7376';

export const DARK_THEME = 'Dark';
export const LIGHT_THEME = 'Light';
export const CUST_THEME = 'Custom';

export const BACKGROUND_PART = 'Background';
export const GRID_PART = 'Grid';
export const XAXIS_PART = 'X Axis';
export const YAXIS_PART = 'Y Axis';
export const ZAXIS_PART = 'Z Axis';
export const LIMIT_PART = 'Limit';
export const CUTTING_PART = 'Cutting Coordinates Lines';
export const JOGGING_PART = 'Jogging Coordinates Lines';
export const PLANNED_PART = 'Planned Cutting Lines';
export const G0_PART = 'G0';
export const G1_PART = 'G1';
export const G2_PART = 'G2';
export const G3_PART = 'G3';

export const PARTS_LIST = [
  BACKGROUND_PART, GRID_PART, XAXIS_PART, YAXIS_PART, ZAXIS_PART,
  LIMIT_PART, CUTTING_PART, JOGGING_PART, PLANNED_PART,
  G0_PART, G1_PART, G2_PART, G3_PART,
] as const;

export const TOOLPATH_COLOR_HEXES = [
  '#4A90E2', '#F08A4F', '#D74296', '#42D7BA', '#A7D742', '#C44C36',
  '#A142D7', '#4296D7', '#D7BA42', '#42D763', '#D742C4', '#D74242',
] as const;

export const DARK_THEME_VALUES: Map<string, string> = new Map([
  [BACKGROUND_PART, '#111827'],
  [GRID_PART, '#77a9d7'],
  [XAXIS_PART, '#df3b3b'],
  [YAXIS_PART, '#06b881'],
  [ZAXIS_PART, '#295d8d'],
  [LIMIT_PART, '#5191cc'],
  [CUTTING_PART, '#fff'],
  [JOGGING_PART, '#0ef6ae'],
  [PLANNED_PART, '#dff204'],
  [G0_PART, '#0ef6ae'],
  [G1_PART, '#3e85c7'],
  [G2_PART, '#3e85c7'],
  [G3_PART, '#3e85c7'],
]);

export const LIGHT_THEME_VALUES: Map<string, string> = new Map([
  [BACKGROUND_PART, '#e5e7eb'],
  [GRID_PART, '#77a9d7'],
  [XAXIS_PART, '#df3b3b'],
  [YAXIS_PART, '#06b881'],
  [ZAXIS_PART, '#295d8d'],
  [LIMIT_PART, '#5191cc'],
  [CUTTING_PART, '#FFF'],
  [JOGGING_PART, '#0ef6ae'],
  [PLANNED_PART, '#c9883d'],
  [G0_PART, '#295d8d'],
  [G1_PART, '#111827'],
  [G2_PART, '#111827'],
  [G3_PART, '#111827'],
]);
