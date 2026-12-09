import {
  WebGLRenderer,
  Container,
  Sprite,
  Texture,
  Rectangle,
  ColorMatrixFilter,
  Graphics,
} from "pixi.js";
import type { Clip, Grade } from "../editor-core";

export interface LayerPose {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  crop: number;
  grade?: Grade;
  clipRect?: { x: number; y: number; w: number; h: number };
}

export function resolveGrade(g?: Grade) {
  const presets: Record<
    string,
    {
      exposure: number;
      contrast: number;
      saturation: number;
      temperature: number;
      tint: number;
    }
  > = {
    none: { exposure: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0 },
    cinematic: {
      exposure: -0.05,
      contrast: 0.2,
      saturation: -0.15,
      temperature: -0.08,
      tint: 0.04,
    },
    warm: {
      exposure: 0.05,
      contrast: 0.08,
      saturation: 0.15,
      temperature: 0.25,
      tint: 0,
    },
    cool: {
      exposure: 0,
      contrast: 0.1,
      saturation: 0.05,
      temperature: -0.25,
      tint: 0.05,
    },
    bw: {
      exposure: 0,
      contrast: 0.2,
      saturation: -1,
      temperature: 0,
      tint: 0,
    },
    vivid: {
      exposure: 0.05,
      contrast: 0.18,
      saturation: 0.35,
      temperature: 0.05,
      tint: 0,
    },
  };
  const p = presets[g?.preset ?? "none"] ?? presets.none;
  return {
    exposure: Math.max(-1, Math.min(1, p.exposure + (g?.exposure ?? 0))),
    contrast: Math.max(-1, Math.min(1, p.contrast + (g?.contrast ?? 0))),
    saturation: Math.max(-1, Math.min(1, p.saturation + (g?.saturation ?? 0))),
    temperature: Math.max(
      -1,
      Math.min(1, p.temperature + (g?.temperature ?? 0)),
    ),
    tint: Math.max(-1, Math.min(1, p.tint + (g?.tint ?? 0))),
  };
}

export async function createGPU() {
  const renderer = new WebGLRenderer();
  await renderer.init({
    width: 16,
    height: 16,
    backgroundColor: 0,
    backgroundAlpha: 1,
    preserveDrawingBuffer: true,
    antialias: false,
    resolution: 1,
  });
  const stage = new Container();
  return {
    begin(w: number, h: number) {
      if (renderer.gl.isContextLost())
        throw Error("Graphics context lost. Reopen the project to resume.");
      if (renderer.width !== w || renderer.height !== h) renderer.resize(w, h);
      renderer.render({ container: stage, clear: true });
    },
    layer(
      source: HTMLCanvasElement | OffscreenCanvas | ImageBitmap,
      c: Clip,
      w: number,
      h: number,
      pose?: LayerPose,
    ) {
      const p: LayerPose = pose ?? {
        x: c.x,
        y: c.y,
        scale: c.scale,
        rotation: c.rotation,
        opacity: c.opacity,
        crop: c.crop,
        grade: c.grade,
      };
      const base = Texture.from(source, true);
      const texture = new Texture({
        source: base.source,
        frame: new Rectangle(
          source.width * p.crop,
          source.height * p.crop,
          source.width * (1 - 2 * p.crop),
          source.height * (1 - 2 * p.crop),
        ),
      });
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5);
      sprite.scale.set(
        Math.min(w / source.width, h / source.height) * p.scale,
      );
      sprite.position.set(w * (0.5 + p.x), h * (0.5 + p.y));
      sprite.angle = p.rotation;
      sprite.alpha = p.opacity;

      const g = resolveGrade(p.grade);
      const hasGrade =
        g.exposure !== 0 ||
        g.contrast !== 0 ||
        g.saturation !== 0 ||
        g.temperature !== 0 ||
        g.tint !== 0;
      let cm: ColorMatrixFilter | undefined;
      if (hasGrade) {
        cm = new ColorMatrixFilter();
        if (g.exposure !== 0) cm.brightness(1 + g.exposure * 0.6, false);
        if (g.contrast !== 0) cm.contrast(g.contrast, true);
        if (g.saturation !== 0) cm.saturate(g.saturation, true);
        if (g.temperature !== 0 || g.tint !== 0) {
          cm.hue(g.temperature * 20 + g.tint * 15, true);
        }
        sprite.filters = [cm];
      }

      let maskGraphic: Graphics | undefined;
      if (p.clipRect) {
        maskGraphic = new Graphics();
        maskGraphic.rect(
          p.clipRect.x,
          p.clipRect.y,
          p.clipRect.w,
          p.clipRect.h,
        );
        maskGraphic.fill(0xffffff);
        stage.addChild(maskGraphic);
        sprite.mask = maskGraphic;
      }

      stage.addChild(sprite);
      try {
        renderer.render({ container: stage, clear: false });
      } finally {
        stage.removeChild(sprite);
        if (maskGraphic) {
          stage.removeChild(maskGraphic);
          maskGraphic.destroy();
        }
        sprite.destroy();
        texture.destroy(false);
        base.destroy(true);
      }
    },
    canvas: renderer.canvas,
    close() {
      stage.destroy();
      renderer.destroy(true);
    },
  };
}
