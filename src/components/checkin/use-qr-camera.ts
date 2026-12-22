"use client";

import { useEffect, useRef, type RefObject } from "react";

type BarcodeDetectorLike = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Reads QR codes from a camera into `videoRef` while `enabled`: native BarcodeDetector
 * when available, jsQR otherwise. `onCode` runs on every frame showing a code.
 */
export function useQrCamera({
  videoRef,
  enabled,
  facing,
  onCode,
  onReady,
  onError,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  enabled: boolean;
  facing: "user" | "environment";
  onCode: (value: string) => void;
  onReady?: () => void;
  /** No camera, no permission, or the camera stopped by itself. */
  onError: () => void;
}) {
  const handlers = useRef({ onCode, onReady, onError });
  useEffect(() => {
    handlers.current = { onCode, onReady, onError };
  });

  useEffect(() => {
    if (!enabled) return;
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const canvas = document.createElement("canvas");
    const ctx2d = canvas.getContext("2d", { willReadFrequently: true });
    let detector: BarcodeDetectorLike | null = null;
    const W = window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike };
    if (W.BarcodeDetector) {
      try {
        detector = new W.BarcodeDetector({ formats: ["qr_code"] });
      } catch {
        detector = null;
      }
    }
    let jsQR: typeof import("jsqr").default | null = null;

    const tick = async () => {
      if (stopped) return;
      const v = videoRef.current;
      if (v && v.readyState >= 2) {
        try {
          let value: string | undefined;
          if (detector) {
            value = (await detector.detect(v))[0]?.rawValue;
          } else if (ctx2d) {
            if (!jsQR) jsQR = (await import("jsqr")).default;
            const w = 480;
            const h = Math.round((v.videoHeight / v.videoWidth) * w) || 360;
            canvas.width = w;
            canvas.height = h;
            ctx2d.drawImage(v, 0, 0, w, h);
            value = jsQR(ctx2d.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" })?.data;
          }
          if (value && !stopped) handlers.current.onCode(value);
        } catch {
          /* keep scanning */
        }
      }
      if (!stopped) timer = window.setTimeout(() => requestAnimationFrame(tick), 180);
    };

    const media = navigator.mediaDevices
      ? navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } }, audio: false })
      : Promise.reject(new Error("no camera"));
    media
      .then((s) => {
        if (stopped) return s.getTracks().forEach((tr) => tr.stop());
        stream = s;
        s.getVideoTracks()[0]?.addEventListener("ended", () => {
          if (!stopped) handlers.current.onError();
        });
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.play().catch(() => {});
        }
        handlers.current.onReady?.();
        tick();
      })
      .catch(() => {
        if (!stopped) handlers.current.onError();
      });

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [enabled, facing, videoRef]);
}
