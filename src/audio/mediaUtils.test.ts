import { describe, expect, it } from "vitest";
import { extensionForMime, pickRecorderMime } from "./mediaUtils";

describe("mediaUtils", () => {
  it("picks webm codecs first when supported", () => {
    const mime = pickRecorderMime(true, (m) => m === "video/webm;codecs=vp8,opus" || m === "video/mp4");
    expect(mime).toBe("video/webm;codecs=vp8,opus");
  });

  it("falls back to mp4 on Safari-like environments", () => {
    const videoMime = pickRecorderMime(true, (m) => m === "video/mp4");
    const audioMime = pickRecorderMime(false, (m) => m === "audio/mp4");
    expect(videoMime).toBe("video/mp4");
    expect(audioMime).toBe("audio/mp4");
  });

  it("derives accurate file extensions for each container", () => {
    expect(extensionForMime("video/mp4", true)).toBe("mp4");
    expect(extensionForMime("audio/mp4", false)).toBe("m4a");
    expect(extensionForMime("video/webm;codecs=vp9,opus", true)).toBe("webm");
    expect(extensionForMime("audio/webm;codecs=opus", false)).toBe("weba");
    expect(extensionForMime("audio/ogg;codecs=opus", false)).toBe("ogg");
  });
});
