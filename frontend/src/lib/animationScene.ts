export type AnimationObjectType = "group" | "circle" | "rect" | "line" | "text" | "image";
export type AnimationEasing = "linear" | "easeIn" | "easeOut" | "easeInOut";
export type ImageFit = "contain" | "cover" | "fill";

export type KeyframeValue = string | number | boolean | null;

export interface AnimationGlow {
  color?: string;
  blur?: number;
  alpha?: number;
}

export interface AnimationShadow {
  color?: string;
  blur?: number;
  offsetX?: number;
  offsetY?: number;
  alpha?: number;
}

export interface AnimationStyle {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  shadow?: AnimationShadow;
  glow?: AnimationGlow;
  blur?: number;
  fontSize?: number;
  fontWeight?: string | number;
  fontFamily?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
}

export interface AnimationObject {
  id: string;
  type: AnimationObjectType;
  parent?: string;
  children?: string[];
  visible?: boolean;
  x?: number;
  y?: number;
  x2?: number;
  y2?: number;
  width?: number;
  height?: number;
  radius?: number;
  rotation?: number;
  scale?: number;
  scaleX?: number;
  scaleY?: number;
  opacity?: number;
  text?: string;
  asset?: string;
  src?: string;
  fit?: ImageFit;
  style?: AnimationStyle;
}

export interface AnimationKeyframe {
  at: number;
  value: KeyframeValue;
}

export interface MotionPath {
  points?: Array<[number, number]>;
  from?: string;
  to?: string;
}

export interface AnimationTrack {
  id: string;
  target: string;
  property?: string;
  from?: KeyframeValue;
  to?: KeyframeValue | Record<string, KeyframeValue>;
  keyframes?: AnimationKeyframe[];
  motionPath?: MotionPath;
  duration: number;
  delay?: number;
  loop?: boolean;
  alternate?: boolean;
  easing?: AnimationEasing;
  autoplay?: boolean;
}

export interface AnimationTimeline {
  id: string;
  autoplay?: boolean;
  loop?: boolean;
  tracks: AnimationTrack[];
}

export type AnimationEventAction =
  | { on: string; play: string | string[] }
  | { on: string; pause: string | string[] }
  | { on: string; stop: string | string[] }
  | { on: string; restart: string | string[] }
  | { on: string; set: { target: string; property: string; value: KeyframeValue } };

export interface AnimationScene {
  background?: string;
  objects?: AnimationObject[];
  timelines?: AnimationTimeline[];
  events?: AnimationEventAction[];
  items?: Array<Record<string, unknown>>;
}

export const animationSceneApiVersion = 2;

