import {
  Input,
  ALL_FORMATS,
  BlobSource,
  CanvasSink,
  AudioSampleSink,
} from "mediabunny";
interface Request {
  file: File;
  id: string;
  image: boolean;
}
self.onmessage = async ({ data }: { data: Request }) => {
  let input: Input | undefined;
  try {
    const canvas = new OffscreenCanvas(144, 80),
      ctx = canvas.getContext("2d")!;
    if (data.image) {
      const bitmap = await createImageBitmap(data.file, { resizeWidth: 144 });
      ctx.drawImage(bitmap, 0, 0, 144, 80);
      bitmap.close();
    } else {
      input = new Input({
        formats: ALL_FORMATS,
        source: new BlobSource(data.file),
      });
      const video = await input.getPrimaryVideoTrack(),
        audio = await input.getPrimaryAudioTrack(),
        origin = await input.getFirstTimestamp(),
        total = (await input.computeDuration()) - origin;
      if (video) {
        const frame = await new CanvasSink(video, {
          width: 144,
          height: 80,
          fit: "contain",
        }).getCanvas(origin + total / 2);
        if (frame) ctx.drawImage(frame.canvas, 0, 0);
      }
      if (audio) {
        const peaks = new Float32Array(144);
        for await (const sample of new AudioSampleSink(audio).samples()) {
          try {
            const pcm = new Float32Array(sample.numberOfFrames);
            sample.copyTo(pcm, { planeIndex: 0, format: "f32-planar" });
            for (let i = 0; i < pcm.length; i += 4) {
              const bin = Math.floor(
                ((sample.timestamp - origin + i / sample.sampleRate) / total) *
                  144,
              );
              if (bin >= 0 && bin < 144)
                peaks[bin] = Math.max(peaks[bin], Math.abs(pcm[i]));
            }
          } finally {
            sample.close();
          }
        }
        ctx.fillStyle = "#bfe8d8";
        const center = video ? 69 : 40,
          height = video ? 10 : 38;
        for (let i = 0; i < 144; i++) {
          const h = Math.min(1, peaks[i]) * height;
          ctx.fillRect(i, center - h, 1, Math.max(1, h * 2));
        }
      }
    }
    self.postMessage({
      id: data.id,
      blob: await canvas.convertToBlob({ type: "image/png" }),
    });
  } catch (e) {
    self.postMessage({
      id: data.id,
      error: e instanceof Error ? e.message : "Thumbnail unavailable",
    });
  } finally {
    input?.dispose();
  }
};
