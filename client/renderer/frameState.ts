import type { ProjectRoomSim } from '../simulation/studioSim.ts';
import { DIORAMA_CANVAS_H, DIORAMA_CANVAS_W, RENDER_SCALE } from './roomLayout.ts';

// Include the glow and pixel-art overhang outside the architectural canvas.
const MARGIN = 48 * RENDER_SCALE;

export function intersectsRoom(
  x: number, y: number, zoom: number, width: number, height: number,
): boolean {
  const padding = MARGIN * zoom;
  return x <= width + padding && y <= height + padding
    && x + DIORAMA_CANVAS_W * zoom >= -padding && y + DIORAMA_CANVAS_H * zoom >= -padding;
}

export function roomHasTarget(room: ProjectRoomSim, id: string | null): boolean {
  return id !== null && (room.developers.has(id) || room.subAgents.has(id)
    || (id.startsWith('pet:') && room.pets.some(p => id === `pet:${room.projectId}:${p.id}`)));
}

export function roomIsBusy(room: ProjectRoomSim): boolean {
  if (room.subAgents.size > 0) return true;
  for (const dev of room.developers.values()) {
    if (dev.displayState !== 'idle' || dev.path.length > 0) return true;
  }
  return room.pets.some(pet => pet.mode === 'happy');
}

type Field = string | number | boolean | null | undefined;

/** Compare a sequence of fields in place, without serializing session text. */
export class FrameState {
  private readonly fields: Field[] = [];
  private cursor = 0;
  private changed = false;

  record(...values: Field[]): void {
    for (const value of values) {
      if (this.fields[this.cursor] !== value) {
        this.changed = true;
        this.fields[this.cursor] = value;
      }
      this.cursor++;
    }
  }

  finish(): boolean {
    const dirty = this.changed || this.fields.length !== this.cursor;
    this.fields.length = this.cursor;
    this.cursor = 0;
    this.changed = false;
    return dirty;
  }
}
