import { describe, expect, it, vi } from "vitest";
import { createPageTextureManager } from "./textures";
import type { DrawableCanvasElement, HtmlInCanvasWebGL2Context } from "./types";

function createFakeGl() {
  let texId = 1;
  return {
    TEXTURE_2D: 0x0de1,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    LINEAR: 0x2601,
    CLAMP_TO_EDGE: 0x812f,
    MAX_TEXTURE_SIZE: 0x0d33,
    UNPACK_FLIP_Y_WEBGL: 0x9240,
    UNPACK_PREMULTIPLY_ALPHA_WEBGL: 0x9241,
    RGBA: 0x1908,
    UNSIGNED_BYTE: 0x1401,
    getParameter: vi.fn(() => 4096),
    createTexture: vi.fn(() => ({ id: texId++ }) as unknown as WebGLTexture),
    bindTexture: vi.fn(),
    texParameteri: vi.fn(),
    pixelStorei: vi.fn(),
    texImage2D: vi.fn(),
    texElementSubImage2D: vi.fn(),
    deleteTexture: vi.fn(),
  } as unknown as HtmlInCanvasWebGL2Context & {
    texElementSubImage2D: ReturnType<typeof vi.fn>;
  };
}

function createFakeCanvas(): DrawableCanvasElement {
  return {
    getElementImageDefaultSize: vi.fn(() => ({ width: 500, height: 707 })),
  } as unknown as DrawableCanvasElement;
}

describe("createPageTextureManager", () => {
  it("re-uploads forced animated pages without re-uploading static unchanged pages", () => {
    const canvas = createFakeCanvas();
    const gl = createFakeGl();
    const animatedPage = { id: "animated" } as unknown as HTMLElement;
    const staticPage = { id: "static" } as unknown as HTMLElement;

    const manager = createPageTextureManager(canvas, gl, [animatedPage, staticPage]);

    // Initial paint uploads both pages once.
    expect(manager.syncOnPaint(undefined, false)).toBe(2);
    expect(gl.texElementSubImage2D).toHaveBeenCalledTimes(2);

    // Idle paint with no changedElements and no forceElements uploads zero pages.
    expect(manager.syncOnPaint(undefined, false)).toBe(0);
    expect(gl.texElementSubImage2D).toHaveBeenCalledTimes(2);

    // Forced animated refresh uploads only the forced page.
    gl.texElementSubImage2D.mockClear();
    expect(manager.syncOnPaint(undefined, false, undefined, [animatedPage])).toBe(1);
    expect(gl.texElementSubImage2D).toHaveBeenCalledTimes(1);
    expect(gl.texElementSubImage2D.mock.calls[0][4]).toBe(animatedPage);

    manager.dispose();
  });
});
