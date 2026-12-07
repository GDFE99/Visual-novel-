export interface Expression { id: string; name: string; image: string; original?: string }

export interface Character {
  id: string; name: string; age: string; gender: string; role: string;
  personality: string; appearance: string; backstory: string; speech: string;
  color: string; expressions: Expression[];
  scale?: number; offsetY?: number; faceX?: number; faceY?: number; faceZoom?: number; voicePitch?: number;
}

export interface Background { id: string; name: string; image: string }

export type Position = "izquierda" | "centro" | "derecha";

export interface Line {
  id: string;
  speakerId: string; // "" = narrador
  expressionId: string;
  position: Position;
  text: string;
  effect?: "" | "temblor" | "destello";
  thought?: boolean;
  sound?: "" | "puerta" | "campana" | "golpe" | "latido";
  cgId?: string;
}

export interface Choice {
  id: string; text: string; targetId: string;
  affinityCharId: string; affinity: number;
}

export interface Scene {
  id: string; title: string; backgroundId: string; music: string;
  lines: Line[]; choices: Choice[]; fromAI?: boolean;
  nextId: string; // se usa cuando no hay decisiones; "" = final
}

export interface Story {
  id: string; title: string; genre: string; synopsis: string;
  characters: Character[]; backgrounds: Background[]; scenes: Scene[];
  aiContext?: string; cover?: string; titleMusic?: string; gallery?: Background[]; moods?: Record<string, string>;
}

export interface SaveGame { sceneId: string; lineIndex: number; affinity: Record<string, number> }
