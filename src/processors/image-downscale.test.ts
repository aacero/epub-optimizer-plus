import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs-extra";
import path from "node:path";
import os from "node:os";
import sharp from "sharp";
import { downscaleImages } from "./image-downscale";

const tempDir = path.join(os.tmpdir(), "epub-optimizer-test-downscale");
const imagesDir = path.join(tempDir, "images");

describe("Image Downscale", () => {
  // Create a solid-colour image of the given dimensions.
  const createImage = async (filepath: string, width: number, height: number): Promise<void> => {
    const buffer = await sharp({
      create: {
        width,
        height,
        channels: 3,
        background: { r: 255, g: 0, b: 0 },
      },
    })
      .jpeg({ quality: 95 })
      .toBuffer();
    await fs.writeFile(filepath, buffer);
  };

  beforeEach(async () => {
    await fs.ensureDir(imagesDir);
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(async () => {
    await fs.remove(tempDir);
    vi.restoreAllMocks();
  });

  it("downscales images to fit within maxWidth and maxHeight, preserving aspect ratio", async () => {
    const img = path.join(imagesDir, "big.jpg");
    await createImage(img, 2000, 2000);

    await downscaleImages(tempDir, 200, 150);

    const meta = await sharp(img).metadata();
    // fit: "inside" preserves the square aspect ratio, so the smaller bound wins.
    expect(meta.width).toBeLessThanOrEqual(200);
    expect(meta.height).toBeLessThanOrEqual(150);
    expect(meta.width).toBe(150);
    expect(meta.height).toBe(150);
  });

  it("supports non-square limits", async () => {
    const img = path.join(imagesDir, "wide.jpg");
    await createImage(img, 3000, 1000);

    await downscaleImages(tempDir, 1600, 1400);

    const meta = await sharp(img).metadata();
    // 3:1 image bounded by 1600x1400 → width hits 1600 first (height becomes ~533).
    expect(meta.width).toBe(1600);
    expect(meta.height).toBeLessThanOrEqual(1400);
  });

  it("leaves images already within bounds untouched", async () => {
    const img = path.join(imagesDir, "small.jpg");
    await createImage(img, 800, 600);
    const before = (await fs.stat(img)).size;

    await downscaleImages(tempDir, 1600, 1600);

    const meta = await sharp(img).metadata();
    expect(meta.width).toBe(800);
    expect(meta.height).toBe(600);
    // Untouched: no re-encode, so the file is byte-for-byte identical.
    expect((await fs.stat(img)).size).toBe(before);
  });
});
