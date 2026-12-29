/**
 * Shared helpers to toggle the device camera flashlight (torch) reliably
 * across both raw getUserMedia streams and Html5Qrcode scanner containers.
 */

export function getVideoTrackFromStream(stream: MediaStream | null | undefined): MediaStreamTrack | null {
  if (!stream) return null;
  const tracks = stream.getVideoTracks?.();
  if (!tracks || tracks.length === 0) return null;
  return tracks.find((t) => t.readyState === "live") || tracks[0] || null;
}

export function getVideoTrackFromContainer(containerId: string): MediaStreamTrack | null {
  if (typeof document === "undefined") return null;
  const container = document.getElementById(containerId);
  if (!container) return null;
  const video = container.querySelector("video") as HTMLVideoElement | null;
  const stream = video?.srcObject as MediaStream | null | undefined;
  return getVideoTrackFromStream(stream);
}

export function trackSupportsTorch(track: MediaStreamTrack | null): boolean {
  if (!track || typeof track.getCapabilities !== "function") return false;
  try {
    const caps = track.getCapabilities() as Record<string, unknown>;
    return Boolean(caps && caps.torch);
  } catch {
    return false;
  }
}

export async function setTrackTorch(
  track: MediaStreamTrack | null,
  enabled: boolean
): Promise<boolean> {
  if (!track || track.readyState !== "live" || typeof track.applyConstraints !== "function") {
    return false;
  }
  try {
    // Check capabilities if available; still attempt when torch flag exists or capabilities omitted
    if (typeof track.getCapabilities === "function") {
      const caps = track.getCapabilities() as Record<string, unknown>;
      if (caps && "torch" in caps && !caps.torch) {
        return false;
      }
    }
    await track.applyConstraints({
      advanced: [{ torch: enabled } as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

export function turnOffTrackTorchQuietly(track: MediaStreamTrack | null): void {
  if (!track || track.readyState !== "live") return;
  if (typeof track.applyConstraints !== "function") return;
  try {
    if (typeof track.getCapabilities === "function") {
      const caps = track.getCapabilities() as Record<string, unknown>;
      if (!caps || !caps.torch) return;
    }
    track
      .applyConstraints({
        advanced: [{ torch: false } as MediaTrackConstraintSet],
      })
      .catch(() => {});
  } catch {
    // ignore
  }
}
